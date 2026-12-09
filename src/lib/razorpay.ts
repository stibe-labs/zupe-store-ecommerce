import crypto from "crypto";

export const RAZORPAY_KEY_ID =
  process.env.RAZORPAY_KEY_ID ||
  process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ||
  "rzp_live_U6jG2kGmcutJwo";

export const RAZORPAY_KEY_SECRET =
  process.env.RAZORPAY_KEY_SECRET ||
  "kQRVsv2LWMY0C2ViqW2pZlmX";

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

  const authHeader = `Basic ${Buffer.from(
    `${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`
  ).toString("base64")}`;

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
      .createHmac("sha256", RAZORPAY_KEY_SECRET)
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
  const authHeader = `Basic ${Buffer.from(
    `${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`
  ).toString("base64")}`;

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

function getRazorpayAuthHeader(): string {
  return `Basic ${Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString("base64")}`;
}

export interface RazorpayPaymentDetail {
  id: string;
  amount: number; // in paise
  currency: string;
  status: string;
  order_id?: string;
  method?: string;
  email?: string;
  contact?: string;
  fee?: number; // in paise
  tax?: number; // in paise
  error_description?: string | null;
  notes?: Record<string, any>;
  created_at: number;
}

export interface RazorpaySettlementItem {
  id: string;
  amount: number; // in paise
  status: string;
  fees?: number;
  tax?: number;
  utr?: string;
  created_at: number;
}

export interface RazorpayReconItem {
  entity_id: string; // pay_...
  type: string;
  amount: number;
  fee: number;
  tax: number;
  settlement_id: string;
  settlement_utr?: string;
  settled_at?: number;
  created_at?: number;
}

export async function testRazorpayConnection(): Promise<{ success: boolean; message: string }> {
  try {
    const res = await fetch("https://api.razorpay.com/v1/payments?count=1", {
      headers: { Authorization: getRazorpayAuthHeader() },
    });
    const data = await res.json();
    if (!res.ok) {
      return {
        success: false,
        message: data?.error?.description || `Razorpay returned HTTP ${res.status}`,
      };
    }
    return {
      success: true,
      message: `Razorpay Live API connected (${RAZORPAY_KEY_ID.slice(0, 12)}...).`,
    };
  } catch (err: any) {
    return { success: false, message: err?.message || "Razorpay connection failed" };
  }
}

export async function fetchRazorpayPayment(paymentId: string): Promise<RazorpayPaymentDetail | null> {
  try {
    const res = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
      headers: { Authorization: getRazorpayAuthHeader() },
    });
    if (!res.ok) return null;
    return (await res.json()) as RazorpayPaymentDetail;
  } catch {
    return null;
  }
}

export async function fetchRazorpayPayments(count = 100): Promise<RazorpayPaymentDetail[]> {
  try {
    const res = await fetch(`https://api.razorpay.com/v1/payments?count=${Math.min(100, count)}`, {
      headers: { Authorization: getRazorpayAuthHeader() },
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.items) ? data.items : [];
  } catch {
    return [];
  }
}

export async function fetchRazorpaySettlements(count = 50): Promise<RazorpaySettlementItem[]> {
  try {
    const res = await fetch(`https://api.razorpay.com/v1/settlements?count=${Math.min(100, count)}`, {
      headers: { Authorization: getRazorpayAuthHeader() },
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.items) ? data.items : [];
  } catch {
    return [];
  }
}

export async function fetchRazorpayRecon(year: number, month: number): Promise<RazorpayReconItem[]> {
  try {
    const res = await fetch(
      `https://api.razorpay.com/v1/settlements/recon/combined?year=${year}&month=${month}`,
      { headers: { Authorization: getRazorpayAuthHeader() } }
    );
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.items) ? data.items : [];
  } catch {
    return [];
  }
}

export interface CreatePaymentLinkParams {
  amount: number; // in INR rupees
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  description?: string;
  referenceId?: string;
  notifySms?: boolean;
  notifyEmail?: boolean;
}

export interface RazorpayPaymentLinkResult {
  id: string;
  short_url: string;
  status: string;
  amount: number;
}

/**
 * Creates a hosted Razorpay Payment Link via POST /v1/payment_links.
 */
export async function createRazorpayPaymentLink(
  params: CreatePaymentLinkParams
): Promise<{ success: boolean; link?: RazorpayPaymentLinkResult; error?: string }> {
  try {
    const amountPaise = Math.round(Number(params.amount || 0) * 100);
    if (amountPaise < 100) {
      return { success: false, error: "Amount must be at least ₹1" };
    }
    const cleanPhone = String(params.customerPhone || "").replace(/\D/g, "").slice(-10);
    const contact = cleanPhone.length === 10 ? `+91${cleanPhone}` : undefined;

    const body: Record<string, any> = {
      amount: amountPaise,
      currency: "INR",
      accept_partial: false,
      description: params.description || "VittalLifestyle Order Payment",
      reference_id: params.referenceId || `VL-${Date.now()}`,
      customer: {
        name: params.customerName || "Customer",
        ...(contact ? { contact } : {}),
        ...(params.customerEmail ? { email: params.customerEmail } : {}),
      },
      notify: {
        sms: params.notifySms ?? Boolean(contact),
        email: params.notifyEmail ?? Boolean(params.customerEmail),
      },
      reminder_enable: true,
    };

    const res = await fetch("https://api.razorpay.com/v1/payment_links", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: getRazorpayAuthHeader(),
      },
      body: JSON.stringify(body),
    });

    const data = await res.json();
    if (!res.ok) {
      return {
        success: false,
        error: data?.error?.description || `Razorpay API returned HTTP ${res.status}`,
      };
    }

    return {
      success: true,
      link: {
        id: data.id,
        short_url: data.short_url,
        status: data.status,
        amount: Math.round((Number(data.amount) || amountPaise) / 100),
      },
    };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to create Razorpay payment link" };
  }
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
