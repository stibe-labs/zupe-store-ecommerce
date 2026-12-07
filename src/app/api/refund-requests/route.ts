import { NextRequest, NextResponse } from "next/server";
import { createRefundRequest, getRefundRequests } from "@/lib/refundRequestStore";
import { getAuthenticatedUser } from "@/lib/userAuth";
import { getOrderById } from "@/lib/erpStore";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const orderIdsParam = searchParams.get("orderIds") || "";
    const orderIdParam = searchParams.get("orderId") || "";
    const phoneParam = searchParams.get("phone") || "";
    const emailParam = searchParams.get("email") || "";

    const auth = await getAuthenticatedUser(req);
    const orderIds = [
      ...orderIdsParam.split(",").map((s) => s.trim()).filter(Boolean),
      ...(orderIdParam ? [orderIdParam.trim()] : []),
    ];

    if (
      orderIds.length === 0 &&
      !phoneParam &&
      !emailParam &&
      !auth.isAdmin &&
      !auth.authenticated
    ) {
      return NextResponse.json(
        { success: false, error: "Order ID, phone, or email required" },
        { status: 400 }
      );
    }

    const requests = await getRefundRequests({
      orderIds: orderIds.length > 0 ? orderIds : undefined,
      phone: phoneParam || auth.user?.phone || undefined,
      email: emailParam || (!phoneParam && orderIds.length === 0 ? auth.user?.email : undefined),
    });

    return NextResponse.json({ success: true, requests });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to load refund requests" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const orderId = String(body.orderId || body.order_id || "").trim();
    const upiId = String(body.upiId || body.upi_id || "").trim();
    const cancellationReason = String(
      body.cancellationReason || body.cancellation_reason || ""
    ).trim();

    if (!orderId) {
      return NextResponse.json(
        { success: false, error: "Missing Order ID" },
        { status: 400 }
      );
    }

    if (!upiId) {
      return NextResponse.json(
        { success: false, error: "Please enter a valid UPI ID to receive your refund." },
        { status: 400 }
      );
    }

    if (!/^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(upiId)) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid UPI ID format. Example: yourname@okaxis or 9876543210@ybl",
        },
        { status: 400 }
      );
    }

    const ord = await getOrderById(orderId);
    if (ord) {
      const stList = [ord.status, ord.delivery_status, ord.whatsapp_confirm_status].map((s) =>
        String(s || "").trim().toLowerCase()
      );
      if (!stList.includes("cancelled")) {
        return NextResponse.json(
          { success: false, error: "Refund requests can only be submitted for cancelled orders." },
          { status: 400 }
        );
      }
      if ((ord.payment_status || "").toLowerCase() === "refunded") {
        return NextResponse.json(
          { success: false, error: "This order has already been refunded." },
          { status: 400 }
        );
      }
      const pm = (ord.payment_method || "").toLowerCase();
      const ps = (ord.payment_status || "").toLowerCase();
      const isPrepaidOrder =
        pm.includes("prepaid") ||
        pm.includes("online") ||
        ps === "paid" ||
        ps === "completed" ||
        ps === "settled";
      if (!isPrepaidOrder) {
        return NextResponse.json(
          { success: false, error: "Refund requests are only available for Prepaid orders." },
          { status: 400 }
        );
      }
    }

    const created = await createRefundRequest({
      order_id: orderId,
      upi_id: upiId,
      cancellation_reason: cancellationReason,
      customer_name: body.customerName || body.customer_name,
      customer_phone: body.customerPhone || body.customer_phone,
      customer_email: body.customerEmail || body.customer_email,
      paid_amount: body.paidAmount !== undefined ? Number(body.paidAmount) : undefined,
    });

    return NextResponse.json({
      success: true,
      request: created,
      message:
        "Your refund request has been submitted. After review, the refund will be transferred to your UPI ID within 1–2 business days.",
    });
  } catch (err: any) {
    console.error("Error submitting refund request:", err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to submit refund request" },
      { status: 500 }
    );
  }
}
