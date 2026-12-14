import { NextRequest, NextResponse } from "next/server";
import { siteConfig } from "@/config/siteConfig";
import { createOrder, getOrders, getOrdersAsync, updateOrderStatus, OrderRecord, OrderItem } from "@/lib/orderStore";
import { getERPOrders } from "@/lib/erpStore";
import { getAuthenticatedUser } from "@/lib/userAuth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const requestedEmail = searchParams.get("email")?.toLowerCase().trim();
    const requestedPhone = searchParams.get("phone")?.replace(/\D/g, "");

    // Authenticate caller (Admin or Customer)
    const auth = await getAuthenticatedUser(req);

    let targetEmail: string | undefined = requestedEmail || undefined;
    let targetPhone: string | undefined = requestedPhone || undefined;
    let targetUserId: string | undefined;

    if (auth.isAdmin) {
      // Admin can view all orders or filter by specific email/phone
      targetEmail = requestedEmail || undefined;
      targetPhone = requestedPhone || undefined;
    } else if (auth.authenticated && auth.user) {
      // Check if customer explicitly requested a different user's email or phone (IDOR protection)
      const userEmailNorm = (auth.user.email || "").toLowerCase().trim();
      const userPhone10 = (auth.user.phone || "").replace(/\D/g, "").slice(-10);
      if (requestedEmail && userEmailNorm && requestedEmail !== userEmailNorm) {
        return NextResponse.json(
          { success: false, error: "Forbidden: Cannot view another customer's orders" },
          { status: 403 }
        );
      }
      if (requestedPhone && userPhone10 && requestedPhone.slice(-10) !== userPhone10) {
        return NextResponse.json(
          { success: false, error: "Forbidden: Cannot view another customer's orders" },
          { status: 403 }
        );
      }
      // Authenticated customer can only view their own orders
      targetEmail = userEmailNorm || undefined;
      targetPhone = userPhone10 || undefined;
      targetUserId = auth.user.id;
    } else {
      return NextResponse.json(
        { success: false, error: "Authentication required to view order history" },
        { status: 401 }
      );
    }

    const storefrontOrders = await getOrdersAsync(targetEmail, targetPhone, targetUserId);

    let combinedOrders = [...storefrontOrders];

    try {
      const erpOrders = await getERPOrders();

      const matchedErp = erpOrders.filter((o) => {
        if (!targetEmail && !targetPhone && !targetUserId) return true;
        const oEmail = (o.guest_email || (o as any).customer_email || "").toLowerCase().trim();
        const oPhone = (o.customer_phone || "").replace(/\D/g, "");
        const oUserId = (o as any).user_id;

        if (targetUserId && oUserId && oUserId === targetUserId) return true;
        if (targetEmail && oEmail && oEmail === targetEmail) return true;
        if (targetPhone && oPhone) {
          const searchLast10 = targetPhone.slice(-10);
          const orderLast10 = oPhone.slice(-10);
          if (searchLast10 && orderLast10 && searchLast10 === orderLast10) return true;
        }
        return false;
      });

      const erpIds = new Set(matchedErp.map((o) => o.id));

      const mappedErp: OrderRecord[] = matchedErp.map((o) => {
        let rawItems = o.items;
        if (typeof rawItems === "string") {
          try { rawItems = JSON.parse(rawItems); } catch { rawItems = []; }
        }
        if (!Array.isArray(rawItems)) rawItems = [];

        let items: OrderItem[] = rawItems.map((it: any) => ({
          product_id: it.product_id || it.id || `${siteConfig.orderPrefix.toLowerCase()}-item`,
          name: it.product_name || it.name || `${siteConfig.name} Product`,
          price: Number(it.unit_price || it.price || o.total_amount),
          quantity: Number(it.quantity || 1),
          image: it.image || it.poster_image || siteConfig.logoPng,
          bundle_tier: it.bundle_tier,
          bundle_savings: it.bundle_savings,
          bundle_total: it.bundle_total,
          offer_label: it.offer_label,
          original_price: it.original_price,
        }));

        if (items.length === 0) {
          items = [
            {
              product_id: `${siteConfig.orderPrefix.toLowerCase()}-primary`,
              name: `${siteConfig.name} Primary Item`,
              price: o.total_amount || 1099,
              quantity: 1,
              image: siteConfig.logoPng,
            },
          ];
        }

        const isDelivered =
          (o.delivery_status || "").toLowerCase() === "delivered" ||
          (o.status || "").toLowerCase() === "delivered";
        const isShipped =
          ["in transit", "out for delivery", "shipped"].includes((o.delivery_status || "").toLowerCase()) ||
          (o.status || "").toLowerCase() === "shipped";

        const isPaid =
          o.payment_status === "Completed" ||
          o.payment_status === "Settled" ||
          o.payment_status === "paid" ||
          o.payment_method === "Prepaid";

        const isCod =
          !isPaid &&
          ((o.payment_method || "").toLowerCase().includes("cash on delivery") ||
           (o.payment_method || "").toUpperCase() === "COD");

        const productSubtotal = items.reduce(
          (sum: number, it: any) => sum + (Number(it.price) || 0) * (Number(it.quantity) || 1),
          0
        );

        let finalTotal = Number(o.total_amount) || 0;
        if (isCod && finalTotal <= 0 && productSubtotal > 0) {
          finalTotal = productSubtotal + 49;
        }

        return {
          id: o.id,
          shopify_order_id: o.shopify_order_id,
          customer_name: o.customer_name,
          customer_email: o.guest_email || "",
          customer_phone: o.customer_phone,
          total_amount: finalTotal,
          advance_paid: Number((o as any).advance_paid ?? o.advance_amount ?? 0),
          discount_amount: (o as any).discount_amount || 0,
          shipping_address: o.shipping_address,
          city: "",
          postal_code: "",
          payment_method: o.payment_method || (isPaid ? "Prepaid" : "Cash on Delivery"),
          payment_status: (o.payment_status || "").toLowerCase() === "refunded"
            ? "refunded"
            : isPaid
            ? "paid"
            : "pending",
          order_status: (o.delivery_status === "Cancelled" || o.status === "Cancelled" || (o.whatsapp_confirm_status || "").toLowerCase() === "cancelled")
            ? "cancelled"
            : isDelivered
            ? "delivered"
            : isShipped
            ? "shipped"
            : "processing",
          whatsapp_confirm_status: (o.whatsapp_confirm_status as any) || "confirmed",
          items,
          created_at: o.created_at,
        };
      });

      const memoryRemaining = storefrontOrders
        .filter((so) => !erpIds.has(so.id))
        .map((so) => {
          const isPaid =
            so.payment_status === "paid" ||
            (so.payment_method && so.payment_method.toLowerCase().includes("prepaid"));
          const isCod =
            !isPaid &&
            ((so.payment_method || "").toLowerCase().includes("cash on delivery") ||
             (so.payment_method || "").toUpperCase() === "COD");
          const pSubtotal = (so.items || []).reduce(
            (sum: number, it: any) => sum + (Number(it.price) || 0) * (Number(it.quantity) || 1),
            0
          );
          let finalTotal = Number(so.total_amount) || 0;
          if (isCod && finalTotal <= 0 && pSubtotal > 0) {
            finalTotal = pSubtotal + 49;
          }
          return {
            ...so,
            total_amount: finalTotal,
            payment_status: (so.payment_status as any) === "refunded" ? ("refunded" as const) : isPaid ? ("paid" as const) : ("pending" as const),
          };
        });

      combinedOrders = [...mappedErp, ...memoryRemaining];
    } catch (e) {
      console.warn("Failed to merge ERP orders in /api/orders GET:", e);
    }

    combinedOrders.sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );

    return NextResponse.json({ success: true, orders: combinedOrders });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      customer_name,
      customer_email,
      customer_phone,
      shipping_address,
      city,
      postal_code,
      total_amount,
      discount_amount,
      promo_code,
      payment_method,
      items,
      user_id,
    } = body;

    if (!customer_name || !shipping_address || !items || items.length === 0) {
      return NextResponse.json(
        { success: false, error: "Missing required order information" },
        { status: 400 }
      );
    }

    // 0. Authoritative Server-Side Price & Coupon Computation (Reject client amount tampering)
    const { computeAuthoritativeOrderTotal } = await import("@/lib/checkoutPricing");
    const pricing = await computeAuthoritativeOrderTotal({
      items,
      paymentMethod: payment_method || "Cash on Delivery",
      promoCode: promo_code,
      customerPhone: customer_phone,
      customerEmail: customer_email,
    });
    if (!pricing.valid || pricing.grandTotal <= 0) {
      return NextResponse.json(
        { success: false, error: pricing.error || "Invalid order items or promo code." },
        { status: 400 }
      );
    }
    if (typeof total_amount === "number" && Math.abs(total_amount - pricing.grandTotal) > 1) {
      return NextResponse.json(
        {
          success: false,
          error: `Order amount mismatch detected (expected ₹${pricing.grandTotal}). Please refresh checkout.`,
        },
        { status: 400 }
      );
    }

    // 1. Authoritative Stock Verification & Atomic Reservation (prevents concurrent last-unit oversell)
    const { validateOrderStock, reserveStockAtomic } = await import("@/lib/inventoryService");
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
    const reserveRes = await reserveStockAtomic(items);
    if (!reserveRes.success) {
      return NextResponse.json(
        { success: false, error: reserveRes.error || "Item just went out of stock." },
        { status: 409 }
      );
    }

    const cleanPhone = (customer_phone || "").replace(/\D/g, "");
    const last10 = cleanPhone.slice(-10);
    const canonicalPhone = last10.length === 10 ? `+91 ${last10}` : (customer_phone || "");
    let existingPhoneUserId: string | undefined;
    if (!user_id && last10.length === 10) {
      try {
        const { findUserByPhoneAsync } = await import("@/lib/userStore");
        const foundUser = await findUserByPhoneAsync(customer_phone);
        if (foundUser?.id) existingPhoneUserId = foundUser.id;
      } catch {}
    }
    const effectiveUserId =
      user_id ||
      existingPhoneUserId ||
      (last10.length === 10 ? `guest_91${last10}` : cleanPhone ? `guest_${cleanPhone}` : `guest_${Date.now()}`);

    // Auto-provision guest user in D1 only if not already existing
    if (!existingPhoneUserId) {
      try {
        const { executeD1Query } = await import("@/lib/d1");
        await executeD1Query(
          `INSERT OR IGNORE INTO users (id, name, email, password_hash, phone, created_at)
           VALUES (?, ?, ?, ?, ?, ?);`,
          [effectiveUserId, customer_name, customer_email ? customer_email.trim() : null, "guest_verified_checkout", canonicalPhone || null, new Date().toISOString()]
        );
      } catch {
        // Non-fatal
      }
    }

    const orderId = `ord_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const confirmToken = `tok_${Math.random().toString(36).substring(2, 10)}${Date.now().toString(36)}`;
    const isCod =
      (payment_method || "").toLowerCase().includes("cash on delivery") ||
      (payment_method || "").toLowerCase() === "cod";

    const newOrder: OrderRecord = {
      id: orderId,
      user_id: effectiveUserId,
      customer_name,
      customer_email: customer_email ? customer_email.trim() : "",
      customer_phone: customer_phone || "",
      shipping_address,
      city: city || "",
      postal_code: postal_code || "",
      total_amount: pricing.grandTotal,
      discount_amount: pricing.discountAmount,
      promo_code: pricing.appliedPromo,
      payment_method: payment_method || (isCod ? "Cash on Delivery" : "Prepaid"),
      payment_status: isCod ? "pending" : "paid",
      order_status: "processing",
      whatsapp_confirm_status: "pending_whatsapp",
      whatsapp_confirm_token: confirmToken,
      whatsapp_token_used: false,
      items: pricing.normalizedItems,
      created_at: new Date().toISOString(),
    };
    (newOrder as any).stock_already_reserved = true;

    await createOrder(newOrder);

    if (pricing.appliedPromo) {
      try {
        const { incrementCouponUsage } = await import("@/lib/couponStore");
        await incrementCouponUsage(pricing.appliedPromo);
      } catch {}
    }

    // Automatically sync delivery address and phone to customer profile
    try {
      const { syncAddressFromOrder } = await import("@/lib/addressStore");
      await syncAddressFromOrder({
        customer_name,
        customer_email: customer_email ? customer_email.trim() : "",
        customer_phone,
        shipping_address,
        city,
        postal_code,
        user_id: effectiveUserId,
      });
    } catch (syncErr) {
      console.warn("Auto-sync address from order failed:", syncErr);
    }

    // Mark any existing abandoned checkouts for this customer phone as recovered
    try {
      const { markAbandonedCartsRecoveredByPhone } = await import("@/lib/abandonedCartService");
      await markAbandonedCartsRecoveredByPhone(customer_phone, orderId);
    } catch (recErr) {
      console.warn("Error marking abandoned checkout as recovered:", recErr);
    }

    // Send WhatsApp interactive pre-confirmation (Confirm/Cancel buttons)
    try {
      const { sendOrderPreConfirmationWhatsApp } = await import("@/lib/whatsappOrderConfirmation");
      const waSent = await sendOrderPreConfirmationWhatsApp({
        customerName: customer_name,
        customerPhone: customer_phone || "",
        orderId: (newOrder as any).shopify_order_id || orderId,
        totalAmount: Number(total_amount),
        paymentMethod: isCod ? "cod" : "prepaid",
        token: confirmToken,
        items: (items || []).map((it: any) => ({
          name: it.name,
          quantity: Number(it.quantity || 1),
          price: Number(it.price || 0),
        })),
      });
      console.log(`[Orders Route] WhatsApp pre-confirmation dispatched for ${orderId}: ${waSent}`);
    } catch (waErr) {
      console.warn("Failed to dispatch WA order pre-confirmation:", waErr);
    }

    // Automated Order Confirmation Email (Dispatched ONLY if customer provided optional email at checkout)
    const normEmail = (customer_email || "").trim();
    if (normEmail && !siteConfig.isSyntheticEmail(normEmail)) {
      try {
        const { sendOrderConfirmationEmail } = await import("@/lib/orderEmailService");
        const { markOrderEmailSent } = await import("@/lib/orderStore");
        const emailRes = await sendOrderConfirmationEmail({
          orderId,
          customerName: customer_name,
          customerEmail: normEmail,
          customerPhone: customer_phone || "",
          shippingAddress: shipping_address || "",
          city: city || "",
          postalCode: postal_code || "",
          totalAmount: Number(total_amount),
          discountAmount: Number(discount_amount || 0),
          paymentMethod: payment_method || (isCod ? "Cash on Delivery" : "Prepaid"),
          paymentStatus: isCod ? "pending" : "paid",
          items: items || [],
          createdAt: newOrder.created_at,
        });
        if (emailRes.success && !emailRes.skipped) {
          await markOrderEmailSent(orderId);
        }
      } catch (emailErr) {
        console.warn("[Orders Route] Failed to send order confirmation email:", emailErr);
      }
    }

    return NextResponse.json({ success: true, order: newOrder });

  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth.isAdmin) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Admin privileges required to update order status." },
        { status: 401 }
      );
    }

    const body = await req.json();
    const { order_id, order_status } = body;

    if (!order_id || !order_status) {
      return NextResponse.json({ success: false, error: "Missing order_id or order_status" }, { status: 400 });
    }

    const updated = await updateOrderStatus(order_id, order_status);
    if (!updated) {
      return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, message: "Order updated successfully" });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
