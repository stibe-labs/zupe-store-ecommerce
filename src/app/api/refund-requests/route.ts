import { NextRequest, NextResponse } from "next/server";
import { executeD1Query } from "@/lib/d1";
import { getOrderById } from "@/lib/erpStore";
import { getStorefrontOrderById } from "@/lib/orderStore";
import { getAuthenticatedUser } from "@/lib/userAuth";
import {
  createRefundRequest,
  listRefundRequests,
  RefundRequestItem,
} from "@/lib/refundRequestStore";

export const dynamic = "force-dynamic";

const UPI_REGEX = /^[\w.\-]{2,}@[a-zA-Z]{2,}$/;

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth.isAdmin && (!auth.authenticated || !auth.user)) {
      return NextResponse.json(
        { success: false, error: "Authentication required" },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    const orderIdsParam = searchParams.get("orderIds") || "";
    const orderId = searchParams.get("orderId") || undefined;
    const phone = searchParams.get("phone") || undefined;
    const email = searchParams.get("email") || undefined;

    const orderIds = orderIdsParam
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    if (!auth.isAdmin && auth.user) {
      const uEmail = (auth.user.email || "").toLowerCase().trim();
      const uPhone = (auth.user.phone || "").replace(/\D/g, "").slice(-10);
      if (email && uEmail && email.toLowerCase().trim() !== uEmail) {
        return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
      }
      if (phone && uPhone && phone.replace(/\D/g, "").slice(-10) !== uPhone) {
        return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
      }

      const { requests } = await listRefundRequests({
        orderIds: orderIds.length > 0 ? orderIds : undefined,
        orderId,
        phone: uPhone || undefined,
        email: uEmail || undefined,
      });
      // Further filter by authenticated owner's email or last-10 phone so arbitrary orderIds cannot leak other users' requests
      const owned = requests.filter((r) => {
        const rEmail = (r.customer_email || "").toLowerCase().trim();
        const rPhone = (r.customer_phone || "").replace(/\D/g, "").slice(-10);
        return (uEmail && rEmail === uEmail) || (uPhone && rPhone === uPhone);
      });
      return NextResponse.json({ success: true, requests: owned });
    }

    if (orderIds.length === 0 && !orderId && !phone && !email) {
      return NextResponse.json({ success: true, requests: [] });
    }

    const { requests } = await listRefundRequests({
      orderIds: orderIds.length > 0 ? orderIds : undefined,
      orderId,
      phone,
      email,
    });

    return NextResponse.json({ success: true, requests });
  } catch (err: any) {
    console.error("GET /api/refund-requests error:", err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to load refund requests" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const orderId = String(body?.orderId || "").trim();
    const upiId = String(body?.upiId || "").trim();
    const reason = String(body?.reason || "").trim();

    if (!orderId) {
      return NextResponse.json(
        { success: false, error: "Order ID is required." },
        { status: 400 }
      );
    }

    if (!upiId) {
      return NextResponse.json(
        { success: false, error: "Please enter your UPI ID." },
        { status: 400 }
      );
    }

    if (!UPI_REGEX.test(upiId)) {
      return NextResponse.json(
        {
          success: false,
          error: "Please enter a valid UPI ID (e.g. name@okaxis or 9876543210@ybl).",
        },
        { status: 400 }
      );
    }

    // Resolve order from storefront memory, ERP store, or D1
    let ord: any = getStorefrontOrderById(orderId) || (await getOrderById(orderId));
    if (!ord) {
      const rows = await executeD1Query<any>(
        "SELECT * FROM orders WHERE id = ? OR shopify_order_id = ? LIMIT 1",
        [orderId, orderId]
      );
      if (rows && rows.length > 0) {
        ord = rows[0];
      }
    }

    if (!ord) {
      return NextResponse.json(
        { success: false, error: "Order not found." },
        { status: 404 }
      );
    }

    const auth = await getAuthenticatedUser(req);
    if (!auth.isAdmin) {
      if (!auth.authenticated || !auth.user) {
        return NextResponse.json({ success: false, error: "Authentication required" }, { status: 401 });
      }
      const uEmail = (auth.user.email || "").toLowerCase().trim();
      const uPhone = (auth.user.phone || "").replace(/\D/g, "").slice(-10);
      const oEmail = String(ord.guest_email || ord.customer_email || "").toLowerCase().trim();
      const oPhone = String(ord.customer_phone || "").replace(/\D/g, "").slice(-10);
      const isOwner =
        (ord.user_id && ord.user_id === auth.user.id) ||
        (uEmail && oEmail === uEmail) ||
        (uPhone && oPhone === uPhone);
      if (!isOwner) {
        return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
      }
    }

    const statusCandidates = [
      ord.status,
      ord.delivery_status,
      ord.order_status,
      ord.whatsapp_confirm_status,
    ]
      .filter(Boolean)
      .map((s: any) => String(s).trim().toLowerCase());

    const isCancelled = statusCandidates.includes("cancelled");
    if (!isCancelled) {
      return NextResponse.json(
        {
          success: false,
          error: "Refund requests can only be submitted for cancelled orders.",
        },
        { status: 400 }
      );
    }

    const paymentStatusLower = String(ord.payment_status || "").trim().toLowerCase();
    if (paymentStatusLower === "refunded") {
      return NextResponse.json(
        {
          success: false,
          error: "This order has already been refunded.",
        },
        { status: 400 }
      );
    }

    const paymentMethodLower = String(ord.payment_method || "").trim().toLowerCase();
    const advancePaid = Number(ord.advance_paid ?? ord.advance_amount ?? 0);
    const totalAmount = Number(ord.total_amount || 0);

    const isCodMethod =
      paymentMethodLower.includes("cash on delivery") ||
      paymentMethodLower === "cod";

    const isPrepaidOrPaid =
      paymentMethodLower.includes("prepaid") ||
      paymentMethodLower.includes("online") ||
      paymentMethodLower.includes("razorpay") ||
      paymentMethodLower.includes("upi") ||
      paymentStatusLower === "paid" ||
      paymentStatusLower === "completed" ||
      advancePaid > 0;

    if (
      !isPrepaidOrPaid ||
      (isCodMethod &&
        advancePaid <= 0 &&
        paymentStatusLower !== "paid" &&
        paymentStatusLower !== "completed")
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Cash on Delivery orders with no online payment are not eligible for a refund request.",
        },
        { status: 400 }
      );
    }

    const paidAmount =
      isCodMethod && advancePaid > 0
        ? advancePaid
        : totalAmount > 0
        ? totalAmount
        : advancePaid;

    if (paidAmount <= 0) {
      return NextResponse.json(
        {
          success: false,
          error: "No refundable paid amount found for this order.",
        },
        { status: 400 }
      );
    }

    let rawItems: any[] = [];
    if (Array.isArray(ord.items)) {
      rawItems = ord.items;
    } else if (typeof ord.items === "string" && ord.items.trim()) {
      try {
        const parsed = JSON.parse(ord.items);
        if (Array.isArray(parsed)) rawItems = parsed;
      } catch {}
    }

    const items: RefundRequestItem[] = rawItems.map((it: any) => ({
      product_id: it.product_id || it.id || undefined,
      name: String(it.name || it.product_name || "Product"),
      quantity: Number(it.quantity || 1),
      price: Number(it.price ?? it.unit_price ?? 0),
      image: it.image || it.poster_image || undefined,
    }));

    const resolvedOrderId = String(ord.id || orderId);
    const displayOrderId = String(ord.shopify_order_id || ord.display_order_id || resolvedOrderId);

    const created = await createRefundRequest({
      order_id: resolvedOrderId,
      display_order_id: displayOrderId,
      customer_name: ord.customer_name || null,
      customer_phone: ord.customer_phone || null,
      customer_email: ord.customer_email || ord.guest_email || null,
      shipping_address: ord.shipping_address || null,
      payment_method: ord.payment_method || null,
      payment_status: ord.payment_status || null,
      total_amount: totalAmount,
      paid_amount: paidAmount,
      razorpay_payment_id: ord.razorpay_payment_id || null,
      razorpay_order_id: ord.razorpay_order_id || null,
      items,
      upi_id: upiId,
      cancellation_reason: reason || null,
    });

    if (!created.success) {
      return NextResponse.json(
        {
          success: false,
          error: created.error || "A refund request already exists for this order.",
          request: created.request,
        },
        { status: created.duplicate ? 409 : 400 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        request: created.request,
      },
      { status: 201 }
    );
  } catch (err: any) {
    console.error("POST /api/refund-requests error:", err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to submit refund request" },
      { status: 500 }
    );
  }
}
