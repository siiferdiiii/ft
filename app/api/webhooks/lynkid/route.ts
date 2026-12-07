import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  extractLynkidOrderId,
  extractUserLookupHints,
  isPaidLynkidStatus,
  matchLynkidPackage,
  verifyLynkidWebhookAuth,
  WebhookPayload,
} from "@/lib/services/lynkidWebhook";

/**
 * Webhook Handler untuk Lynk.id
 *
 * Menerima callback transaksi sukses dari Lynk.id.
 * 1. Memverifikasi signature (`X-Lynk-Signature`) atau secret header jika `LYNK_ID_WEBHOOK_SECRET` diset
 * 2. Memastikan idempotency (mencegah double crediting dari orderId yang sama)
 * 3. Mengekstrak User Code (misal: FT-84920), User ID, atau email pembeli dari payload Lynk.id
 * 4. Mencocokkan paket dari katalog & menambahkan kuota scan OCR AI + susun budget AI secara atomik
 * 5. Mencatat riwayat pembelian ke tabel PurchaseOrder
 */
export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    let parsed: unknown;
    try {
      parsed = rawBody ? JSON.parse(rawBody) : null;
    } catch {
      return NextResponse.json(
        { error: { code: "BAD_REQUEST", message: "Payload webhook bukan JSON yang valid" } },
        { status: 400 }
      );
    }

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json(
        { error: { code: "BAD_REQUEST", message: "Payload webhook harus berupa objek JSON" } },
        { status: 400 }
      );
    }
    const payload = parsed as WebhookPayload;

    // 1. Verifikasi signature/secret (opsional jika env belum diset agar tidak memblokir order)
    const expectedSecret =
      process.env.LYNK_ID_WEBHOOK_SECRET?.trim() ||
      process.env.LYNK_ID_MERCHANT_KEY?.trim();

    const authResult = verifyLynkidWebhookAuth({
      headers: req.headers,
      rawBody,
      payload,
      secret: expectedSecret,
    });

    if (authResult.mode === "unconfigured" && process.env.NODE_ENV === "production") {
      console.warn(
        "[Lynk.id Webhook] LYNK_ID_WEBHOOK_SECRET belum dikonfigurasi; verifikasi signature dilewati."
      );
    }

    if (!authResult.ok) {
      return NextResponse.json(
        { error: { code: "UNAUTHORIZED", message: "Webhook secret atau signature tidak valid" } },
        { status: 401 }
      );
    }

    // 2. Ambil ID order/transaksi unik dari Lynk.id (wajib ada untuk idempotensi)
    const orderId = extractLynkidOrderId(payload);
    if (!orderId) {
      return NextResponse.json(
        { error: { code: "BAD_REQUEST", message: "Order ID tidak ditemukan di payload webhook" } },
        { status: 400 }
      );
    }

    // Lynk.id status check (hanya proses transaksi yang berhasil/paid/settled)
    const statusResult = isPaidLynkidStatus(payload);
    if (!statusResult.isPaid) {
      return NextResponse.json({
        data: {
          message: `Webhook diterima tetapi status bukan paid (${statusResult.statusLabel}), dilewati.`,
        },
      });
    }

    // Cek idempotency: apakah order ini sudah pernah diproses?
    const existingOrder = await prisma.purchaseOrder.findUnique({
      where: { orderId },
    });

    if (existingOrder) {
      return NextResponse.json({
        data: { message: "Order sudah pernah diproses sebelumnya (Idempotent)." },
      });
    }

    // 3. Ekstrak User Code, User ID, atau email pembeli dari payload Lynk.id
    const { userCode, userId: userIdFromNote, customerEmail } = extractUserLookupHints(
      payload,
      rawBody
    );

    let user = null;
    if (userCode) {
      user = await prisma.user.findFirst({
        where: { userCode },
      });
    }

    if (!user && userIdFromNote) {
      user = await prisma.user.findUnique({
        where: { id: userIdFromNote },
      });
    }

    if (!user && customerEmail) {
      user = await prisma.user.findUnique({
        where: { email: customerEmail },
      });
    }

    if (!user) {
      console.warn(
        `[Lynk.id Webhook] User tidak ditemukan untuk order ${orderId}. Payload: ${rawBody}`
      );
      return NextResponse.json(
        {
          error: {
            code: "USER_NOT_FOUND",
            message:
              "User tidak ditemukan dari catatan / ID. Harap cantumkan User Code (mis. FT-XXXXX) atau gunakan email yang sama.",
          },
        },
        { status: 400 }
      );
    }

    // 4. Identifikasi produk yang dibeli
    const matched = matchLynkidPackage(payload);
    if (!matched) {
      console.warn(`[Lynk.id Webhook] Paket tidak dikenali untuk order ${orderId}`, {
        rawBody,
      });
      return NextResponse.json(
        {
          error: {
            code: "UNKNOWN_PRODUCT",
            message: "Produk atau nominal pembayaran tidak cocok dengan katalog paket kuota.",
          },
        },
        { status: 400 }
      );
    }

    const ocrQuotaToAdd = matched.pkg.ocrQuota * matched.quantity;
    const aiBudgetQuotaToAdd = matched.pkg.aiBudgetQuota * matched.quantity;

    // 5. Update data user & catat PurchaseOrder dalam prisma.$transaction
    try {
      await prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: user.id },
          data: {
            ocrQuota: { increment: ocrQuotaToAdd },
            aiBudgetQuota: { increment: aiBudgetQuotaToAdd },
            tier: "PRO",
          },
        });

        await tx.purchaseOrder.create({
          data: {
            userId: user.id,
            orderId,
            productName: matched.pkg.name,
            amount: matched.amountPaid,
            ocrQuotaAdded: ocrQuotaToAdd,
            aiBudgetQuotaAdded: aiBudgetQuotaToAdd,
            rawWebhookPayload: rawBody,
          },
        });
      });
    } catch (txError) {
      if (
        txError instanceof Prisma.PrismaClientKnownRequestError &&
        txError.code === "P2002"
      ) {
        return NextResponse.json({
          data: { message: "Order sudah pernah diproses sebelumnya (Idempotent)." },
        });
      }
      throw txError;
    }

    console.log(
      `[Lynk.id Webhook] Berhasil memproses order ${orderId} untuk user ${user.id} (${user.email}). Kuota OCR +${ocrQuotaToAdd}, Kuota Budget +${aiBudgetQuotaToAdd}.`
    );

    return NextResponse.json({
      data: {
        success: true,
        orderId,
        userId: user.id,
        userCode: user.userCode,
        quotaAdded: {
          ocr: ocrQuotaToAdd,
          aiBudget: aiBudgetQuotaToAdd,
        },
        message: "Transaksi berhasil diverifikasi dan kuota telah ditambahkan ke akun user.",
      },
    });
  } catch (error) {
    console.error("Lynk.id webhook handler error:", error);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Gagal memproses webhook Lynk.id" } },
      { status: 500 }
    );
  }
}
