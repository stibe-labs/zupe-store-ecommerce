import { NextRequest, NextResponse } from "next/server";
import { cancelWhatsAppOrder, getStorefrontOrderById, updateStorefrontOrder } from "@/lib/orderStore";
import { getOrderById, updateERPOrder } from "@/lib/erpStore";
import { sendOrderCancellationRefundWhatsApp } from "@/lib/whatsappOrderConfirmation";
import { sendOrderCancellationEmail } from "@/lib/orderEmailService";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { orderId, reason } = body;

    if (!orderId) {
      return NextResponse.json(
        { success: false, error: "Missing order ID" },
        { status: 400 }
      );
    }

    const ord = (await getOrderById(orderId)) || getStorefrontOrderById(orderId);
    const resolvedOrderId = (ord as any)?.id || orderId;
    const displayOrderId = (ord as any)?.shopify_order_id || resolvedOrderId;

    if (ord) {
      const statusFields = [
        (ord as any).order_status,
        (ord as any).delivery_status,
        (ord as any).status,
      ].map((s) => String(s || "").trim().toLowerCase());
      const waStatus = String((ord as any).whatsapp_confirm_status || "").trim().toLowerCase();

      if (statusFields.includes("cancelled") || waStatus === "cancelled") {
        return NextResponse.json(
          { success: false, code: "ALREADY_CANCELLED", error: "This order is already cancelled." },
          { status: 400 }
        );
      }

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

      if (statusFields.some((s) => DISPATCHED_STATUSES.has(s))) {
        return NextResponse.json(
          {
            success: false,
            code: "ALREADY_DISPATCHED",
            error: "This order has already been dispatched and can no longer be cancelled online.",
          },
          { status: 400 }
        );
      }
    }

    // Cancel order and update storefront/ERP/D1 status (restocks inventory once)
    await cancelWhatsAppOrder(resolvedOrderId, {
      isDirectCustomerCancel: true,
      reason: reason || "Customer requested cancellation from My Orders page",
    });

    const paymentMethod = ((ord as any)?.payment_method || "").toLowerCase();
    const isPrepaid =
      paymentMethod.includes("prepaid") ||
      paymentMethod.includes("online") ||
      (ord as any)?.payment_status === "paid" ||
      (ord as any)?.payment_status === "Completed";
    const hasPaidOnline = isPrepaid;

    let custName = (ord as any)?.customer_name || "Valued Customer";
    let custPhone = (ord as any)?.customer_phone || "";
    let custEmail = (ord as any)?.customer_email || (ord as any)?.guest_email || "";

    // If phone or email are missing from ord, look them up in D1
    if (!custPhone || !custEmail) {
      try {
        const { executeD1Query } = await import("@/lib/d1");
        const rows = await executeD1Query<any>(
          "SELECT customer_phone, guest_email, customer_name, total_amount FROM orders WHERE id = ? OR shopify_order_id = ? LIMIT 1",
          [resolvedOrderId, resolvedOrderId]
        );
        if (rows && rows.length > 0) {
          if (!custPhone && rows[0].customer_phone) custPhone = rows[0].customer_phone;
          if (!custEmail && rows[0].guest_email) custEmail = rows[0].guest_email;
          if (!custName && rows[0].customer_name) custName = rows[0].customer_name;
        }
      } catch (d1Err) {
        console.warn("D1 order detail lookup warning:", d1Err);
      }
    }

    // Complete manual refund workflow: keep payment_status as paid/completed until customer submits Refund Request & admin processes it
    updateStorefrontOrder(resolvedOrderId, {
      order_status: "cancelled",
      whatsapp_confirm_status: "cancelled",
    });

    try {
      await updateERPOrder(resolvedOrderId, {
        status: "Cancelled",
        delivery_status: "Cancelled" as any,
        whatsapp_confirm_status: "cancelled",
        whatsapp_token_used: true,
      });
    } catch (erpErr) {
      console.warn("ERP update error on cancel:", erpErr);
    }

    try {
      const { executeD1Query } = await import("@/lib/d1");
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
      console.warn("D1 update error on cancel:", d1Err);
    }

    if (custEmail) {
      try {
        await sendOrderCancellationEmail({
          orderId: displayOrderId,
          customerName: custName,
          customerEmail: custEmail,
          totalAmount: Number((ord as any)?.total_amount || 0),
          isPrepaid: false,
          reason: hasPaidOnline
            ? reason || "Cancelled by Customer. Submit a Refund Request with your UPI ID on My Orders."
            : reason,
        });
      } catch (emailErr) {
        console.warn("Failed to dispatch cancel email:", emailErr);
      }
    }

    if (custPhone) {
      try {
        await sendOrderCancellationRefundWhatsApp({
          customerName: custName,
          customerPhone: custPhone,
          orderId: displayOrderId,
          refundAmount: hasPaidOnline ? Number((ord as any)?.total_amount || 0) : 0,
          isPrepaid: false,
          reason: reason || "Cancelled by Customer",
        }).catch((e) => console.warn("WhatsApp cancel alert error:", e));
      } catch (waErr) {
        console.warn("Failed to dispatch WhatsApp cancel alert:", waErr);
      }
    }

    const cleanOrderId = displayOrderId.startsWith("#") ? displayOrderId : `#${displayOrderId}`;
    const message = hasPaidOnline
      ? `Order ${cleanOrderId} was successfully cancelled. You can now submit a Refund Request with your UPI ID on My Orders to receive your refund within 1–2 business days after review.`
      : `Order ${cleanOrderId} was successfully cancelled. Your doorstep Cash on Delivery payment is cancelled.`;

    return NextResponse.json({
      success: true,
      message,
      orderId: resolvedOrderId,
      displayOrderId: cleanOrderId,
      canRequestRefund: hasPaidOnline,
      refund: null,
    });
  } catch (err: any) {
    console.error("Direct order cancel error:", err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to cancel order" },
      { status: 500 }
    );
  }
}
