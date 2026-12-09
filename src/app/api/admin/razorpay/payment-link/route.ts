import { NextRequest, NextResponse } from "next/server";
import { createRazorpayPaymentLink } from "@/lib/razorpay";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      amount,
      customerName,
      customerPhone,
      customerEmail,
      description,
      referenceId,
    } = body || {};

    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount < 1) {
      return NextResponse.json(
        { error: "Valid payment amount (>= ₹1) is required" },
        { status: 400 }
      );
    }

    const result = await createRazorpayPaymentLink({
      amount: numAmount,
      customerName: customerName || "Customer",
      customerPhone: customerPhone || "",
      customerEmail: customerEmail || undefined,
      description: description || "VittalLifestyle Order Payment",
      referenceId: referenceId || `VL-${Date.now()}`,
    });

    if (!result.success || !result.link) {
      return NextResponse.json(
        { error: result.error || "Could not create Razorpay payment link" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      payment_link: result.link,
    });
  } catch (err: any) {
    console.error("Razorpay payment link route error:", err);
    return NextResponse.json(
      { error: err?.message || "Internal server error" },
      { status: 500 }
    );
  }
}
