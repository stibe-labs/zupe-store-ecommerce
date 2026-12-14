import { NextRequest, NextResponse } from "next/server";
import { siteConfig } from "@/config/siteConfig";
import { verifyRazorpaySignature } from "@/lib/razorpay";
import { createOrder, OrderRecord } from "@/lib/orderStore";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      order_payload,
    } = body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return NextResponse.json(
        { success: false, error: "Missing required Razorpay payment credentials" },
        { status: 400 }
      );
    }

    // Verify cryptographic signature
    const isValid = verifyRazorpaySignature({
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      signature: razorpay_signature,
    });

    if (!isValid) {
      return NextResponse.json(
        { success: false, error: "Payment verification failed: invalid signature" },
        { status: 400 }
      );
    }

    if (!order_payload) {
      return NextResponse.json(
        { success: true, message: "Payment verified successfully" }
      );
    }

    // Idempotency: prevent duplicate orders if already created by double-click or Razorpay webhook
    try {
      const { executeD1Query } = await import("@/lib/d1");
      const existingByPay = await executeD1Query<any>(
        `SELECT * FROM orders WHERE razorpay_payment_id = ? OR razorpay_order_id = ? LIMIT 1`,
        [razorpay_payment_id, razorpay_order_id]
      );
      if (existingByPay && existingByPay.length > 0 && !order_payload.is_cod_switch) {
        return NextResponse.json({
          success: true,
          order: existingByPay[0],
          paymentId: razorpay_payment_id,
          alreadyProcessed: true,
        });
      }
    } catch {}

    // Handle switching an existing Cash on Delivery order to Prepaid
    if (order_payload.is_cod_switch && order_payload.existing_order_id) {
      const existingOrderId = order_payload.existing_order_id;
      const { updateERPOrder, getOrderById } = await import("@/lib/erpStore");
      const existingOrder = await getOrderById(existingOrderId);

      const advancePaid = Number(
        order_payload.advance_paid ??
          (existingOrder as any)?.advance_paid ??
          existingOrder?.advance_amount ??
          0
      );
      const doorstepDue = Math.max(0, Number(existingOrder?.total_amount || 0) - advancePaid);
      const discountedAmount = Number(
        order_payload.discounted_amount ||
          (existingOrder ? Math.max(1, doorstepDue - 49) : 0)
      );

      const prodCost = Number(existingOrder?.product_cost || 0);
      const rtoCharge = Number(existingOrder?.rto_shipping_charge || 0);
      const adSpend = Number(existingOrder?.ad_spend_attributed || 0);
      const newNetProfit = discountedAmount - prodCost - 0 - rtoCharge - adSpend;

      // 1. Update in ERP Store (handles memory + D1 update)
      await updateERPOrder(existingOrderId, {
        payment_method: "Prepaid",
        payment_status: "Completed",
        total_amount: discountedAmount,
        shipping_cost: 0,
        remittance_status: "Settled",
        whatsapp_confirm_status: "confirmed",
        whatsapp_token_used: true,
        razorpay_payment_id,
        razorpay_order_id,
      });

      // 2. Direct authoritative D1 update
      try {
        const { executeD1Query } = await import("@/lib/d1");
        await executeD1Query(
          `UPDATE orders
           SET payment_method = 'Prepaid',
               payment_status = 'Completed',
               total_amount = ?,
               discount_amount = COALESCE(discount_amount, 0) + 49,
               shipping_cost = 0,
               remittance_status = 'Settled',
               whatsapp_confirm_status = 'confirmed',
               whatsapp_token_used = 1,
               razorpay_payment_id = ?,
               razorpay_order_id = ?,
               net_profit = ?
           WHERE id = ? OR shopify_order_id = ?`,
          [discountedAmount, razorpay_payment_id, razorpay_order_id, newNetProfit, existingOrderId, existingOrderId]
        );
      } catch (d1Err) {
        console.warn("D1 update order switch error:", d1Err);
      }

      // 2b. Synchronize local memory store
      try {
        const { updateStorefrontOrder } = await import("@/lib/orderStore");
        updateStorefrontOrder(existingOrderId, {
          payment_method: "Prepaid",
          payment_status: "paid",
          total_amount: discountedAmount,
          whatsapp_confirm_status: "confirmed",
          whatsapp_token_used: true,
          razorpay_payment_id,
          razorpay_order_id,
        });
      } catch {}

      const custName = existingOrder?.customer_name || order_payload.customer_name || "Customer";
      const custPhone = existingOrder?.customer_phone || order_payload.customer_phone || "";
      const orderItems = existingOrder?.items || order_payload.items || [];

      // 3. Dispatch WhatsApp confirmation (prepaid template)
      try {
        const { sendOrderConfirmationWhatsApp } = await import("@/lib/whatsappOrderConfirmation");
        await sendOrderConfirmationWhatsApp({
          customerName: custName,
          customerPhone: custPhone,
          orderId: existingOrder?.shopify_order_id || existingOrderId,
          totalAmount: discountedAmount,
          paymentMethod: "prepaid",
          items: orderItems.map((it: any) => ({
            name: it.product_name || it.name,
            quantity: Number(it.quantity || 1),
            price: Number(it.unit_price || it.price || 0),
          })),
        });
      } catch (waErr) {
        console.warn("WA switch confirm dispatch error:", waErr);
      }

      // 4. Dispatch Email Confirmation update if customer email is on record
      const switchEmail = (existingOrder?.guest_email || (existingOrder as any)?.customer_email || order_payload?.customer_email || "").trim();
      if (switchEmail && !siteConfig.isSyntheticEmail(switchEmail)) {
        try {
          const { sendOrderConfirmationEmail } = await import("@/lib/orderEmailService");
          const { markOrderEmailSent } = await import("@/lib/orderStore");
          const emailRes = await sendOrderConfirmationEmail({
            orderId: existingOrderId,
            customerName: custName,
            customerEmail: switchEmail,
            customerPhone: custPhone,
            shippingAddress: existingOrder?.shipping_address || order_payload?.shipping_address || "",
            city: (existingOrder as any)?.city || order_payload?.city || "",
            postalCode: (existingOrder as any)?.postal_code || order_payload?.postal_code || "",
            totalAmount: discountedAmount,
            discountAmount: (existingOrder?.discount_amount || 0) + 30,
            paymentMethod: "Prepaid (Switched to Online - Saved ₹30)",
            paymentStatus: "paid",
            items: orderItems.map((it: any) => ({
              name: it.product_name || it.name,
              quantity: Number(it.quantity || 1),
              price: Number(it.unit_price || it.price || 0),
              image: it.image || it.poster_image,
            })),
            createdAt: existingOrder?.created_at || new Date().toISOString(),
          });
          if (emailRes.success && !emailRes.skipped) {
            await markOrderEmailSent(existingOrderId);
          }
        } catch (e) {
          console.warn("Error initializing switched prepaid email:", e);
        }
      }

      return NextResponse.json({
        success: true,
        message: "Order successfully converted to Prepaid!",
        orderId: existingOrderId,
        totalAmount: discountedAmount,
        paymentId: razorpay_payment_id,
      });
    }

    const {
      customer_name,
      customer_email,
      customer_phone,
      shipping_address,
      city,
      postal_code,
      total_amount,
      discount_amount,
      payment_method,
      items,
      user_id,
      promo_code,
    } = order_payload;

    let stockAlreadyReserved = false;
    if (items && Array.isArray(items) && items.length > 0) {
      const { validateOrderStock, reserveStockAtomic } = await import("@/lib/inventoryService");
      const stockValidation = await validateOrderStock(items);
      if (!stockValidation.valid) {
        return NextResponse.json(
          {
            success: false,
            error: stockValidation.error || "Payment received, but one or more items are currently out of stock.",
            outOfStockItems: stockValidation.outOfStockItems,
          },
          { status: 400 }
        );
      }
      const reserveRes = await reserveStockAtomic(items);
      if (!reserveRes.success) {
        return NextResponse.json(
          {
            success: false,
            error: reserveRes.error || "Payment received, but the item just went out of stock. Our team will contact you for a refund.",
          },
          { status: 409 }
        );
      }
      stockAlreadyReserved = true;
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
          [effectiveUserId, customer_name || "Customer", customer_email ? customer_email.trim() : null, "guest_verified_checkout", canonicalPhone || null, new Date().toISOString()]
        );
      } catch {
        // Non-fatal
      }
    }

    const isCodPartial = Boolean(order_payload?.is_cod_partial);
    const orderPaymentMethod = isCodPartial
      ? "Cash on Delivery (Partial Payment)"
      : (payment_method || "Online Payment");
    const orderPaymentStatus = isCodPartial ? "pending" : "paid";

    // Recompute authoritative total on the server so tampered payloads cannot underpay
    let authoritativeTotal = Number(total_amount);
    let authoritativeDiscount = Number(discount_amount || 0);
    let authoritativeItems = items || [];
    let authoritativePromo = promo_code || undefined;

    if (!isCodPartial && Array.isArray(items) && items.length > 0) {
      const { computeAuthoritativeOrderTotal } = await import("@/lib/checkoutPricing");
      const pricing = await computeAuthoritativeOrderTotal({
        items,
        paymentMethod: orderPaymentMethod,
        promoCode: promo_code,
        customerPhone: customer_phone,
        customerEmail: customer_email,
      });
      if (!pricing.valid) {
        return NextResponse.json(
          { success: false, error: pricing.error || "Order pricing verification failed." },
          { status: 400 }
        );
      }
      authoritativeTotal = pricing.grandTotal;
      authoritativeDiscount = pricing.discountAmount;
      authoritativeItems = pricing.normalizedItems;
      authoritativePromo = pricing.appliedPromo;
    }

    const orderId = `ord_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const confirmToken = `tok_${Math.random().toString(36).substring(2, 10)}${Date.now().toString(36)}`;
    const newOrder: OrderRecord = {
      id: orderId,
      user_id: effectiveUserId,
      customer_name: customer_name || "Customer",
      customer_email: customer_email || "",
      customer_phone: customer_phone || "",
      shipping_address: shipping_address || "",
      city: city || "",
      postal_code: postal_code || "",
      total_amount: authoritativeTotal,
      discount_amount: authoritativeDiscount,
      promo_code: authoritativePromo,
      payment_method: orderPaymentMethod,
      payment_status: orderPaymentStatus,
      order_status: isCodPartial ? "processing" : "shipped",
      whatsapp_confirm_status: isCodPartial ? "pending_whatsapp" : "confirmed",
      whatsapp_confirm_token: confirmToken,
      whatsapp_token_used: !isCodPartial,
      items: authoritativeItems,
      created_at: new Date().toISOString(),
    };

    // Attach razorpay payment reference
    (newOrder as any).razorpay_order_id = razorpay_order_id;
    (newOrder as any).razorpay_payment_id = razorpay_payment_id;
    (newOrder as any).stock_already_reserved = stockAlreadyReserved;
    if (isCodPartial) {
      const advance = Number(order_payload?.advance_amount) || 10;
      (newOrder as any).advance_paid = advance;
      (newOrder as any).shipping_fee = 49;
      (newOrder as any).balance_due = Math.max(0, Number(total_amount) - advance);
    }

    await createOrder(newOrder);

    // Track coupon usage increment if applicable
    if (promo_code) {
      try {
        const { incrementCouponUsage } = await import("@/lib/couponStore");
        await incrementCouponUsage(promo_code);
      } catch (cErr) {
        console.warn("Could not record coupon redemption count:", cErr);
      }
    }

    // Instant Automated Dispatch to Shiprocket on Payment Confirmation ONLY for prepaid orders.
    // COD orders are held until the customer confirms via WhatsApp interactive buttons.
    let liveAwb: string | undefined;
    let liveCourier: string | undefined;
    if (!isCodPartial) {
      try {
        const { dispatchShiprocketOrder } = await import("@/lib/shiprocketService");
        const dispatchResult = await dispatchShiprocketOrder(newOrder);
        if (dispatchResult.success && dispatchResult.awb && !dispatchResult.isSimulated) {
          liveAwb = dispatchResult.awb;
          liveCourier = dispatchResult.courier;
          (newOrder as any).shiprocket_awb = liveAwb;
          (newOrder as any).tracking_number = liveAwb;
          (newOrder as any).courier_partner = liveCourier;
          (newOrder as any).delivery_status = "In Transit";
          newOrder.order_status = "shipped";

          const { updateERPOrder } = await import("@/lib/erpStore");
          await updateERPOrder(orderId, {
            whatsapp_confirm_status: "confirmed",
            whatsapp_token_used: true,
            status: "In Transit",
            delivery_status: "In Transit",
            shiprocket_awb: liveAwb,
            tracking_number: liveAwb,
            courier_partner: liveCourier,
          });
        }
      } catch (dispatchErr) {
        console.warn("[Verify Payment] Instant Shiprocket dispatch error:", dispatchErr);
      }
    }

    // Automatically sync delivery address and phone to customer profile
    try {
      const { syncAddressFromOrder } = await import("@/lib/addressStore");
      await syncAddressFromOrder({
        customer_name,
        customer_email,
        customer_phone,
        shipping_address,
        city,
        postal_code,
        user_id: effectiveUserId,
      });
    } catch (syncErr) {
      console.warn("Auto-sync address from online order failed:", syncErr);
    }

    // Mark any existing abandoned checkouts for this customer phone as recovered
    try {
      const { markAbandonedCartsRecoveredByPhone } = await import("@/lib/abandonedCartService");
      await markAbandonedCartsRecoveredByPhone(customer_phone, orderId);
    } catch (recErr) {
      console.warn("Error marking abandoned checkout as recovered:", recErr);
    }

    // Resolve display order ID (e.g. #1567)
    const displayOrderId = (newOrder as any).shopify_order_id || orderId;

    // Send WhatsApp notification
    if (isCodPartial) {
      // Cash on Delivery: Send interactive pre-confirmation with [Confirm Order] and [Cancel Order] buttons
      try {
        const { sendOrderPreConfirmationWhatsApp } = await import("@/lib/whatsappOrderConfirmation");
        await sendOrderPreConfirmationWhatsApp({
          customerName: customer_name || "Customer",
          customerPhone: customer_phone || "",
          orderId: displayOrderId,
          totalAmount: Number(total_amount),
          paymentMethod: "cod",
          token: confirmToken,
          items: (items || []).map((it: any) => ({
            name: it.name,
            quantity: Number(it.quantity || 1),
            price: Number(it.price || 0),
          })),
        });
        console.log(`[Verify Payment] WhatsApp interactive verification dispatched for COD order ${orderId} (${displayOrderId})`);
      } catch (waErr) {
        console.warn("Failed to dispatch WA pre-confirmation:", waErr);
      }
    } else {
      // Fully prepaid online order: verified & dispatched, send official Order Confirmation
      try {
        const { sendOrderConfirmationWhatsApp } = await import("@/lib/whatsappOrderConfirmation");
        await sendOrderConfirmationWhatsApp({
          customerName: customer_name || "Customer",
          customerPhone: customer_phone || "",
          orderId: displayOrderId,
          totalAmount: Number(total_amount),
          paymentMethod: "prepaid",
          items: (items || []).map((it: any) => ({
            name: it.name,
            quantity: Number(it.quantity || 1),
            price: Number(it.price || 0),
          })),
        });
        console.log(`[Verify Payment] Order confirmation WhatsApp dispatched for prepaid order ${orderId} (${displayOrderId})`);
      } catch (waErr) {
        console.warn("Failed to dispatch WA order confirmation:", waErr);
      }
    }

    // Automated Order Confirmation Email (Dispatched ONLY if customer provided optional email at checkout)
    const normEmail = (customer_email || "").trim();
    if (normEmail && !siteConfig.isSyntheticEmail(normEmail)) {
      try {
        const { sendOrderConfirmationEmail } = await import("@/lib/orderEmailService");
        const { markOrderEmailSent } = await import("@/lib/orderStore");
        const emailRes = await sendOrderConfirmationEmail({
          orderId: displayOrderId,
          customerName: customer_name || "Customer",
          customerEmail: normEmail,
          customerPhone: customer_phone || "",
          shippingAddress: shipping_address || "",
          city: city || "",
          postalCode: postal_code || "",
          totalAmount: Number(total_amount),
          discountAmount: Number(discount_amount || 0),
          paymentMethod: isCodPartial
            ? `Cash on Delivery (₹${(newOrder as any).advance_paid || 10} Advance Paid)`
            : (payment_method || "Prepaid (Online Payment)"),
          paymentStatus: orderPaymentStatus,
          items: items || [],
          createdAt: newOrder.created_at,
        });
        if (emailRes.success && !emailRes.skipped) {
          await markOrderEmailSent(orderId);
        }
      } catch (emailErr) {
        console.warn("[Verify Payment] Failed to send order confirmation email:", emailErr);
      }
    }

    return NextResponse.json({
      success: true,
      order: newOrder,
      paymentId: razorpay_payment_id,
    });

  } catch (err: any) {
    console.error("Error in verify-payment:", err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to verify payment" },
      { status: 500 }
    );
  }
}
