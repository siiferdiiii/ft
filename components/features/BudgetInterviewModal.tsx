"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { Button } from "@/components/ui/Button";
import { formatCurrency, formatCurrencyInput, parseCurrencyInput } from "@/lib/currency";
import { parseVoiceInput } from "@/lib/parseVoiceAmount";
import { CategoryDto } from "@/lib/types";
import { QuotaPaywallModal } from "@/components/features/QuotaPaywallModal";

// ─── Types ────────────────────────────────────────────────────────────────────

interface ChatMessage {
  role: "user" | "model";
  content: string;
}

interface ProposedBudget {
  categoryId: string;
  categoryName: string;
  amount: number;
}

interface AllocationSummary {
  totalExpenseBudget: number;
  proposedPerpetualAmount: number | null;
  savingsAllocation: number | null;
  savingsRecommendationNote: string | null;
}

// State machine: INTRO → TALKING → PROPOSING → CONFIRMING → DONE
type InterviewPhase = "INTRO" | "TALKING" | "PROPOSING" | "CONFIRMING" | "DONE";

// Web Speech API types (tidak ada di lib TypeScript standar)
interface SpeechRecognitionInstance extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start(): void;
  stop(): void;
  onstart: (() => void) | null;
  onresult: ((e: { results: { [i: number]: { [i: number]: { transcript: string } } } }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}

interface BudgetInterviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  expenseCategories: CategoryDto[];
  perpetualFundPercent: number;
  onDone: () => void; // dipanggil setelah simpan sukses untuk trigger refresh
  /** Kuota Susun Budget AI tersisa. Jika 0 → tampilkan paywall. */
  aiBudgetQuota?: number;
  /** Callback setelah quota dikonsumsi — untuk parent update state kuota. */
  onQuotaConsumed?: (remaining: number) => void;
  userCode?: string | null;
}

// ─── Helper: konsumsi kuota AI budget via server ─────────────────────────────
// (Kuota kini dipotong atomik di dalam /api/ai/budget-interview/apply)

// Gunakan SpeechSynthesis browser untuk TTS output AI
function speakText(text: string): void {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.cancel(); // hentikan TTS sebelumnya dulu
  const cleaned = text.replace(/[*_`#]/g, ""); // hapus markdown sebelum dibacakan
  const utterance = new SpeechSynthesisUtterance(cleaned);
  utterance.lang = "id-ID";
  utterance.rate = 1.05;
  window.speechSynthesis.speak(utterance);
}

// ─── Komponen Renderer Pesan Rapi ─────────────────────────────────────────────

/**
 * Mengonversi teks AI (dengan format markdown ringan) menjadi elemen React terstruktur.
 * Mendukung: **tebal**, daftar bernomor, daftar bullet, dan jeda paragraf.
 */
function FormattedChatMessage({ content, onReplay }: { content: string; onReplay?: () => void }) {
  // Normalisasi: jika AI menggabungkan nomor di tengah kalimat, pisahkan ke baris baru
  // Contoh: "...masa depan: 1. **Sisihkan..." → "...masa depan:\n\n1. **Sisihkan..."
  const normalized = content
    .replace(/([.:!?])\s*(\d+\.\s+\*\*)/g, "$1\n\n$2")
    .replace(/([.:!?])\s*(\d+\.\s+(?=[A-Z]))/g, "$1\n\n$2");

  // Split menjadi blok berdasarkan baris kosong ganda
  const blocks = normalized.split(/\n{2,}/).filter((b) => b.trim());

  const renderInline = (text: string): React.ReactNode[] => {
    // Parse **bold** dan nominal Rp
    const parts: React.ReactNode[] = [];
    const regex = /(\*\*(.+?)\*\*)/g;
    let lastIndex = 0;
    let match;

    while ((match = regex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        parts.push(text.slice(lastIndex, match.index));
      }
      parts.push(
        <strong key={match.index} className="font-semibold text-text">
          {match[2]}
        </strong>
      );
      lastIndex = regex.lastIndex;
    }
    if (lastIndex < text.length) {
      parts.push(text.slice(lastIndex));
    }
    return parts;
  };

  const elements: React.ReactNode[] = [];

  for (let bi = 0; bi < blocks.length; bi++) {
    const block = blocks[bi].trim();

    // Cek apakah blok ini adalah daftar bernomor (1. ... / 2. ...)
    const numberedMatch = block.match(/^(\d+)\.\s+([\s\S]+)/);
    if (numberedMatch) {
      const num = numberedMatch[1];
      const body = numberedMatch[2].trim();
      elements.push(
        <div key={`n-${bi}`} className="flex items-start gap-2.5 py-1">
          <span className="flex-shrink-0 w-5 h-5 rounded-full bg-primary/15 text-primary text-[11px] font-bold flex items-center justify-center mt-0.5">
            {num}
          </span>
          <span className="text-[13px] leading-relaxed flex-1">
            {renderInline(body)}
          </span>
        </div>
      );
      continue;
    }

    // Cek apakah blok mengandung beberapa baris bernomor
    const lines = block.split(/\n/).filter((l) => l.trim());
    const allNumbered = lines.length > 1 && lines.every((l) => /^\d+\.\s+/.test(l.trim()));
    if (allNumbered) {
      for (let li = 0; li < lines.length; li++) {
        const lineMatch = lines[li].trim().match(/^(\d+)\.\s+(.+)/);
        if (lineMatch) {
          elements.push(
            <div key={`nl-${bi}-${li}`} className="flex items-start gap-2.5 py-1">
              <span className="flex-shrink-0 w-5 h-5 rounded-full bg-primary/15 text-primary text-[11px] font-bold flex items-center justify-center mt-0.5">
                {lineMatch[1]}
              </span>
              <span className="text-[13px] leading-relaxed flex-1">
                {renderInline(lineMatch[2].trim())}
              </span>
            </div>
          );
        }
      }
      continue;
    }

    // Cek apakah blok ini adalah bullet list (- ... atau • ...)
    const bulletLines = block.split(/\n/).filter((l) => l.trim());
    const allBullets = bulletLines.length > 1 && bulletLines.every((l) => /^\s*[-•]\s+/.test(l));
    if (allBullets) {
      for (let li = 0; li < bulletLines.length; li++) {
        const bulletBody = bulletLines[li].replace(/^\s*[-•]\s+/, "").trim();
        elements.push(
          <div key={`b-${bi}-${li}`} className="flex items-start gap-2 py-0.5">
            <span className="flex-shrink-0 w-1.5 h-1.5 rounded-full bg-primary/40 mt-[7px]" />
            <span className="text-[13px] leading-relaxed flex-1">
              {renderInline(bulletBody)}
            </span>
          </div>
        );
      }
      continue;
    }

    // Cek apakah blok adalah satu baris bullet tunggal
    const singleBullet = block.match(/^\s*[-•]\s+(.+)/);
    if (singleBullet) {
      elements.push(
        <div key={`sb-${bi}`} className="flex items-start gap-2 py-0.5">
          <span className="flex-shrink-0 w-1.5 h-1.5 rounded-full bg-primary/40 mt-[7px]" />
          <span className="text-[13px] leading-relaxed flex-1">
            {renderInline(singleBullet[1].trim())}
          </span>
        </div>
      );
      continue;
    }

    // Paragraf biasa — render inline single-line breaks as <br>
    const paraLines = block.split(/\n/);
    elements.push(
      <p key={`p-${bi}`} className="text-[13px] leading-relaxed">
        {paraLines.map((line, li) => (
          <React.Fragment key={li}>
            {li > 0 && <br />}
            {renderInline(line)}
          </React.Fragment>
        ))}
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {elements}
      {onReplay && (
        <button
          type="button"
          onClick={onReplay}
          className="mt-1 flex items-center gap-1 text-[11px] text-text-secondary hover:text-primary transition-colors"
          aria-label="Putar ulang suara"
        >
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M3 2.5v7l6-3.5-6-3.5z" fill="currentColor"/>
          </svg>
          Putar ulang
        </button>
      )}
    </div>
  );
}

// ─── Komponen Utama ────────────────────────────────────────────────────────────

export const BudgetInterviewModal: React.FC<BudgetInterviewModalProps> = ({
  isOpen,
  onClose,
  expenseCategories,
  perpetualFundPercent,
  onDone,
  aiBudgetQuota,
  onQuotaConsumed,
  userCode,
}) => {
  const [phase, setPhase] = useState<InterviewPhase>("INTRO");
  const [isPaywallOpen, setIsPaywallOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [aiReply, setAiReply] = useState<string>("");
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // State mic (STT)
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  // Fallback: teks manual jika tidak ada mic
  const [textInput, setTextInput] = useState("");
  const [hasMic, setHasMic] = useState(true);

  // Usulan budget dari AI
  const [proposedBudgets, setProposedBudgets] = useState<ProposedBudget[]>([]);
  const [proposedPercent, setProposedPercent] = useState<number>(perpetualFundPercent);
  const [editedBudgets, setEditedBudgets] = useState<Record<string, string>>({}); // categoryId -> formatted string
  const [allocationSummary, setAllocationSummary] = useState<AllocationSummary | null>(null);
  const [incomeHint, setIncomeHint] = useState<number | undefined>(undefined);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const turnCountRef = useRef(0);
  const MAX_TURNS = 50; // Dilonggarkan untuk fase uji coba

  // Reset state saat modal dibuka/tutup
  useEffect(() => {
    if (isOpen) {
      setPhase("INTRO");
      setMessages([]);
      setAiReply("");
      setErrorMsg(null);
      setTranscript("");
      setTextInput("");
      setProposedBudgets([]);
      setEditedBudgets({});
      setAllocationSummary(null);
      setIncomeHint(undefined);
      setProposedPercent(perpetualFundPercent);
      turnCountRef.current = 0;
    } else {
      // Hentikan TTS saat modal ditutup
      if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    }
  }, [isOpen, perpetualFundPercent]);

  // Scroll ke bawah saat pesan baru masuk
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, aiReply]);

  // Setup Web Speech API (STT)
  useEffect(() => {
    const SR =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionInstance }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionInstance }).webkitSpeechRecognition;

    if (!SR) {
      setHasMic(false);
      return;
    }

    const rec = new SR();
    rec.continuous = false;
    rec.interimResults = true;
    rec.lang = "id-ID";
    rec.onstart = () => { setIsListening(true); setTranscript(""); };
    rec.onresult = (e) => setTranscript(e.results[0][0].transcript);
    rec.onerror = (e) => {
      setIsListening(false);
      if (e.error === "not-allowed" || e.error === "service-not-allowed" || e.error === "audio-capture") {
        setHasMic(false);
        setErrorMsg("Akses mikrofon tidak tersedia. Kamu tetap bisa mengetik jawaban di bawah.");
      } else if (e.error === "no-speech") {
        setErrorMsg("Tidak ada suara terdeteksi. Coba ketuk mic lagi atau ketik jawaban.");
      }
    };
    rec.onend = () => setIsListening(false);
    recognitionRef.current = rec;
  }, []);

  // Saat transcript selesai (isListening berhenti + ada teks), kirim ke AI
  useEffect(() => {
    if (!isListening && transcript.trim()) {
      handleSendMessage(transcript.trim());
      setTranscript("");
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isListening]);

  // Cek kuota: jika aiBudgetQuota tersedia dan = 0, tampilkan paywall
  const isQuotaExhausted = aiBudgetQuota !== undefined && aiBudgetQuota <= 0;

  // ── Kirim pesan ke AI ────────────────────────────────────────────────────────

  const sendToAI = useCallback(async (updatedMessages: ChatMessage[], explicitIncomeHint?: number) => {
    setIsAiLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/ai/budget-interview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: updatedMessages,
          monthlyIncomeHint: explicitIncomeHint ?? incomeHint,
        }),
      });

      const json = await res.json();

      if (!res.ok || json.error) {
        const msg = json.error?.message || "Gagal menghubungi asisten AI";
        setErrorMsg(msg);
        return;
      }

      const {
        reply,
        proposedBudgets: proposed,
        proposedPerpetualPercent,
        totalExpenseBudget,
        proposedPerpetualAmount,
        savingsAllocation,
        savingsRecommendationNote,
        done,
      } = json.data;

      // Tambah balasan AI ke riwayat percakapan
      const modelMsg: ChatMessage = { role: "model", content: reply };
      setMessages((prev) => [...prev, modelMsg]);
      setAiReply(reply);
      speakText(reply);

      if (done && Array.isArray(proposed) && proposed.length > 0) {
        setProposedBudgets(proposed);
        if (proposedPerpetualPercent) setProposedPercent(proposedPerpetualPercent);
        setAllocationSummary({
          totalExpenseBudget:
            totalExpenseBudget ?? proposed.reduce((s: number, b: ProposedBudget) => s + (Number(b.amount) || 0), 0),
          proposedPerpetualAmount: proposedPerpetualAmount ?? null,
          savingsAllocation: savingsAllocation ?? null,
          savingsRecommendationNote: savingsRecommendationNote ?? null,
        });
        // Pre-fill edited budgets dengan angka dari AI
        const initialEdits: Record<string, string> = {};
        for (const b of proposed) {
          initialEdits[b.categoryId] = formatCurrencyInput(b.amount);
        }
        setEditedBudgets(initialEdits);
        setPhase("PROPOSING");
      }
    } catch {
      setErrorMsg("Gangguan koneksi. Pastikan kamu terhubung ke internet lalu coba lagi.");
    } finally {
      setIsAiLoading(false);
    }
  }, [incomeHint]);

  const handleSendMessage = useCallback((text: string) => {
    if (!text.trim() || isAiLoading) return;
    if (turnCountRef.current >= MAX_TURNS) {
      setErrorMsg("Percakapan sudah mencapai batas maksimum. Silakan konfirmasi atau mulai ulang.");
      return;
    }

    const trimmed = text.trim();
    let nextIncomeHint = incomeHint;
    // Pada jawaban pertama user (pertanyaan penghasilan), ekstrak nominal income jika ada
    if (nextIncomeHint === undefined && messages.filter((m) => m.role === "user").length === 0) {
      const parsedIncome = parseVoiceInput(trimmed);
      if (parsedIncome.amount && parsedIncome.amount > 0) {
        nextIncomeHint = parsedIncome.amount;
        setIncomeHint(parsedIncome.amount);
      }
    }

    const userMsg: ChatMessage = { role: "user", content: trimmed };
    const updated = [...messages, userMsg];
    setMessages(updated);
    setTextInput("");
    turnCountRef.current += 1;
    sendToAI(updated, nextIncomeHint);
  }, [messages, isAiLoading, sendToAI, incomeHint]);

  // ── Mulai interview (Langkah 0 → 1) ─────────────────────────────────────────

  const handleStartInterview = useCallback(async () => {
    if (isQuotaExhausted) return;
    setPhase("TALKING");
    // Kirim dengan messages kosong → server return sapaan pembuka tanpa panggil Gemini
    await sendToAI([]);
  }, [isQuotaExhausted, sendToAI]);

  // ── Mic toggle ───────────────────────────────────────────────────────────────

  const handleMicToggle = () => {
    if (!recognitionRef.current) return;
    if (isListening) {
      recognitionRef.current.stop();
    } else {
      try {
        recognitionRef.current.start();
      } catch {
        recognitionRef.current.stop();
      }
    }
  };

  // ── Konfirmasi & simpan ───────────────────────────────────────────────────────

  const handleConfirm = async () => {
    setPhase("CONFIRMING");
    setErrorMsg(null);
    try {
      const budgetsPayload = proposedBudgets.map((b) => ({
        categoryId: b.categoryId,
        budgetLimit: parseCurrencyInput(editedBudgets[b.categoryId] ?? String(b.amount)),
      }));

      // Simpan budget
      const res = await fetch("/api/ai/budget-interview/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          budgets: budgetsPayload,
          perpetualFundPercent: proposedPercent !== perpetualFundPercent ? proposedPercent : undefined,
          monthlyIncome: incomeHint,
        }),
      });

      const json = await res.json();
      if (!res.ok || json.error) {
        setErrorMsg(json.error?.message || "Gagal menyimpan budget");
        setPhase("PROPOSING");
        return;
      }

      // Kuota sudah dipotong atomik di dalam /api/ai/budget-interview/apply
      if (typeof json.data?.remainingQuota === "number" && onQuotaConsumed) {
        onQuotaConsumed(json.data.remainingQuota);
      }

      setPhase("DONE");
      setTimeout(() => {
        onDone();
        onClose();
      }, 1800);
    } catch {
      setErrorMsg("Gangguan koneksi saat menyimpan. Silakan coba lagi.");
      setPhase("PROPOSING");
    }
  };

  // ── Render ───────────────────────────────────────────────────────────────────

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-[#0D0D17]/70 backdrop-blur-sm"
        onClick={() => {
          window.speechSynthesis?.cancel();
          onClose();
        }}
        aria-hidden="true"
      />

      {/* Sheet */}
      <div className="relative z-10 w-full max-w-md h-[90vh] bg-surface rounded-t-[28px] flex flex-col border-t border-border shadow-2xl overflow-hidden animate-in slide-in-from-bottom duration-250">
        {/* Grabber */}
        <div className="flex justify-center pt-3 pb-1 flex-shrink-0">
          <div className="w-10 h-1 bg-border rounded-full" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-border flex-shrink-0">
          <div>
            <p className="text-[11px] font-medium text-text-secondary">Asisten Keuangan</p>
            <h2 className="text-[16px] font-bold text-text">Susun Budget dengan AI</h2>
          </div>
          <button
            type="button"
            onClick={() => { window.speechSynthesis?.cancel(); onClose(); }}
            className="p-1.5 rounded-full text-text-secondary hover:text-text hover:bg-field transition-colors"
            aria-label="Tutup"
          >
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M14 4L4 14M4 4l10 10" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
            </svg>
          </button>
        </div>

        {/* Content area */}
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">

          {/* ── PHASE: INTRO ── */}
          {phase === "INTRO" && (
            <div className="flex-1 flex flex-col justify-between px-5 py-6">
              <div className="space-y-5">
                {/* Avatar AI */}
                <div className="flex justify-center">
                  <div className="w-16 h-16 rounded-full bg-chip flex items-center justify-center">
                    <svg width="32" height="32" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <rect x="6" y="10" width="20" height="14" rx="4" fill="#4E44E5" opacity="0.15"/>
                      <rect x="10" y="6" width="12" height="8" rx="3" fill="#4E44E5"/>
                      <circle cx="13" cy="10" r="1.5" fill="white"/>
                      <circle cx="19" cy="10" r="1.5" fill="white"/>
                      <path d="M12 14.5h8" stroke="#4E44E5" strokeWidth="1.5" strokeLinecap="round"/>
                    </svg>
                  </div>
                </div>

                <div className="text-center space-y-2">
                  <h3 className="text-[17px] font-bold text-text">Halo! Aku Fin 👋</h3>
                  <p className="text-[13px] text-text-secondary leading-relaxed">
                    Aku akan bantu kamu menyusun rencana budget bulanan lewat percakapan singkat — sekitar 6 pertanyaan saja.
                  </p>
                </div>

                {/* Disclaimer */}
                <div className="bg-chip rounded-[14px] px-4 py-3 space-y-1.5">
                  <p className="text-[12px] font-semibold text-primary">Sebelum mulai:</p>
                  <p className="text-[12px] text-text-secondary leading-relaxed">
                    Percakapan ini <span className="font-medium text-text">tidak disimpan permanen</span>. Data yang kamu bagikan hanya digunakan sementara untuk memberikan saran budget yang relevan untukmu.
                  </p>
                </div>

                {/* ── Paywall: kuota habis ── */}
                {isQuotaExhausted && (
                  <div className="bg-surface border border-border rounded-[16px] px-4 py-4 space-y-3">
                    <div className="flex items-center gap-2">
                      <span className="text-lg">🔒</span>
                      <p className="text-[13px] font-bold text-text">Kuota Susun Budget Habis</p>
                    </div>
                    <p className="text-[12px] text-text-secondary leading-relaxed">
                      Kamu sudah menggunakan semua kuota <span className="font-semibold text-text">Susun Budget AI</span>.
                      Beli paket kuota untuk melanjutkan sesi konsultasi budget bersama Fin.
                    </p>
                    <button
                      type="button"
                      id="btn-paywall-budget"
                      onClick={() => setIsPaywallOpen(true)}
                      className="flex items-center justify-center gap-1.5 w-full px-4 py-3 bg-primary text-white text-[13px] font-bold rounded-[12px] hover:opacity-90 active:scale-[0.98] transition-all shadow-[0_4px_14px_rgba(78,68,229,0.3)]"
                    >
                      ✨ Beli Kuota Budget (Mulai Rp9.900) →
                    </button>
                  </div>
                )}

                {/* Peringatan: belum ada kategori */}
                {!isQuotaExhausted && expenseCategories.length === 0 && (
                  <div className="bg-budget-yellow/10 rounded-[14px] px-4 py-3">
                    <p className="text-[12px] text-budget-yellow font-medium">
                      Kamu belum punya kategori pengeluaran. Buat dulu di menu Kategori agar AI bisa menyusun budget per kategori.
                    </p>
                  </div>
                )}

                {/* Info sisa kuota */}
                {!isQuotaExhausted && aiBudgetQuota !== undefined && (
                  <div className="bg-primary/5 border border-primary/15 rounded-[14px] px-4 py-2.5 flex items-center justify-between">
                    <span className="text-[12px] text-text-secondary">Sisa kuota Susun Budget AI</span>
                    <span className="text-[13px] font-bold text-primary">{aiBudgetQuota}x</span>
                  </div>
                )}
              </div>

              <div className="pt-4 space-y-2">
                <Button
                  variant="primary"
                  fullWidth
                  onClick={handleStartInterview}
                  disabled={isQuotaExhausted || expenseCategories.length === 0}
                  id="btn-start-interview"
                >
                  Mulai Percakapan
                </Button>
                <Button variant="secondary" fullWidth onClick={onClose}>
                  Nanti Saja
                </Button>
              </div>
            </div>
          )}

          {/* ── PHASE: TALKING ── */}
          {phase === "TALKING" && (
            <div className="flex-1 flex flex-col min-h-0">
              {/* Chat area */}
              <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
                {messages.map((msg, i) => (
                  <div
                    key={i}
                    className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"} gap-2`}
                  >
                    {/* Avatar Fin untuk pesan AI */}
                    {msg.role === "model" && (
                      <div className="flex-shrink-0 w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center mt-1">
                        <svg width="14" height="14" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <rect x="6" y="10" width="20" height="14" rx="4" fill="#4E44E5" opacity="0.15"/>
                          <rect x="10" y="6" width="12" height="8" rx="3" fill="#4E44E5"/>
                          <circle cx="13" cy="10" r="1.5" fill="white"/>
                          <circle cx="19" cy="10" r="1.5" fill="white"/>
                        </svg>
                      </div>
                    )}

                    <div
                      className={`max-w-[78%] px-4 py-3 rounded-[18px] ${
                        msg.role === "user"
                          ? "bg-primary text-white rounded-br-[6px] text-[13px] leading-relaxed"
                          : "bg-field text-text rounded-bl-[6px]"
                      }`}
                    >
                      {msg.role === "user" ? (
                        msg.content
                      ) : (
                        <FormattedChatMessage
                          content={msg.content}
                          onReplay={() => speakText(msg.content)}
                        />
                      )}
                    </div>
                  </div>
                ))}

                {/* Loading dots saat AI thinking */}
                {isAiLoading && (
                  <div className="flex justify-start gap-2">
                    <div className="flex-shrink-0 w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center mt-1">
                      <svg width="14" height="14" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <rect x="6" y="10" width="20" height="14" rx="4" fill="#4E44E5" opacity="0.15"/>
                        <rect x="10" y="6" width="12" height="8" rx="3" fill="#4E44E5"/>
                        <circle cx="13" cy="10" r="1.5" fill="white"/>
                        <circle cx="19" cy="10" r="1.5" fill="white"/>
                      </svg>
                    </div>
                    <div className="bg-field px-4 py-3 rounded-[18px] rounded-bl-[6px] flex items-center gap-1.5">
                      <span className="w-2 h-2 bg-text-secondary rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                      <span className="w-2 h-2 bg-text-secondary rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                      <span className="w-2 h-2 bg-text-secondary rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                    </div>
                  </div>
                )}

                <div ref={chatEndRef} />
              </div>

              {/* Banner jika usulan budget sudah ada (misal setelah klik 'Minta Revisi') */}
              {proposedBudgets.length > 0 && (
                <div className="mx-4 mb-2 p-2.5 bg-primary/10 border border-primary/20 rounded-[14px] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-sm flex-shrink-0">✨</span>
                    <span className="text-[12px] font-medium text-primary truncate">
                      Rancangan anggaran siap ditinjau
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPhase("PROPOSING")}
                    className="text-[11px] font-bold text-primary hover:underline px-2.5 py-1 bg-surface rounded-lg shadow-xs flex-shrink-0"
                  >
                    Lihat Rancangan →
                  </button>
                </div>
              )}

              {/* Error banner */}
              {errorMsg && (
                <div className="mx-4 mb-2 px-3 py-2 bg-expense/10 rounded-[12px]">
                  <p className="text-[12px] text-expense font-medium">{errorMsg}</p>
                </div>
              )}

              {/* Input area */}
              <div className="px-4 pb-5 pt-2 flex-shrink-0 border-t border-border space-y-2">
                {/* Transcript preview */}
                {isListening && (
                  <div className="px-3 py-1.5 bg-chip rounded-full text-primary text-[12px] font-medium animate-pulse truncate text-center">
                    {transcript || "Mendengarkan..."}
                  </div>
                )}

                {/* Text input fallback */}
                <div className="flex items-end gap-2">
                  {!hasMic || !isListening ? (
                    <input
                      type="text"
                      value={textInput}
                      onChange={(e) => setTextInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          handleSendMessage(textInput);
                        }
                      }}
                      placeholder="Ketik jawaban..."
                      className="flex-1 bg-field text-text text-[14px] px-4 py-2.5 rounded-[14px] border-none focus:ring-2 focus:ring-primary focus:outline-none"
                      disabled={isAiLoading}
                    />
                  ) : (
                    <div className="flex-1" />
                  )}

                  {/* Send button (teks) */}
                  {textInput.trim() && (
                    <button
                      type="button"
                      onClick={() => handleSendMessage(textInput)}
                      disabled={isAiLoading}
                      className="px-4 py-2.5 bg-primary text-white text-[13px] font-semibold rounded-[14px] disabled:opacity-50"
                    >
                      Kirim
                    </button>
                  )}

                  {/* Mic button */}
                  {hasMic && (
                    <button
                      type="button"
                      onClick={handleMicToggle}
                      disabled={isAiLoading}
                      className={`w-11 h-11 rounded-full flex items-center justify-center transition-all duration-200 flex-shrink-0 ${
                        isListening
                          ? "bg-expense scale-105 shadow-[0_6px_20px_rgba(239,68,68,0.4)]"
                          : "bg-primary shadow-[0_8px_20px_rgba(78,68,229,0.4)] hover:scale-105 active:scale-95"
                      } disabled:opacity-50`}
                      aria-label={isListening ? "Hentikan rekaman" : "Bicara"}
                    >
                      {isListening ? (
                        <div className="flex items-center gap-0.5">
                          <span className="w-1 h-4 bg-white rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                          <span className="w-1 h-5 bg-white rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                          <span className="w-1 h-3 bg-white rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                        </div>
                      ) : (
                        <svg width="18" height="18" viewBox="0 0 18 18" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <rect x="6" y="1" width="6" height="10" rx="3" fill="white"/>
                          <path d="M3 9c0 3.314 2.686 6 6 6s6-2.686 6-6" stroke="white" strokeWidth="1.5" strokeLinecap="round"/>
                          <line x1="9" y1="15" x2="9" y2="17" stroke="white" strokeWidth="1.5" strokeLinecap="round"/>
                        </svg>
                      )}
                    </button>
                  )}
                </div>

                {/* Turn counter */}
                <p className="text-center text-[11px] text-text-secondary">
                  Putaran {Math.ceil(messages.filter(m => m.role === "user").length)} / {MAX_TURNS}
                </p>
              </div>
            </div>
          )}

          {/* ── PHASE: PROPOSING ── */}
          {phase === "PROPOSING" && (() => {
            const currentTotalExpense = proposedBudgets.reduce((sum, b) => {
              const val = parseCurrencyInput(editedBudgets[b.categoryId] ?? String(b.amount));
              return sum + (isNaN(val) ? 0 : val);
            }, 0);
            const isUnder2Million = currentTotalExpense < 2000000;

            return (
            <div className="flex-1 flex flex-col min-h-0">
              <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
                {/* Header Card: Target Pengeluaran < 2 Juta & Alokasi Sisa */}
                <div className="bg-surface border border-border rounded-[18px] p-4 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-semibold text-text-secondary">
                      Total Anggaran Pengeluaran
                    </span>
                    <span
                      className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full ${
                        isUnder2Million
                          ? "bg-income/10 text-income"
                          : "bg-amber-500/10 text-amber-600"
                      }`}
                    >
                      {isUnder2Million ? "✓ Di bawah 2 Juta (Hemat & Disiplin)" : "⚠️ Melebihi Rp 2.000.000"}
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between border-b border-border/70 pb-3">
                    <span className="text-[22px] font-bold text-text">
                      {formatCurrency(currentTotalExpense)}
                    </span>
                    <span className="text-[11px] text-text-secondary">
                      {proposedBudgets.length} pos kategori kebutuhan
                    </span>
                  </div>

                  {/* Rencana Alokasi Sisa Uang (Dana Abadi + Tabungan / Dana Darurat) */}
                  <div className="space-y-2 pt-0.5">
                    <span className="text-[11px] font-bold text-primary uppercase tracking-wider block">
                      Rencana Alokasi Sisa Uang
                    </span>

                    <div className="grid grid-cols-2 gap-2 text-[12px]">
                      {/* Dana Abadi */}
                      <div className="p-2.5 bg-field/70 rounded-control border border-border/60">
                        <span className="text-[10px] text-text-secondary block mb-0.5">
                          Dana Abadi ({proposedPercent}%)
                        </span>
                        <span className="font-bold text-text block truncate">
                          {allocationSummary?.proposedPerpetualAmount
                            ? formatCurrency(allocationSummary.proposedPerpetualAmount)
                            : `${proposedPercent}% dari income`}
                        </span>
                      </div>

                      {/* Tabungan / Dana Darurat */}
                      <div className="p-2.5 bg-income/5 rounded-control border border-income/20">
                        <span className="text-[10px] text-income font-semibold block mb-0.5 truncate">
                          Tabungan / Dana Darurat
                        </span>
                        <span className="font-bold text-income block truncate">
                          {allocationSummary?.savingsAllocation
                            ? formatCurrency(allocationSummary.savingsAllocation)
                            : "Sisa uang simpanan"}
                        </span>
                      </div>
                    </div>

                    {allocationSummary?.savingsRecommendationNote && (
                      <p className="text-[11px] text-text-secondary leading-snug italic pt-1">
                        💡 {allocationSummary.savingsRecommendationNote}
                      </p>
                    )}
                  </div>
                </div>

                {/* Subtitle Rincian Kategori */}
                <div className="flex items-center justify-between pt-1 px-1">
                  <span className="text-[12px] font-semibold text-text">Rincian Batas Per Kategori</span>
                  <span className="text-[11px] text-text-secondary">Bisa diedit manual</span>
                </div>

                {/* Kartu per kategori */}
                {proposedBudgets.map((b) => (
                  <div
                    key={b.categoryId}
                    className="bg-surface border border-border rounded-[16px] px-4 py-3 flex items-center gap-3"
                  >
                    <div className="w-9 h-9 rounded-full bg-chip flex items-center justify-center text-primary font-bold text-[13px] flex-shrink-0">
                      {b.categoryName.charAt(0)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[13px] font-semibold text-text truncate">{b.categoryName}</p>
                    </div>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={editedBudgets[b.categoryId] ?? formatCurrencyInput(b.amount)}
                      onChange={(e) =>
                        setEditedBudgets((prev) => ({
                          ...prev,
                          [b.categoryId]: formatCurrencyInput(e.target.value),
                        }))
                      }
                      className="w-32 bg-field text-text text-[14px] font-semibold px-3 py-1.5 rounded-[10px] border-none focus:ring-2 focus:ring-primary focus:outline-none text-right"
                    />
                  </div>
                ))}

                {errorMsg && (
                  <div className="px-3 py-2 bg-expense/10 rounded-[12px]">
                    <p className="text-[12px] text-expense font-medium">{errorMsg}</p>
                  </div>
                )}
              </div>

              {/* Action buttons */}
              <div className="px-4 pb-5 pt-3 border-t border-border space-y-2 flex-shrink-0">
                <Button variant="primary" fullWidth onClick={handleConfirm} id="btn-confirm-budget">
                  Konfirmasi & Simpan
                </Button>
                <Button
                  variant="secondary"
                  fullWidth
                  onClick={() => {
                    setPhase("TALKING");
                    setErrorMsg(null);
                  }}
                >
                  Minta Revisi
                </Button>
              </div>
            </div>
            );
          })()}

          {/* ── PHASE: CONFIRMING ── */}
          {phase === "CONFIRMING" && (
            <div className="flex-1 flex flex-col items-center justify-center px-5 space-y-4">
              <div className="w-12 h-12 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              <p className="text-[14px] font-medium text-text-secondary">Menyimpan budget...</p>
            </div>
          )}

          {/* ── PHASE: DONE ── */}
          {phase === "DONE" && (
            <div className="flex-1 flex flex-col items-center justify-center px-5 space-y-4 text-center">
              <div className="w-16 h-16 rounded-full bg-income/10 flex items-center justify-center">
                <svg width="32" height="32" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M8 16l5.5 5.5L24 10" stroke="#16A34A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </div>
              <div>
                <p className="text-[17px] font-bold text-text">Budget berhasil disimpan!</p>
                <p className="text-[13px] text-text-secondary mt-1">Halaman budget akan diperbarui.</p>
              </div>
            </div>
          )}

        </div>
      </div>

      <QuotaPaywallModal
        isOpen={isPaywallOpen}
        onClose={() => setIsPaywallOpen(false)}
        triggerSource="budget_empty"
        userCode={userCode}
      />
    </div>
  );
};
