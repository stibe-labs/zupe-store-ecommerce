import { NextRequest, NextResponse } from "next/server";
import { RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET } from "@/lib/razorpay";
import { updateERPOrder } from "@/lib/erpStore";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { order_id, amount, customer_name, customer_phone, description } = body;

    const amt = Number(amount || 0);
    if (!amt || amt <= 0) {
      return NextResponse.json({ success: false, error: "Valid advance amount is required" }, { status: 400 });
    }

    const keyId = process.env.RAZORPAY_KEY_ID || RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET || RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret) {
      return NextResponse.json({ success: false, error: "Razorpay credentials not configured" }, { status: 500 });
    }

    const rawAuth = `${keyId}:${keySecret}`;
    const authHeader = `Basic ${typeof btoa === "function" ? btoa(rawAuth) : Buffer.from(rawAuth).toString("base64")}`;

    const cleanPhone = (customer_phone || "").replace(/\D/g, "").slice(-10);
    const payload = {
      amount: Math.round(amt * 100),
      currency: "INR",
      accept_partial: false,
      description: description || `Advance payment for Vittal Digital Order ${order_id || ""}`.trim(),
      customer: {
        name: customer_name || "Customer",
        contact: cleanPhone ? `+91${cleanPhone}` : undefined,
      },
      notify: {
        sms: Boolean(cleanPhone),
        email: false,
      },
      reminder_enable: true,
      notes: {
        erp_order_id: order_id || "",
        type: "order_advance",
      },
    };

    const res = await fetch("https://api.razorpay.com/v1/payment_links", {
      method: "POST",
      headers: {
        Authorization: authHeader,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const data = (await res.json()) as any;
    if (!res.ok) {
      return NextResponse.json(
        { success: false, error: data?.error?.description || "Failed to create Razorpay payment link" },
        { status: 400 }
      );
    }

    if (order_id) {
      await updateERPOrder(order_id, {
        advance_method: "Razorpay link",
        advance_utr: data.id,
      });
    }

    return NextResponse.json({
      success: true,
      payment_link_id: data.id,
      short_url: data.short_url,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || "Payment link error" }, { status: 500 });
  }
}
