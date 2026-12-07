"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { WalletCard } from "@/components/features/WalletCard";
import { VoiceMicButton } from "@/components/features/VoiceMicButton";
import {
  TransactionConfirmModal,
  PreFillTransactionData,
} from "@/components/features/TransactionConfirmModal";
import { ReceiptScannerModal } from "@/components/features/ReceiptScannerModal";
import { IncomeAllocationBanner } from "@/components/features/IncomeAllocationBanner";
import { DebtDueReminderBanner } from "@/components/features/DebtDueReminderBanner";
import { DebtPaymentModal } from "@/components/features/DebtPaymentModal";
import { SimulatorACompoundModal } from "@/components/features/SimulatorACompoundModal";
import { BalanceGrowthChart } from "@/components/features/BalanceGrowthChart";
import { TransactionRow } from "@/components/features/TransactionRow";
import { BottomNav } from "@/components/ui/BottomNav";
import { CameraIcon, PlusIcon, ScaleIcon, EyeIcon, EyeOffIcon } from "@/components/ui/Icons";
import { TransactionType, InputSource, BalanceGrowthDto, GoalDto, DebtDto, NetWorthSummaryDto } from "@/lib/types";
import { formatCurrency } from "@/lib/currency";
import { AnimatedBalance } from "@/components/ui/AnimatedBalance";
import { ParsedVoiceResult } from "@/lib/parseVoiceAmount";
import { useAppData } from "@/lib/context/AppDataContext";
import { AiReceiptScannerModal } from "@/components/features/AiReceiptScannerModal";
import { QuotaPaywallModal } from "@/components/features/QuotaPaywallModal";

export default function DashboardPage() {
  const router = useRouter();
  const {
    wallets,
    categories,
    recentTransactions,
    activeWalletId,
    setActiveWalletId,
    isInitialLoading: isLoading,
    addTransactionOptimistic,
    transferOptimistic,
    refreshData,
  } = useAppData();

  // Modals state
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [isAiScanOpen, setIsAiScanOpen] = useState(false);
  const [isSimAOpen, setIsSimAOpen] = useState(false);
  const [preFillData, setPreFillData] = useState<PreFillTransactionData | null>(null);
  const [notification, setNotification] = useState<string | null>(null);
  const [ocrQuota, setOcrQuota] = useState(() => {
    // Hydrate from cache instantly — hindari flash 0 saat modal dibuka
    if (typeof window !== "undefined") {
      try {
        const cached = localStorage.getItem("ft_cache_ocr_quota");
        if (cached !== null) return Number(cached);
      } catch {}
    }
    return 0;
  });
  const [userCode, setUserCode] = useState<string | null>(null);
  const [lowQuotaPaywallOpen, setLowQuotaPaywallOpen] = useState(false);
  const [userPercent, setUserPercent] = useState<number>(10);
  const [incomeSuggestion, setIncomeSuggestion] = useState<{
    incomeAmount: number;
    sourceWalletId: string;
    sourceWalletName: string;
  } | null>(null);
  const [balanceGrowth, setBalanceGrowth] = useState<BalanceGrowthDto | null>(null);
  const [isMounted, setIsMounted] = useState(false);
  const [isBalanceHidden, setIsBalanceHidden] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      try {
        return localStorage.getItem("ft_hide_dashboard_balance") === "true";
      } catch {
        return false;
      }
    }
    return false;
  });

  const toggleHideBalance = () => {
    setIsBalanceHidden((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem("ft_hide_dashboard_balance", String(next));
        } catch {}
      }
      return next;
    });
  };

  // Data Goals & Utang/Kekayaan Bersih
  const [goals, setGoals] = useState<GoalDto[]>([]);
  const [netWorthData, setNetWorthData] = useState<NetWorthSummaryDto | null>(null);
  const [paymentDebt, setPaymentDebt] = useState<DebtDto | null>(null);

  // Cari dompet Dana Abadi
  const danaAbadiWallet = wallets.find((w) => Boolean(w.isPerpetualFund));

  const fetchGoalsAndNetWorth = async () => {
    try {
      const [gRes, nwRes] = await Promise.all([
        fetch("/api/goals"),
        fetch("/api/net-worth"),
      ]);
      const [gJson, nwJson] = await Promise.all([gRes.json(), nwRes.json()]);
      if (gJson.data) {
        setGoals(gJson.data);
        if (typeof window !== "undefined") {
          try {
            localStorage.setItem("ft_cache_goals", JSON.stringify(gJson.data));
          } catch {}
        }
      }
      if (nwJson.data) {
        setNetWorthData(nwJson.data);
        if (typeof window !== "undefined") {
          try {
            localStorage.setItem("ft_cache_net_worth", JSON.stringify(nwJson.data));
          } catch {}
        }
      }
    } catch {
      // Abaikan kendala fetch non-kritis
    }
  };

  // Ambil pengaturan persentase alokasi & cache saran income aktif
  useEffect(() => {
    // 0ms Instant cache hydration untuk goals & net worth
    if (typeof window !== "undefined") {
      try {
        const cachedGoals = localStorage.getItem("ft_cache_goals");
        if (cachedGoals) {
          setGoals(JSON.parse(cachedGoals));
        }
        const cachedNw = localStorage.getItem("ft_cache_net_worth");
        if (cachedNw) {
          setNetWorthData(JSON.parse(cachedNw));
        }
      } catch {}
    }

    const loadSettingsAndCache = async () => {
      try {
        const profileRes = await fetch("/api/user/profile");
        const profileJson = await profileRes.json();
        if (profileJson.data?.perpetualFundPercent !== undefined) {
          setUserPercent(profileJson.data.perpetualFundPercent);
        }
        if (profileJson.data?.ocrQuota !== undefined) {
          const quota = profileJson.data.ocrQuota;
          setOcrQuota(quota);
          // Cache ke localStorage agar tampil instan saat berikutnya
          try { localStorage.setItem("ft_cache_ocr_quota", String(quota)); } catch {}
        }
        if (profileJson.data?.userCode) {
          setUserCode(profileJson.data.userCode);
        }
      } catch {
        // Fallback default 10%
      }

      if (typeof window !== "undefined") {
        try {
          const cached = localStorage.getItem("ft_pending_income_suggestion");
          if (cached) {
            setIncomeSuggestion(JSON.parse(cached));
          }
        } catch {
          // Abaikan
        }
      }
    };

    loadSettingsAndCache();
    fetchGoalsAndNetWorth();
    setIsMounted(true);
  }, []);

  // Ambil data pertumbuhan saldo & komparasi bulanan (dengan cache lokal 0ms)
  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        const cached = localStorage.getItem("ft_cache_balance_growth");
        if (cached) {
          setBalanceGrowth(JSON.parse(cached));
        }
      } catch {
        // Abaikan cache rusak
      }
    }

    const fetchBalanceGrowth = async () => {
      try {
        const res = await fetch("/api/statistics/balance-growth");
        const json = await res.json();
        if (json.data) {
          setBalanceGrowth(json.data);
          if (typeof window !== "undefined") {
            try {
              localStorage.setItem("ft_cache_balance_growth", JSON.stringify(json.data));
            } catch {
              // Storage quota
            }
          }
        }
      } catch (err) {
        console.warn("Gagal memuat histori pertumbuhan saldo:", err);
      }
    };

    fetchBalanceGrowth();
  }, [recentTransactions, wallets]);

  // Total kumulasi saldo seluruh dompet
  const totalBalance = wallets.reduce((sum, w) => sum + w.balance, 0);

  // Handle hasil parse suara
  const handleVoiceResult = (
    result: ParsedVoiceResult,
    suggestedCategoryId?: string | null
  ) => {
    setPreFillData({
      type: result.type,
      walletId: activeWalletId || (wallets[0]?.id ?? ""),
      categoryId: suggestedCategoryId || null,
      amount: result.amount,
      note: result.note,
      source: "VOICE",
      rawInput: result.rawInput,
    });
    setIsConfirmModalOpen(true);
  };

  // Handle buka form manual (+Catat)
  const handleOpenManual = () => {
    setPreFillData({
      type: "EXPENSE",
      walletId: activeWalletId || (wallets[0]?.id ?? ""),
      categoryId: null,
      amount: null,
      note: "",
      source: "MANUAL",
    });
    setIsConfirmModalOpen(true);
  };

  // Handle hasil scan resi
  const handleReceiptResult = (data: PreFillTransactionData) => {
    setPreFillData(data);
    setIsConfirmModalOpen(true);
  };

  // Handle simpan transaksi secara OPTIMISTIK (Instan 0ms, Tanpa Delay)
  const handleSaveTransaction = async (txData: {
    walletId: string;
    categoryId: string | null;
    type: TransactionType;
    amount: number;
    note: string | null;
    source: InputSource;
    rawInput: string | null;
    receiptImageUrl: string | null;
    transactionDate: string;
  }) => {
    const result = await addTransactionOptimistic(txData);
    if (!result.success && result.error) {
      handleNotification(result.error);
      return;
    }

    // Setiap transaksi tipe INCOME tersimpan -> simpan data saran alokasi
    // dan tampilkan banner non-blocking per PRD §3.2 (Dana Abadi + Goals aktif)
    if (txData.type === "INCOME") {
      const sourceW = wallets.find((w) => w.id === txData.walletId);
      const suggestion = {
        incomeAmount: txData.amount,
        sourceWalletId: txData.walletId,
        sourceWalletName: sourceW?.name || "Dompet Asal",
      };

      setIncomeSuggestion(suggestion);
      if (typeof window !== "undefined") {
        localStorage.setItem("ft_pending_income_suggestion", JSON.stringify(suggestion));
      }
    }
  };

  const handleAllocate = async (amount: number, fromWalletId: string, toWalletId: string) => {
    transferOptimistic(fromWalletId, toWalletId, amount);
    try {
      const res = await fetch("/api/transfers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fromWalletId,
          toWalletId,
          amount,
          note: "Alokasi Otomatis Dana Abadi",
        }),
      });
      const json = await res.json();
      if (!res.ok || json.error) {
        handleNotification(json.error?.message || "Gagal mengalokasikan ke Dana Abadi");
      } else {
        handleNotification(`Berhasil mengalokasikan ${formatCurrency(amount)} ke Dana Abadi!`);
      }
    } catch {
      handleNotification("Terjadi kendala jaringan saat mentransfer alokasi");
    } finally {
      refreshData(true);
      fetchGoalsAndNetWorth();
    }
  };

  const handleAllocateGoal = async (goal: GoalDto, amount: number, fromWalletId: string) => {
    transferOptimistic(fromWalletId, goal.walletId, amount);
    try {
      const res = await fetch("/api/transfers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fromWalletId,
          toWalletId: goal.walletId,
          amount,
          note: `Alokasi otomatis ke goal: ${goal.name}`,
        }),
      });
      const json = await res.json();
      if (!res.ok || json.error) {
        handleNotification(json.error?.message || `Gagal mengalokasikan ke goal ${goal.name}`);
      } else {
        handleNotification(`Berhasil menyisihkan ${formatCurrency(amount)} ke goal ${goal.name}!`);
      }
    } catch {
      handleNotification("Terjadi kendala jaringan saat mentransfer alokasi goal");
    } finally {
      refreshData(true);
      fetchGoalsAndNetWorth();
    }
  };

  const handleSkipAllocation = () => {
    if (typeof window !== "undefined") {
      const currentSkips = parseInt(
        localStorage.getItem("ft_dana_abadi_consecutive_skips") || "0",
        10
      );
      const nextSkips = currentSkips + 1;
      localStorage.setItem("ft_dana_abadi_consecutive_skips", nextSkips.toString());

      // Kalau user tap "Lewati" 3 kali berturut-turut (hitung dari transaksi income terakhir),
      // tampilkan Simulator A sebagai popup non-blocking sekali per PRD §3.2
      if (nextSkips >= 3) {
        const alreadyShown = localStorage.getItem("ft_sim_a_skip_popup_shown") === "true";
        if (!alreadyShown) {
          setIsSimAOpen(true);
          localStorage.setItem("ft_sim_a_skip_popup_shown", "true");
        }
      }
    }
  };

  const handleNotification = (msg: string) => {
    setNotification(msg);
    setTimeout(() => {
      setNotification(null);
    }, 6000);
  };

  return (
    <div className="flex-1 flex flex-col px-5 pt-6 pb-24">
      {/* Header Aplikasi */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <span className="text-[12px] font-medium text-text-secondary block">
            Finance Tracker
          </span>
          <h1 className="text-[18px] font-bold text-text">Dashboard</h1>
        </div>
        <Link
          href="/dashboard/profil"
          id="btn-open-profile"
          className="w-9 h-9 rounded-full bg-chip flex items-center justify-center text-primary hover:bg-field transition-colors"
          aria-label="Buka Profil"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
          </svg>
        </Link>
      </div>

      {/* Banner Pasif Reminder Cicilan Jatuh Tempo H-3 per PRD_ASET_UTANG §2.3 */}
      {netWorthData && netWorthData.upcomingDebts.length > 0 && (
        <DebtDueReminderBanner
          debts={netWorthData.upcomingDebts}
          onPayDebt={(debt) => setPaymentDebt(debt)}
        />
      )}

      {/* Banner Notifikasi / Error jika ada */}
      {notification && (
        <div className="mb-4 p-3 bg-chip text-primary text-[12px] font-medium rounded-control border border-border flex items-center justify-between animate-in fade-in">
          <span>{notification}</span>
          <button
            onClick={() => setNotification(null)}
            className="ml-2 font-bold hover:opacity-75"
          >
            ✕
          </button>
        </div>
      )}

      {/* Banner Multi-Row Auto-Suggest Alokasi Dana Abadi & Goals per PRD_GOALS §3.2 */}
      {incomeSuggestion && (
        <IncomeAllocationBanner
          incomeAmount={incomeSuggestion.incomeAmount}
          sourceWalletId={incomeSuggestion.sourceWalletId}
          sourceWalletName={incomeSuggestion.sourceWalletName}
          danaAbadiWallet={danaAbadiWallet}
          perpetualFundPercent={userPercent}
          goals={goals}
          onAllocateDanaAbadi={handleAllocate}
          onCreateDanaAbadiWallet={() => router.push("/dashboard/dompet")}
          onAllocateGoal={handleAllocateGoal}
          onClose={() => {
            setIncomeSuggestion(null);
            if (typeof window !== "undefined") {
              localStorage.removeItem("ft_pending_income_suggestion");
            }
          }}
          onSkipDanaAbadi={handleSkipAllocation}
        />
      )}

      {/* Hero Card Total Saldo Kumulatif & Tren Pertumbuhan Saldo (Ringkas Sesuai Foto) */}
      <div className="bg-surface p-5 rounded-card-lg border border-border mb-6">
        <div className="flex items-center justify-between gap-3">
          {/* Kolom Kiri: Label, Angka Saldo, & Perubahan vs Bulan Lalu */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[12px] font-medium text-text-secondary">
                Total Kumulasi Saldo
              </span>
              <button
                type="button"
                onClick={toggleHideBalance}
                className="p-1 -my-1 rounded-control text-text-secondary hover:text-text hover:bg-field active:scale-95 transition-all focus:outline-none"
                aria-label={isBalanceHidden ? "Tampilkan total saldo" : "Sembunyikan total saldo"}
                title={isBalanceHidden ? "Tampilkan total saldo" : "Sembunyikan total saldo"}
              >
                {isBalanceHidden ? (
                  <EyeOffIcon className="w-4 h-4 text-text-secondary" />
                ) : (
                  <EyeIcon className="w-4 h-4 text-text-secondary" />
                )}
              </button>
            </div>
            <div className="text-[28px] sm:text-[32px] font-bold text-text tracking-tight leading-none mb-2">
              {isLoading ? (
                "Memuat..."
              ) : isBalanceHidden ? (
                <span className="tracking-widest select-none text-[24px] sm:text-[28px] font-bold text-text">
                  Rp ••••••••
                </span>
              ) : (
                <AnimatedBalance value={totalBalance} duration={700} />
              )}
            </div>

            {/* Indikator Dari Bulan Sebelumnya & Total Uang Didapat (Ringkas & Informatif) */}
            {isMounted && balanceGrowth ? (
              <div className="space-y-0.5">
                <div
                  className={`text-[13px] font-bold flex items-center gap-1.5 leading-none ${
                    balanceGrowth.monthOverMonth.isPositive
                      ? "text-income"
                      : "text-expense"
                  }`}
                >
                  <span>
                    {isBalanceHidden ? (
                      balanceGrowth.monthOverMonth.isPositive ? "+Rp ••••••" : "-Rp ••••••"
                    ) : (
                      <>
                        {balanceGrowth.monthOverMonth.isPositive ? "+" : "-"}
                        {formatCurrency(Math.abs(balanceGrowth.monthOverMonth.difference))}
                      </>
                    )}
                  </span>
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 bg-field rounded-control leading-none">
                    {balanceGrowth.monthOverMonth.isPositive ? "Surplus" : "Minus"}
                  </span>
                </div>
                <span className="text-[11px] font-medium text-text-secondary block">
                  Dari bulan sebelumnya
                </span>
              </div>
            ) : (
              <div className="text-[11px] text-text-secondary">
                Tercakup dari {wallets.length} dompet aktif
              </div>
            )}
          </div>

          {/* Kolom Kanan: Kotak Chart Kecil (Persis Sesuai Sketsa di Foto) */}
          {isMounted && balanceGrowth && balanceGrowth.history.length > 0 && (
            <div className={`w-[108px] h-[74px] flex-shrink-0 p-1.5 bg-field/50 rounded-control border border-border/60 flex items-center justify-center overflow-hidden transition-all duration-200 ${isBalanceHidden ? "filter blur-[4px] opacity-40 select-none pointer-events-none" : ""}`}>
              <BalanceGrowthChart
                history={balanceGrowth.history}
                isPositive={balanceGrowth.monthOverMonth.isPositive}
              />
            </div>
          )}
        </div>
      </div>

      {/* Section Dompet Saya */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-[14px] font-semibold text-text">Dompet Saya</h2>
          <span className="text-[11px] text-text-secondary">
            Ketuk untuk jadikan aktif
          </span>
        </div>

        <div className="flex gap-3 overflow-x-auto pb-2 -mx-5 px-5 no-scrollbar">
          {wallets.map((wallet) => (
            <WalletCard
              key={wallet.id}
              wallet={wallet}
              isActive={wallet.id === activeWalletId}
              onSelect={(w) => setActiveWalletId(w.id)}
              hideBalance={isBalanceHidden}
            />
          ))}
          {wallets.length === 0 && !isLoading && (
            <div className="p-4 bg-surface rounded-card-wallet border border-border text-[13px] text-text-secondary w-full text-center">
              Belum ada dompet aktif. Tambahkan di tab Dompet.
            </div>
          )}
        </div>
      </div>

      {/* Hero Tombol Mic di Tengah Layar */}
      <VoiceMicButton
        onParsedResult={handleVoiceResult}
        onError={handleNotification}
      />

      {/* Tombol Aksi Cepat (+Catat & Scan Resi) */}
      <div className="flex items-center justify-center gap-3 mb-6">
        <button
          type="button"
          onClick={handleOpenManual}
          className="flex items-center gap-2 px-5 py-2.5 bg-field text-text rounded-control text-[14px] font-semibold hover:bg-border/70 active:scale-95 transition-all"
        >
          <PlusIcon className="w-4 h-4 text-primary" />
          <span>Catat</span>
        </button>

        <button
          type="button"
          onClick={() => setIsReceiptModalOpen(true)}
          className="flex items-center gap-2 px-4 py-2.5 bg-field text-text rounded-control text-[14px] font-semibold hover:bg-border/70 active:scale-95 transition-all"
          aria-label="Scan Resi Pembelian"
          title="Scan Resi"
        >
          <CameraIcon className="w-4 h-4 text-primary" />
          <span>Scan Resi</span>
        </button>

        <button
          type="button"
          onClick={() => setIsAiScanOpen(true)}
          className="flex items-center gap-2 px-4 py-2.5 bg-primary/10 text-primary rounded-control text-[14px] font-semibold hover:bg-primary/20 active:scale-95 transition-all"
          aria-label="Scan Struk AI Multi-Item"
          title="Scan AI"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
          </svg>
          <span>Scan AI</span>
        </button>
      </div>

      {/* Riwayat Transaksi Terbaru */}
      <div className="flex-1">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-[14px] font-semibold text-text">
            Transaksi Terbaru
          </h2>
          <span className="text-[11px] text-text-secondary">5 Terakhir</span>
        </div>

        <div className="bg-surface rounded-card-lg border border-border divide-y divide-border overflow-hidden">
          {recentTransactions.slice(0, 5).map((tx) => (
            <TransactionRow key={tx.id} transaction={tx} />
          ))}

          {recentTransactions.length === 0 && !isLoading && (
            <div className="py-8 text-center text-[13px] text-text-secondary">
              Belum ada transaksi. Tekan mic atau tombol +Catat untuk memulai.
            </div>
          )}
        </div>

        {/* Tombol Lihat Semua Riwayat */}
        {recentTransactions.length > 0 && (
          <Link
            href="/dashboard/riwayat"
            className="flex items-center justify-center gap-2 mt-3 py-3 bg-surface rounded-card border border-border text-[13px] font-semibold text-primary hover:bg-field/50 active:scale-[0.98] transition-all"
          >
            <span>Lihat Semua Riwayat</span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 18l6-6-6-6" />
            </svg>
          </Link>
        )}
      </div>

      {/* Modal Konfirmasi Transaksi (Voice & Manual) */}
      <TransactionConfirmModal
        isOpen={isConfirmModalOpen}
        onClose={() => setIsConfirmModalOpen(false)}
        onSave={handleSaveTransaction}
        onSuccess={() => refreshData(true)}
        wallets={wallets}
        categories={categories}
        initialData={preFillData}
      />

      {/* Modal Scan Resi */}
      <ReceiptScannerModal
        isOpen={isReceiptModalOpen}
        onClose={() => setIsReceiptModalOpen(false)}
        onParsedResult={handleReceiptResult}
        activeWalletId={activeWalletId || (wallets[0]?.id ?? "")}
      />

      {/* Modal Scan Resi AI Multi-Item */}
      <AiReceiptScannerModal
        isOpen={isAiScanOpen}
        onClose={() => setIsAiScanOpen(false)}
        activeWalletId={activeWalletId || (wallets[0]?.id ?? "")}
        categories={categories}
        ocrQuota={ocrQuota}
        userCode={userCode}
        onQuotaUpdated={(remainingQuota) => {
          setOcrQuota(remainingQuota);
          try { localStorage.setItem("ft_cache_ocr_quota", String(remainingQuota)); } catch {}
        }}
        onSaved={(_newBalance, remainingQuota) => {
          setOcrQuota(remainingQuota);
          // Update cache agar nilai terbaru tampil instan di kunjungan berikutnya
          try { localStorage.setItem("ft_cache_ocr_quota", String(remainingQuota)); } catch {}
          refreshData(true);
          setNotification("Struk berhasil disimpan sebagai grup transaksi!");
          if (remainingQuota <= 1) {
            setTimeout(() => setLowQuotaPaywallOpen(true), 750);
          }
        }}
      />

      {/* Modal Paywall saat kuota scan menipis setelah simpan struk */}
      <QuotaPaywallModal
        isOpen={lowQuotaPaywallOpen}
        onClose={() => setLowQuotaPaywallOpen(false)}
        triggerSource="ocr_low"
        userCode={userCode}
      />

      {/* Modal Simulator A saat lewati 3x per PRD §3.2 & §3.3 */}
      <SimulatorACompoundModal
        isOpen={isSimAOpen}
        onClose={() => setIsSimAOpen(false)}
        initialMonthlyAmount={
          incomeSuggestion
            ? Math.round((incomeSuggestion.incomeAmount * userPercent) / 100)
            : 300000
        }
      />

      {/* Bottom Navigation */}
      <BottomNav />
    </div>
  );
}
