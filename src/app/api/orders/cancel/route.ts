import { NextRequest, NextResponse } from "next/server";
import { cancelWhatsAppOrder, getStorefrontOrderById, updateStorefrontOrder } from "@/lib/orderStore";
import { getOrderById, updateERPOrder } from "@/lib/erpStore";
import { executeD1Query } from "@/lib/d1";
import { sendOrderCancellationEmail } from "@/lib/orderEmailService";
import { sendOrderCancellationRefundWhatsApp } from "@/lib/whatsappOrderConfirmation";

export const dynamic = "force-dynamic";

const DISPATCHED_STATUSES = new Set([
  "shipped",
  "dispatched",
  "in transit",
  "out for delivery",
  "picked up",
  "delivered",
  "rto initiated",
  "rto in transit",
  "rto delivered",
  "returned",
  "ndr",
]);

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const orderId = String(body?.orderId || "").trim();
    const reason = String(body?.reason || "").trim();

    if (!orderId) {
      return NextResponse.json(
        { success: false, error: "Missing order ID" },
        { status: 400 }
      );
    }

    let ord: any = getStorefrontOrderById(orderId) || (await getOrderById(orderId));

    // Fallback lookup directly in D1 if not cached in memory
    if (!ord) {
      try {
        const rows = await executeD1Query<any>(
          "SELECT * FROM orders WHERE id = ? OR shopify_order_id = ? LIMIT 1",
          [orderId, orderId]
        );
        if (rows && rows.length > 0) {
          ord = rows[0];
        }
      } catch (d1Err) {
        console.warn("D1 order lookup warning during cancel:", d1Err);
      }
    }

    if (!ord) {
      return NextResponse.json(
        { success: false, error: "Order not found." },
        { status: 404 }
      );
    }

    // Pre-dispatch Guard across order_status, delivery_status, status, and whatsapp_confirm_status
    const statusValues = [
      ord.order_status,
      ord.delivery_status,
      ord.status,
      ord.whatsapp_confirm_status,
    ]
      .filter(Boolean)
      .map((s: any) => String(s).trim().toLowerCase());

    if (statusValues.some((s) => s === "cancelled")) {
      return NextResponse.json(
        {
          success: false,
          code: "ALREADY_CANCELLED",
          error: "This order is already cancelled.",
        },
        { status: 400 }
      );
    }

    if (statusValues.some((s) => DISPATCHED_STATUSES.has(s))) {
      return NextResponse.json(
        {
          success: false,
          code: "ALREADY_DISPATCHED",
          error: "This order has already been dispatched and cannot be cancelled online.",
        },
        { status: 400 }
      );
    }

    const resolvedOrderId = String(ord.id || orderId);

    // 1. Cancel order and restock inventory once (does NOT modify payment_status)
    await cancelWhatsAppOrder(resolvedOrderId, {
      isDirectCustomerCancel: true,
      reason: reason || "Customer requested cancellation from My Orders page",
    });

    // 2. Sync status across storefront memory, ERP store, and D1 (preserve payment_status!)
    updateStorefrontOrder(resolvedOrderId, {
      order_status: "cancelled",
      whatsapp_confirm_status: "cancelled",
      whatsapp_token_used: true,
    });

    try {
      await updateERPOrder(resolvedOrderId, {
        status: "Cancelled",
        delivery_status: "Cancelled" as any,
        whatsapp_confirm_status: "cancelled",
        whatsapp_token_used: true,
        net_profit: 0,
      });
    } catch (erpErr) {
      console.warn("ERP cancel update warning:", erpErr);
    }

    try {
      await executeD1Query(
        `UPDATE orders
         SET status = 'Cancelled',
             delivery_status = 'Cancelled',
             whatsapp_confirm_status = 'cancelled',
             whatsapp_token_used = 1,
             net_profit = 0
         WHERE id = ? OR shopify_order_id = ?`,
        [resolvedOrderId, resolvedOrderId]
      );
    } catch (d1Err) {
      console.warn("D1 cancel update warning:", d1Err);
    }

    // 3. Determine if order has online/prepaid payment (keep payment_status as paid/Completed)
    const paymentMethod = String(ord.payment_method || "").toLowerCase();
    const paymentStatus = String(ord.payment_status || "").toLowerCase();
    const advancePaid = Number(ord.advance_paid ?? ord.advance_amount ?? 0);
    const totalAmount = Number(ord.total_amount || 0);

    const isPrepaid =
      paymentMethod.includes("prepaid") ||
      paymentMethod.includes("online") ||
      paymentMethod.includes("razorpay") ||
      paymentMethod.includes("upi") ||
      paymentStatus === "paid" ||
      paymentStatus === "completed" ||
      advancePaid > 0;

    const refundableAmount =
      paymentMethod.includes("cod") || paymentMethod.includes("cash on delivery")
        ? advancePaid > 0
          ? advancePaid
          : 0
        : totalAmount;

    const custName = String(ord.customer_name || "Valued Customer");
    const custPhone = String(ord.customer_phone || "");
    const custEmail = String(ord.customer_email || ord.guest_email || "");

    // 4. Send cancellation email (reminding paid customers to submit a Refund Request with UPI ID on /orders)
    if (custEmail) {
      try {
        await sendOrderCancellationEmail({
          orderId: resolvedOrderId,
          customerName: custName,
          customerEmail: custEmail,
          totalAmount: refundableAmount || totalAmount,
          isPrepaid,
          reason,
        });
      } catch (emailErr) {
        console.warn("Failed to dispatch cancellation email:", emailErr);
      }
    }

    // 5. Dispatch WhatsApp cancellation template (vittaldigital_order_canceled) for both COD and Prepaid
    if (custPhone) {
      try {
        await sendOrderCancellationRefundWhatsApp({
          customerName: custName,
          customerPhone: custPhone,
          orderId: resolvedOrderId,
          refundAmount: isPrepaid ? refundableAmount || totalAmount : undefined,
          isPrepaid,
        }).catch((e) => console.warn("WhatsApp cancel alert error:", e));
      } catch (waErr) {
        console.warn("Failed to dispatch WhatsApp cancel alert:", waErr);
      }
    }

    const cleanOrderId = resolvedOrderId.startsWith("#")
      ? resolvedOrderId
      : `#${resolvedOrderId}`;

    const message = isPrepaid
      ? `Order ${cleanOrderId} has been cancelled. Since you paid online, please click "Refund Request" on this order to submit your UPI ID for a manual refund.`
      : `Order ${cleanOrderId} was successfully cancelled. Your doorstep Cash on Delivery payment is cancelled.`;

    return NextResponse.json({
      success: true,
      message,
      orderId: resolvedOrderId,
      isPrepaid,
      eligibleForRefund: isPrepaid && (refundableAmount || totalAmount) > 0,
    });
  } catch (err: any) {
    console.error("Direct order cancel error:", err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to cancel order" },
      { status: 500 }
    );
  }
}
