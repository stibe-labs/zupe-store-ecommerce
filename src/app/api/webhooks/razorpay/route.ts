import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { RAZORPAY_KEY_SECRET } from "@/lib/razorpay";
import { executeD1Query } from "@/lib/d1";
import { createOrder, OrderRecord } from "@/lib/orderStore";
import { getPendingCheckout } from "@/lib/checkoutPricing";
import { updateERPOrder } from "@/lib/erpStore";

export const dynamic = "force-dynamic";

function verifyWebhookSignature(rawBody: string, signature: string | null): boolean {
  if (!signature) return false;
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET || RAZORPAY_KEY_SECRET;
  if (!secret) return false;
  try {
    const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
    if (expected.length !== signature.length) return false;
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get("x-razorpay-signature");

    if (!verifyWebhookSignature(rawBody, signature)) {
      return NextResponse.json(
        { success: false, error: "Invalid or missing Razorpay webhook signature" },
        { status: 401 }
      );
    }

    const event = JSON.parse(rawBody);
    const eventType: string = event?.event || "";

    if (eventType !== "payment.captured" && eventType !== "order.paid") {
      return NextResponse.json({ success: true, ignored: true, event: eventType });
    }

    const paymentEntity = event?.payload?.payment?.entity;
    const orderEntity = event?.payload?.order?.entity;
    const rzpPaymentId: string = paymentEntity?.id || "";
    const rzpOrderId: string = paymentEntity?.order_id || orderEntity?.id || "";
    const amountPaidInr = Math.round(Number(paymentEntity?.amount || orderEntity?.amount_paid || 0) / 100);

    if (!rzpOrderId && !rzpPaymentId) {
      return NextResponse.json({ success: true, ignored: true });
    }

    // 1. Idempotency check: if order already exists in D1, ensure it is marked paid/Completed
    try {
      const existing = await executeD1Query<any>(
        `SELECT id, payment_status FROM orders WHERE razorpay_payment_id = ? OR razorpay_order_id = ? LIMIT 1`,
        [rzpPaymentId, rzpOrderId]
      );
      if (existing && existing.length > 0) {
        const row = existing[0];
        if (String(row.payment_status).toLowerCase() !== "completed" && String(row.payment_status).toLowerCase() !== "paid") {
          await updateERPOrder(row.id, {
            payment_status: "Completed",
            remittance_status: "Settled",
            razorpay_payment_id: rzpPaymentId || undefined,
            razorpay_order_id: rzpOrderId || undefined,
          });
        }
        return NextResponse.json({ success: true, settledExistingOrderId: row.id });
      }
    } catch (dbErr) {
      console.warn("Razorpay webhook idempotency lookup warning:", dbErr);
    }

    // 2. Recover lost window / offline drop-off from pending checkout snapshot
    const snapshot = await getPendingCheckout(rzpOrderId);
    if (!snapshot || !snapshot.order_payload) {
      return NextResponse.json({
        success: true,
        note: "Payment captured webhook verified, no pending storefront checkout found.",
      });
    }

    const p = snapshot.order_payload;
    const orderId = `ord_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const confirmToken = `tok_${Math.random().toString(36).substring(2, 10)}${Date.now().toString(36)}`;
    const cleanPhone = String(p.customer_phone || "").replace(/\D/g, "");
    const last10 = cleanPhone.slice(-10);
    const effectiveUserId =
      p.user_id || (last10.length === 10 ? `guest_91${last10}` : `guest_${Date.now()}`);

    const newOrder: OrderRecord = {
      id: orderId,
      user_id: effectiveUserId,
      customer_name: p.customer_name || "Customer",
      customer_email: p.customer_email || "",
      customer_phone: p.customer_phone || "",
      shipping_address: p.shipping_address || "",
      city: p.city || "",
      postal_code: p.postal_code || "",
      total_amount: Number(p.total_amount || amountPaidInr || snapshot.amount),
      discount_amount: Number(p.discount_amount || 0),
      promo_code: p.promo_code || undefined,
      payment_method: p.payment_method || "Prepaid (Razorpay)",
      payment_status: "paid",
      order_status: "shipped",
      whatsapp_confirm_status: "confirmed",
      whatsapp_confirm_token: confirmToken,
      whatsapp_token_used: true,
      items: Array.isArray(p.items) ? p.items : [],
      created_at: new Date().toISOString(),
    };
    (newOrder as any).razorpay_order_id = rzpOrderId;
    (newOrder as any).razorpay_payment_id = rzpPaymentId;

    await createOrder(newOrder);

    if (p.promo_code) {
      try {
        const { incrementCouponUsage } = await import("@/lib/couponStore");
        await incrementCouponUsage(p.promo_code);
      } catch {}
    }

    return NextResponse.json({ success: true, recoveredOrderId: orderId });
  } catch (err: any) {
    console.error("POST /api/webhooks/razorpay error:", err);
    return NextResponse.json(
      { success: false, error: err.message || "Webhook processing failed" },
      { status: 500 }
    );
  }
}
