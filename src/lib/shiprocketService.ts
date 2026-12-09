import { executeD1Query } from "@/lib/d1";
import { getSettings, ERPOrder } from "@/lib/erpStore";
import { OrderRecord } from "@/lib/orderStore";
import { isIndiaPostShipment } from "@/lib/couriers";
import { roundCurrency } from "@/lib/currency";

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

/**
 * Extracts real courier freight charge from Shiprocket API / webhook payloads,
 * including nested `charges` and `awb_data.charges` objects.
 */
function extractShiprocketFreight(source: any): number | undefined {
  if (!source || typeof source !== "object") return undefined;
  const scopes = [
    source,
    source.charges,
    source.awb_data,
    source.awb_data?.charges,
    source.data,
    source.data?.charges,
  ];
  for (const scope of scopes) {
    if (!scope || typeof scope !== "object") continue;
    const candidates = [
      scope.freight_charges,
      scope.freight_charge,
      scope.applied_weight_amount,
      scope.billing_amount,
      scope.charged_weight_amount,
      scope.courier_freight,
      scope.total_freight,
      scope.shipping_charges_courier,
      scope.freight,
      scope.rate,
      scope.charge,
    ];
    for (const raw of candidates) {
      if (raw === undefined || raw === null || raw === "") continue;
      const num = Number(raw);
      if (Number.isFinite(num) && num > 0) {
        return Math.round(num * 100) / 100;
      }
    }
  }
  return undefined;
}

/**
 * Fetches real courier freight from Shiprocket `/shipments/{id}`,
 * resolving `shipmentId` via `/courier/track/awb/{awb}` if only AWB is known.
 */
async function fetchShiprocketShipmentFreight(
  shipmentId: string | number | undefined | null,
  token: string,
  awb?: string
): Promise<{ freightCost?: number; shipmentId?: string }> {
  let resolvedShipmentId = shipmentId ? String(shipmentId).trim() : "";

  if (!resolvedShipmentId && awb && !awb.startsWith("SR-AWB-") && !awb.includes("PENDING")) {
    try {
      const trackRes = await fetch(
        `https://apiv2.shiprocket.in/v1/external/courier/track/awb/${encodeURIComponent(awb)}`,
        {
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          signal: AbortSignal.timeout(5000),
        }
      );
      if (trackRes.ok) {
        const trackData = (await trackRes.json()) as any;
        const trackRow = trackData?.tracking_data?.shipment_track?.[0] || trackData?.tracking_data;
        const foundId = trackRow?.shipment_id || trackRow?.id;
        if (foundId) {
          resolvedShipmentId = String(foundId).trim();
        }
        const trackFreight = extractShiprocketFreight(trackData?.tracking_data || trackRow);
        if (trackFreight && trackFreight > 0) {
          return { freightCost: trackFreight, shipmentId: resolvedShipmentId || undefined };
        }
      }
    } catch {
      // Non-fatal
    }
  }

  if (!resolvedShipmentId) {
    return {};
  }

  try {
    const shipRes = await fetch(
      `https://apiv2.shiprocket.in/v1/external/shipments/${encodeURIComponent(resolvedShipmentId)}`,
      {
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        signal: AbortSignal.timeout(5000),
      }
    );
    if (shipRes.ok) {
      const shipData = (await shipRes.json()) as any;
      const freightCost = extractShiprocketFreight(shipData?.data || shipData);
      return { freightCost, shipmentId: resolvedShipmentId };
    }
  } catch {
    // Non-fatal
  }

  return { shipmentId: resolvedShipmentId };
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
    const email = credentials?.email?.trim();
    const password = credentials?.password?.trim();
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

export interface ShiprocketPickupLocation {
  id: number;
  pickup_location: string;
  name?: string;
  city?: string;
  state?: string;
  pin_code?: string;
  address?: string;
  status?: number;
}

export async function fetchShiprocketPickupLocations(): Promise<{
  success: boolean;
  locations: ShiprocketPickupLocation[];
  names: string[];
  message?: string;
}> {
  try {
    const token = await getShiprocketToken();
    if (!token) {
      return { success: false, locations: [], names: [], message: "Shiprocket credentials not configured" };
    }
    const res = await fetch("https://apiv2.shiprocket.in/v1/external/settings/company/pickup", {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      return { success: false, locations: [], names: [], message: `Shiprocket pickup API error (${res.status})` };
    }
    const data = (await res.json()) as any;
    const rawList: any[] = data?.data?.shipping_address || data?.shipping_address || [];
    const locations: ShiprocketPickupLocation[] = rawList.map((loc: any) => ({
      id: Number(loc.id || 0),
      pickup_location: String(loc.pickup_location || "").trim(),
      name: loc.name,
      city: loc.city,
      state: loc.state,
      pin_code: loc.pin_code,
      address: loc.address,
      status: Number(loc.status ?? 1),
    })).filter((l) => Boolean(l.pickup_location));

    const names = Array.from(new Set(locations.map((l) => l.pickup_location)));

    if (names.length > 0) {
      const { getSettings, saveSettings } = await import("@/lib/erpStore");
      const current = await getSettings();
      await saveSettings({
        shiprocket: {
          ...current.shiprocket,
          pickup_locations: names,
          pickup_location:
            current.shiprocket.pickup_location && current.shiprocket.pickup_location !== "Primary"
              ? current.shiprocket.pickup_location
              : names[0],
        },
      });
    }

    return { success: true, locations, names };
  } catch (err: any) {
    return { success: false, locations: [], names: [], message: err?.message || "Failed to fetch pickup locations" };
  }
}

/**
 * Pushes order to Shiprocket as 'NEW' so it appears on the Shiprocket dashboard with the "Ship Now" button.
 * The order remains in 'Processing' status without fake AWBs or forced 'In Transit'.
 * When the store Admin clicks "Ship Now" in Shiprocket, they select their preferred courier (DTDC, Delhivery, Bluedart, etc.).
 */
export async function dispatchShiprocketOrder(
  order: ERPOrder | OrderRecord,
  options?: { preferredCourier?: string; assignAwb?: boolean; pickupLocation?: string }
): Promise<ShiprocketAWBResult> {
  try {
    const settings = await getSettings();
    const config = settings.shiprocket || ({} as any);

    const token = await getShiprocketToken();
    const explicitPickup = options?.pickupLocation?.trim();
    const pickupLocation =
      explicitPickup && explicitPickup !== "Primary"
        ? explicitPickup
        : config?.pickup_location && config.pickup_location !== "Primary"
          ? config.pickup_location
          : process.env.SHIPROCKET_PICKUP_LOCATION || "jv ecom";

    const isMock = !token;

    const rawPhone = (order as any).customer_phone || "";
    const cleanPhone = rawPhone.replace(/\D/g, "").slice(-10) || "9876543210";
    const rawName = ((order as any).customer_name || "Valued Customer").trim();
    const recipientName = rawName.length >= 2 ? rawName : "Valued Customer";

    let shippingAddress = ((order as any).shipping_address || "Customer Address").trim();
    let city = (
      (order as any).city ||
      (order as any).billing_city ||
      (order as any).customer_city ||
      ""
    ).trim();
    let state = (
      (order as any).state ||
      (order as any).billing_state ||
      (order as any).customer_state ||
      ""
    ).trim();
    let rawPostal = (
      (order as any).postal_code ||
      (order as any).pincode ||
      (order as any).billing_pincode ||
      (order as any).zip ||
      ""
    ).toString().replace(/\D/g, "");

    // Fallbacks from shippingAddress if postal code missing
    if (rawPostal.length !== 6) {
      const pinMatch = shippingAddress.match(/\b([1-9][0-9]{5})\b/);
      if (pinMatch) {
        rawPostal = pinMatch[1];
      }
    }
    const postalCode = rawPostal.length === 6 ? rawPostal : "560001";

    if (!city) {
      const parts = shippingAddress.split(",").map((s: string) => s.trim()).filter(Boolean);
      if (parts.length >= 2) {
        const candidate = parts[parts.length - 2]?.replace(/\d+/g, "").trim();
        if (candidate && candidate.length > 2) city = candidate;
      }
      if (!city) city = "Bengaluru";
    }

    if (!state) {
      const parts = shippingAddress.split(",").map((s: string) => s.trim()).filter(Boolean);
      if (parts.length >= 3) {
        const candidate = parts[parts.length - 1]?.replace(/\d+/g, "").trim();
        if (candidate && candidate.length > 2) state = candidate;
      }
      if (!state) state = "Karnataka";
    }

    // Shiprocket API requires billing_address to have at least 10 characters
    if (shippingAddress.length < 10) {
      shippingAddress = `${shippingAddress}, ${city}, ${state} - ${postalCode}`;
    }

    const isCod = ((order as any).payment_method || "").toLowerCase().includes("cod") ||
                  ((order as any).payment_method || "").toLowerCase().includes("cash on delivery");

    // 1. If Sandbox or Test Mode without live token
    if (isMock) {
      return {
        success: true,
        delivery_status: "Processing",
        isSimulated: true,
        message: "Order placed and awaiting fulfillment. Shiprocket API credentials not configured.",
      };
    }

    // 2. Live Shiprocket API ad-hoc order creation
    try {
      const createOrderUrl = "https://apiv2.shiprocket.in/v1/external/orders/create/adhoc";
      const defaultFee = Number(order.total_amount) < 500 ? 19 : 49;
      const advancePaid = Number((order as any).advance_paid) || (Boolean((order as any).is_cod_partial) ? defaultFee : 0);
      const isCodPartial = Boolean((order as any).is_cod_partial || advancePaid > 0);
      const codCollectableAmount = (order as any).balance_due !== undefined
        ? Number((order as any).balance_due)
        : (isCodPartial ? Math.max(0, Number(order.total_amount) - advancePaid) : Number(order.total_amount));

      const effectiveShiprocketTotal = isCod ? codCollectableAmount : Number(order.total_amount);

      const orderItems = (order.items || []).map((it: any) => {
        const qty = Number(it.quantity || 1);
        const itemTot = Number(it.bundle_total || (Number(it.unit_price || it.price || 499) * qty));
        const effectiveUnit = Math.round(itemTot / Math.max(1, qty));
        return {
          name: it.product_name || it.name || "Purchased Product",
          sku: it.product_id || "SKU-ZUPE",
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
          billing_state: state,
          billing_country: "India",
          billing_email: (order as any).customer_email || (order as any).guest_email || "customer@zupestore.in",
          billing_phone: cleanPhone,
          shipping_is_billing: true,
          order_items: orderItems.length > 0 ? orderItems : [{ name: "Product", sku: "SKU-ZUPE", units: 1, selling_price: order.total_amount || 499 }],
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
      let shipmentId: any = orderData.shipment_id || orderData.order_id;
      if (!orderRes.ok || (orderData.status_code && orderData.status_code >= 400)) {
        if (orderData.message && orderData.message.toLowerCase().includes("already exist")) {
          // Order already exists in Shiprocket, fetch current status
          const syncRes = await syncShiprocketOrderById(order.id);
          shipmentId = syncRes.shipmentId || shipmentId;
          if (!options?.assignAwb || syncRes.awb) {
            return {
              success: true,
              shipmentId,
              awb: syncRes.awb,
              courier: syncRes.courier,
              shipping_cost: syncRes.shipping_cost,
              delivery_status: syncRes.delivery_status || "Processing",
              isSimulated: false,
              message: `Order #${order.id} already exists in Shiprocket. Synced status.`,
            };
          }
        } else {
          console.warn("[Shiprocket Live API] Order creation error:", orderData);
          return {
            success: false,
            delivery_status: "Processing",
            error:
              orderData.message ||
              (typeof orderData.errors === "object"
                ? JSON.stringify(orderData.errors)
                : "Shiprocket API rejected order creation"),
          };
        }
      }

      if (shipmentId) {
        await executeD1Query(`ALTER TABLE orders ADD COLUMN shiprocket_shipment_id TEXT`).catch(() => {});
        await executeD1Query(
          `UPDATE orders SET shiprocket_shipment_id = ? WHERE id = ? OR shopify_order_id = ?`,
          [String(shipmentId), order.id, (order as any).shopify_order_id || order.id]
        ).catch(() => {});
        try {
          const { updateERPOrder } = await import("@/lib/erpStore");
          await updateERPOrder(order.id, { shiprocket_shipment_id: String(shipmentId) });
        } catch {}
      }

      // Only assign AWB immediately if explicitly requested by Admin action
      if (options?.assignAwb && shipmentId) {
        const awbUrl = "https://apiv2.shiprocket.in/v1/external/courier/assign/awb";
        const awbRes = await fetch(awbUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            shipment_id: shipmentId,
            ...(options.preferredCourier ? { courier_partner_id: options.preferredCourier } : {}),
          }),
          signal: AbortSignal.timeout(10000),
        });

        const awbData = (await awbRes.json()) as any;
        const awbCode = awbData?.response?.data?.awb_code;
        const courierName = awbData?.response?.data?.courier_name;
        let freightCost = extractShiprocketFreight(awbData?.response?.data);
        if (awbCode && !freightCost && shipmentId) {
          const shipFreight = await fetchShiprocketShipmentFreight(shipmentId, token, awbCode);
          freightCost = shipFreight.freightCost;
        }

        if (awbCode) {
          await executeD1Query(
            `UPDATE orders 
             SET shiprocket_awb = ?,
                 tracking_number = ?,
                 courier_partner = ?,
                 shipping_cost = COALESCE(NULLIF(?, 0), shipping_cost),
                 delivery_status = 'Processing',
                 status = 'Processing'
             WHERE id = ? OR shopify_order_id = ?;`,
            [
              awbCode,
              awbCode,
              courierName || "",
              freightCost || 0,
              order.id,
              (order as any).shopify_order_id || order.id,
            ]
          );

          (order as any).shiprocket_awb = awbCode;
          (order as any).tracking_number = awbCode;
          (order as any).courier_partner = courierName;
          if (freightCost && freightCost > 0) {
            (order as any).shipping_cost = freightCost;
          }

          return {
            success: true,
            awb: awbCode,
            courier: courierName,
            shipmentId,
            shipping_cost: freightCost,
            delivery_status: "Processing",
            isSimulated: false,
            message: `Live AWB ${awbCode} generated via ${courierName}. Ready for dispatch.`,
          };
        }
      }

      // Default: Order is created in Shiprocket, sitting in dashboard with "Ship Now" button
      return {
        success: true,
        shipmentId,
        delivery_status: "Processing",
        isSimulated: false,
        message: "Order created in Shiprocket. Waiting for courier selection & dispatch via 'Ship Now'.",
      };
    } catch (apiErr: any) {
      console.warn("[Shiprocket Live API] Order creation notice:", apiErr.message || apiErr);
      return {
        success: false,
        delivery_status: "Processing",
        error: apiErr.message || "Failed to push order to Shiprocket",
      };
    }
  } catch (err: any) {
    return {
      success: false,
      delivery_status: "Processing",
      error: err.message || "Failed to dispatch order to Shiprocket",
    };
  }
}

/**
 * Backward compatibility alias for generateShiprocketAWB
 */
export async function generateShiprocketAWB(
  order: ERPOrder | OrderRecord,
  options?: { preferredCourier?: string; assignAwb?: boolean; pickupLocation?: string }
): Promise<ShiprocketAWBResult> {
  return dispatchShiprocketOrder(order, { ...options, assignAwb: true });
}

/**
 * Queries Shiprocket API by order ID to check if Admin has clicked "Ship Now"
 * and assigned a courier & AWB. Synchronizes live state back to Cloudflare D1.
 */
export async function syncShiprocketOrderById(orderId: string): Promise<{
  success: boolean;
  shipmentId?: string;
  awb?: string;
  courier?: string;
  shipping_cost?: number;
  status?: string;
  delivery_status?: string;
  message: string;
}> {
  if (!orderId || !orderId.trim()) {
    return { success: false, message: "Missing order ID" };
  }

  const cleanId = orderId.trim();
  const token = await getShiprocketToken();
  if (!token) {
    return { success: false, message: "Shiprocket API not connected" };
  }

  try {
    const fetchOrderMatches = async (queryKey: string) => {
      const urls = [
        `https://apiv2.shiprocket.in/v1/external/orders?search=${encodeURIComponent(queryKey)}`,
        `https://apiv2.shiprocket.in/v1/external/orders?order_id=${encodeURIComponent(queryKey)}`,
      ];
      const qLower = queryKey.toLowerCase();
      const qNoHash = qLower.replace(/^#/, "");
      for (const url of urls) {
        const res = await fetch(url, {
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) continue;
        const data = (await res.json()) as any;
        const list = data?.data;
        if (!Array.isArray(list) || list.length === 0) continue;
        const match = list.find((o: any) => {
          const chId = String(o.channel_order_id || "").toLowerCase();
          const srId = String(o.id || "").toLowerCase();
          return (
            chId === qLower ||
            chId === qNoHash ||
            srId === qLower ||
            srId === qNoHash
          );
        });
        if (match) return match;
      }
      return null;
    };

    const srOrder = await fetchOrderMatches(cleanId);

    if (!srOrder) {
      return { success: false, message: `Order ${cleanId} not found in Shiprocket` };
    }
    const shipment = Array.isArray(srOrder?.shipments)
      ? srOrder.shipments[0] || {}
      : srOrder?.shipments || {};
    const awbCode = (shipment?.awb || srOrder?.awb_code || "").toString().trim();
    const courierName = (shipment?.courier_name || shipment?.courier || srOrder?.courier_name || "").toString().trim();
    const rawStatus = (shipment?.current_status || srOrder?.status || "").toString().trim();
    const statusCode = shipment?.current_status_id || srOrder?.status_code;

    let freightCost =
      extractShiprocketFreight(shipment) ??
      extractShiprocketFreight(srOrder?.awb_data) ??
      extractShiprocketFreight(srOrder?.others) ??
      extractShiprocketFreight(srOrder);

    // If AWB is assigned and freight wasn't on the order summary, query the shipment details endpoint
    if (awbCode && !awbCode.startsWith("SR-AWB-") && !freightCost) {
      const shipFreight = await fetchShiprocketShipmentFreight(shipment?.id, token, awbCode);
      freightCost = shipFreight.freightCost;
    }

    const mapped = mapShiprocketStatus(rawStatus, statusCode);
    const resolvedShipmentId = String(shipment?.id || srOrder?.id || "").trim();

    if (resolvedShipmentId) {
      await executeD1Query(`ALTER TABLE orders ADD COLUMN shiprocket_shipment_id TEXT`).catch(() => {});
      await executeD1Query(
        `UPDATE orders SET shiprocket_shipment_id = ? WHERE id = ? OR shopify_order_id = ?`,
        [resolvedShipmentId, cleanId, cleanId]
      ).catch(() => {});
      try {
        const { updateERPOrder } = await import("@/lib/erpStore");
        await updateERPOrder(cleanId, { shiprocket_shipment_id: resolvedShipmentId });
      } catch {}
    }

    if (awbCode && !awbCode.startsWith("SR-AWB-")) {
      try {
        await executeD1Query(
          `UPDATE orders
           SET shiprocket_awb = ?,
               tracking_number = ?,
               courier_partner = ?,
               shipping_cost = COALESCE(NULLIF(?, 0), shipping_cost),
               delivery_status = ?,
               status = ?
           WHERE id = ? OR shopify_order_id = ?;`,
          [
            awbCode,
            awbCode,
            courierName,
            freightCost || 0,
            mapped.deliveryStatus,
            mapped.orderStatus,
            cleanId,
            cleanId,
          ]
        );
      } catch (dbErr) {
        console.warn("Could not sync Shiprocket order to D1:", dbErr);
      }

      try {
        const { updateERPOrder } = await import("@/lib/erpStore");
        await updateERPOrder(cleanId, {
          shiprocket_awb: awbCode,
          courier_partner: courierName,
          ...(freightCost && freightCost > 0 ? { shipping_cost: freightCost } : {}),
          delivery_status: mapped.deliveryStatus,
          status: mapped.orderStatus,
        });
      } catch (erpErr) {
        // Non-fatal
      }

      return {
        success: true,
        shipmentId: resolvedShipmentId || undefined,
        awb: awbCode,
        courier: courierName,
        shipping_cost: freightCost,
        status: rawStatus,
        delivery_status: mapped.deliveryStatus,
        message: `Synced with Shiprocket: Courier ${courierName}, AWB ${awbCode}, Status ${mapped.deliveryStatus}`,
      };
    }

    const prevDbRow = await executeD1Query<{ delivery_status: string }>(
      `SELECT delivery_status FROM orders WHERE id = ? OR shopify_order_id = ? LIMIT 1`,
      [cleanId, cleanId]
    ).catch(() => []);
    const prevDeliveryStatus = prevDbRow?.[0]?.delivery_status || "";

    const shouldSyncNoAwbStatus =
      mapped.deliveryStatus === "Pickup Exception" ||
      (prevDeliveryStatus === "In Transit" && mapped.deliveryStatus === "Processing") ||
      (prevDeliveryStatus !== mapped.deliveryStatus && mapped.deliveryStatus !== "Processing");

    if (shouldSyncNoAwbStatus) {
      await executeD1Query(
        `UPDATE orders SET delivery_status = ?, status = ? WHERE id = ? OR shopify_order_id = ?`,
        [mapped.deliveryStatus, mapped.orderStatus, cleanId, cleanId]
      ).catch(() => {});
      try {
        const { updateERPOrder } = await import("@/lib/erpStore");
        await updateERPOrder(cleanId, {
          delivery_status: mapped.deliveryStatus,
          status: mapped.orderStatus,
        });
      } catch {}
    }

    return {
      success: true,
      shipmentId: resolvedShipmentId || undefined,
      status: rawStatus || "NEW",
      delivery_status: mapped.deliveryStatus,
      message: `Order in Shiprocket is ${rawStatus || "NEW"} (${mapped.deliveryStatus}).`,
    };
  } catch (err: any) {
    return {
      success: false,
      message: err.message || "Failed to sync order from Shiprocket",
    };
  }
}

/**
 * Real-time Live Tracking from Shiprocket API
 * Fetches actual carrier checkpoints, expected delivery date, and synchronizes status to D1.
 */
export async function getShiprocketLiveTracking(awb: string): Promise<ShiprocketLiveTrackingResult> {
  if (!awb || awb.trim() === "" || awb.startsWith("SR-AWB-")) {
    return { success: false, awb: "", activities: [] };
  }

  const cleanAwb = awb.trim();
  const token = await getShiprocketToken();

  // If live token is available and this is a real carrier AWB, query Shiprocket carrier tracking API
  if (token) {
    try {
      const trackRes = await fetch(
        `https://apiv2.shiprocket.in/v1/external/courier/track/awb/${cleanAwb}`,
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
                   courier_partner = COALESCE(NULLIF(?, ''), courier_partner)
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
            isSimulated: false,
          };
        }
      }
    } catch (trackErr: any) {
      console.warn("Live Shiprocket track error:", trackErr);
    }
  }

  // If carrier tracking data is not yet available, return clean honest empty activities without overriding current order status
  return {
    success: false,
    awb: cleanAwb,
    courier_name: "",
    current_status: "",
    delivery_status: undefined,
    activities: [],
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
    idNum === 8 ||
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

  // 4. Out for Delivery
  if (
    idNum === 13 ||
    norm.includes("OUT FOR DELIVERY") ||
    norm.includes("OFD")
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
  // Note: Shiprocket status_id 19 is "Out for Pickup" (pre-pickup), NOT NDR.
  if (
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

  // 6. Pickup Exception (status_id 20)
  if (
    idNum === 20 ||
    norm.includes("PICKUP EXCEPTION") ||
    norm.includes("PICKUP ERROR") ||
    norm.includes("PICKUP FAILED")
  ) {
    return {
      deliveryStatus: "Pickup Exception",
      orderStatus: "Processing",
      isRTO: false,
      isDelivered: false,
      isNDR: false,
    };
  }

  // 7. Out for Pickup / Pre-pickup (status_id 19)
  if (
    idNum === 19 ||
    norm.includes("OUT FOR PICKUP") ||
    norm.includes("PICKUP SCHEDULED")
  ) {
    return {
      deliveryStatus: "Processing",
      orderStatus: "Processing",
      isRTO: false,
      isDelivered: false,
      isNDR: false,
    };
  }

  // 6. In Transit / Shipped / Picked Up
  if (
    idNum === 15 ||
    idNum === 16 ||
    idNum === 17 ||
    idNum === 18 ||
    idNum === 22 ||
    norm.includes("IN TRANSIT") ||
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
      (shipmentId &&
        (o as any).shiprocket_shipment_id &&
        String((o as any).shiprocket_shipment_id) === String(shipmentId)) ||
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
  if (shipmentId && !(targetOrder as any).shiprocket_shipment_id) {
    updates.shiprocket_shipment_id = String(shipmentId);
  }
  const webhookFreight = extractShiprocketFreight(payload);
  if (webhookFreight && webhookFreight > 0) {
    updates.shipping_cost = webhookFreight;
  } else if (!targetOrder.shipping_cost || Number(targetOrder.shipping_cost) <= 0) {
    const effectiveAwb = awb || targetOrder.shiprocket_awb || "";
    const effectiveCourier = courierName || targetOrder.courier_partner || "";
    const effectiveShipmentId = shipmentId || (targetOrder as any).shiprocket_shipment_id || "";
    const hasTrackableAwb =
      Boolean(effectiveAwb) &&
      !effectiveAwb.startsWith("SR-AWB-") &&
      !effectiveAwb.includes("PENDING");

    if (!isIndiaPostShipment(effectiveCourier, effectiveAwb) && (effectiveShipmentId || hasTrackableAwb)) {
      try {
        const token = await getShiprocketToken();
        if (token) {
          const fetched = await fetchShiprocketShipmentFreight(
            effectiveShipmentId,
            token,
            hasTrackableAwb ? effectiveAwb : undefined
          );
          if (fetched.freightCost && fetched.freightCost > 0) {
            updates.shipping_cost = fetched.freightCost;
          }
          if (fetched.shipmentId && !(targetOrder as any).shiprocket_shipment_id && !updates.shiprocket_shipment_id) {
            updates.shiprocket_shipment_id = fetched.shipmentId;
          }
        }
      } catch {
        // Non-fatal
      }
    }
  }

  // Handle NDR
  if (mapped.isNDR) {
    updates.ndr_status = ndrReason;
    if (previousStatus !== "NDR" && targetOrder.customer_phone) {
      try {
        const { sendDeliveryAttemptFailedWhatsApp } = await import("@/lib/whatsappOrderConfirmation");
        const firstItem = targetOrder.items?.[0];
        sendDeliveryAttemptFailedWhatsApp({
          customerName: targetOrder.customer_name,
          customerPhone: targetOrder.customer_phone,
          orderId: targetOrder.shopify_order_id || targetOrder.id,
          productName: firstItem?.product_name || "Your Order Item",
        }).catch((e) => console.warn("[Shiprocket] WhatsApp NDR error:", e));
      } catch (e) {}
    }
  } else if (mapped.isDelivered) {
    updates.ndr_status = "Resolved (Delivered)";
    // If COD, set remittance status to Pending
    const isCodOrd =
      (targetOrder.payment_method || "").toLowerCase().includes("cod") ||
      (targetOrder.payment_method || "").toLowerCase().includes("cash on delivery");
    if (isCodOrd && targetOrder.remittance_status !== "Remitted") {
      updates.remittance_status = "Pending";
    }
    // Automatically send WhatsApp customer review request
    if (previousStatus !== "Delivered" && targetOrder.customer_phone) {
      try {
        const { sendOrderDeliveredFeedbackWhatsApp } = await import("@/lib/whatsappOrderConfirmation");
        const firstItem = targetOrder.items?.[0];
        const productName = firstItem?.product_name || "Your Purchased Item";
        const productIdOrSlug = firstItem?.product_id || (firstItem as any)?.slug || "mini-portable-steam-iron";
        sendOrderDeliveredFeedbackWhatsApp({
          customerName: targetOrder.customer_name,
          customerPhone: targetOrder.customer_phone,
          productName,
          productIdOrSlug,
        }).catch((e) => console.warn("[Shiprocket] WhatsApp delivered feedback error:", e));
      } catch (e) {
        console.warn("[Shiprocket] Error loading WhatsApp feedback module:", e);
      }
    }
  } else if (previousStatus === "NDR" && mapped.deliveryStatus === "Processing") {
    updates.ndr_status = "None";
  } else if (mapped.deliveryStatus === "Out for Delivery") {
    if (previousStatus !== "Out for Delivery" && targetOrder.customer_phone) {
      try {
        const { sendOutForDeliveryWhatsApp } = await import("@/lib/whatsappOrderConfirmation");
        const isCod = (targetOrder.payment_method || "").toUpperCase() === "COD";
        const defaultFee = Number(targetOrder.total_amount) < 500 ? 19 : 49;
        const advancePaid = Number((targetOrder as any).advance_paid) || (isCod ? defaultFee : 0);
        const amountToPay = (targetOrder as any).balance_due !== undefined
          ? Number((targetOrder as any).balance_due)
          : (isCod ? Math.max(0, targetOrder.total_amount - advancePaid) : 0);
        sendOutForDeliveryWhatsApp({
          customerName: targetOrder.customer_name,
          customerPhone: targetOrder.customer_phone,
          orderId: targetOrder.shopify_order_id || targetOrder.id,
          amountToPay,
        }).catch((e) => console.warn("[Shiprocket] WhatsApp OFD error:", e));
      } catch (e) {}
    }
  } else if (mapped.deliveryStatus === "In Transit") {
    if (previousStatus !== "In Transit" && (previousStatus as string) !== "Shipped" && targetOrder.customer_phone) {
      try {
        const { sendOrderShippedWhatsApp } = await import("@/lib/whatsappOrderConfirmation");
        sendOrderShippedWhatsApp({
          customerName: targetOrder.customer_name,
          customerPhone: targetOrder.customer_phone,
          orderId: targetOrder.shopify_order_id || targetOrder.id,
          courierName: courierName || targetOrder.courier_partner || "Express Courier",
          trackingId: awb || targetOrder.shiprocket_awb || "1425893021",
        }).catch((e) => console.warn("[Shiprocket] WhatsApp Shipped error:", e));
      } catch (e) {}
    }
  }

  let rtoCreditTriggered = false;
  let rtoCreditAmount = 0;

  // Handle RTO Delivered & Supplier Credit Trigger
  if (mapped.isRTO) {
    updates.rto_status = "Returned to Supplier";

    // Check if supplier credit was ALREADY issued for this order (prevent duplicate credit)
    const alreadyCredited =
      targetOrder.rto_status === "Supplier Credited" ||
      targetOrder.rto_status?.includes("Credited");

    if (!alreadyCredited) {
      // Amount to credit back is the unit Product Cost (COGS)
      const creditAmount =
        targetOrder.product_cost && targetOrder.product_cost > 0
          ? targetOrder.product_cost
          : Math.round(targetOrder.total_amount * 0.42);

      const supplierId = targetOrder.supplier_id || "sup-a";
      const productName =
        targetOrder.items?.[0]?.product_name || "Returned Dropship Product";

      try {
        const { getSupplierById } = await import("@/lib/erpStore");
        const sup = await getSupplierById(supplierId);
        const rtoPolicy = sup?.rto_policy || "credit_balance";
        const shouldCreditLedger = rtoPolicy === "credit_balance";

        if (shouldCreditLedger) {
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
            notes: `Shiprocket Webhook confirmed package return to supplier. Credited ₹${creditAmount} to supplier balance.`,
          });
          rtoCreditTriggered = true;
          rtoCreditAmount = creditAmount;
          updates.rto_status = "Supplier Credited";
        } else {
          updates.rto_status =
            rtoPolicy === "none"
              ? "Returned (No Supplier Credit)"
              : rtoPolicy === "refund_to_bank"
              ? "Returned (Bank Refund Pending)"
              : "Returned (Swap Next Order)";
        }

        // Recalculate net profit on RTO
        const shipCost = updates.shipping_cost ?? (Number(targetOrder.shipping_cost) || 0);
        const rtoCharge = targetOrder.rto_shipping_charge || 52;
        const adSpend = targetOrder.ad_spend_attributed || 0;
        updates.net_profit = roundCurrency(
          0 - shipCost - rtoCharge - adSpend - (Number((targetOrder as any).extra_cost) || 0)
        );
      } catch (creditErr) {
        console.warn("Failed to process RTO supplier policy:", creditErr);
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

export async function fetchShiprocketWalletBalance(): Promise<number | null> {
  try {
    const token = await getShiprocketToken();
    if (!token) return null;
    const res = await fetch("https://apiv2.shiprocket.in/v1/external/account/details/wallet-balance", {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const json = await res.json();
    const bal = Number(json?.data?.balance_amount);
    return Number.isFinite(bal) ? bal : null;
  } catch {
    return null;
  }
}

/**
 * Syncs per-AWB freight, COD charges, and RTO charges from Shiprocket Shipments API
 * onto matching orders in D1 (forward freight, COD charge, RTO charge, COD reversal on RTO).
 */
export async function syncShiprocketShipmentCharges(token: string, orders: any[]): Promise<number> {
  let updated = 0;
  try {
    const { updateERPOrder } = await import("@/lib/erpStore");
    const res = await fetch("https://apiv2.shiprocket.in/v1/external/shipments?per_page=100", {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return 0;
    const data = await res.json();
    const shipments: any[] = data?.data || [];
    if (shipments.length === 0) return 0;

    const byAwb = new Map<string, any>();
    const byShipId = new Map<string, any>();
    for (const s of shipments) {
      if (s.awb) byAwb.set(String(s.awb).trim(), s);
      if (s.id) byShipId.set(String(s.id).trim(), s);
    }

    for (const ord of orders) {
      const awb = (ord.shiprocket_awb || "").trim();
      const sid = (ord.shiprocket_shipment_id || "").trim();
      const match = (awb && byAwb.get(awb)) || (sid && byShipId.get(sid));
      if (!match?.charges) continue;

      const ch = match.charges;
      const forwardFreight = Number(ch.freight_charges) || 0;
      const codCharge = Number(ch.cod_charges) || 0;
      const rtoCharge = Number(ch.applied_weight_amount_rto) || 0;
      const isRtoStatus = String(match.status || "").toUpperCase().includes("RTO");
      // Shiprocket's freight_charges already equals the Ship Now wallet deduction (forward + COD charge);
      // do not add codCharge again. On RTO, reverse the COD charge if freight_charges still includes it.
      const effectiveForwardShipping = isRtoStatus && codCharge > 0 && forwardFreight > codCharge
        ? forwardFreight - codCharge
        : forwardFreight;

      const patch: Record<string, any> = {};
      if (effectiveForwardShipping > 0 && Math.abs((Number(ord.shipping_cost) || 0) - effectiveForwardShipping) > 0.05) {
        patch.shipping_cost = Number(effectiveForwardShipping.toFixed(2));
      }
      if (codCharge > 0 && Math.abs((Number(ord.cod_charge) || 0) - codCharge) > 0.05) {
        patch.cod_charge = isRtoStatus ? 0 : Number(codCharge.toFixed(2));
      } else if (isRtoStatus && Number(ord.cod_charge) > 0) {
        patch.cod_charge = 0;
      }
      if (rtoCharge > 0 && Math.abs((Number(ord.rto_shipping_charge) || 0) - rtoCharge) > 0.05) {
        patch.rto_shipping_charge = Number(rtoCharge.toFixed(2));
      }
      const matchMapped = mapShiprocketStatus(match.status || match.current_status, match.status_code);
      if (
        matchMapped.deliveryStatus === "Pickup Exception" &&
        ord.delivery_status !== "Pickup Exception" &&
        ord.delivery_status !== "Delivered" &&
        !String(ord.delivery_status || "").includes("RTO")
      ) {
        patch.delivery_status = "Pickup Exception";
      }

      if (Object.keys(patch).length > 0) {
        await updateERPOrder(ord.id, patch);
        updated++;
      }
    }
  } catch (err) {
    console.warn("Shiprocket shipment charges sync warning:", err);
  }
  return updated;
}

/**
 * Batch synchronizes active in-transit shipments using Shiprocket Live API or Simulation
 */
export async function syncShiprocketTrackingForActiveOrders(): Promise<{
  success: boolean;
  checkedCount: number;
  updatedCount: number;
  rtoCreditsTriggered: number;
  walletBalance: number | null;
  chargesSynced: number;
  message: string;
  details: any[];
}> {
  const { getERPOrders } = await import("@/lib/erpStore");
  const orders = await getERPOrders();

  // Use the authoritative token resolver (auto-logins with email+password if needed)
  const token = await getShiprocketToken();
  const isMock = !token;

  let updatedCount = 0;
  let rtoCreditsTriggered = 0;
  let chargesSynced = 0;
  let walletBalance: number | null = null;
  const details: any[] = [];

  if (!isMock && token) {
    [walletBalance, chargesSynced] = await Promise.all([
      fetchShiprocketWalletBalance(),
      syncShiprocketShipmentCharges(token, orders),
    ]);
    updatedCount += chargesSynced;
  }

  // 1. Check orders awaiting AWB assignment to see if Admin clicked "Ship Now" on Shiprocket
  const unassignedOrders = orders.filter(
    (o) =>
      (!o.shiprocket_awb || o.shiprocket_awb.startsWith("SR-AWB-")) &&
      o.delivery_status !== "Delivered" &&
      o.delivery_status !== "Cancelled" &&
      o.delivery_status !== "RTO Delivered"
  );

  for (const ord of unassignedOrders) {
    if (!isMock) {
      const syncRes = await syncShiprocketOrderById(ord.id);
      if (syncRes.success && (syncRes.awb || (syncRes.delivery_status && syncRes.delivery_status !== ord.delivery_status))) {
        updatedCount++;
        details.push(syncRes);
      }
    }
  }

  // 2. Filter orders that have a Shiprocket AWB and are not yet in final terminal state
  const activeOrders = orders.filter(
    (o) =>
      Boolean(o.shiprocket_awb) &&
      !o.shiprocket_awb.startsWith("SR-AWB-") &&
      !isIndiaPostShipment(o.courier_partner, o.shiprocket_awb) &&
      o.delivery_status !== "Delivered" &&
      o.delivery_status !== "RTO Delivered"
  );

  for (const ord of activeOrders) {
    if (!ord.shiprocket_awb) continue;

    if (!isMock) {
      let freightUpdated = false;
      if (!ord.shipping_cost || Number(ord.shipping_cost) <= 0) {
        const freightSync = await syncShiprocketOrderById(ord.id).catch(() => null);
        if (freightSync?.shipping_cost && freightSync.shipping_cost > 0) {
          ord.shipping_cost = freightSync.shipping_cost;
          freightUpdated = true;
        }
      }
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
        let trackedViaWebhook = false;
        if (res.ok) {
          const trackData = await res.json();
          const trackInfo = trackData?.tracking_data?.shipment_track?.[0] || trackData?.tracking_data;
          if (trackInfo?.current_status) {
            const webhookPayload = {
              awb: ord.shiprocket_awb,
              order_id: ord.id,
              shipment_id: trackInfo.shipment_id || (ord as any).shiprocket_shipment_id,
              current_status: trackInfo.current_status,
              current_status_id: trackInfo.current_status_id,
              courier_name: trackInfo.courier_name || ord.courier_partner,
              ndr_remarks: trackInfo.ndr_status,
            };
            const result = await processShiprocketWebhook(webhookPayload);
            if (result.success) {
              trackedViaWebhook = true;
              updatedCount++;
              if (result.rtoCreditTriggered) rtoCreditsTriggered++;
              details.push(result);
            }
          }
        }
        if (freightUpdated && !trackedViaWebhook) {
          updatedCount++;
          details.push({
            success: true,
            orderId: ord.id,
            shopifyOrderId: ord.shopify_order_id,
            awb: ord.shiprocket_awb,
            shipping_cost: ord.shipping_cost,
            message: `Synced freight fee ₹${ord.shipping_cost} for ${ord.shopify_order_id}`,
          });
        }
      } catch (err: any) {
        if (freightUpdated) {
          updatedCount++;
        }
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

  // 3. Backfill missing freight fee for terminal Shiprocket shipments (Delivered / RTO Delivered)
  if (!isMock) {
    const missingFreightTerminal = orders.filter(
      (o) =>
        Boolean(o.shiprocket_awb) &&
        !o.shiprocket_awb.startsWith("SR-AWB-") &&
        !o.shiprocket_awb.includes("PENDING") &&
        !isIndiaPostShipment(o.courier_partner, o.shiprocket_awb) &&
        (o.delivery_status === "Delivered" || o.delivery_status === "RTO Delivered") &&
        (!o.shipping_cost || Number(o.shipping_cost) <= 0)
    );
    for (const ord of missingFreightTerminal) {
      const syncRes = await syncShiprocketOrderById(ord.id).catch(() => null);
      if (syncRes?.success && syncRes.shipping_cost && syncRes.shipping_cost > 0) {
        updatedCount++;
        details.push(syncRes);
      }
    }
  }

  return {
    success: true,
    checkedCount: activeOrders.length,
    updatedCount,
    rtoCreditsTriggered,
    walletBalance,
    chargesSynced,
    message: `Shiprocket sync finished. ${activeOrders.length} active shipments checked, ${updatedCount} updated (${chargesSynced} passbook charges synced).${
      rtoCreditsTriggered > 0 ? ` ${rtoCreditsTriggered} RTO supplier credits created.` : ""
    }${walletBalance !== null ? ` Wallet: ₹${walletBalance}.` : ""}`,
    details,
  };
}

