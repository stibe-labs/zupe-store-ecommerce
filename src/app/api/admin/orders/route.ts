import { NextRequest, NextResponse } from "next/server";
import { siteConfig } from "@/config/siteConfig";
import {
  getERPOrders,
  updateERPOrder,
  createERPOrder,
  getOrderById,
  clearAllOrders,
  deleteOrder,
  getNextOrderNumber,
  isCodPaymentMethod,
  normalizePaymentMethod,
  getRemittances,
} from "@/lib/erpStore";
import { updateStorefrontOrder } from "@/lib/orderStore";
import { executeD1Query } from "@/lib/d1";
import {
  sendOrderPreConfirmationWhatsApp,
  sendOrderConfirmationWhatsApp,
  sendOrderCancellationRefundWhatsApp,
} from "@/lib/whatsappOrderConfirmation";
import { restockInventory } from "@/lib/inventoryService";
import { refundRazorpayPayment, RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET } from "@/lib/razorpay";
import { sendOrderConfirmationEmail, sendOrderCancellationEmail } from "@/lib/orderEmailService";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const delivery_status = searchParams.get("delivery_status") || undefined;
    const payment_method = searchParams.get("payment_method") || undefined;
    const courier_partner = searchParams.get("courier_partner") || undefined;
    const search = searchParams.get("search") || undefined;
    const whatsapp_status = searchParams.get("whatsapp_status") || undefined;
    const timeframe = searchParams.get("timeframe") || undefined;

    const orders = await getERPOrders({
      delivery_status,
      payment_method,
      courier_partner,
      search,
      whatsapp_status,
      timeframe,
    });

    return NextResponse.json({ success: true, orders });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { order_id, ...updates } = body;

    if (!order_id) {
      return NextResponse.json(
        { success: false, error: "Missing required field: order_id" },
        { status: 400 }
      );
    }

    if (updates.remittance_status === "Remitted" || updates.remittance_status === "Settled") {
      const existing = await getOrderById(order_id);
      if (!existing) {
        return NextResponse.json(
          { success: false, error: `Order ${order_id} not found` },
          { status: 404 }
        );
      }
      const payoutOwner = updates.payout_owner ?? existing.payout_owner ?? "Shiprocket";
      const utr = (updates.received_utr ?? existing.received_utr ?? "").trim();
      const batchId = (updates.settlement_batch_id ?? existing.settlement_batch_id ?? "").trim();

      if (payoutOwner === "Direct to me") {
        if (!utr) {
          return NextResponse.json(
            {
              success: false,
              error: "Please provide a UTR / payment reference to mark a Direct UPI order as Remitted.",
            },
            { status: 400 }
          );
        }
      } else {
        const remittances = await getRemittances();
        const batchExists = Boolean(batchId && remittances.some((r) => r.id === batchId));
        if (!batchExists) {
          return NextResponse.json(
            {
              success: false,
              error: "Shiprocket COD orders cannot be marked Remitted without an actual settlement batch. Record a CRN batch in Payments instead.",
            },
            { status: 400 }
          );
        }
      }
    }

    const updated = await updateERPOrder(order_id, updates);
    if (!updated) {
      return NextResponse.json(
        { success: false, error: `Order ${order_id} not found` },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, order: updated });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // ========================================================
    // ACTION: GENERATE SHIPROCKET AWB ON-DEMAND
    // ========================================================
    if (body.action === "generate_awb") {
      const { order_id, preferredCourier } = body;
      if (!order_id) {
        return NextResponse.json(
          { success: false, error: "Missing required field: order_id" },
          { status: 400 }
        );
      }

      const orders = await getERPOrders();
      const target = orders.find(
        (o) => o.id === order_id || (o as any).shopify_order_id?.toLowerCase() === order_id.toLowerCase()
      );

      if (!target) {
        return NextResponse.json(
          { success: false, error: `Order ${order_id} not found` },
          { status: 404 }
        );
      }

      const { generateShiprocketAWB } = await import("@/lib/shiprocketService");
      const result = await generateShiprocketAWB(target, {
        preferredCourier,
      });

      return NextResponse.json(result);
    }

    // ========================================================
    // ACTION: PUSH / SYNC ORDER TO SHIPROCKET
    // ========================================================
    if (body.action === "push_shiprocket") {
      const { order_id, autoAssignAWB } = body;
      if (!order_id) {
        return NextResponse.json(
          { success: false, error: "Missing required field: order_id" },
          { status: 400 }
        );
      }

      const orders = await getERPOrders();
      const target = orders.find(
        (o) => o.id === order_id || (o as any).shopify_order_id?.toLowerCase() === order_id.toLowerCase()
      );

      if (!target) {
        return NextResponse.json(
          { success: false, error: `Order ${order_id} not found` },
          { status: 404 }
        );
      }

      const { syncOrderToShiprocket } = await import("@/lib/shiprocketService");
      const result = await syncOrderToShiprocket(target, { autoAssignAWB });
      return NextResponse.json(result);
    }

    // ========================================================
    // ACTION 1: RESEND WHATSAPP CONFIRM / CANCEL BUTTONS
    // ========================================================
    if (body.action === "resend_wa_buttons") {
      const { order_id } = body;
      if (!order_id) {
        return NextResponse.json(
          { success: false, error: "Missing required field: order_id" },
          { status: 400 }
        );
      }

      let ord: any = await getOrderById(order_id);
      if (!ord) {
        try {
          const rows = await executeD1Query<any>(
            "SELECT * FROM orders WHERE id = ? OR shopify_order_id = ? LIMIT 1",
            [order_id, order_id]
          );
          if (rows && rows.length > 0) ord = rows[0];
        } catch {}
      }

      if (!ord) {
        return NextResponse.json(
          { success: false, error: `Order ${order_id} not found` },
          { status: 404 }
        );
      }

      let customerPhone = ord.customer_phone || "";
      if (!customerPhone && ord.user_id) {
        try {
          const userRows = await executeD1Query<any>(
            "SELECT phone, name FROM users WHERE id = ? LIMIT 1",
            [ord.user_id]
          );
          if (userRows && userRows.length > 0) {
            customerPhone = userRows[0].phone || "";
            if (!ord.customer_name) ord.customer_name = userRows[0].name;
            ord.customer_phone = customerPhone;
          }
        } catch {}
      }
      if (!customerPhone) {
        return NextResponse.json(
          { success: false, error: "Customer phone number is missing from this order" },
          { status: 400 }
        );
      }

      // Generate or reuse verification token
      let token = ord.whatsapp_confirm_token || "";
      if (!token || ord.whatsapp_token_used) {
        token = `tok_wa_${(ord.id || order_id).replace(/[^a-zA-Z0-9]/g, "").slice(-8)}_${Date.now().toString(36)}`;
      }

      // Ensure status is pending_whatsapp and token is ready to receive clicks
      await updateERPOrder(ord.id || order_id, {
        whatsapp_confirm_status: "pending_whatsapp",
        whatsapp_confirm_token: token,
        whatsapp_token_used: false,
      });

      updateStorefrontOrder(ord.id || order_id, {
        whatsapp_confirm_status: "pending_whatsapp",
        whatsapp_confirm_token: token,
        whatsapp_token_used: false,
      });

      try {
        await executeD1Query(
          `UPDATE orders SET 
            whatsapp_confirm_status = 'pending_whatsapp',
            whatsapp_confirm_token = ?,
            whatsapp_token_used = 0 
           WHERE id = ? OR shopify_order_id = ?`,
          [token, ord.id || order_id, ord.id || order_id]
        );
      } catch (d1Err) {
        console.warn("D1 update token warning on resend:", d1Err);
      }

      let rawItems: any[] = [];
      if (Array.isArray(ord.items)) rawItems = ord.items;
      else if (typeof ord.items === "string") {
        try { rawItems = JSON.parse(ord.items); } catch { rawItems = []; }
      }

      if (rawItems.length === 0 && (ord.id || order_id)) {
        try {
          const { executeD1Query } = await import("@/lib/d1");
          const oiRows = await executeD1Query<any>(
            `SELECT * FROM order_items WHERE order_id = ?`,
            [ord.id || order_id]
          );
          if (oiRows && oiRows.length > 0) {
            rawItems = oiRows.map((it: any) => ({
              name: it.product_name || "Vittal Digital",
              product_name: it.product_name || "Vittal Digital",
              quantity: Number(it.quantity || 1),
              unit_price: Number(it.unit_price || it.total_price || 0),
              price: Number(it.unit_price || it.total_price || 0),
            }));
          }
        } catch (oiErr) {
          console.warn("D1 order_items query error in admin resend:", oiErr);
        }
      }

      if (rawItems.length === 0) {
        rawItems = [{
          name: `${siteConfig.name} Package`,
          product_name: `${siteConfig.name} Package`,
          quantity: 1,
          unit_price: Number(ord.total_amount) || 1747,
          price: Number(ord.total_amount) || 1747,
        }];
      }

      const isCod =
        (ord.payment_method || "").toLowerCase().includes("cash on delivery") ||
        (ord.payment_method || "").toUpperCase() === "COD";

      const sent = await sendOrderPreConfirmationWhatsApp({
        customerName: ord.customer_name || "Valued Customer",
        customerPhone,
        orderId: ord.shopify_order_id || ord.id || order_id,
        totalAmount: Number(ord.total_amount) || 0,
        paymentMethod: isCod ? "cod" : "prepaid",
        advancePaid: Number((ord as any).advance_paid) || 0,
        items: rawItems.map((it: any) => ({
          name: it.product_name || it.name || siteConfig.name,
          quantity: Number(it.quantity || 1),
          price: Number(it.unit_price || it.price || 0),
        })),
        token,
      });

      if (!sent) {
        await updateERPOrder(ord.id || order_id, {
          whatsapp_confirm_status: "wa_failed",
        });
      }

      return NextResponse.json({
        success: sent,
        sent,
        order: { ...ord, whatsapp_confirm_status: sent ? "pending_whatsapp" : "wa_failed" },
        ...(sent
          ? { message: `WhatsApp verification message with Confirm & Cancel buttons dispatched to ${customerPhone}` }
          : { error: `WhatsApp dispatch failed for ${customerPhone}. Please verify WhatsApp API token or template status.` }),
      }, { status: sent ? 200 : 502 });
    }

    // ========================================================
    // ACTION 2: MANUALLY CONFIRM ORDER (ADMIN)
    // ========================================================
    if (body.action === "manual_confirm") {
      const { order_id } = body;
      if (!order_id) {
        return NextResponse.json(
          { success: false, error: "Missing required field: order_id" },
          { status: 400 }
        );
      }

      let ord: any = await getOrderById(order_id);
      if (!ord) {
        try {
          const rows = await executeD1Query<any>(
            "SELECT * FROM orders WHERE id = ? OR shopify_order_id = ? LIMIT 1",
            [order_id, order_id]
          );
          if (rows && rows.length > 0) ord = rows[0];
        } catch {}
      }

      if (!ord) {
        return NextResponse.json(
          { success: false, error: `Order ${order_id} not found` },
          { status: 404 }
        );
      }

      const targetId = ord.id || order_id;
      const orderDisplayId = ord.shopify_order_id || ord.id || order_id;

      // Keep real AWB if present, do NOT fabricate fake SR-AWB or default to Delhivery
      const existingAwb = ord.shiprocket_awb;
      const finalAwb =
        existingAwb && existingAwb.trim() !== "" && !existingAwb.startsWith("SR-AWB-")
          ? existingAwb
          : null;
      const finalCourier = ord.courier_partner || null;

      // 1. Update ERP Store
      const updatedERP = await updateERPOrder(targetId, {
        whatsapp_confirm_status: "confirmed",
        whatsapp_token_used: true,
        status: "Processing",
        delivery_status: "Processing",
        shiprocket_awb: finalAwb,
        courier_partner: finalCourier,
      });

      // 2. Update In-memory Storefront Store
      updateStorefrontOrder(targetId, {
        whatsapp_confirm_status: "confirmed",
        order_status: "processing",
        whatsapp_token_used: true,
      });

      // 3. Update Cloudflare D1 orders table
      try {
        await executeD1Query(
          `UPDATE orders SET 
            whatsapp_confirm_status = 'confirmed',
            whatsapp_token_used = 1,
            status = 'Processing',
            delivery_status = 'Processing',
            shiprocket_awb = COALESCE(NULLIF(shiprocket_awb, ''), ?),
            courier_partner = COALESCE(NULLIF(courier_partner, ''), ?)
           WHERE id = ? OR shopify_order_id = ?`,
          [finalAwb, finalCourier, targetId, targetId]
        );
      } catch (d1Err) {
        console.warn("D1 update order manual confirm warning:", d1Err);
      }

      // 4. Send official Order Confirmation WhatsApp message to customer (Prepaid or COD template)
      let customerPhone = ord.customer_phone;
      if (!customerPhone && ord.user_id) {
        try {
          const userRows = await executeD1Query<any>(
            "SELECT phone, name FROM users WHERE id = ? LIMIT 1",
            [ord.user_id]
          );
          if (userRows && userRows.length > 0) {
            customerPhone = userRows[0].phone || "";
            if (!ord.customer_name) ord.customer_name = userRows[0].name;
            ord.customer_phone = customerPhone;
          }
        } catch {}
      }
      let waSent = false;
      if (customerPhone) {
        try {
          let rawItems: any[] = [];
          if (Array.isArray(ord.items)) rawItems = ord.items;
          else if (typeof ord.items === "string") {
            try { rawItems = JSON.parse(ord.items); } catch { rawItems = []; }
          }

          if (rawItems.length === 0 && (ord.id || order_id)) {
            try {
              const { executeD1Query } = await import("@/lib/d1");
              const oiRows = await executeD1Query<any>(
                `SELECT * FROM order_items WHERE order_id = ?`,
                [ord.id || order_id]
              );
              if (oiRows && oiRows.length > 0) {
                rawItems = oiRows.map((it: any) => ({
                  name: it.product_name || "Vittal Lifestyle",
                  product_name: it.product_name || "Vittal Lifestyle",
                  quantity: Number(it.quantity || 1),
                  unit_price: Number(it.unit_price || it.total_price || 0),
                  price: Number(it.unit_price || it.total_price || 0),
                }));
              }
            } catch (oiErr) {
              console.warn("D1 order_items query error in admin confirm:", oiErr);
            }
          }

          if (rawItems.length === 0) {
            rawItems = [{
              name: `${siteConfig.name} Package`,
              product_name: `${siteConfig.name} Package`,
              quantity: 1,
              unit_price: Number(ord.total_amount) || 1099,
              price: Number(ord.total_amount) || 1099,
            }];
          }

          const isCod = isCodPaymentMethod(ord.payment_method);

          waSent = await sendOrderConfirmationWhatsApp({
            customerName: ord.customer_name || "Valued Customer",
            customerPhone,
            orderId: orderDisplayId,
            totalAmount: Number(ord.total_amount) || 0,
            paymentMethod: isCod ? "cod" : "prepaid",
            advancePaid: Number(ord.advance_paid || 0),
            items: rawItems.map((it: any) => ({
              name: it.product_name || it.name || siteConfig.name,
              quantity: Number(it.quantity || 1),
              price: Number(it.unit_price || it.price || 0),
            })),
          });
        } catch (waErr) {
          console.warn("WhatsApp confirmation notification warning:", waErr);
        }
      }

      // 5. Send order confirmation email if customer email exists
      const customerEmail = (ord.guest_email || ord.customer_email || "").trim();
      if (
        customerEmail &&
        !siteConfig.isSyntheticEmail(customerEmail) &&
        !ord.confirmation_email_sent
      ) {
        try {
          const { markOrderEmailSent } = await import("@/lib/orderStore");
          let rawItems: any[] = [];
          if (Array.isArray(ord.items)) rawItems = ord.items;
          else if (typeof ord.items === "string") {
            try { rawItems = JSON.parse(ord.items); } catch { rawItems = []; }
          }

          const isCod =
            (ord.payment_method || "").toLowerCase().includes("cash on delivery") ||
            (ord.payment_method || "").toUpperCase() === "COD";

          const emailRes = await sendOrderConfirmationEmail({
            orderId: orderDisplayId,
            customerName: ord.customer_name || "Valued Customer",
            customerEmail,
            customerPhone: ord.customer_phone,
            shippingAddress: ord.shipping_address || "",
            city: ord.city,
            postalCode: ord.postal_code,
            totalAmount: Number(ord.total_amount) || 0,
            paymentMethod: ord.payment_method || (isCod ? "Cash on Delivery" : "Prepaid"),
            paymentStatus: ord.payment_status || "pending",
            items: rawItems.map((it: any) => ({
              name: it.product_name || it.name || "Purchased Product",
              quantity: Number(it.quantity || 1),
              price: Number(it.unit_price || it.price || 0),
              image: it.image || it.poster_image,
            })),
            createdAt: ord.created_at,
          });
          if (emailRes.success && !emailRes.skipped) {
            await markOrderEmailSent(targetId);
          }
        } catch (eErr) {
          console.warn("Email confirmation notification warning:", eErr);
        }
      }

      return NextResponse.json({
        success: true,
        waSent,
        order: updatedERP || ord,
        message: waSent
          ? `Order #${orderDisplayId} confirmed successfully! Customer notified via WhatsApp.`
          : `Order #${orderDisplayId} confirmed in ERP, but WhatsApp notification did not send.`,
      });
    }

    // ========================================================
    // ACTION 3: MANUALLY CANCEL ORDER (ADMIN)
    // ========================================================
    if (body.action === "manual_cancel") {
      const { order_id, reason } = body;
      if (!order_id) {
        return NextResponse.json(
          { success: false, error: "Missing required field: order_id" },
          { status: 400 }
        );
      }

      let ord: any = await getOrderById(order_id);
      if (!ord) {
        try {
          const rows = await executeD1Query<any>(
            "SELECT * FROM orders WHERE id = ? OR shopify_order_id = ? LIMIT 1",
            [order_id, order_id]
          );
          if (rows && rows.length > 0) ord = rows[0];
        } catch {}
      }

      if (!ord) {
        return NextResponse.json(
          { success: false, error: `Order ${order_id} not found` },
          { status: 404 }
        );
      }

      const targetId = ord.id || order_id;
      const orderDisplayId = ord.shopify_order_id || ord.id || order_id;
      const cancelReason = reason || "Order cancelled before dispatch";

      // 1. Restock items in inventory
      let rawItems: any[] = [];
      if (Array.isArray(ord.items)) rawItems = ord.items;
      else if (typeof ord.items === "string") {
        try { rawItems = JSON.parse(ord.items); } catch { rawItems = []; }
      }

      if (rawItems.length > 0) {
        try {
          await restockInventory(
            rawItems.map((it: any) => ({
              product_id: it.product_id || it.id || "ripple-lamp",
              name: it.product_name || it.name || "Purchased Product",
              quantity: Number(it.quantity || 1),
            }))
          );
        } catch (restockErr) {
          console.warn("Restock error on manual cancel:", restockErr);
        }
      }

      // 2. Complete manual refund workflow: keep payment_status until customer submits Refund Request & admin processes it
      const paymentMethod = ((ord as any)?.payment_method || "").toLowerCase();
      const isPrepaid =
        paymentMethod.includes("prepaid") ||
        paymentMethod.includes("online") ||
        (ord as any)?.payment_status === "paid" ||
        (ord as any)?.payment_status === "Completed";
      const totalAmount = Number((ord as any)?.total_amount || 0);
      const preservedPaymentStatus = ord.payment_status || (isPrepaid ? "Completed" : "Pending");

      // 3. Update status in ERP store, Storefront store, and D1
      const updatedERP = await updateERPOrder(targetId, {
        delivery_status: "Cancelled" as any,
        status: "Cancelled",
        payment_status: preservedPaymentStatus,
        whatsapp_confirm_status: "cancelled",
        whatsapp_token_used: true,
      });

      updateStorefrontOrder(targetId, {
        order_status: "cancelled",
        payment_status: isPrepaid ? "paid" : ((ord as any).payment_status || "pending"),
        whatsapp_confirm_status: "cancelled",
        whatsapp_token_used: true,
      });

      try {
        await executeD1Query(
          `UPDATE orders SET
            status = 'Cancelled',
            delivery_status = 'Cancelled',
            payment_status = ?,
            whatsapp_confirm_status = 'cancelled',
            whatsapp_token_used = 1,
            net_profit = 0
           WHERE id = ? OR shopify_order_id = ?`,
          [preservedPaymentStatus, targetId, targetId]
        );
      } catch (d1Err) {
        console.warn("D1 cancel update error on manual cancel:", d1Err);
      }

      // 4. Send official cancellation WhatsApp message to customer
      let customerPhone = ord.customer_phone;
      if (!customerPhone && ord.user_id) {
        try {
          const userRows = await executeD1Query<any>(
            "SELECT phone, name FROM users WHERE id = ? LIMIT 1",
            [ord.user_id]
          );
          if (userRows && userRows.length > 0) {
            customerPhone = userRows[0].phone || "";
            if (!ord.customer_name) ord.customer_name = userRows[0].name;
            ord.customer_phone = customerPhone;
          }
        } catch {}
      }
      if (customerPhone) {
        try {
          await sendOrderCancellationRefundWhatsApp({
            customerName: ord.customer_name || "Valued Customer",
            customerPhone,
            orderId: orderDisplayId,
            refundAmount: isPrepaid ? totalAmount : 0,
            isPrepaid: false,
            reason: reason || "Cancelled by Admin",
          });
        } catch (waErr) {
          console.warn("WhatsApp cancellation notification warning:", waErr);
        }
      }

      // 5. Send cancellation email if available
      const customerEmail = (ord.guest_email || ord.customer_email || "").trim();
      if (
        customerEmail &&
        !siteConfig.isSyntheticEmail(customerEmail)
      ) {
        try {
          await sendOrderCancellationEmail({
            orderId: orderDisplayId,
            customerName: ord.customer_name || "Valued Customer",
            customerEmail,
            totalAmount,
            isPrepaid: false,
            reason: cancelReason,
          });
        } catch (eErr) {
          console.warn("Email cancellation notification warning:", eErr);
        }
      }

      const successMsg = isPrepaid
        ? `Order #${orderDisplayId} cancelled. Customer can submit a Refund Request with UPI ID from My Orders.`
        : `Order #${orderDisplayId} cancelled successfully! Customer notified via WhatsApp.`;

      return NextResponse.json({
        success: true,
        order: updatedERP || ord,
        message: successMsg,
      });
    }

    // ========================================================
    // ACTION: LINK RELATED ORDERS (SAME CUSTOMER / SPLIT)
    // ========================================================
    if (body.action === "link_order") {
      const { order_id, target_order_id } = body;
      if (!order_id || !target_order_id) {
        return NextResponse.json(
          { success: false, error: "Both order_id and target_order_id are required" },
          { status: 400 }
        );
      }

      const orders = await getERPOrders();
      const norm = (val: string) => val.trim().toLowerCase().replace(/^#/, "");
      const source = orders.find(
        (o) => o.id === order_id || norm(o.shopify_order_id || "") === norm(order_id)
      );
      const target = orders.find(
        (o) => o.id === target_order_id || norm(o.shopify_order_id || "") === norm(target_order_id)
      );

      if (!source || !target) {
        return NextResponse.json(
          { success: false, error: "Could not find both orders to link" },
          { status: 404 }
        );
      }
      if (source.id === target.id) {
        return NextResponse.json(
          { success: false, error: "Cannot link an order to itself" },
          { status: 400 }
        );
      }

      const groupId =
        source.order_group_id ||
        target.order_group_id ||
        `GRP-${(source.shopify_order_id || source.id).replace(/^#/, "")}`;

      const updatedSource = await updateERPOrder(source.id, { order_group_id: groupId });
      const updatedTarget = await updateERPOrder(target.id, { order_group_id: groupId });

      return NextResponse.json({
        success: true,
        order_group_id: groupId,
        order: updatedSource || { ...source, order_group_id: groupId },
        linked_order: updatedTarget || { ...target, order_group_id: groupId },
        message: `Linked ${source.shopify_order_id || source.id} and ${target.shopify_order_id || target.id} under ${groupId}`,
      });
    }

    // ========================================================
    // ACTION: CREATE MANUAL ORDER (ADMIN)
    // ========================================================
    if (body.action === "create_manual_order") {
      const {
        customer_name,
        customer_phone,
        customer_email,
        shipping_address,
        city,
        postal_code,
        items,
        total_amount,
        shipping_cost,
        discount_amount,
        product_cost,
        payment_method,
        payment_status,
        delivery_status,
        whatsapp_mode, // "pre_confirmation" | "confirmed" | "none"
        advance_paid,
        balance_due,
        custom_order_id,
        order_source,
        advance_via,
        advance_utr,
        order_group_id,
      } = body;

      if (!customer_name || !customer_phone || !shipping_address) {
        return NextResponse.json(
          { success: false, error: "Customer name, phone number, and delivery address are required." },
          { status: 400 }
        );
      }

      const orderItems = Array.isArray(items) && items.length > 0 ? items : [
        {
          product_id: "manual-item",
          name: "Custom Product",
          price: Number(total_amount) || 999,
          quantity: 1,
          image: "/vl-logo-nobg.png",
        }
      ];

      // Auto-determine next monotonic order ID if not supplied, or validate uniqueness
      let targetOrderNum = (custom_order_id || "").trim();
      if (targetOrderNum) {
        if (!targetOrderNum.startsWith("#") && /^\d+$/.test(targetOrderNum)) {
          targetOrderNum = `#${targetOrderNum}`;
        }
        try {
          const dupRows = await executeD1Query<{ id: string }>(
            "SELECT id FROM orders WHERE LOWER(shopify_order_id) = LOWER(?) OR LOWER(id) = LOWER(?) LIMIT 1",
            [targetOrderNum, targetOrderNum]
          );
          if (dupRows && dupRows.length > 0) {
            return NextResponse.json(
              { success: false, error: `Order ID ${targetOrderNum} already exists.` },
              { status: 409 }
            );
          }
        } catch {}
      } else {
        targetOrderNum = await getNextOrderNumber();
      }

      const cleanPhone = (customer_phone || "").replace(/\D/g, "");
      const finalPhone = cleanPhone.length === 10 ? `+91 ${cleanPhone}` : (customer_phone.startsWith("+") ? customer_phone : `+${customer_phone}`);

      const fullAddress = [shipping_address, city, postal_code].filter(Boolean).join(", ");
      const finalTotal = Number(total_amount) || 0;
      const finalShipCost = shipping_cost !== undefined ? Number(shipping_cost) : 0;
      const finalProdCost = product_cost !== undefined && product_cost !== "" ? Number(product_cost) : undefined;
      const isCod = isCodPaymentMethod(payment_method || "Cash on Delivery");

      const isConfirmedMode = whatsapp_mode === "confirmed";
      const isPreConfirmMode = whatsapp_mode === "pre_confirmation";
      const confirmToken = `tok_${Math.random().toString(36).substring(2, 10)}${Date.now().toString(36)}`;

      const orderId = `ord_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

      const newOrder = await createERPOrder({
        id: orderId,
        shopify_order_id: targetOrderNum,
        customer_name: customer_name.trim(),
        customer_phone: finalPhone,
        guest_email: (customer_email || "").trim(),
        shipping_address: fullAddress,
        total_amount: finalTotal,
        shipping_cost: finalShipCost,
        ...(finalProdCost !== undefined ? { product_cost: finalProdCost } : {}),
        discount_amount: Number(discount_amount || 0),
        payment_method: normalizePaymentMethod(isCod ? "Cash on Delivery" : (payment_method || "Prepaid")),
        payment_status: payment_status || (isCod ? "Pending" : "Completed"),
        advance_paid: advance_paid !== undefined ? Number(advance_paid) : (isCod ? 0 : finalTotal),
        balance_due: balance_due !== undefined ? Number(balance_due) : (isCod ? finalTotal : 0),
        delivery_status: (delivery_status as any) || "Processing",
        status: (delivery_status as any) || "Processing",
        whatsapp_confirm_status: isConfirmedMode ? "confirmed" : isPreConfirmMode ? "pending_whatsapp" : "not_sent",
        whatsapp_confirm_token: confirmToken,
        whatsapp_token_used: isConfirmedMode,
        ...(order_source ? { order_source } : { order_source: "Manual" }),
        ...(advance_via ? { advance_via } : {}),
        ...(advance_utr ? { advance_utr } : {}),
        ...(order_group_id ? { order_group_id } : {}),
        items: orderItems.map((it: any) => ({
          product_name: it.name || it.product_name,
          name: it.name || it.product_name,
          quantity: Number(it.quantity || 1),
          unit_price: Number(it.price || it.unit_price || 0),
          price: Number(it.price || it.unit_price || 0),
          product_id: it.product_id || it.id || "manual-item",
          image: it.image || it.poster_image || "/vl-logo-nobg.png",
          bundle_tier: it.bundle_tier,
          bundle_savings: it.bundle_savings,
          bundle_total: it.bundle_total,
          offer_label: it.offer_label,
        })),
      });

      // Synchronize address
      try {
        const { syncAddressFromOrder } = await import("@/lib/addressStore");
        await syncAddressFromOrder({
          customer_name,
          customer_email: customer_email || "",
          customer_phone: finalPhone,
          shipping_address,
          city: city || "",
          postal_code: postal_code || "",
          user_id: `guest_${cleanPhone || Date.now()}`,
        });
      } catch (e) {
        console.warn("Auto-sync address error on manual order:", e);
      }

      // Mark any matching active abandoned cart for this phone/email as recovered
      try {
        const { markAbandonedCartsRecovered } = await import("@/lib/abandonedCartService");
        await markAbandonedCartsRecovered(finalPhone || cleanPhone, orderId, customer_email);
      } catch {}

      // WhatsApp Notification if requested
      let waSent: boolean | null = null;
      if (isPreConfirmMode) {
        try {
          waSent = await sendOrderPreConfirmationWhatsApp({
            customerName: customer_name,
            customerPhone: finalPhone,
            orderId: targetOrderNum,
            totalAmount: finalTotal,
            paymentMethod: isCod ? "cod" : "prepaid",
            token: confirmToken,
            advancePaid: Number(advance_paid || 0),
            items: orderItems.map((it: any) => ({
              name: it.name || it.product_name,
              quantity: Number(it.quantity || 1),
              price: Number(it.price || it.unit_price || 0),
            })),
          });
          if (!waSent) {
            await updateERPOrder(orderId, { whatsapp_confirm_status: "wa_failed" });
            (newOrder as any).whatsapp_confirm_status = "wa_failed";
          }
        } catch (waErr) {
          console.warn("Manual order WA pre-confirm error:", waErr);
          await updateERPOrder(orderId, { whatsapp_confirm_status: "wa_failed" });
          (newOrder as any).whatsapp_confirm_status = "wa_failed";
        }
      } else if (isConfirmedMode) {
        try {
          waSent = await sendOrderConfirmationWhatsApp({
            customerName: customer_name,
            customerPhone: finalPhone,
            orderId: targetOrderNum,
            totalAmount: finalTotal,
            paymentMethod: isCod ? "cod" : "prepaid",
            advancePaid: Number(advance_paid || 0),
            shippingAddress: fullAddress,
            items: orderItems.map((it: any) => ({
              name: it.name || it.product_name,
              quantity: Number(it.quantity || 1),
              price: Number(it.price || it.unit_price || 0),
            })),
          });
          if (!waSent) {
            await updateERPOrder(orderId, { whatsapp_confirm_status: "wa_failed" });
            (newOrder as any).whatsapp_confirm_status = "wa_failed";
          }
        } catch (waErr) {
          console.warn("Manual order WA confirm error:", waErr);
          await updateERPOrder(orderId, { whatsapp_confirm_status: "wa_failed" });
          (newOrder as any).whatsapp_confirm_status = "wa_failed";
        }
      }

      return NextResponse.json({
        success: true,
        order: newOrder,
        wa_sent: waSent,
        message:
          waSent === false
            ? `Order ${targetOrderNum} created, but WhatsApp message failed to dispatch (marked WA Failed).`
            : `Order ${targetOrderNum} created successfully!`,
      });
    }

    // Default create ERP order
    const {
      customer_name,
      total_amount,
      payment_method,
      shipping_address,
      customer_phone,
      guest_email,
      items,
    } = body;

    if (!customer_name || total_amount === undefined) {
      return NextResponse.json(
        { success: false, error: "Missing customer_name or total_amount" },
        { status: 400 }
      );
    }

    const newOrder = await createERPOrder({
      customer_name,
      total_amount: Number(total_amount),
      payment_method: normalizePaymentMethod(payment_method || "Cash on Delivery"),
      shipping_address: shipping_address || "",
      customer_phone: customer_phone || "",
      guest_email: guest_email || "",
      items: items || [],
    });

    return NextResponse.json({ success: true, order: newOrder });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    let order_id: string | null = null;
    let clearAll = false;

    try {
      const body = await req.json();
      order_id = body.order_id || null;
      clearAll = body.clear_all === true || body.action === "clear_all";
    } catch {
      const { searchParams } = new URL(req.url);
      order_id = searchParams.get("order_id");
      clearAll = searchParams.get("clear_all") === "true";
    }

    if (clearAll) {
      const result = await clearAllOrders();
      return NextResponse.json({
        success: true,
        message: "All orders have been permanently cleared from database",
        ...result,
      });
    }

    if (order_id) {
      const ok = await deleteOrder(order_id);
      if (!ok) {
        return NextResponse.json(
          { success: false, error: `Failed to delete order ${order_id}` },
          { status: 500 }
        );
      }
      return NextResponse.json({
        success: true,
        message: `Order ${order_id} deleted successfully`,
      });
    }

    return NextResponse.json(
      { success: false, error: "Missing required parameter: clear_all or order_id" },
      { status: 400 }
    );
  } catch (err: any) {
    console.error("Error deleting orders:", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

