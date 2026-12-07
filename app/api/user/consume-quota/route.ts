import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/**
 * POST /api/user/consume-quota
 * Body: { type: "ocr" | "aiBudget" }
 *
 * Dekrementasi kuota pengguna secara atomik.
 * Jika kuota sudah habis, kembalikan 402 Payment Required.
 */
export async function POST(req: NextRequest) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: { message: "Silakan login terlebih dahulu" } }, { status: 401 });
    }

    const body = await req.json();
    const type = body?.type as "ocr" | "aiBudget" | undefined;

    if (!type || !["ocr", "aiBudget"].includes(type)) {
      return NextResponse.json(
        { error: { message: "Parameter 'type' harus 'ocr' atau 'aiBudget'" } },
        { status: 400 }
      );
    }

    const field = type === "ocr" ? "ocrQuota" : "aiBudgetQuota";

    // Dekrementasi atomik (compare-and-swap) — mencegah race condition kuota minus
    const decrResult = await prisma.user.updateMany({
      where: { id: currentUser.id, [field]: { gt: 0 } },
      data: { [field]: { decrement: 1 } },
    });

    if (decrResult.count === 0) {
      return NextResponse.json(
        {
          error: {
            message:
              type === "aiBudget"
                ? "Kuota Susun Budget AI habis. Beli paket untuk melanjutkan."
                : "Kuota scan AI habis. Beli paket untuk melanjutkan.",
            code: "QUOTA_EXHAUSTED",
          },
        },
        { status: 402 }
      );
    }

    const updated = await prisma.user.findUnique({
      where: { id: currentUser.id },
      select: { ocrQuota: true, aiBudgetQuota: true },
    });

    if (!updated) {
      return NextResponse.json(
        { error: { message: "Pengguna tidak ditemukan" } },
        { status: 404 }
      );
    }

    return NextResponse.json({
      data: {
        ocrQuota: updated.ocrQuota,
        aiBudgetQuota: updated.aiBudgetQuota,
        remaining: updated[field as keyof typeof updated],
      },
    });
  } catch (err) {
    console.error("[consume-quota] Error:", err);
    return NextResponse.json(
      { error: { message: "Terjadi kesalahan server" } },
      { status: 500 }
    );
  }
}
