import crypto from "node:crypto";
import { PRODUCT_PACKAGES, ProductPackage } from "@/lib/constants/products";

export type WebhookPayload = Record<string, unknown>;

type PayloadItem = Record<string, unknown>;

export interface LynkidAuthResult {
  ok: boolean;
  mode: "unconfigured" | "direct-secret" | "signature" | "invalid";
}

export interface LynkidStatusResult {
  isPaid: boolean;
  statusLabel: string;
}

export interface LynkidUserLookupHints {
  userCode: string | null;
  userId: string | null;
  customerEmail: string | null;
}

export interface LynkidPackageMatch {
  pkg: ProductPackage;
  quantity: number;
  amountPaid: number;
  productNameRaw: string;
}

const PAID_STATUS_VALUES = new Set([
  "SUCCESS",
  "PAID",
  "COMPLETED",
  "SETTLED",
  "SETTLEMENT",
]);

const PAID_EVENT_VALUES = new Set([
  "payment.received",
  "order.paid",
  "order.completed",
  "payment.success",
  "transaction.success",
]);

function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return undefined;
}

function asString(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

function getMessageData(payload: WebhookPayload): Record<string, unknown> | undefined {
  const data = asRecord(payload.data);
  return asRecord(data?.message_data) ?? asRecord(payload.message_data);
}

function getItems(payload: WebhookPayload): PayloadItem[] {
  const data = asRecord(payload.data);
  const messageData = getMessageData(payload);
  const rawItems = messageData?.items ?? data?.items ?? payload.items;
  if (!Array.isArray(rawItems)) return [];
  return rawItems.map(asRecord).filter((item): item is PayloadItem => Boolean(item));
}

function parseAmount(value: unknown): number {
  if (typeof value === "number") {
    return Number.isFinite(value) && value > 0 ? value : 0;
  }
  if (typeof value !== "string") return 0;
  const trimmed = value.trim();
  if (!trimmed) return 0;

  if (/^\d+([.,]\d{1,2})?$/.test(trimmed)) {
    const parsed = Number(trimmed.replace(",", "."));
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }

  const digitsOnly = trimmed.replace(/[^\d]/g, "");
  const parsed = digitsOnly ? Number(digitsOnly) : 0;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function normalizeHexDigest(headerValue: string | null): string {
  if (!headerValue) return "";
  const trimmed = headerValue.trim().toLowerCase();
  return trimmed.startsWith("sha256=") ? trimmed.slice(7).trim() : trimmed;
}

/**
 * Memverifikasi keaslian request webhook Lynk.id.
 * Mendukung:
 * 1. Header secret langsung (`x-lynkid-secret`, `x-webhook-secret`, `Authorization: Bearer`)
 * 2. Header signature Lynk.id (`x-lynk-signature`, `x-signature`, `x-hub-signature`):
 *    - HMAC-SHA256 atas rawBody
 *    - SHA256(rawBody + secret)
 *    - SHA256 / HMAC-SHA256 atas pola Lynk.id `grandTotal + refId + message_id + secret`
 * Jika secret tidak diset, verifikasi dilewati agar webhook Lynk.id tetap berjalan.
 */
export function verifyLynkidWebhookAuth(params: {
  headers: Headers;
  rawBody: string;
  payload: WebhookPayload;
  secret?: string;
}): LynkidAuthResult {
  const secret = params.secret?.trim();
  if (!secret) {
    return { ok: true, mode: "unconfigured" };
  }

  const rawAuth = params.headers.get("authorization");
  const bearerToken = rawAuth?.startsWith("Bearer ")
    ? rawAuth.slice(7).trim()
    : rawAuth?.trim() || "";

  const directCandidates = [
    params.headers.get("x-lynkid-secret")?.trim() || "",
    params.headers.get("x-webhook-secret")?.trim() || "",
    bearerToken,
  ].filter(Boolean);

  for (const candidate of directCandidates) {
    if (timingSafeEqualStr(candidate, secret)) {
      return { ok: true, mode: "direct-secret" };
    }
  }

  const signature =
    normalizeHexDigest(params.headers.get("x-lynk-signature")) ||
    normalizeHexDigest(params.headers.get("x-signature")) ||
    normalizeHexDigest(params.headers.get("x-hub-signature"));

  if (!signature) {
    return { ok: false, mode: "invalid" };
  }

  const rawBodyHmac = crypto
    .createHmac("sha256", secret)
    .update(params.rawBody, "utf8")
    .digest("hex");
  if (timingSafeEqualStr(signature, rawBodyHmac)) {
    return { ok: true, mode: "signature" };
  }

  const rawBodySha = crypto
    .createHash("sha256")
    .update(`${params.rawBody}${secret}`, "utf8")
    .digest("hex");
  if (timingSafeEqualStr(signature, rawBodySha)) {
    return { ok: true, mode: "signature" };
  }

  // Pola signature standar Lynk.id: SHA256(grandTotal + refId + message_id + merchantKey)
  const data = asRecord(params.payload.data);
  const messageData = getMessageData(params.payload);
  const totals = asRecord(messageData?.totals) ?? asRecord(data?.totals);

  const grandTotalCandidates = Array.from(
    new Set(
      [
        totals?.grandTotal,
        totals?.grand_total,
        totals?.total_price,
        data?.total_amount,
        data?.grandTotal,
        data?.grand_total,
        data?.amount,
        params.payload.grandTotal,
        params.payload.grand_total,
        params.payload.amount,
        params.payload.total,
      ]
        .map(asString)
        .filter(Boolean)
    )
  );

  const refIdCandidates = Array.from(
    new Set(
      [
        messageData?.refId,
        messageData?.ref_id,
        messageData?.order_id,
        data?.refId,
        data?.ref_id,
        data?.order_id,
        params.payload.refId,
        params.payload.ref_id,
        params.payload.order_id,
      ]
        .map(asString)
        .filter(Boolean)
    )
  );

  const messageIdCandidates = Array.from(
    new Set(
      [data?.message_id, params.payload.message_id, ""]
        .map(asString)
    )
  );

  for (const grandTotal of grandTotalCandidates) {
    for (const refId of refIdCandidates) {
      for (const messageId of messageIdCandidates) {
        const concatWithSecret = `${grandTotal}${refId}${messageId}${secret}`;
        const shaDigest = crypto
          .createHash("sha256")
          .update(concatWithSecret, "utf8")
          .digest("hex");
        if (timingSafeEqualStr(signature, shaDigest)) {
          return { ok: true, mode: "signature" };
        }

        const hmacWithSecret = crypto
          .createHmac("sha256", secret)
          .update(concatWithSecret, "utf8")
          .digest("hex");
        if (timingSafeEqualStr(signature, hmacWithSecret)) {
          return { ok: true, mode: "signature" };
        }

        const hmacWithoutSecret = crypto
          .createHmac("sha256", secret)
          .update(`${grandTotal}${refId}${messageId}`, "utf8")
          .digest("hex");
        if (timingSafeEqualStr(signature, hmacWithoutSecret)) {
          return { ok: true, mode: "signature" };
        }
      }
    }
  }

  return { ok: false, mode: "invalid" };
}

/**
 * Mengekstrak order/reference ID unik dari payload datar maupun nested `data.message_data` Lynk.id.
 */
export function extractLynkidOrderId(payload: WebhookPayload): string | null {
  const data = asRecord(payload.data);
  const messageData = getMessageData(payload);

  const candidates = [
    payload.order_id,
    payload.id,
    payload.transaction_id,
    payload.invoice_number,
    payload.refId,
    payload.ref_id,
    data?.order_id,
    data?.id,
    data?.transaction_id,
    data?.invoice_number,
    data?.refId,
    data?.ref_id,
    messageData?.refId,
    messageData?.ref_id,
    messageData?.order_id,
    messageData?.id,
    messageData?.transaction_id,
    messageData?.invoice_number,
    data?.message_id,
    payload.message_id,
  ];

  for (const candidate of candidates) {
    const str = asString(candidate);
    if (str) return str;
  }
  return null;
}

/**
 * Mengecek apakah payload webhook menandakan transaksi sukses/terbayar.
 */
export function isPaidLynkidStatus(payload: WebhookPayload): LynkidStatusResult {
  const data = asRecord(payload.data);
  const messageData = getMessageData(payload);

  const rawStatus =
    asString(payload.status) ||
    asString(payload.payment_status) ||
    asString(payload.transaction_status) ||
    asString(data?.status) ||
    asString(data?.payment_status) ||
    asString(data?.transaction_status) ||
    asString(data?.message_action) ||
    asString(messageData?.status);

  if (rawStatus) {
    const upper = rawStatus.toUpperCase();
    return {
      isPaid: PAID_STATUS_VALUES.has(upper),
      statusLabel: upper,
    };
  }

  const rawEvent = asString(payload.event);
  if (rawEvent) {
    const lower = rawEvent.toLowerCase();
    const isPaidEvent =
      PAID_EVENT_VALUES.has(lower) ||
      lower.endsWith(".paid") ||
      lower.endsWith(".received") ||
      lower.endsWith(".completed") ||
      lower.endsWith(".success");
    return {
      isPaid: isPaidEvent,
      statusLabel: rawEvent,
    };
  }

  return { isPaid: true, statusLabel: "SUCCESS" };
}

function serializeHint(value: unknown): string {
  if (!value) return "";
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value);
  } catch {
    return "";
  }
}

/**
 * Mengekstrak petunjuk identitas user (`FT-XXXXX`, UUID, atau email pembeli)
 * dari catatan checkout, custom questions, customer object, maupun payload lengkap.
 */
export function extractUserLookupHints(
  payload: WebhookPayload,
  rawPayloadString: string
): LynkidUserLookupHints {
  const data = asRecord(payload.data);
  const messageData = getMessageData(payload);
  const customer = asRecord(payload.customer);
  const dataCustomer = asRecord(data?.customer);
  const messageCustomer = asRecord(messageData?.customer);
  const items = getItems(payload);

  const structuredFields = [
    payload.notes,
    payload.note,
    payload.customer_note,
    payload.customer_notes,
    payload.custom_field,
    payload.custom_fields,
    payload.additional_question,
    payload.additional_questions,
    payload.answers,
    payload.description,
    data?.notes,
    data?.note,
    data?.customer_note,
    data?.custom_fields,
    data?.additional_questions,
    data?.answers,
    messageData?.notes,
    messageData?.note,
    messageData?.customer_note,
    messageData?.custom_field,
    messageData?.custom_fields,
    messageData?.additional_question,
    messageData?.additional_questions,
    messageData?.answers,
    messageCustomer?.note,
    messageCustomer?.notes,
    items,
  ]
    .map(serializeHint)
    .filter(Boolean)
    .join(" ");

  const searchSpace = structuredFields
    ? `${structuredFields} ${rawPayloadString}`
    : rawPayloadString;

  const userCodeMatch = searchSpace.match(/FT-[A-Z0-9]{4,10}/i);
  const uuidMatch = searchSpace.match(
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i
  );

  const rawEmail =
    asString(payload.customer_email) ||
    asString(payload.buyer_email) ||
    asString(payload.email) ||
    asString(data?.customer_email) ||
    asString(data?.buyer_email) ||
    asString(data?.email) ||
    asString(customer?.email) ||
    asString(dataCustomer?.email) ||
    asString(messageCustomer?.email) ||
    asString(messageData?.customer_email) ||
    asString(messageData?.buyer_email) ||
    asString(messageData?.email);

  return {
    userCode: userCodeMatch ? userCodeMatch[0].toUpperCase() : null,
    userId: uuidMatch ? uuidMatch[0] : null,
    customerEmail: rawEmail ? rawEmail.toLowerCase() : null,
  };
}

function matchesPackageByName(productNameRaw: string, pkg: ProductPackage): boolean {
  if (!productNameRaw) return false;
  if (productNameRaw.includes(pkg.name.toLowerCase())) return true;
  const wordRegex = new RegExp(`\\b${pkg.id}\\b`, "i");
  return wordRegex.test(productNameRaw);
}

/**
 * Mencocokkan produk yang dibeli pada payload Lynk.id dengan katalog `PRODUCT_PACKAGES`.
 */
export function matchLynkidPackage(payload: WebhookPayload): LynkidPackageMatch | null {
  const data = asRecord(payload.data);
  const messageData = getMessageData(payload);
  const product = asRecord(payload.product);
  const totals = asRecord(messageData?.totals) ?? asRecord(data?.totals);
  const items = getItems(payload);
  const firstItem = items[0];

  const nameCandidates = [
    payload.product_name,
    payload.item_name,
    product?.name,
    product?.title,
    data?.product_name,
    data?.item_name,
    payload.title,
    messageData?.product_name,
    messageData?.title,
    ...items.flatMap((item) => [
      item.title,
      item.product_title,
      item.name,
      item.product_name,
      item.variant,
    ]),
  ]
    .map(asString)
    .filter(Boolean);

  const productNameRaw = nameCandidates.join(" ").toLowerCase();

  const itemPrices = items
    .map((item) => parseAmount(item.price ?? item.unit_price ?? item.amount))
    .filter((n) => n > 0);

  const subtotalAmount =
    parseAmount(totals?.total_price) ||
    parseAmount(totals?.subtotal) ||
    parseAmount(payload.subtotal);

  const grandTotalAmount =
    parseAmount(totals?.grandTotal) ||
    parseAmount(totals?.grand_total) ||
    parseAmount(data?.total_amount) ||
    parseAmount(data?.grandTotal) ||
    parseAmount(data?.grand_total) ||
    parseAmount(data?.amount) ||
    parseAmount(payload.grandTotal) ||
    parseAmount(payload.grand_total) ||
    parseAmount(payload.total_amount) ||
    parseAmount(payload.amount) ||
    parseAmount(payload.total) ||
    parseAmount(payload.gross_amount);

  const amountPaid = grandTotalAmount || subtotalAmount || itemPrices[0] || 0;

  const rawQty = Number(firstItem?.qty ?? firstItem?.quantity ?? payload.quantity ?? 1);
  const quantity =
    Number.isInteger(rawQty) && rawQty >= 1 && rawQty <= 100 ? rawQty : 1;

  // 1. Prioritas utama: kecocokan nama/ID paket (tetap valid saat harga promo/diskon)
  let matched = PRODUCT_PACKAGES.find((pkg) => matchesPackageByName(productNameRaw, pkg));

  // 2. Cocokkan harga satuan item atau subtotal sebelum biaya admin payment gateway
  if (!matched) {
    const baseAmounts = [...itemPrices, ...(subtotalAmount > 0 ? [subtotalAmount] : [])];
    matched = PRODUCT_PACKAGES.find((pkg) =>
      baseAmounts.some((amt) => Math.abs(pkg.price - amt) < 1000)
    );
  }

  // 3. Cocokkan grandTotal (toleransi selisih kecil < Rp1.000, atau biaya admin hingga Rp5.000)
  if (!matched && grandTotalAmount > 0) {
    matched =
      PRODUCT_PACKAGES.find((pkg) => Math.abs(pkg.price - grandTotalAmount) < 1000) ??
      [...PRODUCT_PACKAGES]
        .sort((a, b) => b.price - a.price)
        .find(
          (pkg) =>
            grandTotalAmount >= pkg.price && grandTotalAmount <= pkg.price + 5000
        );
  }

  if (!matched) return null;

  return {
    pkg: matched,
    quantity,
    amountPaid: amountPaid || matched.price * quantity,
    productNameRaw,
  };
}
