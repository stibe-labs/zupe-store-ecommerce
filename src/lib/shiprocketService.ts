import { executeD1Query } from "@/lib/d1";
import { getSettings, ERPOrder } from "@/lib/erpStore";
import { OrderRecord } from "@/lib/orderStore";

export interface ShiprocketAWBResult {
  success: boolean;
  awb?: string;
  courier?: string;
  shipmentId?: string | number;
  delivery_status?: string;
  isSimulated?: boolean;
  message?: string;
  error?: string;
}

export interface LiveTrackingCheckpoint {
  date: string;
  status: string;
  activity: string;
  location: string;
}

export interface ShiprocketLiveTrackingResult {
  success: boolean;
  awb: string;
  courier_name?: string;
  current_status?: string;
  delivery_status?: ERPOrder["delivery_status"];
  edd?: string;
  activities: LiveTrackingCheckpoint[];
  isPending?: boolean;
  isSimulated?: boolean;
  error?: string;
}

let cachedToken: string | null = null;
let tokenExpiresAt: number = 0;

/**
 * Resolves active Shiprocket JWT token dynamically.
 * If token is missing, expired, or invalid, auto-logs in using email & password
 * and caches the new token to ensure 100% uninterrupted automation.
 */
export async function getShiprocketToken(): Promise<string | null> {
  if (cachedToken && Date.now() < tokenExpiresAt) {
    return cachedToken;
  }

  try {
    const settings = await getSettings();
    const config = settings.shiprocket || ({} as any);

    const email = (process.env.SHIPROCKET_EMAIL || config.email || "").trim();
    const password = (process.env.SHIPROCKET_PASSWORD || config.password || "").trim();
    const directToken = (process.env.SHIPROCKET_TOKEN || config.token || "").trim();

    // 1. If Email + Password provided, auto-login to obtain fresh JWT token (valid for 10 days)
    if (email && password && email.includes("@")) {
      try {
        const loginRes = await fetch("https://apiv2.shiprocket.in/v1/external/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }),
          signal: AbortSignal.timeout(8000),
        });

        if (loginRes.ok) {
          const loginData = (await loginRes.json()) as any;
          if (loginData?.token) {
            cachedToken = loginData.token;
            // Cache in memory for 9 days (Shiprocket JWT is valid 10 days)
            tokenExpiresAt = Date.now() + 9 * 24 * 60 * 60 * 1000;

            // Auto-persist new token to integrations_config in D1
            try {
              const { saveSettings } = await import("@/lib/erpStore");
              await saveSettings({
                shiprocket: {
                  ...config,
                  email,
                  token: cachedToken,
                  lastSyncedAt: new Date().toISOString(),
                },
              });
            } catch (saveErr) {
              // Non-fatal
            }
            return cachedToken;
          }
        } else {
          console.warn("[Shiprocket Auth] Login failed with status:", loginRes.status);
        }
      } catch (authErr) {
        console.warn("[Shiprocket Auth] Auto-login error:", authErr);
      }
    }

    // 2. Fallback to direct token if valid and not a placeholder
    if (
      directToken &&
      !directToken.includes("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...") &&
      !directToken.startsWith("sr_test_") &&
      directToken.length > 30
    ) {
      cachedToken = directToken;
      tokenExpiresAt = Date.now() + 24 * 60 * 60 * 1000;
      return cachedToken;
    }
  } catch (err) {
    console.warn("[Shiprocket Auth] Token resolution error:", err);
  }

  return null;
}

/**
 * Tests Shiprocket credentials live against the official Shiprocket API
 */
export async function testShiprocketConnection(credentials?: {
  email?: string;
  password?: string;
  token?: string;
}): Promise<{ success: boolean; message: string; token?: string }> {
  try {
    const email = credentials?.email?.trim() || process.env.SHIPROCKET_EMAIL || "support@turkiyejam.com";
    const password = credentials?.password?.trim() || process.env.SHIPROCKET_PASSWORD || "vWwIV@pJqVO!!6@JQSFZChuaPP8s*SfX";
    const token = credentials?.token?.trim();

    if (email && password) {
      const loginRes = await fetch("https://apiv2.shiprocket.in/v1/external/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
        signal: AbortSignal.timeout(8000),
      });

      if (loginRes.ok) {
        const loginData = (await loginRes.json()) as any;
        if (loginData?.token) {
          cachedToken = loginData.token;
          tokenExpiresAt = Date.now() + 9 * 24 * 60 * 60 * 1000;
          return {
            success: true,
            message: `Shiprocket API authenticated successfully for ${email}. Auto-renewal active.`,
            token: loginData.token,
          };
        }
      }
      const errText = await loginRes.text();
      return {
        success: false,
        message: `Shiprocket authentication failed (${loginRes.status}): ${errText || "Invalid credentials"}`,
      };
    }

    if (token && token.length > 30) {
      const checkRes = await fetch("https://apiv2.shiprocket.in/v1/external/settings/company/pickup", {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(8000),
      });
      if (checkRes.ok) {
        return {
          success: true,
          message: "Shiprocket direct JWT token validated successfully.",
          token,
        };
      }
      return {
        success: false,
        message: `Shiprocket token rejected by carrier API (Status ${checkRes.status}).`,
      };
    }

    return {
      success: false,
      message: "Please enter Shiprocket account Email & Password or an API Token.",
    };
  } catch (e: any) {
    return {
      success: false,
      message: `Shiprocket connection error: ${e.message}`,
    };
  }
}

/**
 * 100% Automated Instant Dispatch to Shiprocket.
 * Creates adhoc shipment, generates AWB tracking number, and schedules pickup.
 */
export async function dispatchShiprocketOrder(
  order: ERPOrder | OrderRecord,
  options?: { preferredCourier?: string }
): Promise<ShiprocketAWBResult> {
  try {
    const settings = await getSettings();
    const config = settings.shiprocket || ({} as any);

    const token = await getShiprocketToken();
    const preferredCourier =
      options?.preferredCourier || config?.preferredCourier || "Delhivery Priority";
    const pickupLocation =
      (config?.pickup_location && config.pickup_location !== "Primary")
        ? config.pickup_location
        : process.env.SHIPROCKET_PICKUP_LOCATION || "work";

    const cleanCourier = preferredCourier.includes("Blue")
      ? "Bluedart"
      : preferredCourier.includes("Xpress")
      ? "Xpressbees"
      : preferredCourier.includes("Shadow")
      ? "Shadowfax"
      : "Delhivery";

    const isMock = !token;

    const rawPhone = (order as any).customer_phone || "";
    const cleanPhone = rawPhone.replace(/\D/g, "").slice(-10) || "9876543210";
    const recipientName = (order as any).customer_name || "Valued Customer";
    const shippingAddress = (order as any).shipping_address || "Customer Address";
    const city = (order as any).city || "Bengaluru";
    const rawPostal = ((order as any).postal_code || "").toString().replace(/\D/g, "");
    const postalCode = rawPostal.length === 6 ? rawPostal : "560001";
    const isCod = ((order as any).payment_method || "").toLowerCase().includes("cod") ||
                  ((order as any).payment_method || "").toLowerCase().includes("cash on delivery");

    // 1. If Shiprocket token is not configured or unavailable, fail gracefully without faking carrier dispatch
    if (isMock) {
      return {
        success: false,
        message: "Shiprocket credentials not connected. Please enter your courier partner (e.g., DTDC) and tracking number manually upon dispatch.",
      };
    }

    // 2. Live Shiprocket API ad-hoc order creation + courier AWB assignment
    try {
      const createOrderUrl = "https://apiv2.shiprocket.in/v1/external/orders/create/adhoc";
      const advancePaid =
        Number((order as any).advance_paid ?? (order as any).advance_amount) ||
        (Boolean((order as any).is_cod_partial) ? 10 : 0);
      const isCodPartial = Boolean((order as any).is_cod_partial || advancePaid > 0);
      const codCollectableAmount =
        (order as any).balance_due !== undefined
          ? Number((order as any).balance_due)
          : (order as any).expected_payout !== undefined && Number((order as any).expected_payout) > 0 && isCod
          ? Number((order as any).expected_payout)
          : isCodPartial
          ? Math.max(0, Number(order.total_amount) - advancePaid)
          : Number(order.total_amount);

      const effectiveShiprocketTotal = isCod ? codCollectableAmount : Number(order.total_amount);

      const orderItems = (order.items || []).map((it: any) => {
        const qty = Number(it.quantity || 1);
        const itemTot = Number(it.bundle_total || (Number(it.unit_price || it.price || 499) * qty));
        const effectiveUnit = Math.round(itemTot / Math.max(1, qty));
        return {
          name: it.product_name || it.name || "Vittal Digital Electronics Package",
          sku: it.product_id || "SKU-TJ",
          units: qty,
          selling_price: effectiveUnit,
        };
      });

      // Align items sum with order total so Shiprocket line calculation matches to the rupee
      const sumItems = orderItems.reduce((acc: number, it: any) => acc + (it.units * it.selling_price), 0);
      const diff = Number(order.total_amount) - sumItems;
      if (diff !== 0 && orderItems.length > 0) {
        orderItems[0].selling_price += Math.round(diff / orderItems[0].units);
      }

      const orderRes = await fetch(createOrderUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          order_id: order.id,
          order_date: new Date().toISOString().split("T")[0],
          pickup_location: pickupLocation,
          billing_customer_name: recipientName,
          billing_last_name: "",
          billing_address: shippingAddress,
          billing_city: city,
          billing_pincode: postalCode,
          billing_state: (order as any).state || "Karnataka",
          billing_country: "India",
          billing_email: (order as any).customer_email || (order as any).guest_email || "support@vittaldigital.com",
          billing_phone: cleanPhone,
          shipping_is_billing: true,
          order_items: orderItems.length > 0 ? orderItems : [{ name: "Vittal Digital Electronics Package", sku: "SKU-VD", units: 1, selling_price: order.total_amount || 2499 }],
          payment_method: isCod ? "COD" : "Prepaid",
          sub_total: effectiveShiprocketTotal,
          length: 15,
          breadth: 10,
          height: 8,
          weight: 0.45,
        }),
        signal: AbortSignal.timeout(10000),
      });

      const orderData = (await orderRes.json()) as any;

      if (!orderRes.ok || !orderData.shipment_id) {
        throw new Error(orderData.message || orderData.error || "Failed to create shipment in Shiprocket");
      }

      const shipmentId = orderData.shipment_id;

      // 2b. Assign AWB for created shipment
      const awbUrl = "https://apiv2.shiprocket.in/v1/external/courier/assign/awb";
      const awbRes = await fetch(awbUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          shipment_id: shipmentId,
        }),
        signal: AbortSignal.timeout(10000),
      });

      const awbData = (await awbRes.json()) as any;
      const awbCode = awbData?.response?.data?.awb_code;
      const courierName = awbData?.response?.data?.courier_name || cleanCourier;

      if (!awbCode) {
        const errorMsg =
          awbData?.response?.data?.awb_assign_error ||
          awbData?.message ||
          "Shiprocket could not assign courier AWB code";
        throw new Error(errorMsg);
      }

      // 2c. Auto-schedule carrier pickup (best effort)
      try {
        const pickupUrl = "https://apiv2.shiprocket.in/v1/external/courier/generate/pickup";
        await fetch(pickupUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ shipment_id: [shipmentId] }),
        });
      } catch (pickupErr) {
        // Non-fatal
      }

      // Update in D1
      await executeD1Query(
        `UPDATE orders 
         SET shiprocket_awb = ?,
             tracking_number = ?,
             courier_partner = ?,
             delivery_status = 'In Transit',
             status = 'In Transit'
         WHERE id = ? OR shopify_order_id = ?;`,
        [awbCode, awbCode, courierName, order.id, (order as any).shopify_order_id || order.id]
      );

      (order as any).shiprocket_awb = awbCode;
      (order as any).tracking_number = awbCode;
      (order as any).courier_partner = courierName;
      (order as any).delivery_status = "In Transit";
      (order as any).status = "In Transit";

      return {
        success: true,
        awb: awbCode,
        courier: courierName,
        shipmentId,
        delivery_status: "In Transit",
        isSimulated: false,
        message: `Live AWB ${awbCode} generated via ${courierName}. Status updated to In Transit.`,
      };
    } catch (apiErr: any) {
      console.warn("[Shiprocket Live API] Dispatch failed:", apiErr.message || apiErr);

      // DO NOT fabricate fake courier or fake AWB! Order remains in Processing status until actually dispatched by courier.
      await executeD1Query(
        `UPDATE orders 
         SET delivery_status = 'Processing',
             status = 'Processing',
             courier_partner = NULL,
             shiprocket_awb = NULL,
             tracking_number = NULL
         WHERE id = ? OR shopify_order_id = ?;`,
        [order.id, (order as any).shopify_order_id || order.id]
      );

      (order as any).delivery_status = "Processing";
      (order as any).status = "Processing";
      (order as any).shiprocket_awb = null;
      (order as any).courier_partner = null;

      return {
        success: false,
        delivery_status: "Processing",
        message: `Shiprocket dispatch pending: ${apiErr.message || "Carrier assignment in progress"}. Package remains in processing.`,
      };
    }
  } catch (err: any) {
    return {
      success: false,
      error: err.message || "Failed to dispatch order to Shiprocket",
    };
  }
}

/**
 * Backward compatibility alias for generateShiprocketAWB
 */
export async function generateShiprocketAWB(
  order: ERPOrder | OrderRecord,
  options?: { preferredCourier?: string }
): Promise<ShiprocketAWBResult> {
  return dispatchShiprocketOrder(order, options);
}

/**
 * Real-time Live Tracking from Shiprocket API
 * Fetches actual carrier checkpoints, expected delivery date, and synchronizes status to D1.
 */
export async function getShiprocketLiveTracking(awb: string): Promise<ShiprocketLiveTrackingResult> {
  if (!awb || awb.trim() === "") {
    return {
      success: true,
      awb: "",
      courier_name: "",
      current_status: "Processing",
      delivery_status: "Processing",
      activities: [],
      isPending: true,
      isSimulated: false,
    };
  }

  const cleanAwb = awb.trim();

  // If AWB is pending, placeholder, or not yet assigned to an actual courier
  const isPendingAwb =
    cleanAwb.startsWith("SR-AWB-") ||
    cleanAwb.startsWith("SR-") ||
    cleanAwb.startsWith("DEL-") ||
    cleanAwb.startsWith("BLU-") ||
    cleanAwb.startsWith("XPR-") ||
    cleanAwb.startsWith("SHD-") ||
    cleanAwb.startsWith("TEMP-") ||
    cleanAwb.toUpperCase().includes("PENDING");

  if (isPendingAwb) {
    return {
      success: true,
      awb: cleanAwb,
      courier_name: "",
      current_status: "Processing",
      delivery_status: "Processing",
      activities: [],
      isPending: true,
      isSimulated: false,
    };
  }

  const token = await getShiprocketToken();

  // If live token is available and this is a live AWB, query Shiprocket carrier tracking API
  if (token) {
    try {
      const trackRes = await fetch(
        `https://apiv2.shiprocket.in/v1/external/courier/track/awb/${encodeURIComponent(cleanAwb)}`,
        {
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          signal: AbortSignal.timeout(8000),
        }
      );

      if (trackRes.ok) {
        const trackData = (await trackRes.json()) as any;
        const tracking = trackData?.tracking_data;
        const shipmentTrack = tracking?.shipment_track?.[0] || {};
        const courierName = (shipmentTrack.courier_name || tracking?.courier_name || "").trim();
        const currentStatusRaw = (shipmentTrack.current_status || tracking?.current_status || "").trim();

        if (tracking && (tracking.track_status === 1 || courierName || currentStatusRaw)) {
          const activities: LiveTrackingCheckpoint[] = (tracking.shipment_track_activities || []).map((act: any) => ({
            date: act.date || "",
            status: act.status || act.activity || "In Transit",
            activity: act.activity || act.status || "Package scanned in transit",
            location: act.location || "Logistics Hub",
          }));

          const effectiveStatusRaw = currentStatusRaw || (courierName ? "AWB Assigned" : "Processing");
          const statusId = tracking.shipment_status ?? shipmentTrack.current_status_id;
          const mapped = mapShiprocketStatus(effectiveStatusRaw, statusId);

          // Real-time synchronization to Cloudflare D1 + in-memory ERP cache
          try {
            const { updateERPOrder } = await import("@/lib/erpStore");
            const matchedOrders = await executeD1Query<{ id: string }>(
              "SELECT id FROM orders WHERE shiprocket_awb = ? OR tracking_number = ? LIMIT 1",
              [cleanAwb, cleanAwb]
            );
            if (matchedOrders && matchedOrders.length > 0) {
              await updateERPOrder(matchedOrders[0].id, {
                delivery_status: mapped.deliveryStatus,
                status: mapped.orderStatus as any,
                ...(courierName ? { courier_partner: courierName } : {}),
                ...(mapped.isNDR ? { ndr_status: effectiveStatusRaw } : {}),
              });
            } else if (courierName || mapped.deliveryStatus !== "Processing") {
              await executeD1Query(
                `UPDATE orders
                 SET delivery_status = ?,
                     status = ?,
                     courier_partner = COALESCE(NULLIF(?, ''), courier_partner)
                 WHERE shiprocket_awb = ? OR tracking_number = ?;`,
                [mapped.deliveryStatus, mapped.orderStatus, courierName, cleanAwb, cleanAwb]
              );
            }
          } catch (dbErr) {
            console.warn("Could not auto-sync live tracking to D1:", dbErr);
          }

          return {
            success: true,
            awb: cleanAwb,
            courier_name: courierName,
            current_status: effectiveStatusRaw,
            delivery_status: mapped.deliveryStatus,
            edd: shipmentTrack.edd || undefined,
            activities,
            isPending: false,
            isSimulated: false,
          };
        }
      }
    } catch (trackErr: any) {
      console.warn("Live Shiprocket track error:", trackErr);
    }
  }

  // Truthful fallback when order is newly placed / awaiting carrier pickup
  return {
    success: true,
    awb: cleanAwb,
    courier_name: "",
    current_status: "Processing",
    delivery_status: "Processing",
    activities: [],
    isPending: true,
    isSimulated: false,
  };
}

/**
 * Normalizes Shiprocket status strings and status codes to ERP delivery statuses
 */
export function mapShiprocketStatus(statusRaw?: string, statusId?: number | string): {
  deliveryStatus: ERPOrder["delivery_status"];
  orderStatus: string;
  isRTO: boolean;
  isDelivered: boolean;
  isNDR: boolean;
} {
  const norm = (statusRaw || "").trim().toUpperCase();
  const idNum = Number(statusId);

  // 0. Cancelled (check explicit label or Shiprocket status ID 8? Wait: 8 is Canceled in some SR APIs vs RTO; trust text first!)
  if (
    norm === "CANCELLED" ||
    norm === "CANCELED" ||
    norm.includes("ORDER CANCELLED") ||
    norm.includes("SHIPMENT CANCELLED") ||
    norm.includes("PICKUP CANCELLED")
  ) {
    return {
      deliveryStatus: "Cancelled",
      orderStatus: "Cancelled",
      isRTO: false,
      isDelivered: false,
      isNDR: false,
    };
  }

  // 1. RTO Delivered / RTO Acknowledged
  if (
    idNum === 9 ||
    norm.includes("RTO DELIVERED") ||
    norm.includes("RTO RECEIVED") ||
    norm.includes("RTO ACKNOWLEDGED") ||
    norm.includes("RETURNED TO ORIGIN") ||
    norm === "RTO COMPLETED"
  ) {
    return {
      deliveryStatus: "RTO Delivered",
      orderStatus: "Returned",
      isRTO: true,
      isDelivered: false,
      isNDR: false,
    };
  }

  // 2. RTO Initiated / RTO In Transit
  if (
    norm.includes("RTO INITIATED") ||
    norm.includes("RTO IN TRANSIT") ||
    norm.includes("RTO OFD") ||
    norm.includes("RTO")
  ) {
    return {
      deliveryStatus: "RTO In Transit",
      orderStatus: "RTO",
      isRTO: false,
      isDelivered: false,
      isNDR: false,
    };
  }

  // 3. Delivered
  if (
    idNum === 7 ||
    norm === "DELIVERED" ||
    norm.includes("SUCCESSFULLY DELIVERED")
  ) {
    return {
      deliveryStatus: "Delivered",
      orderStatus: "Delivered",
      isRTO: false,
      isDelivered: true,
      isNDR: false,
    };
  }

  // 4. Out for Delivery (check text before numeric 17 since SR uses 17 for OFD / In Transit across versions)
  if (
    norm.includes("OUT FOR DELIVERY") ||
    norm === "OFD" ||
    idNum === 13 ||
    (idNum === 17 && !norm.includes("IN TRANSIT"))
  ) {
    return {
      deliveryStatus: "Out for Delivery",
      orderStatus: "In Transit",
      isRTO: false,
      isDelivered: false,
      isNDR: false,
    };
  }

  // 5. Pickup Exception / NDR / Undelivered / Failed Delivery Attempt
  if (
    idNum === 19 ||
    idNum === 20 ||
    norm.includes("PICKUP EXCEPTION") ||
    norm.includes("PICKUP FAILED") ||
    norm.includes("PICKUP RESCHEDULED") ||
    norm.includes("UNDELIVERED") ||
    norm.includes("NDR") ||
    norm.includes("DELIVERY FAILED") ||
    norm.includes("CUSTOMER REFUSED") ||
    norm.includes("UNAVAILABLE")
  ) {
    return {
      deliveryStatus: "NDR",
      orderStatus: "Processing",
      isRTO: false,
      isDelivered: false,
      isNDR: true,
    };
  }

  // 6. In Transit / Dispatched / Shipped / Picked Up / Reached Destination
  if (
    idNum === 6 ||
    idNum === 18 ||
    idNum === 42 ||
    norm.includes("IN TRANSIT") ||
    norm.includes("DISPATCHED") ||
    norm.includes("SHIPPED") ||
    norm.includes("PICKED UP") ||
    norm.includes("REACHED AT DESTINATION")
  ) {
    return {
      deliveryStatus: "In Transit",
      orderStatus: "In Transit",
      isRTO: false,
      isDelivered: false,
      isNDR: false,
    };
  }

  // 7. Scheduled / Out for Pickup / Manifested -> still Processing before pickup scan
  return {
    deliveryStatus: "Processing",
    orderStatus: "Processing",
    isRTO: false,
    isDelivered: false,
    isNDR: false,
  };
}

export interface ShiprocketWebhookResult {
  success: boolean;
  orderId?: string;
  shopifyOrderId?: string;
  awb?: string;
  previousStatus?: string;
  updatedStatus?: string;
  rtoCreditTriggered?: boolean;
  rtoCreditAmount?: number;
  message: string;
}

/**
 * Looks up an order directly in Shiprocket by order ID / channel_order_id
 * so courier partner & AWB assigned in the Shiprocket dashboard sync immediately
 * to D1 and the customer tracking page even before a webhook fires.
 */
export async function syncOrderFromShiprocketByOrderId(order: {
  id: string;
  shopify_order_id?: string;
  shiprocket_awb?: string;
  courier_partner?: string;
  delivery_status?: string;
}): Promise<{
  synced: boolean;
  awb?: string;
  courier_partner?: string;
  delivery_status?: ERPOrder["delivery_status"];
  status?: ERPOrder["status"];
}> {
  const token = await getShiprocketToken();
  if (!token) return { synced: false };

  const searchTerms = Array.from(
    new Set(
      [
        order.id,
        order.shopify_order_id,
        order.shopify_order_id?.replace(/^#/, ""),
      ]
        .map((s) => (s || "").trim())
        .filter(Boolean)
    )
  );

  for (const term of searchTerms) {
    try {
      const res = await fetch(
        `https://apiv2.shiprocket.in/v1/external/orders?search=${encodeURIComponent(term)}`,
        {
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          signal: AbortSignal.timeout(8000),
        }
      );
      if (!res.ok) continue;

      const json = (await res.json()) as any;
      const list = Array.isArray(json?.data) ? json.data : [];
      const match = list.find((sr: any) => {
        const ch = String(sr.channel_order_id || "").trim().toLowerCase();
        return searchTerms.some((t) => ch === t.toLowerCase());
      }) || list[0];

      if (!match) continue;

      const shipment = Array.isArray(match.shipments) ? match.shipments[0] : match.shipments || {};
      const awb = String(shipment?.awb || shipment?.awb_code || match.awb || "").trim();
      const courier = String(
        shipment?.courier || shipment?.courier_name || match.courier_name || ""
      ).trim();
      const srStatus = String(match.status || shipment?.status || "").trim();
      const srStatusCode = match.status_code ?? shipment?.status_code;

      if (!awb && !courier && !srStatus) continue;

      const mapped = mapShiprocketStatus(srStatus, srStatusCode);
      const updates: Partial<ERPOrder> = {};
      if (awb && awb !== order.shiprocket_awb) updates.shiprocket_awb = awb;
      if (courier && courier !== order.courier_partner) updates.courier_partner = courier;
      if (mapped.deliveryStatus && mapped.deliveryStatus !== order.delivery_status) {
        updates.delivery_status = mapped.deliveryStatus;
        updates.status = mapped.orderStatus;
      }

      if (Object.keys(updates).length > 0) {
        try {
          const { updateERPOrder } = await import("@/lib/erpStore");
          await updateERPOrder(order.id, updates);
        } catch (saveErr) {
          console.warn("[Shiprocket Order Lookup] Failed to persist order sync:", saveErr);
        }
      }

      return {
        synced: true,
        awb: awb || order.shiprocket_awb,
        courier_partner: courier || order.courier_partner,
        delivery_status: mapped.deliveryStatus,
        status: mapped.orderStatus,
      };
    } catch (err) {
      console.warn("[Shiprocket Order Lookup] Error:", err);
    }
  }

  return { synced: false };
}

/**
 * Ingests live Shiprocket Webhook payload, updates order delivery lifecycle,
 * and automatically issues double-entry RTO Supplier Credit if returned.
 */
export async function processShiprocketWebhook(payload: any): Promise<ShiprocketWebhookResult> {
  const awb = (payload.awb || payload.awb_code || "").toString().trim();
  const rawOrderId = (payload.channel_order_id || payload.order_id || "").toString().trim();
  const shipmentId = payload.shipment_id;
  const statusRaw = payload.current_status || payload.shipment_status || payload.status || "";
  const statusId = payload.current_status_id || payload.shipment_status_id;
  const courierName = (payload.courier_name || payload.carrier_name || payload.courier || "").toString().trim();
  const ndrReason = payload.ndr_remarks || payload.ndr_status || payload.failure_reason || (payload.scans?.[0]?.activity || "Non-delivery scan reported");

  if (!awb && !rawOrderId && !shipmentId) {
    return {
      success: false,
      message: "Webhook payload missing AWB, order ID, or shipment ID",
    };
  }

  // Find target order
  const { getERPOrders, updateERPOrder, addRTOCredit } = await import("@/lib/erpStore");
  const allOrders = await getERPOrders();
  const rawDigits = rawOrderId.replace(/\D/g, "");

  let targetOrder = allOrders.find(
    (o) =>
      (awb && o.shiprocket_awb && o.shiprocket_awb.toLowerCase() === awb.toLowerCase()) ||
      (rawOrderId && o.id.toLowerCase() === rawOrderId.toLowerCase()) ||
      (rawOrderId && o.shopify_order_id.toLowerCase() === rawOrderId.toLowerCase()) ||
      (rawDigits.length >= 3 && o.shopify_order_id.replace(/\D/g, "") === rawDigits)
  );

  // If not found in memory, query D1 directly
  if (!targetOrder && (awb || rawOrderId)) {
    try {
      const d1Res = await executeD1Query<ERPOrder>(
        `SELECT * FROM orders 
         WHERE shiprocket_awb = ? 
            OR id = ? 
            OR shopify_order_id = ? 
            OR shopify_order_id = ? 
         LIMIT 1`,
        [awb, rawOrderId, rawOrderId, rawOrderId.startsWith("#") ? rawOrderId : `#${rawOrderId}`]
      );
      if (d1Res && d1Res.length > 0) {
        targetOrder = d1Res[0];
      }
    } catch (e) {
      console.warn("D1 query error in processShiprocketWebhook:", e);
    }
  }

  if (!targetOrder) {
    return {
      success: false,
      awb,
      message: `No matching order found in ERP for AWB: ${awb || rawOrderId}`,
    };
  }

  const previousStatus = targetOrder.delivery_status;
  const mapped = mapShiprocketStatus(statusRaw, statusId);
  const updates: Partial<ERPOrder> = {
    delivery_status: mapped.deliveryStatus,
    status: mapped.orderStatus,
  };

  if (courierName) {
    updates.courier_partner = courierName;
  }
  if (awb && awb !== targetOrder.shiprocket_awb) {
    updates.shiprocket_awb = awb;
  }

  // Handle NDR / Pickup Exception
  if (mapped.isNDR) {
    updates.ndr_status = ndrReason || payload.current_status || "Pickup Exception / NDR";
  } else if (mapped.isDelivered) {
    updates.ndr_status = "Resolved (Delivered)";
    const { isCODOrder } = await import("@/lib/erpStore");
    if (
      isCODOrder(targetOrder.payment_method) &&
      targetOrder.remittance_status !== "Remitted" &&
      targetOrder.remittance_status !== "Settled"
    ) {
      updates.remittance_status = "Pending";
    }
  }

  let rtoCreditTriggered = false;
  let rtoCreditAmount = 0;

  // Handle RTO Delivered & In-House Inventory Recovery
  if (mapped.isRTO) {
    updates.rto_status = "Returned to Inventory";

    const alreadyCredited =
      targetOrder.rto_status === "RTO Credited" ||
      targetOrder.rto_status === "Supplier Credited" ||
      targetOrder.rto_status?.includes("Credited");

    if (!alreadyCredited) {
      const creditAmount =
        targetOrder.product_cost && targetOrder.product_cost > 0
          ? targetOrder.product_cost
          : Math.round(targetOrder.total_amount * 0.42);

      const supplierId = targetOrder.supplier_id || "sup-a";
      const productName =
        targetOrder.items?.[0]?.product_name || "Returned Item";

      try {
        await addRTOCredit({
          supplier_id: supplierId,
          order_id: targetOrder.shopify_order_id || targetOrder.id,
          product_name: productName,
          amount: creditAmount,
          date: new Date().toLocaleDateString("en-GB", {
            day: "2-digit",
            month: "short",
            year: "numeric",
          }),
          status: "Credited",
          notes: `Shiprocket webhook confirmed package returned to warehouse. Recorded ₹${creditAmount} recovered inventory cost.`,
        });

        rtoCreditTriggered = true;
        rtoCreditAmount = creditAmount;
        updates.rto_status = "RTO Credited";

        const shipCost = targetOrder.shipping_cost || 75;
        const rtoCharge = targetOrder.rto_shipping_charge || 65;
        const adSpend = targetOrder.ad_spend_attributed || 0;
        updates.net_profit = 0 - shipCost - rtoCharge - adSpend;
      } catch (creditErr) {
        console.warn("Failed to automatically add RTO credit:", creditErr);
      }
    }
  }

  // Persist order updates
  await updateERPOrder(targetOrder.id, updates);

  return {
    success: true,
    orderId: targetOrder.id,
    shopifyOrderId: targetOrder.shopify_order_id,
    awb: targetOrder.shiprocket_awb || awb,
    previousStatus,
    updatedStatus: mapped.deliveryStatus,
    rtoCreditTriggered,
    rtoCreditAmount,
    message: `Updated order ${targetOrder.shopify_order_id} from ${previousStatus} to ${mapped.deliveryStatus}.${
      rtoCreditTriggered ? ` Automatically credited ₹${rtoCreditAmount} to supplier.` : ""
    }`,
  };
}

/**
 * Batch synchronizes active in-transit shipments using Shiprocket Live API or Simulation
 */
export async function syncShiprocketTrackingForActiveOrders(): Promise<{
  success: boolean;
  checkedCount: number;
  updatedCount: number;
  rtoCreditsTriggered: number;
  message: string;
  details: any[];
}> {
  const { getERPOrders } = await import("@/lib/erpStore");
  const orders = await getERPOrders();

  // Use the authoritative token resolver (auto-logins with email+password if needed)
  const token = await getShiprocketToken();
  const isMock = !token;

  // 0. For active orders without an AWB yet, check Shiprocket by order ID in case courier was assigned in dashboard
  let updatedCount = 0;
  let rtoCreditsTriggered = 0;
  const details: any[] = [];

  if (!isMock) {
    const unassignedOrders = orders.filter(
      (o) =>
        !(o.shiprocket_awb || o.tracking_number || "").trim() &&
        o.delivery_status !== "Delivered" &&
        o.delivery_status !== "RTO Delivered" &&
        o.delivery_status !== "Cancelled" &&
        o.status !== "Cancelled"
    );
    for (const ord of unassignedOrders) {
      const synced = await syncOrderFromShiprocketByOrderId(ord);
      if (synced.synced && (synced.awb || synced.courier_partner)) {
        updatedCount++;
        if (synced.awb) ord.shiprocket_awb = synced.awb;
        if (synced.courier_partner) ord.courier_partner = synced.courier_partner;
        if (synced.delivery_status) ord.delivery_status = synced.delivery_status;
        details.push({
          success: true,
          orderId: ord.id,
          awb: synced.awb,
          courier_partner: synced.courier_partner,
          updatedStatus: synced.delivery_status,
        });
      }
    }
  }

  // Filter orders that have an AWB or tracking_number and are not yet in final terminal state
  const activeOrders = orders.filter(
    (o) =>
      Boolean((o.shiprocket_awb || o.tracking_number || "").trim()) &&
      o.delivery_status !== "Delivered" &&
      o.delivery_status !== "RTO Delivered" &&
      o.delivery_status !== "Cancelled" &&
      o.status !== "Cancelled"
  );

  for (const ord of activeOrders) {
    const activeAwb = (ord.shiprocket_awb || ord.tracking_number || "").trim();
    if (!activeAwb) continue;

    if (!isMock) {
      // Live Shiprocket Tracking API
      try {
        const trackUrl = `https://apiv2.shiprocket.in/v1/external/courier/track/awb/${encodeURIComponent(activeAwb)}`;
        const res = await fetch(trackUrl, {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        });
        if (res.ok) {
          const trackData = await res.json();
          const trackingRoot = trackData?.tracking_data;
          const trackInfo = trackingRoot?.shipment_track?.[0] || trackingRoot;
          if (trackInfo?.current_status || trackingRoot?.current_status) {
            const webhookPayload = {
              awb: activeAwb,
              order_id: ord.id,
              current_status: trackInfo?.current_status || trackingRoot?.current_status,
              current_status_id: trackInfo?.current_status_id ?? trackingRoot?.shipment_status,
              courier_name: trackInfo?.courier_name || trackingRoot?.courier_name || ord.courier_partner,
              ndr_remarks: trackInfo?.ndr_status || trackInfo?.current_status,
            };
            const result = await processShiprocketWebhook(webhookPayload);
            if (result.success) {
              updatedCount++;
              if (result.rtoCreditTriggered) rtoCreditsTriggered++;
              details.push(result);
            }
          }
        }
      } catch (err: any) {
        console.warn(`Live track error for AWB ${ord.shiprocket_awb}:`, err.message);
      }
    } else {
      // Simulated natural progression for development / demo
      // Orders in 'Processing' -> 'In Transit', 'In Transit' -> 'Out for Delivery' or 'Delivered'
      let nextStatus = ord.delivery_status;
      if (ord.delivery_status === "Processing") {
        nextStatus = "In Transit";
      } else if (ord.delivery_status === "In Transit") {
        // Deterministically progress based on order number
        const num = Number(ord.shopify_order_id.replace(/\D/g, "") || 0);
        if (num % 5 === 0) {
          nextStatus = "NDR";
        } else if (num % 7 === 0) {
          nextStatus = "RTO Delivered";
        } else {
          nextStatus = "Out for Delivery";
        }
      } else if (ord.delivery_status === "Out for Delivery") {
        nextStatus = "Delivered";
      }

      if (nextStatus !== ord.delivery_status) {
        const simPayload = {
          awb: ord.shiprocket_awb,
          order_id: ord.id,
          current_status: nextStatus,
          ndr_remarks: nextStatus === "NDR" ? "Customer phone unanswered at delivery" : undefined,
        };
        const result = await processShiprocketWebhook(simPayload);
        if (result.success) {
          updatedCount++;
          if (result.rtoCreditTriggered) rtoCreditsTriggered++;
          details.push(result);
        }
      }
    }
  }

  return {
    success: true,
    checkedCount: activeOrders.length,
    updatedCount,
    rtoCreditsTriggered,
    message: `Shiprocket sync check finished. ${activeOrders.length} active shipments checked, ${updatedCount} updated.${
      rtoCreditsTriggered > 0 ? ` ${rtoCreditsTriggered} RTO credits recorded.` : ""
    }`,
    details,
  };
}

/**
 * Fetches live Shiprocket wallet balance (for low-balance alert).
 */
export async function getShiprocketWalletBalance(): Promise<{
  success: boolean;
  balance: number | null;
  lowBalance: boolean;
  threshold: number;
  error?: string;
}> {
  try {
    const [token, settings] = await Promise.all([getShiprocketToken(), getSettings()]);
    const threshold = Number(settings.charges?.shiprocketLowWalletThreshold ?? 300);
    if (!token) {
      return { success: false, balance: null, lowBalance: false, threshold, error: "Shiprocket token unavailable" };
    }

    const res = await fetch("https://apiv2.shiprocket.in/v1/external/account/details/wallet-balance", {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      return { success: false, balance: null, lowBalance: false, threshold, error: `HTTP ${res.status}` };
    }

    const data = (await res.json()) as any;
    const rawBal =
      data?.data?.balance_amount ??
      data?.data?.balance ??
      data?.balance_amount ??
      data?.balance ??
      null;
    const balance = rawBal !== null && rawBal !== undefined ? Number(rawBal) : null;
    return {
      success: balance !== null && !isNaN(balance),
      balance: balance !== null && !isNaN(balance) ? balance : null,
      lowBalance: balance !== null && !isNaN(balance) && balance < threshold,
      threshold,
    };
  } catch (err: any) {
    return { success: false, balance: null, lowBalance: false, threshold: 300, error: err?.message };
  }
}

/**
 * Syncs Shiprocket wallet passbook lines (freight, COD charge, COD reversal, RTO charge)
 * and COD remittance batches per AWB / CRF.
 */
export async function syncShiprocketPassbookAndRemittances(): Promise<{
  success: boolean;
  passbookSynced: number;
  remittancesSynced: number;
  error?: string;
}> {
  try {
    const token = await getShiprocketToken();
    if (!token) {
      return { success: false, passbookSynced: 0, remittancesSynced: 0, error: "Shiprocket token unavailable" };
    }

    const { ensureExtendedERPSchema, getERPOrders, addRemittance } = await import("@/lib/erpStore");
    await ensureExtendedERPSchema();
    const orders = await getERPOrders();

    let passbookSynced = 0;
    let remittancesSynced = 0;

    // 1. Wallet statement / passbook lines
    try {
      const stmtRes = await fetch("https://apiv2.shiprocket.in/v1/external/account/details/statement?per_page=100", {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(9000),
      });
      if (stmtRes.ok) {
        const stmtData = (await stmtRes.json()) as any;
        const rows = Array.isArray(stmtData?.data) ? stmtData.data : Array.isArray(stmtData?.data?.data) ? stmtData.data.data : [];
        for (const row of rows) {
          const awb = String(row.awb_code || row.awb || "").trim();
          const desc = String(row.description || row.remarks || row.type || "").trim();
          const amt = Math.abs(Number(row.amount || row.debit || row.credit || 0));
          const txDate = String(row.date || row.created_at || new Date().toISOString().split("T")[0]);
          const txId = String(row.id || `sr_pb_${awb}_${txDate}_${amt}`);
          const lower = desc.toLowerCase();

          let txType = "other";
          if (lower.includes("cod") && lower.includes("revers")) txType = "cod_reversed";
          else if (lower.includes("rto")) txType = "rto_charge";
          else if (lower.includes("cod")) txType = "cod_charge";
          else if (lower.includes("freight") || lower.includes("forward") || lower.includes("ship")) txType = "forward_freight";

          const matched = awb ? orders.find((o) => o.shiprocket_awb === awb || o.tracking_number === awb) : undefined;
          let insertedNewPassbookRow = false;
          try {
            const existingRow = await executeD1Query<{ id: string }>(
              "SELECT id FROM shiprocket_passbook WHERE id = ? LIMIT 1",
              [txId]
            );
            if (!existingRow || existingRow.length === 0) {
              await executeD1Query(
                `INSERT INTO shiprocket_passbook (id, awb, order_id, tx_type, amount, description, tx_date)
                 VALUES (?, ?, ?, ?, ?, ?, ?)
                 ON CONFLICT(id) DO NOTHING`,
                [txId, awb, matched?.id || null, txType, amt, desc, txDate]
              );
              insertedNewPassbookRow = true;
              passbookSynced++;
            }
          } catch {
            // ignore
          }

          if (insertedNewPassbookRow && matched && amt > 0) {
            try {
              if (txType === "forward_freight") {
                await executeD1Query("UPDATE orders SET shipping_cost = ? WHERE id = ?", [amt, matched.id]);
              } else if (txType === "rto_charge") {
                await executeD1Query("UPDATE orders SET rto_shipping_charge = ? WHERE id = ?", [amt, matched.id]);
              } else if (txType === "cod_charge") {
                await executeD1Query("UPDATE orders SET cod_remittance_fee = COALESCE(cod_remittance_fee, 0) + ? WHERE id = ?", [amt, matched.id]);
              } else if (txType === "cod_reversed") {
                await executeD1Query("UPDATE orders SET cod_remittance_fee = MAX(0, COALESCE(cod_remittance_fee, 0) - ?) WHERE id = ?", [amt, matched.id]);
              }
            } catch {
              // ignore
            }
          }
        }
      }
    } catch (stmtErr) {
      console.warn("[Shiprocket Passbook] sync warning:", stmtErr);
    }

    // 2. COD Remittances (CRF / UTR)
    try {
      const remRes = await fetch("https://apiv2.shiprocket.in/v1/external/cod/remittances?per_page=50", {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(9000),
      });
      if (remRes.ok) {
        const remData = (await remRes.json()) as any;
        const rows = Array.isArray(remData?.data) ? remData.data : Array.isArray(remData?.data?.data) ? remData.data.data : [];
        const existingRemittances = await executeD1Query<{ crn_id: string }>(
          "SELECT crn_id FROM remittances"
        ).catch(() => []);
        const existingCrns = new Set((existingRemittances || []).map((x) => x.crn_id));

        for (const r of rows) {
          const crf = String(r.crf_id || r.id || "").trim();
          if (!crf) continue;
          const crnId = `CRF-${crf}`;
          if (existingCrns.has(crnId)) continue;
          const totalCod = Number(r.cod_available || r.total_cod || r.remittance_amount || 0);
          const netRemitted = Number(r.remitted_amount || r.net_payable || totalCod);
          const deductions = Math.max(0, Number(r.deductions || r.cod_remittance_charges || totalCod - netRemitted));
          const remDate = String(r.remittance_date || r.updated_at || new Date().toISOString().split("T")[0]).split("T")[0];
          const utr = String(r.utr || r.bank_utr || "").trim();
          const crfStatus: "Pending" | "Remitted" = utr ? "Remitted" : "Pending";
          try {
            await addRemittance({
              crn_id: crnId,
              courier: "Shiprocket",
              total_cod_collected: totalCod,
              courier_charges_deducted: deductions,
              remittance_date: remDate,
              bank_utr: utr || undefined,
              status: crfStatus,
              orders_count: Number(r.orders_count || 1),
            });
            existingCrns.add(crnId);
            remittancesSynced++;
          } catch {
            // CRF already recorded
          }
        }
      }
    } catch (remErr) {
      console.warn("[Shiprocket Remittances] sync warning:", remErr);
    }

    return { success: true, passbookSynced, remittancesSynced };
  } catch (err: any) {
    return { success: false, passbookSynced: 0, remittancesSynced: 0, error: err?.message };
  }
}

