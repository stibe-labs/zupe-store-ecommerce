import { NextRequest, NextResponse } from "next/server";
import { getERPOrders, ERPOrder } from "@/lib/erpStore";
import { getOrders, OrderRecord } from "@/lib/orderStore";
import { siteConfig } from "@/config/siteConfig";
import { getAuthenticatedUser } from "@/lib/userAuth";

function maskTrackingOrderPII(ord: ERPOrder): ERPOrder {
  const rawName = String(ord.customer_name || "Customer").trim();
  const maskedName = rawName.length > 1 ? `${rawName[0]}***` : "Customer";
  const phoneDigits = String(ord.customer_phone || "").replace(/\D/g, "");
  const maskedPhone = phoneDigits.length >= 4 ? `******${phoneDigits.slice(-4)}` : "Verified";
  const addrParts = String(ord.shipping_address || "").split(",").map((s) => s.trim()).filter(Boolean);
  const maskedAddr = addrParts.length >= 2 ? addrParts.slice(-2).join(", ") : "India";

  const cloned: any = {
    ...ord,
    customer_name: maskedName,
    customer_phone: maskedPhone,
    guest_email: "",
    shipping_address: maskedAddr,
    razorpay_payment_id: undefined,
    razorpay_order_id: undefined,
    whatsapp_confirm_token: undefined,
  };
  return cloned as ERPOrder;
}

function isCallerVerifiedForOrder(
  auth: Awaited<ReturnType<typeof getAuthenticatedUser>>,
  ord: ERPOrder,
  queryLower: string,
  queryDigits: string
): boolean {
  if (auth.isAdmin) return true;
  const oEmail = (ord.guest_email || (ord as any).customer_email || "").toLowerCase().trim();
  const oPhone10 = (ord.customer_phone || "").replace(/\D/g, "").slice(-10);

  if (auth.authenticated && auth.user) {
    const uEmail = (auth.user.email || "").toLowerCase().trim();
    const uPhone10 = (auth.user.phone || "").replace(/\D/g, "").slice(-10);
    if ((uEmail && oEmail && uEmail === oEmail) || (uPhone10 && oPhone10 && uPhone10 === oPhone10)) {
      return true;
    }
  }
  // If caller looked up by matching full email or 10-digit phone, they already possess that identifier
  if (oEmail && queryLower === oEmail) return true;
  if (oPhone10 && queryDigits.length >= 10 && queryDigits.slice(-10) === oPhone10) return true;
  return false;
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const query = (
      searchParams.get("query") ||
      searchParams.get("oid") ||
      searchParams.get("orderId") ||
      searchParams.get("order_id") ||
      searchParams.get("id") ||
      searchParams.get("awb") ||
      ""
    ).trim();

    if (!query) {
      return NextResponse.json(
        { success: false, error: "Please enter an Order ID, AWB Tracking Number, Phone, or Email." },
        { status: 400 }
      );
    }

    const qLower = query.toLowerCase();
    const cleanNoHash = qLower.replace(/^#/, "");
    const cleanNoOrd = cleanNoHash.replace(/^ord_/, "");
    const digitsOnly = query.replace(/\D/g, "");

    const auth = await getAuthenticatedUser(req);

    // 1. Check ERP Orders (exact ID / AWB / email / full-phone match only; no loose substring fuzzing)
    const erpOrders = await getERPOrders();

    const matchedErp = erpOrders.filter((o) => {
      const oId = (o.id || "").toLowerCase();
      const shopifyId = (o.shopify_order_id || "").toLowerCase();
      const shopifyClean = shopifyId.replace(/^#/, "");
      const oIdClean = oId.replace(/^ord_/, "");
      const awb = (o.shiprocket_awb || "").toLowerCase();
      const email = (o.guest_email || "").toLowerCase();
      const phone10 = (o.customer_phone || "").replace(/\D/g, "").slice(-10);

      if (oId === qLower || oIdClean === cleanNoOrd || oIdClean === cleanNoHash) return true;
      if (shopifyId === qLower || shopifyClean === cleanNoHash || shopifyClean === cleanNoOrd) return true;
      if (awb && awb === qLower) return true;
      if (email && email === qLower) return true;
      if (phone10 && digitsOnly.length >= 10 && digitsOnly.slice(-10) === phone10) return true;

      return false;
    });

    let liveTracking: any = null;

    if (matchedErp.length > 0) {
      const target = matchedErp[0];
      const isPendingPlaceholder = (awbVal: string) =>
        !awbVal ||
        awbVal.startsWith("SR-AWB-") ||
        awbVal.startsWith("SR-") ||
        awbVal.startsWith("TEMP-") ||
        awbVal.toUpperCase().includes("PENDING");

      let rawAwb = (target.shiprocket_awb || (target as any).tracking_number || "").trim();
      let isGenuineAwb = Boolean(rawAwb && !isPendingPlaceholder(rawAwb));

      // If no genuine AWB yet, check Shiprocket directly by Order ID in case courier was assigned in Shiprocket dashboard
      if (!isGenuineAwb && target.delivery_status !== "Cancelled" && target.status !== "Cancelled") {
        try {
          const { syncOrderFromShiprocketByOrderId } = await import("@/lib/shiprocketService");
          const synced = await syncOrderFromShiprocketByOrderId(target);
          if (synced.synced) {
            if (synced.awb) {
              target.shiprocket_awb = synced.awb;
              rawAwb = synced.awb;
              isGenuineAwb = Boolean(rawAwb && !isPendingPlaceholder(rawAwb));
            }
            if (synced.courier_partner) target.courier_partner = synced.courier_partner;
            if (synced.delivery_status) target.delivery_status = synced.delivery_status;
            if (synced.status) target.status = synced.status;
          }
        } catch (syncErr) {
          console.warn("Shiprocket order lookup sync error:", syncErr);
        }
      }

      if (isGenuineAwb) {
        try {
          const { getShiprocketLiveTracking } = await import("@/lib/shiprocketService");
          liveTracking = await getShiprocketLiveTracking(rawAwb);
          if (
            liveTracking?.success &&
            !liveTracking.isPending &&
            !liveTracking.isSimulated
          ) {
            let hasChanged = false;
            const updates: Partial<ERPOrder> = {};
            if (liveTracking.delivery_status && liveTracking.delivery_status !== target.delivery_status) {
              target.delivery_status = liveTracking.delivery_status;
              updates.delivery_status = liveTracking.delivery_status;
              hasChanged = true;
            }
            if (liveTracking.courier_name && liveTracking.courier_name !== target.courier_partner) {
              target.courier_partner = liveTracking.courier_name;
              updates.courier_partner = liveTracking.courier_name;
              hasChanged = true;
            }
            if (hasChanged) {
              try {
                const { updateERPOrder } = await import("@/lib/erpStore");
                await updateERPOrder(target.id, updates);
              } catch (saveErr) {
                console.warn("Could not persist tracking update:", saveErr);
              }
            }
          }
        } catch (e) {
          console.warn("Live track fetch error:", e);
        }
      }

      // Ensure items are completely normalized with name, product_name, price, unit_price
      if (Array.isArray(target.items)) {
        target.items = target.items.map((it: any) => {
          const name = it.product_name || it.name || it.title || "Turkiye Jam (3 Sachet Pack)";
          const quantity = Number(it.quantity || it.units || 1);
          const price = Number(it.unit_price ?? it.price ?? it.selling_price ?? (target.total_amount ? Math.round(target.total_amount / quantity) : 1099)) || 1099;
          return {
            ...it,
            name,
            product_name: name,
            quantity,
            price,
            unit_price: price,
            total_price: Number(it.total_price ?? (price * quantity)),
            image: it.image || it.poster_image || "/tj/turkiye-jam-3-strips.png",
          };
        });
      }

      // If order is newly placed or processing, ensure delivery_status truthfully stays "Processing"
      const currentStatus = (target.status || "").toLowerCase();
      if (
        !target.delivery_status ||
        target.delivery_status === "Processing" ||
        currentStatus === "processing" ||
        currentStatus === "pending" ||
        currentStatus === "confirmed"
      ) {
        if (!isGenuineAwb) {
          target.delivery_status = "Processing";
          if (target.courier_partner?.toLowerCase().includes("pending") || target.courier_partner?.toLowerCase().includes("delhivery")) {
            target.courier_partner = "";
          }
        }
      }

      const sanitizedErp = matchedErp.map((ord) =>
        isCallerVerifiedForOrder(auth, ord, qLower, digitsOnly) ? ord : maskTrackingOrderPII(ord)
      );

      return NextResponse.json(
        {
          success: true,
          source: "erp",
          order: sanitizedErp[0],
          orders: sanitizedErp,
          live_tracking: liveTracking,
          checked_at: new Date().toISOString(),
        },
        {
          headers: {
            "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0",
          },
        }
      );
    }

    // 2. Check Storefront Orders Fallback (exact ID / email / full 10-digit phone only)
    const storefrontOrders = getOrders();
    const matchedStorefront = storefrontOrders.filter((o) => {
      const oId = (o.id || "").toLowerCase();
      const oIdClean = oId.replace(/^ord_/, "");
      const email = (o.customer_email || "").toLowerCase();
      const phone10 = (o.customer_phone || "").replace(/\D/g, "").slice(-10);

      if (oId === qLower || oIdClean === cleanNoOrd || oIdClean === cleanNoHash) return true;
      if (email && email === qLower) return true;
      if (phone10 && digitsOnly.length >= 10 && digitsOnly.slice(-10) === phone10) return true;

      return false;
    });

    if (matchedStorefront.length > 0) {
      // Map to consistent structure
      const mappedOrders: ERPOrder[] = matchedStorefront.map((so) => ({
        id: so.id,
        shopify_order_id: `#${so.id.slice(-4).toUpperCase()}`,
        customer_name: so.customer_name,
        customer_phone: so.customer_phone || "+91 98000 00000",
        guest_email: so.customer_email,
        total_amount: so.total_amount,
        product_cost: Math.round(so.total_amount * 0.45),
        shipping_cost: 80,
        rto_shipping_charge: 0,
        ad_spend_attributed: 120,
        net_profit: Math.round(so.total_amount * 0.35),
        status: so.order_status === "delivered" ? "Delivered" : so.order_status === "shipped" ? "In Transit" : "Processing",
        payment_method: so.payment_method === "Credit Card" ? "Prepaid" : so.payment_method,
        payment_status: so.payment_status === "paid" ? "Completed" : "Pending",
        shipping_address: `${so.shipping_address}, ${so.city} ${so.postal_code}`,
        shiprocket_awb: (so as any).shiprocket_awb || (so as any).tracking_number || "",
        courier_partner: (so as any).courier_partner || "",
        delivery_status:
          so.order_status === "delivered"
            ? "Delivered"
            : so.order_status === "shipped"
            ? "In Transit"
            : "Processing",
        ndr_status: "None",
        rto_status: "None",
        remittance_status: so.payment_status === "paid" ? "Settled" : "Pending",
        created_at: so.created_at,
        items: so.items.map((it) => ({
          product_name: it.name,
          quantity: it.quantity,
          unit_price: it.price,
          product_id: it.product_id,
          image: it.image,
        })),
      }));

      const target = mappedOrders[0];
      const rawAwb = (target.shiprocket_awb || (target as any).tracking_number || "").trim();
      const isGenuineAwb =
        rawAwb &&
        !rawAwb.startsWith("SR-AWB-") &&
        !rawAwb.startsWith("SR-") &&
        !rawAwb.startsWith("TEMP-") &&
        !rawAwb.toUpperCase().includes("PENDING");

      if (isGenuineAwb) {
        try {
          const { getShiprocketLiveTracking } = await import("@/lib/shiprocketService");
          liveTracking = await getShiprocketLiveTracking(rawAwb);
          if (
            liveTracking?.success &&
            !liveTracking.isPending &&
            !liveTracking.isSimulated &&
            Array.isArray(liveTracking.activities) &&
            liveTracking.activities.length > 0
          ) {
            if (liveTracking.delivery_status) target.delivery_status = liveTracking.delivery_status;
            if (liveTracking.courier_name) target.courier_partner = liveTracking.courier_name;
          }
        } catch (e) {
          console.warn("Live track fetch error on storefront order:", e);
        }
      }

      if (!isGenuineAwb && target.delivery_status === "Processing") {
        target.courier_partner = "";
      }

      const sanitizedStorefront = mappedOrders.map((ord) =>
        isCallerVerifiedForOrder(auth, ord, qLower, digitsOnly) ? ord : maskTrackingOrderPII(ord)
      );

      return NextResponse.json({
        success: true,
        source: "storefront",
        order: sanitizedStorefront[0],
        orders: sanitizedStorefront,
        live_tracking: liveTracking,
      });
    }



    return NextResponse.json(
      {
        success: false,
        error: `No order found matching "${query}". Please verify your Order ID (e.g. #VD-1001), AWB, or 10-digit mobile number.`,
        suggestions: [
          "Check the order confirmation SMS or email sent at the time of purchase.",
          "Ensure you entered the 10-digit mobile number used during checkout.",
          "Newly placed orders may take up to 10-15 minutes to reflect in courier tracking systems.",
        ],
        support_whatsapp: `https://wa.me/${siteConfig.whatsappNumber}?text=${encodeURIComponent(
          `Hi Vittal Digital, I need help tracking my order with query "${query}".`
        )}`,
        support_phone: siteConfig.supportPhone,
      },
      { status: 404 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to look up tracking details" },
      { status: 500 }
    );
  }
}
