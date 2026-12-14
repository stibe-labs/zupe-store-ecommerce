import { NextRequest, NextResponse } from "next/server";
import { createRazorpayOrder, RAZORPAY_KEY_ID } from "@/lib/razorpay";
import { computeAuthoritativeOrderTotal, savePendingCheckout } from "@/lib/checkoutPricing";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      amount,
      receipt,
      notes,
      items,
      promo_code,
      payment_method,
      customer_phone,
      customer_email,
      order_payload,
    } = body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        { success: false, error: "Order items are required for payment verification" },
        { status: 400 }
      );
    }

    // Verify stock availability
    const { validateOrderStock } = await import("@/lib/inventoryService");
    const stockValidation = await validateOrderStock(items);
    if (!stockValidation.valid) {
      return NextResponse.json(
        {
          success: false,
          error: stockValidation.error || "One or more items in your cart are currently out of stock.",
          outOfStockItems: stockValidation.outOfStockItems,
        },
        { status: 400 }
      );
    }

    // Recompute authoritative order total on the server (reject client amount tampering)
    const pricing = await computeAuthoritativeOrderTotal({
      items,
      paymentMethod: payment_method || order_payload?.payment_method || "Prepaid",
      promoCode: promo_code || order_payload?.promo_code || notes?.promo_code,
      customerPhone: customer_phone || order_payload?.customer_phone || notes?.customer_phone,
      customerEmail: customer_email || order_payload?.customer_email,
    });

    if (!pricing.valid || pricing.grandTotal <= 0) {
      return NextResponse.json(
        { success: false, error: pricing.error || "Unable to verify order pricing" },
        { status: 400 }
      );
    }

    if (typeof amount === "number" && Math.abs(amount - pricing.grandTotal) > 1) {
      return NextResponse.json(
        {
          success: false,
          error: `Order amount mismatch detected (expected ₹${pricing.grandTotal}, received ₹${amount}). Please refresh checkout.`,
          expectedAmount: pricing.grandTotal,
        },
        { status: 400 }
      );
    }

    const authoritativeAmount = pricing.grandTotal;

    const order = await createRazorpayOrder({
      amount: authoritativeAmount,
      receipt,
      notes: {
        ...(notes || {}),
        authoritative_amount: String(authoritativeAmount),
        promo_code: pricing.appliedPromo || "",
      },
    });

    // Save pending checkout snapshot for webhook recovery if browser closes/disconnects
    if (order_payload) {
      await savePendingCheckout({
        razorpay_order_id: order.id,
        amount: authoritativeAmount,
        order_payload: {
          ...order_payload,
          total_amount: authoritativeAmount,
          discount_amount: pricing.discountAmount,
          promo_code: pricing.appliedPromo,
          items: pricing.normalizedItems,
        },
        created_at: new Date().toISOString(),
      });
    }

    return NextResponse.json({
      success: true,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: RAZORPAY_KEY_ID,
      authoritativeAmount,
    });
  } catch (err: any) {
    console.error("Error creating Razorpay order:", err);
    return NextResponse.json(
      {
        success: false,
        error: err.message || "Failed to initialize payment with Razorpay",
      },
      { status: 500 }
    );
  }
}
