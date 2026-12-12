import { executeD1Query } from "@/lib/d1";
import { getSettings, ERPOrder, isCodPaymentMethod } from "@/lib/erpStore";
import { OrderRecord } from "@/lib/orderStore";

export interface ShiprocketAWBResult {
  success: boolean;
  awb?: string;
  courier?: string;
  shipmentId?: string | number;
  shipping_cost?: number;
  delivery_status?: string;
  isSimulated?: boolean;
  message?: string;
  error?: string;
}

function extractFreightCharge(obj: any): number | undefined {
  if (!obj || typeof obj !== "object") return undefined;
  const candidates = [
    obj.freight_charges,
    obj.freight_charge,
    obj.shipping_charges,
    obj.charges?.freight_charges,
    obj.charges?.total_charges,
    obj.applied_weight_amount,
  ];
  for (const raw of candidates) {
    if (raw === undefined || raw === null || raw === "") continue;
    const val = Number(raw);
    if (Number.isFinite(val) && val > 0) {
      return Math.round(val * 100) / 100;
    }
  }
  return undefined;
}

async function fetchShipmentFreightCharge(
  token: string,
  shipmentId: string | number
): Promise<number | undefined> {
  try {
    const res = await fetch(
      `https://apiv2.shiprocket.in/v1/external/shipments/${encodeURIComponent(String(shipmentId))}`,
      {
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        signal: AbortSignal.timeout(6000),
      }
    );
    if (!res.ok) return undefined;
    const data = (await res.json()) as any;
    return extractFreightCharge(data?.data || data);
  } catch {
    return undefined;
  }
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
    const email = credentials?.email?.trim() || process.env.SHIPROCKET_EMAIL || "";
    const password = credentials?.password?.trim() || process.env.SHIPROCKET_PASSWORD || "";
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
      const advancePaid = Number((order as any).advance_paid) || (Boolean((order as any).is_cod_partial) ? 10 : 0);
      const isCodPartial = Boolean((order as any).is_cod_partial || advancePaid > 0);
      const codCollectableAmount = (order as any).balance_due !== undefined
        ? Number((order as any).balance_due)
        : (isCodPartial ? Math.max(0, Number(order.total_amount) - (advancePaid || 10)) : Number(order.total_amount));

      const effectiveShiprocketTotal = isCod ? codCollectableAmount : Number(order.total_amount);

      const orderItems = (order.items || []).map((it: any) => {
        const qty = Number(it.quantity || 1);
        const itemTot = Number(it.bundle_total || (Number(it.unit_price || it.price || 499) * qty));
        const effectiveUnit = Math.round(itemTot / Math.max(1, qty));
        return {
          name: it.product_name || it.name || "Vittal Lifestyle Curated Package",
          sku: it.product_id || "SKU-VL",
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
          billing_email: (order as any).customer_email || (order as any).guest_email || "support@vittallifestyle.com",
          billing_phone: cleanPhone,
          shipping_is_billing: true,
          order_items: orderItems.length > 0 ? orderItems : [{ name: "Vittal Lifestyle Curated Package", sku: "SKU-VL", units: 1, selling_price: order.total_amount || 899 }],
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

      // Resolve actual freight charge from AWB response or Shipments endpoint
      let freightCharge = extractFreightCharge(awbData?.response?.data);
      if (freightCharge === undefined && shipmentId) {
        freightCharge = await fetchShipmentFreightCharge(token, shipmentId);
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
      if (freightCharge !== undefined) {
        const newNetProfit =
          Number(order.total_amount || 0) -
          Number((order as any).product_cost || 0) -
          freightCharge -
          Number((order as any).rto_shipping_charge || 0) -
          Number((order as any).ad_spend_attributed || 0);

        await executeD1Query(
          `UPDATE orders 
           SET shiprocket_awb = ?,
               tracking_number = ?,
               courier_partner = ?,
               shipping_cost = ?,
               net_profit = ?,
               delivery_status = 'In Transit',
               status = 'In Transit'
           WHERE id = ? OR shopify_order_id = ?;`,
          [awbCode, awbCode, courierName, freightCharge, newNetProfit, order.id, (order as any).shopify_order_id || order.id]
        );
        (order as any).shipping_cost = freightCharge;
        (order as any).net_profit = newNetProfit;
      } else {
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
      }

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
        shipping_cost: freightCharge,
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
 * Automatically pushes and adds an order to Shiprocket when confirmed.
 * Appears under Shiprocket Dashboard -> Orders -> New.
 * Safely creates the order even if wallet balance is 0 (AWB generation can occur after recharge).
 */
export async function syncOrderToShiprocket(
  order: ERPOrder | OrderRecord,
  options?: { preferredCourier?: string; autoAssignAWB?: boolean }
): Promise<{
  success: boolean;
  order_id?: number | string;
  shipment_id?: number | string;
  awb?: string;
  message: string;
}> {
  try {
    const settings = await getSettings();
    const config = settings.shiprocket || ({} as any);

    if (config.isActive === false || config.autoSync === false) {
      return { success: false, message: "Shiprocket integration is disabled in settings." };
    }

    const token = await getShiprocketToken();
    if (!token) {
      return { success: false, message: "Shiprocket credentials not connected. Please enter API User in settings." };
    }

    const pickupLocation =
      config?.pickup_location && config.pickup_location !== "Primary"
        ? config.pickup_location
        : process.env.SHIPROCKET_PICKUP_LOCATION || "Primary";

    const rawPhone = (order as any).customer_phone || "";
    const cleanPhone = rawPhone.replace(/\D/g, "").slice(-10) || "9876543210";
    const recipientName = (order as any).customer_name || "Valued Customer";
    const shippingAddress = (order as any).shipping_address || "Customer Address";

    let city = (order as any).city || "";
    let postalCode = ((order as any).postal_code || "").toString().replace(/\D/g, "");
    const state = (order as any).state || "Karnataka";

    if (!postalCode || postalCode.length !== 6) {
      const pinMatch = shippingAddress.match(/\b\d{6}\b/);
      if (pinMatch) postalCode = pinMatch[0];
      else postalCode = "560001";
    }
    if (!city) {
      const parts = shippingAddress.split(",").map((s: string) => s.trim());
      if (parts.length >= 2) {
        city = parts[parts.length - 2].replace(/\d+/g, "").trim() || "Bengaluru";
      } else {
        city = "Bengaluru";
      }
    }

    const isCod =
      ((order as any).payment_method || "").toLowerCase().includes("cod") ||
      ((order as any).payment_method || "").toLowerCase().includes("cash on delivery");

    const advancePaid = Number((order as any).advance_paid) || 0;
    const codCollectableAmount =
      (order as any).balance_due !== undefined
        ? Number((order as any).balance_due)
        : isCod
        ? Math.max(0, Number(order.total_amount) - advancePaid)
        : Number(order.total_amount);

    const effectiveShiprocketTotal = isCod ? codCollectableAmount : Number(order.total_amount);

    const orderItems = (order.items || []).map((it: any) => {
      const qty = Number(it.quantity || 1);
      const itemTot = Number(it.bundle_total || Number(it.unit_price || it.price || 499) * qty);
      const effectiveUnit = Math.round(itemTot / Math.max(1, qty));
      return {
        name: it.product_name || it.name || "Vittal Lifestyle Package",
        sku: it.product_id || "SKU-VL",
        units: qty,
        selling_price: effectiveUnit,
      };
    });

    const sumItems = orderItems.reduce((acc: number, it: any) => acc + it.units * it.selling_price, 0);
    const diff = Number(order.total_amount) - sumItems;
    if (diff !== 0 && orderItems.length > 0) {
      orderItems[0].selling_price += Math.round(diff / orderItems[0].units);
    }

    const createOrderUrl = "https://apiv2.shiprocket.in/v1/external/orders/create/adhoc";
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
        billing_state: state,
        billing_country: "India",
        billing_email: (order as any).customer_email || (order as any).guest_email || "support@vittallifestyle.com",
        billing_phone: cleanPhone,
        shipping_is_billing: true,
        order_items:
          orderItems.length > 0
            ? orderItems
            : [{ name: "Vittal Lifestyle Package", sku: "SKU-VL", units: 1, selling_price: order.total_amount || 899 }],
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
    if (!orderRes.ok || !orderData.order_id) {
      throw new Error(orderData.message || orderData.error || `Shiprocket error (${orderRes.status})`);
    }

    const shiprocketOrderId = orderData.order_id;
    const shipmentId = orderData.shipment_id;

    let awbCode: string | undefined = undefined;
    if (options?.autoAssignAWB && shipmentId) {
      try {
        const awbUrl = "https://apiv2.shiprocket.in/v1/external/courier/assign/awb";
        const awbRes = await fetch(awbUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ shipment_id: shipmentId }),
          signal: AbortSignal.timeout(8000),
        });
        const awbData = (await awbRes.json()) as any;
        awbCode = awbData?.response?.data?.awb_code;
        if (awbCode) {
          await executeD1Query(
            `UPDATE orders 
             SET shiprocket_awb = ?,
                 tracking_number = ?,
                 delivery_status = 'In Transit'
             WHERE id = ? OR shopify_order_id = ?;`,
            [awbCode, awbCode, order.id, (order as any).shopify_order_id || order.id]
          );
        }
      } catch (awbErr) {
        console.warn("[Shiprocket AWB Assignment Deferred]:", awbErr);
      }
    }

    return {
      success: true,
      order_id: shiprocketOrderId,
      shipment_id: shipmentId,
      awb: awbCode,
      message: `Order added to Shiprocket successfully (Order ID: ${shiprocketOrderId}${awbCode ? `, AWB: ${awbCode}` : ""})`,
    };
  } catch (err: any) {
    console.warn("[Shiprocket Order Sync Error]:", err.message || err);
    return {
      success: false,
      message: `Failed to add order to Shiprocket: ${err.message}`,
    };
  }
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
        if (tracking && tracking.track_status === 1) {
          const shipmentTrack = tracking.shipment_track?.[0] || {};
          const activities: LiveTrackingCheckpoint[] = (tracking.shipment_track_activities || []).map((act: any) => ({
            date: act.date || "",
            status: act.status || act.activity || "In Transit",
            activity: act.activity || act.status || "Package scanned in transit",
            location: act.location || "Logistics Hub",
          }));

          const courierName = shipmentTrack.courier_name || tracking.courier_name || "";
          const currentStatusRaw = shipmentTrack.current_status || tracking.current_status || "In Transit";
          const statusId = tracking.shipment_status;
          const mapped = mapShiprocketStatus(currentStatusRaw, statusId);

          // Real-time synchronization to Cloudflare D1
          try {
            await executeD1Query(
              `UPDATE orders
               SET delivery_status = ?,
                   status = ?,
                   courier_partner = ?
               WHERE shiprocket_awb = ? OR tracking_number = ?;`,
              [mapped.deliveryStatus, mapped.orderStatus, courierName, cleanAwb, cleanAwb]
            );
          } catch (dbErr) {
            console.warn("Could not auto-sync live tracking to D1:", dbErr);
          }

          return {
            success: true,
            awb: cleanAwb,
            courier_name: courierName,
            current_status: currentStatusRaw,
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

  // 1. RTO Delivered / RTO Acknowledged (text check first, then explicit numeric codes)
  if (
    norm.includes("RTO DELIVERED") ||
    norm.includes("RTO RECEIVED") ||
    norm.includes("RTO ACKNOWLEDGED") ||
    norm.includes("RETURNED TO ORIGIN") ||
    norm === "RTO COMPLETED" ||
    (!norm && (idNum === 9 || idNum === 10 || idNum === 14))
  ) {
    return {
      deliveryStatus: "RTO Delivered",
      orderStatus: "Returned",
      isRTO: true,
      isDelivered: false,
      isNDR: false,
    };
  }

  // 2. RTO Initiated vs RTO In Transit
  if (norm.includes("RTO INITIATED") || (!norm && idNum === 9)) {
    return {
      deliveryStatus: "RTO Initiated",
      orderStatus: "RTO",
      isRTO: false,
      isDelivered: false,
      isNDR: false,
    };
  }
  if (
    norm.includes("RTO IN TRANSIT") ||
    norm.includes("RTO OFD") ||
    norm.includes("RTO") ||
    (!norm && idNum === 8)
  ) {
    return {
      deliveryStatus: "RTO In Transit",
      orderStatus: "RTO",
      isRTO: false,
      isDelivered: false,
      isNDR: false,
    };
  }

  // 2b. Cancelled / Lost / Damaged
  if (
    norm.includes("CANCELED") ||
    norm.includes("CANCELLED") ||
    norm.includes("CANCELLATION REQUESTED") ||
    (!norm && (idNum === 5 || idNum === 8 || idNum === 16))
  ) {
    return {
      deliveryStatus: "Cancelled",
      orderStatus: "Cancelled",
      isRTO: false,
      isDelivered: false,
      isNDR: false,
    };
  }

  // 2c. Pickup Exception / Pickup Error / Pickup Rescheduled
  if (
    norm.includes("PICKUP EXCEPTION") ||
    norm.includes("PICKUP ERROR") ||
    norm.includes("PICKUP FAILED") ||
    norm.includes("PICKUP RESCHEDULED") ||
    idNum === 20 ||
    idNum === 15
  ) {
    return {
      deliveryStatus: "Pickup Exception",
      orderStatus: "Processing",
      isRTO: false,
      isDelivered: false,
      isNDR: false,
    };
  }

  // 2d. Awaiting Dispatch / Out For Pickup / AWB Assigned / Pickup Scheduled / Manifested
  if (
    norm.includes("AWAITING DISPATCH") ||
    norm.includes("OUT FOR PICKUP") ||
    norm.includes("PICKUP SCHEDULED") ||
    norm.includes("AWB ASSIGNED") ||
    norm.includes("LABEL GENERATED") ||
    norm.includes("MANIFEST") ||
    norm.includes("READY TO SHIP") ||
    idNum === 1 ||
    idNum === 19
  ) {
    return {
      deliveryStatus: "Awaiting Dispatch",
      orderStatus: "Processing",
      isRTO: false,
      isDelivered: false,
      isNDR: false,
    };
  }

  // 3. Delivered
  if (
    norm === "DELIVERED" ||
    norm.includes("SUCCESSFULLY DELIVERED") ||
    (!norm && idNum === 7)
  ) {
    return {
      deliveryStatus: "Delivered",
      orderStatus: "Delivered",
      isRTO: false,
      isDelivered: true,
      isNDR: false,
    };
  }

  // 4. Out for Delivery
  if (
    norm.includes("OUT FOR DELIVERY") ||
    norm.includes("OFD") ||
    (!norm && (idNum === 13 || idNum === 17))
  ) {
    return {
      deliveryStatus: "Out for Delivery",
      orderStatus: "In Transit",
      isRTO: false,
      isDelivered: false,
      isNDR: false,
    };
  }

  // 5. NDR / Undelivered / Failed Delivery Attempt
  if (
    norm.includes("UNDELIVERED") ||
    norm.includes("NDR") ||
    norm.includes("DELIVERY FAILED") ||
    norm.includes("CUSTOMER REFUSED") ||
    norm.includes("UNAVAILABLE") ||
    idNum === 21
  ) {
    return {
      deliveryStatus: "NDR",
      orderStatus: "Processing",
      isRTO: false,
      isDelivered: false,
      isNDR: true,
    };
  }

  // 6. In Transit / Shipped / Picked Up / Delayed
  if (
    norm.includes("IN TRANSIT") ||
    norm.includes("SHIPPED") ||
    norm.includes("DISPATCHED") ||
    norm.includes("PICKED UP") ||
    norm.includes("REACHED AT DESTINATION") ||
    norm.includes("DELAYED") ||
    idNum === 6 ||
    idNum === 17 ||
    idNum === 18 ||
    idNum === 22 ||
    idNum === 42
  ) {
    return {
      deliveryStatus: "In Transit",
      orderStatus: "In Transit",
      isRTO: false,
      isDelivered: false,
      isNDR: false,
    };
  }

  // Default fallback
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
 * Ingests live Shiprocket Webhook payload, updates order delivery lifecycle,
 * and automatically issues double-entry RTO Supplier Credit if returned.
 */
export async function processShiprocketWebhook(payload: any): Promise<ShiprocketWebhookResult> {
  const awb = (payload.awb || payload.awb_code || "").toString().trim();
  const rawOrderId = (payload.order_id || payload.channel_order_id || "").toString().trim();
  const shipmentId = payload.shipment_id;
  const statusRaw = payload.current_status || payload.shipment_status || payload.status || "";
  const statusId = payload.current_status_id || payload.shipment_status_id;
  const courierName = payload.courier_name || payload.carrier_name;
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

  let targetOrder = allOrders.find(
    (o) =>
      (awb && o.shiprocket_awb && o.shiprocket_awb.toLowerCase() === awb.toLowerCase()) ||
      (rawOrderId && o.id.toLowerCase() === rawOrderId.toLowerCase()) ||
      (rawOrderId && o.shopify_order_id.toLowerCase() === rawOrderId.toLowerCase()) ||
      (rawOrderId && o.shopify_order_id.replace(/\D/g, "") === rawOrderId.replace(/\D/g, ""))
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
  if (awb && !targetOrder.shiprocket_awb) {
    updates.shiprocket_awb = awb;
  }

  // Handle NDR
  if (mapped.isNDR) {
    updates.ndr_status = ndrReason;
  } else if (mapped.isDelivered) {
    updates.ndr_status = "Resolved (Delivered)";
    // If COD, set remittance status to Pending
    if (isCodPaymentMethod(targetOrder.payment_method) && targetOrder.remittance_status !== "Remitted") {
      updates.remittance_status = "Pending";
    }
  }

  let rtoCreditTriggered = false;
  let rtoCreditAmount = 0;

  // Self-stocked store: on RTO Delivered, inventory is restocked inside updateERPOrder (no external supplier credit)
  if (mapped.isRTO) {
    if (!targetOrder.rto_status || targetOrder.rto_status === "None" || targetOrder.rto_status === "-") {
      updates.rto_status = "Inventory Restocked";
    }
    const shipCost = Number(targetOrder.shipping_cost) || 0;
    const rtoCharge = Number(targetOrder.rto_shipping_charge) || 0;
    const adSpend = Number(targetOrder.ad_spend_attributed) || 0;
    updates.net_profit = 0 - shipCost - rtoCharge - adSpend;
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
  const { getERPOrders, updateERPOrder } = await import("@/lib/erpStore");
  const orders = await getERPOrders();

  // Use the authoritative token resolver (auto-logins with email+password if needed)
  const token = await getShiprocketToken();
  const isMock = !token;

  let updatedCount = 0;
  let rtoCreditsTriggered = 0;
  const details: any[] = [];
  const syncedOrderIds = new Set<string>();

  // Step 1: When live Shiprocket is connected, pull recent Shiprocket orders to sync AWB, courier & freight charges
  if (!isMock) {
    try {
      const srOrdersRes = await fetch(
        "https://apiv2.shiprocket.in/v1/external/orders?per_page=50",
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          signal: AbortSignal.timeout(10000),
        }
      );

      if (srOrdersRes.ok) {
        const srOrdersData = (await srOrdersRes.json()) as any;
        const srList: any[] = Array.isArray(srOrdersData?.data) ? srOrdersData.data : [];

        const byChannelId = new Map<string, any>();
        const byAwb = new Map<string, any>();
        for (const sr of srList) {
          if (sr.channel_order_id) {
            const norm = String(sr.channel_order_id).trim().toLowerCase();
            byChannelId.set(norm, sr);
            byChannelId.set(norm.replace(/^#/, ""), sr);
          }
          const shipment = Array.isArray(sr.shipments) ? sr.shipments[0] : sr.shipments;
          if (shipment?.awb) {
            byAwb.set(String(shipment.awb).trim().toLowerCase(), sr);
          }
        }

        for (const ord of orders) {
          if (ord.status === "Cancelled" || ord.delivery_status === "Cancelled") continue;

          const normId = String(ord.id || "").trim().toLowerCase();
          const normShopify = String(ord.shopify_order_id || "").trim().toLowerCase();
          const normShopifyBare = normShopify.replace(/^#/, "");
          const normAwb = String(ord.shiprocket_awb || "").trim().toLowerCase();

          const srOrder =
            byChannelId.get(normId) ||
            byChannelId.get(normShopify) ||
            byChannelId.get(normShopifyBare) ||
            (normAwb ? byAwb.get(normAwb) : undefined);

          if (!srOrder) continue;

          const shipment = Array.isArray(srOrder.shipments)
            ? srOrder.shipments[0]
            : srOrder.shipments;

          const srAwb = String(shipment?.awb || "").trim();
          const srCourier = String(shipment?.courier || "").trim();
          const srShipmentId = shipment?.id;
          let srFreight = extractFreightCharge(shipment) ?? extractFreightCharge(srOrder);
          if (srFreight === undefined && srShipmentId && srAwb) {
            srFreight = await fetchShipmentFreightCharge(token, srShipmentId);
          }

          const srStatusRaw = String(shipment?.current_status || shipment?.status || srOrder.status || "").trim();
          const srStatusId = shipment?.current_status_id || shipment?.status_code || srOrder.status_code;
          const srNdrRemark = String(shipment?.ndr_status || srOrder.ndr_status || "").trim();
          const mapped = srStatusRaw || srStatusId ? mapShiprocketStatus(srStatusRaw, srStatusId) : null;

          const orderUpdates: Partial<ERPOrder> = {};
          if (srAwb && srAwb !== ord.shiprocket_awb) {
            orderUpdates.shiprocket_awb = srAwb;
            orderUpdates.tracking_number = srAwb;
          }
          if (srCourier && srCourier !== ord.courier_partner) {
            orderUpdates.courier_partner = srCourier;
          }
          if (srFreight !== undefined && Number(ord.shipping_cost) !== srFreight) {
            orderUpdates.shipping_cost = srFreight;
            orderUpdates.net_profit =
              Number(ord.total_amount || 0) -
              Number(ord.product_cost || 0) -
              srFreight -
              Number(ord.rto_shipping_charge || 0) -
              Number(ord.ad_spend_attributed || 0);
          }
          if (
            mapped &&
            srStatusRaw.toUpperCase() !== "NEW" &&
            (mapped.deliveryStatus !== ord.delivery_status || mapped.orderStatus !== ord.status)
          ) {
            orderUpdates.delivery_status = mapped.deliveryStatus;
            orderUpdates.status = mapped.orderStatus;
            if (mapped.isNDR && srNdrRemark) {
              orderUpdates.ndr_status = srNdrRemark;
            }
          }

          if (Object.keys(orderUpdates).length > 0) {
            await updateERPOrder(ord.id, orderUpdates);
            updatedCount++;
            syncedOrderIds.add(ord.id);
            details.push({
              orderId: ord.id,
              shopifyOrderId: ord.shopify_order_id,
              awb: srAwb || ord.shiprocket_awb,
              courier: srCourier || ord.courier_partner,
              shipping_cost: srFreight ?? ord.shipping_cost,
              updatedFields: Object.keys(orderUpdates),
            });
          }
        }
      }
    } catch (srOrdersErr: any) {
      console.warn("Shiprocket orders list sync error:", srOrdersErr?.message || srOrdersErr);
    }
  }

  // Step 2: Track active orders that have an AWB and are not yet in final terminal state
  const activeOrders = orders.filter(
    (o) =>
      Boolean(o.shiprocket_awb) &&
      o.delivery_status !== "Delivered" &&
      o.delivery_status !== "RTO Delivered" &&
      o.delivery_status !== "Cancelled" &&
      o.status !== "Cancelled"
  );

  if (isMock) {
    return {
      success: false,
      checkedCount: 0,
      updatedCount: 0,
      rtoCreditsTriggered: 0,
      message: "Shiprocket credentials not configured — skipped live tracking sync (mock simulation disabled).",
      details: [],
    };
  }

  for (const ord of activeOrders) {
    if (!ord.shiprocket_awb) continue;

    // Live Shiprocket Tracking API
    try {
      const trackUrl = `https://apiv2.shiprocket.in/v1/external/courier/track/awb/${ord.shiprocket_awb}`;
      const res = await fetch(trackUrl, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });
      if (res.ok) {
        const trackData = await res.json();
        const trackInfo = trackData?.tracking_data?.shipment_track?.[0] || trackData?.tracking_data;
        if (trackInfo?.current_status) {
          const webhookPayload = {
            awb: ord.shiprocket_awb,
            order_id: ord.id,
            current_status: trackInfo.current_status,
            current_status_id: trackInfo.current_status_id,
            courier_name: trackInfo.courier_name || ord.courier_partner,
            ndr_remarks: trackInfo.ndr_status,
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
  }

  return {
    success: true,
    checkedCount: activeOrders.length,
    updatedCount,
    rtoCreditsTriggered,
    message: `Shiprocket sync finished. ${activeOrders.length} active shipments checked, ${updatedCount} updated.`,
    details,
  };
}

/**
 * Fetches live Shiprocket wallet balance (returns null if unavailable).
 */
export async function getShiprocketWalletBalance(): Promise<{
  success: boolean;
  balance: number | null;
  error?: string;
}> {
  const token = await getShiprocketToken();
  if (!token) {
    return { success: false, balance: null, error: "Shiprocket token unavailable" };
  }
  try {
    const res = await fetch("https://apiv2.shiprocket.in/v1/external/account/details/wallet-balance", {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
    });
    if (!res.ok) {
      return { success: false, balance: null, error: `HTTP ${res.status}` };
    }
    const data = await res.json();
    const raw =
      data?.data?.balance_amount ??
      data?.balance_amount ??
      data?.balance ??
      data?.wallet_balance;
    const num = Number(raw);
    return {
      success: !isNaN(num),
      balance: !isNaN(num) ? num : null,
    };
  } catch (err: any) {
    return { success: false, balance: null, error: err?.message || "Wallet fetch error" };
  }
}

