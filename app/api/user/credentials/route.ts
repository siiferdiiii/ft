import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { updateCredentialsSchema } from "@/lib/validators";
import { apiSuccess, apiError } from "@/lib/apiResponse";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

/**
 * Endpoint Pengaturan Profil: Ubah Email & Kata Sandi Langsung Tanpa Verifikasi / Kode OTP
 * Sesuai instruksi: "ada pengaturan untuk mengubah sandi dan email (tanpa verifikasi/kode otp)"
 */
export async function PATCH(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return apiError("UNAUTHORIZED", "Silakan login terlebih dahulu", 401);

    const body = await req.json();
    const parsed = updateCredentialsSchema.safeParse(body);

    if (!parsed.success) {
      return apiError(
        "VALIDATION_ERROR",
        parsed.error.errors[0]?.message || "Input email atau kata sandi tidak valid",
        400
      );
    }

    const { email, password } = parsed.data;

    // 1. Jika mengubah email, pastikan belum digunakan akun lain
    if (email && email !== user.email) {
      const existing = await prisma.user.findFirst({
        where: {
          email,
          NOT: { id: user.id },
        },
      });

      if (existing) {
        return apiError("EMAIL_EXISTS", "Email ini sudah digunakan oleh akun lain", 400);
      }
    }

    // 2. Update Supabase Auth langsung menggunakan Admin Service Role (Bypass OTP & Email Confirmation)
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const isSupabaseConfigured =
      Boolean(supabaseUrl) &&
      !supabaseUrl?.includes("example.supabase.co") &&
      Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) &&
      !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.includes("dummy");

    const admin = getSupabaseAdmin();
    if (isSupabaseConfigured) {
      if (!admin) {
        return apiError(
          "CONFIG_ERROR",
          "Layanan pembaruan kredensial belum dikonfigurasi di server.",
          503
        );
      }

      const updateAuthPayload: {
        email?: string;
        password?: string;
        email_confirm?: boolean;
      } = {};

      if (email) {
        updateAuthPayload.email = email;
        updateAuthPayload.email_confirm = true; // Langsung dikonfirmasi tanpa OTP
      }
      if (password) {
        updateAuthPayload.password = password; // Langsung diset tanpa perlu sandi lama
      }

      const { error: adminError } = await admin.auth.admin.updateUserById(
        user.id,
        updateAuthPayload
      );

      if (adminError) {
        console.error("Supabase admin credential update error:", adminError);
        return apiError(
          "AUTH_UPDATE_FAILED",
          adminError.message || "Gagal memperbarui email/kata sandi di sistem autentikasi.",
          400
        );
      }
    }

    // 3. Update data di database Prisma
    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: {
        ...(email ? { email } : {}),
      },
    });

    return apiSuccess({
      message: "Data akun berhasil diperbarui secara langsung.",
      user: {
        id: updatedUser.id,
        email: updatedUser.email,
        name: updatedUser.name,
      },
    });
  } catch (error) {
    console.error("PATCH /api/user/credentials error:", error);
    return apiError("INTERNAL_ERROR", "Gagal memperbarui data akun", 500);
  }
}
