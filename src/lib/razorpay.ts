import crypto from "crypto";

const DEFAULT_KEY_ID = "rzp_live_TwkiRuEHcMKKgt";
const DEFAULT_KEY_SECRET = "zL2HTPUaR1f6snpabjlu4XXZ";

export function getRazorpayCredentials(): { keyId: string; keySecret: string } {
  let keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID;
  let keySecret = process.env.RAZORPAY_KEY_SECRET;

  try {
    const { getCloudflareContext } = require("@opennextjs/cloudflare");
    const ctx = getCloudflareContext();
    if (ctx?.env) {
      keyId = ctx.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || ctx.env.RAZORPAY_KEY_ID || keyId;
      keySecret = ctx.env.RAZORPAY_KEY_SECRET || keySecret;
    }
  } catch {}

  return {
    keyId: keyId || DEFAULT_KEY_ID,
    keySecret: keySecret || DEFAULT_KEY_SECRET,
  };
}

export const RAZORPAY_KEY_ID =
  process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ||
  process.env.RAZORPAY_KEY_ID ||
  DEFAULT_KEY_ID;

export const RAZORPAY_KEY_SECRET = DEFAULT_KEY_SECRET;

export interface CreateOrderParams {
  amount: number; // in INR rupees
  currency?: string;
  receipt?: string;
  notes?: Record<string, string>;
}

export interface RazorpayOrderResponse {
  id: string;
  entity: string;
  amount: number;
  amount_paid: number;
  amount_due: number;
  currency: string;
  receipt: string;
  status: string;
  attempts: number;
  created_at: number;
}

/**
 * Creates a Razorpay Order using the official Razorpay REST API.
 * Uses native fetch with HTTP Basic Auth for 100% compatibility across
 * Node.js, Next.js, and Cloudflare Workers (OpenNext).
 */
export async function createRazorpayOrder({
  amount,
  currency = "INR",
  receipt,
  notes = {},
}: CreateOrderParams): Promise<RazorpayOrderResponse> {
  const amountInPaise = Math.round(amount * 100);

  const { keyId, keySecret } = getRazorpayCredentials();
  const rawAuth = `${keyId}:${keySecret}`;
  const encodedAuth = typeof Buffer !== "undefined"
    ? Buffer.from(rawAuth).toString("base64")
    : btoa(rawAuth);
  const authHeader = `Basic ${encodedAuth}`;

  const response = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: authHeader,
    },
    body: JSON.stringify({
      amount: amountInPaise,
      currency,
      receipt: receipt || `rcpt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      notes,
    }),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data?.error?.description || `Razorpay order creation failed with status ${response.status}`
    );
  }

  return data as RazorpayOrderResponse;
}

/**
 * Verifies Razorpay payment signature using HMAC SHA-256.
 */
export function verifyRazorpaySignature({
  orderId,
  paymentId,
  signature,
}: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  if (!orderId || !paymentId || !signature) {
    return false;
  }

  try {
    const generatedSignature = crypto
      .createHmac("sha256", getRazorpayCredentials().keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    return generatedSignature === signature;
  } catch (err) {
    console.error("Signature verification error:", err);
    return false;
  }
}

export interface RazorpayRefundResponse {
  id: string;
  entity: string;
  amount: number;
  currency: string;
  payment_id: string;
  notes?: Record<string, string>;
  receipt?: string;
  status: string;
  speed_processed?: string;
  speed_requested?: string;
  created_at: number;
}

/**
 * Initiates an automated refund on Razorpay for a payment ID.
 * Returns the refund details including the unique refund ID (e.g. rfnd_xxx).
 */
export async function refundRazorpayPayment({
  paymentId,
  amount,
  notes = {},
}: {
  paymentId: string;
  amount?: number; // In Rupees; if not provided, full payment amount is refunded
  notes?: Record<string, string>;
}): Promise<RazorpayRefundResponse> {
  const { keyId, keySecret } = getRazorpayCredentials();
  const rawAuth = `${keyId}:${keySecret}`;
  const encodedAuth = typeof Buffer !== "undefined"
    ? Buffer.from(rawAuth).toString("base64")
    : btoa(rawAuth);
  const authHeader = `Basic ${encodedAuth}`;

  const bodyPayload: any = { notes };
  if (amount !== undefined && amount > 0) {
    bodyPayload.amount = Math.round(amount * 100); // Razorpay requires paise
  }

  const response = await fetch(`https://api.razorpay.com/v1/payments/${paymentId}/refund`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: authHeader,
    },
    body: JSON.stringify(bodyPayload),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data?.error?.description || `Razorpay refund failed with status ${response.status}`
    );
  }

  return data as RazorpayRefundResponse;
}

/**
 * Dynamically loads the Razorpay checkout.js script on client side.
 */
export function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") {
      resolve(false);
      return;
    }
    if ((window as any).Razorpay) {
      resolve(true);
      return;
    }
    const existing = document.getElementById("razorpay-checkout-script");
    if (existing) {
      existing.addEventListener("load", () => resolve(true));
      existing.addEventListener("error", () => resolve(false));
      return;
    }
    const script = document.createElement("script");
    script.id = "razorpay-checkout-script";
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export interface RazorpayPaymentInfo {
  id: string;
  status: string;
  amount: number; // in Rupees
  fee?: number; // total fee in Rupees (including GST)
  tax?: number; // GST component in Rupees
  currency: string;
  method: string; // 'upi' | 'card' | 'netbanking' | 'wallet'
  vpa?: string;
  bank?: string;
  wallet?: string;
  card?: {
    last4?: string;
    network?: string;
    type?: string;
    issuer?: string;
  };
  email?: string;
  contact?: string;
  created_at?: number;
  error_code?: string;
  error_description?: string;
  paymentSummary: string;
  raw?: any;
}

function getRazorpayAuthHeader(): string {
  const { keyId, keySecret } = getRazorpayCredentials();
  const rawAuth = `${keyId}:${keySecret}`;
  const encodedAuth =
    typeof Buffer !== "undefined" ? Buffer.from(rawAuth).toString("base64") : btoa(rawAuth);
  return `Basic ${encodedAuth}`;
}

/**
 * Fetches verified payment information directly from Razorpay for an executed payment ID.
 */
export async function getRazorpayPaymentDetails(paymentId: string): Promise<RazorpayPaymentInfo | null> {
  const cleanId = (paymentId || "").trim();
  if (!cleanId) return null;

  try {
    const authHeader = getRazorpayAuthHeader();

    const res = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(cleanId)}`, {
      headers: { Authorization: authHeader },
    });

    if (!res.ok) {
      console.warn(`Razorpay payment fetch failed with status ${res.status} for ${cleanId}`);
      return null;
    }

    const data = (await res.json()) as any;
    const method = (data.method || "").toLowerCase();
    let summary = data.method || "Online Payment";

    if (method === "upi") {
      summary = `UPI (VPA: ${data.vpa || "UPI App"})`;
    } else if (method === "card") {
      const cardType = data.card?.type ? `${data.card.type.toUpperCase()} Card` : "Card";
      const last4 = data.card?.last4 ? ` ending in ${data.card.last4}` : "";
      const network = data.card?.network ? ` (${data.card.network})` : "";
      summary = `${cardType}${last4}${network}`;
    } else if (method === "netbanking") {
      summary = `Netbanking (${data.bank || "Bank Transfer"})`;
    } else if (method === "wallet") {
      summary = `Wallet (${data.wallet || "E-Wallet"})`;
    }

    return {
      id: data.id,
      status: data.status,
      amount: (Number(data.amount) || 0) / 100,
      fee: data.fee !== undefined && data.fee !== null ? Number(data.fee) / 100 : undefined,
      tax: data.tax !== undefined && data.tax !== null ? Number(data.tax) / 100 : undefined,
      currency: data.currency || "INR",
      method: data.method,
      vpa: data.vpa || undefined,
      bank: data.bank || undefined,
      wallet: data.wallet || undefined,
      card: data.card
        ? {
            last4: data.card.last4,
            network: data.card.network,
            type: data.card.type,
            issuer: data.card.issuer,
          }
        : undefined,
      email: data.email || undefined,
      contact: data.contact || undefined,
      created_at: data.created_at,
      error_code: data.error_code || undefined,
      error_description: data.error_description || undefined,
      paymentSummary: summary,
      raw: data,
    };
  } catch (err) {
    console.warn(`Error fetching Razorpay payment details for ${cleanId}:`, err);
    return null;
  }
}

/**
 * Looks up the primary payment on a Razorpay Order ID.
 */
export async function getRazorpayPaymentByOrderId(razorpayOrderId: string): Promise<RazorpayPaymentInfo | null> {
  const cleanId = (razorpayOrderId || "").trim();
  if (!cleanId) return null;

  try {
    const authHeader = getRazorpayAuthHeader();

    const res = await fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(cleanId)}/payments`, {
      headers: { Authorization: authHeader },
    });

    if (!res.ok) return null;
    const data = (await res.json()) as any;
    const items = data.items || [];
    const captured = items.find((p: any) => p.status === "captured") || items[0];

    if (captured?.id) {
      return getRazorpayPaymentDetails(captured.id);
    }
  } catch (err) {
    console.warn(`Error fetching payments for Razorpay order ${cleanId}:`, err);
  }

  return null;
}

export interface RazorpaySettlementRecord {
  id: string;
  amount: number; // Net INR settled to bank
  fees: number;
  tax: number;
  utr: string;
  status: string;
  created_at: number; // unix seconds
  settled_date: string; // YYYY-MM-DD (IST)
}

export interface RazorpayReconItem {
  entity_id: string; // pay_...
  type: string; // 'payment' | 'refund' | etc.
  amount: number; // Gross INR
  fee: number; // Total fee INR
  tax: number; // GST INR
  net_settled: number; // amount - fee
  method?: string;
  order_id?: string;
  settled: boolean;
  settled_at?: number;
  settled_date?: string;
  settlement_id?: string;
  settlement_utr?: string;
}

export interface RazorpayRawPaymentItem {
  id: string;
  order_id?: string;
  status: string;
  amount: number;
  fee: number;
  tax: number;
  method?: string;
  contact?: string;
  email?: string;
  description?: string;
  notes?: Record<string, string>;
  error_code?: string;
  error_description?: string;
  created_at: number;
}

function toISTDateStr(unixSeconds?: number): string {
  if (!unixSeconds) return "";
  const istMs = unixSeconds * 1000 + 5.5 * 60 * 60 * 1000;
  return new Date(istMs).toISOString().slice(0, 10);
}

/**
 * Fetches Razorpay bank settlements (settled amount, date, UTR).
 */
export async function fetchRazorpaySettlements(count = 50): Promise<RazorpaySettlementRecord[]> {
  try {
    const res = await fetch(`https://api.razorpay.com/v1/settlements?count=${count}`, {
      headers: { Authorization: getRazorpayAuthHeader() },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as any;
    return (data.items || []).map((s: any) => ({
      id: s.id,
      amount: (Number(s.amount) || 0) / 100,
      fees: (Number(s.fees) || 0) / 100,
      tax: (Number(s.tax) || 0) / 100,
      utr: s.utr || "",
      status: s.status || "",
      created_at: Number(s.created_at) || 0,
      settled_date: toISTDateStr(Number(s.created_at)),
    }));
  } catch (err) {
    console.warn("Error fetching Razorpay settlements:", err);
    return [];
  }
}

/**
 * Fetches per-payment Razorpay reconciliation (fee, tax, settlement_id, UTR, settled_at)
 * for a given year and month (or recent months).
 */
export async function fetchRazorpaySettlementRecon(
  year: number,
  month: number
): Promise<RazorpayReconItem[]> {
  try {
    const res = await fetch(
      `https://api.razorpay.com/v1/settlements/recon/combined?year=${year}&month=${month}&count=100`,
      { headers: { Authorization: getRazorpayAuthHeader() } }
    );
    if (!res.ok) return [];
    const data = (await res.json()) as any;
    return (data.items || []).map((x: any) => {
      const amount = (Number(x.amount) || 0) / 100;
      const fee = (Number(x.fee) || 0) / 100;
      const tax = (Number(x.tax) || 0) / 100;
      return {
        entity_id: x.entity_id || x.payment_id || "",
        type: x.type || "payment",
        amount,
        fee,
        tax,
        net_settled: Number((amount - fee).toFixed(2)),
        method: x.method || undefined,
        order_id: x.order_id || undefined,
        settled: Boolean(x.settled),
        settled_at: x.settled_at ? Number(x.settled_at) : undefined,
        settled_date: x.settled_at ? toISTDateStr(Number(x.settled_at)) : undefined,
        settlement_id: x.settlement_id || undefined,
        settlement_utr: x.settlement_utr || undefined,
      };
    });
  } catch (err) {
    console.warn("Error fetching Razorpay recon:", err);
    return [];
  }
}

/**
 * Fetches recent Razorpay payments (captured + failed) including fees and error details.
 */
export async function fetchRazorpayPayments(count = 100): Promise<RazorpayRawPaymentItem[]> {
  try {
    const res = await fetch(`https://api.razorpay.com/v1/payments?count=${count}`, {
      headers: { Authorization: getRazorpayAuthHeader() },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as any;
    return (data.items || []).map((p: any) => ({
      id: p.id,
      order_id: p.order_id || undefined,
      status: p.status || "",
      amount: (Number(p.amount) || 0) / 100,
      fee: (Number(p.fee) || 0) / 100,
      tax: (Number(p.tax) || 0) / 100,
      method: p.method || undefined,
      contact: p.contact || undefined,
      email: p.email || undefined,
      description: p.description || undefined,
      notes: p.notes || undefined,
      error_code: p.error_code || undefined,
      error_description: p.error_description || undefined,
      created_at: Number(p.created_at) || 0,
    }));
  } catch (err) {
    console.warn("Error fetching Razorpay payments:", err);
    return [];
  }
}

/**
 * Creates a Razorpay Payment Link (e.g. for WhatsApp/manual order advance collection).
 */
export async function createRazorpayPaymentLink(params: {
  amount: number; // INR
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  description: string;
  referenceId?: string;
}): Promise<{ id: string; short_url: string; status: string }> {
  const res = await fetch("https://api.razorpay.com/v1/payment_links", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: getRazorpayAuthHeader(),
    },
    body: JSON.stringify({
      amount: Math.round(Number(params.amount) * 100),
      currency: "INR",
      description: params.description,
      reference_id: params.referenceId || `adv_${Date.now()}`,
      customer: {
        name: params.customerName || "Customer",
        contact: params.customerPhone,
        ...(params.customerEmail ? { email: params.customerEmail } : {}),
      },
      notify: { sms: true, email: Boolean(params.customerEmail) },
      reminder_enable: true,
    }),
  });
  const data = (await res.json()) as any;
  if (!res.ok) {
    throw new Error(data?.error?.description || `Razorpay payment link failed (${res.status})`);
  }
  return {
    id: data.id,
    short_url: data.short_url,
    status: data.status || "created",
  };
}

