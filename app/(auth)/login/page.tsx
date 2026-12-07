"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { PWAInstallButton } from "@/components/features/PWAInstallButton";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const isSupabaseConfigured =
    Boolean(supabaseUrl) &&
    !supabaseUrl?.includes("example.supabase.co") &&
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) &&
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.includes("dummy");

  // Jika sudah punya sesi aktif yang valid, langsung masuk ke dashboard
  useEffect(() => {
    let active = true;
    const checkSession = async () => {
      if (typeof window === "undefined") return;

      if (!isSupabaseConfigured) {
        if (
          localStorage.getItem("ft_logged_in") === "true" ||
          document.cookie.includes("ft_logged_in=true")
        ) {
          router.replace("/dashboard");
        }
        return;
      }

      try {
        const supabase = createClient();
        const { data } = await supabase.auth.getUser();
        if (!active) return;
        if (data?.user) {
          router.replace("/dashboard");
        } else {
          // Bersihkan flag basi agar tidak terjadi redirect loop dengan middleware
          localStorage.removeItem("ft_logged_in");
          document.cookie = "ft_logged_in=; path=/; max-age=0; SameSite=Lax";
        }
      } catch {
        // Abaikan jika gagal cek sesi
      }
    };
    checkSession();
    return () => {
      active = false;
    };
  }, [router, isSupabaseConfigured]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!email || !password) {
      setErrorMessage("Email dan password wajib diisi");
      return;
    }

    if (password.length < 6) {
      setErrorMessage("Password minimal 6 karakter");
      return;
    }

    setIsLoading(true);

    const markLoggedIn = () => {
      if (typeof window !== "undefined") {
        localStorage.setItem("ft_logged_in", "true");
        const isSecure = window.location.protocol === "https:";
        document.cookie = `ft_logged_in=true; path=/; max-age=31536000; SameSite=Lax${isSecure ? "; Secure" : ""}`;
      }
    };

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

      if (error) {
        if (
          !isSupabaseConfigured &&
          (error.status === 0 || error.message?.toLowerCase().includes("fetch failed"))
        ) {
          // Mode demo/offline lokal tanpa Supabase
          markLoggedIn();
          router.push("/dashboard");
          router.refresh();
          return;
        }
        if (error.status === 0 || error.message?.toLowerCase().includes("fetch failed")) {
          setErrorMessage("Tidak dapat terhubung ke server autentikasi. Periksa koneksi internet Anda.");
        } else {
          setErrorMessage("Email atau password tidak sesuai");
        }
        setIsLoading(false);
        return;
      }

      markLoggedIn();
      router.push("/dashboard");
      router.refresh();
    } catch {
      if (!isSupabaseConfigured) {
        markLoggedIn();
        router.push("/dashboard");
      } else {
        setErrorMessage("Terjadi gangguan jaringan saat masuk. Silakan coba lagi.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col justify-center px-5 py-8">
      <div className="text-center mb-8">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-card-wallet bg-primary text-white font-bold text-xl mb-3 shadow-none">
          FT
        </div>
        <h1 className="text-[22px] font-bold text-text mb-1">Masuk ke Akun</h1>
        <p className="text-[13px] text-text-secondary">
          Kelola pencatatan keuangan harian Anda lebih cepat dengan suara.
        </p>
      </div>

      <div className="bg-surface p-6 rounded-card-lg border border-border">
        <form onSubmit={handleSubmit} className="space-y-4">
          {errorMessage && (
            <div className="p-3 bg-expense/10 text-expense text-[13px] font-medium rounded-control">
              {errorMessage}
            </div>
          )}

          <div>
            <label className="block text-[12px] font-medium text-text-secondary mb-1.5">
              Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@email.com"
              required
              className="w-full bg-field text-text text-[14px] font-medium px-4 py-3 rounded-control border-none focus:ring-2 focus:ring-primary focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[12px] font-medium text-text-secondary mb-1.5">
              Password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Masukkan kata sandi"
              required
              minLength={6}
              className="w-full bg-field text-text text-[14px] font-medium px-4 py-3 rounded-control border-none focus:ring-2 focus:ring-primary focus:outline-none"
            />
          </div>

          <div className="pt-2">
            <Button type="submit" variant="primary" fullWidth isLoading={isLoading}>
              Masuk
            </Button>
          </div>
        </form>

        <div className="mt-5 text-center text-[13px] text-text-secondary">
          Belum punya akun?{" "}
          <Link
            href="/register"
            className="text-primary font-semibold hover:underline"
          >
            Daftar Sekarang
          </Link>
        </div>
      </div>

      <div className="mt-6">
        <PWAInstallButton />
      </div>
    </div>
  );
}
