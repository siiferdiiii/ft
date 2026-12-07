import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { apiSuccess, apiError } from "@/lib/apiResponse";

export async function POST(): Promise<NextResponse> {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const isSupabaseConfigured =
      Boolean(supabaseUrl) &&
      !supabaseUrl?.includes("example.supabase.co") &&
      Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) &&
      !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.includes("dummy");

    if (isSupabaseConfigured) {
      try {
        const supabase = await createClient();
        await supabase.auth.signOut();
      } catch (err) {
        console.warn("Supabase signOut warning:", err);
      }
    }

    const response = apiSuccess({ message: "Berhasil keluar dari akun" });
    response.cookies.set("ft_logged_in", "", {
      path: "/",
      maxAge: 0,
      sameSite: "lax",
    });
    return response;
  } catch (error) {
    console.error("POST /api/auth/logout error:", error);
    return apiError("INTERNAL_ERROR", "Gagal keluar dari akun", 500);
  }
}
