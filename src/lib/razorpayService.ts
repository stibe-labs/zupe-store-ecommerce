import { executeD1Query } from "@/lib/d1";
import { ensureExtendedERPSchema, getERPOrders, getSettings } from "@/lib/erpStore";

export interface RazorpayPaymentSummary {
  id: string;
  order_id?: string;
  amount: number;
  fee: number;
  tax: number;
  status: string;
  method?: string;
  contact?: string;
  email?: string;
  description?: string;
  error_description?: string;
  settlement_id?: string;
  created_at: string;
}

export interface RazorpaySettlementSummary {
  id: string;
  amount: number;
  fees: number;
  tax: number;
  utr: string;
  status: string;
  settled_at: string;
}

function getRazorpayAuthHeader(): string | null {
  const keyId = process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "";
  const keySecret = process.env.RAZORPAY_KEY_SECRET || "";
  if (!keyId || !keySecret) return null;
  const raw = `${keyId}:${keySecret}`;
  const encoded = typeof btoa === "function" ? btoa(raw) : Buffer.from(raw).toString("base64");
  return `Basic ${encoded}`;
}

export async function testRazorpayConnection(): Promise<{ success: boolean; message: string }> {
  const auth = getRazorpayAuthHeader();
  if (!auth) {
    return { success: false, message: "RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET is missing." };
  }
  try {
    const res = await fetch("https://api.razorpay.com/v1/payments?count=1", {
      headers: { Authorization: auth },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      const text = await res.text();
      return { success: false, message: `Razorpay API responded ${res.status}: ${text.slice(0, 120)}` };
    }
    return { success: true, message: "Razorpay Live API connected. Payments & settlements sync ready." };
  } catch (err: any) {
    return { success: false, message: err?.message || "Razorpay connection failed" };
  }
}

export async function syncRazorpayPaymentsAndSettlements(): Promise<{
  success: boolean;
  paymentsCount: number;
  settlementsCount: number;
  failedPayments: RazorpayPaymentSummary[];
  settlements: RazorpaySettlementSummary[];
  paymentsById: Record<string, RazorpayPaymentSummary>;
  error?: string;
}> {
  const auth = getRazorpayAuthHeader();
  if (!auth) {
    return {
      success: false,
      paymentsCount: 0,
      settlementsCount: 0,
      failedPayments: [],
      settlements: [],
      paymentsById: {},
      error: "Razorpay API credentials not configured",
    };
  }

  await ensureExtendedERPSchema();

  try {
    const [payRes, setRes, orders, settings] = await Promise.all([
      fetch("https://api.razorpay.com/v1/payments?count=100", {
        headers: { Authorization: auth },
        signal: AbortSignal.timeout(10000),
      }),
      fetch("https://api.razorpay.com/v1/settlements?count=50", {
        headers: { Authorization: auth },
        signal: AbortSignal.timeout(10000),
      }),
      getERPOrders(),
      getSettings(),
    ]);

    const payData = payRes.ok ? ((await payRes.json()) as any) : { items: [] };
    const setData = setRes.ok ? ((await setRes.json()) as any) : { items: [] };

    const settlements: RazorpaySettlementSummary[] = (setData.items || []).map((s: any) => ({
      id: s.id,
      amount: (Number(s.amount) || 0) / 100,
      fees: (Number(s.fees) || 0) / 100,
      tax: (Number(s.tax) || 0) / 100,
      utr: s.utr || "",
      status: s.status || "processed",
      settled_at: s.created_at ? new Date(s.created_at * 1000).toISOString() : new Date().toISOString(),
    }));

    const settlementMap = new Map<string, RazorpaySettlementSummary>();
    for (const st of settlements) {
      settlementMap.set(st.id, st);
      try {
        await executeD1Query(
          `INSERT INTO razorpay_settlements (id, settlement_id, amount, fees, tax, utr, status, settled_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(settlement_id) DO UPDATE SET
             amount = excluded.amount,
             fees = excluded.fees,
             tax = excluded.tax,
             utr = excluded.utr,
             status = excluded.status,
             settled_at = excluded.settled_at`,
          [st.id, st.id, st.amount, st.fees, st.tax, st.utr, st.status, st.settled_at]
        );
      } catch {
        // Ignore non-fatal cache insert errors
      }
    }

    const feeRate =
      ((settings.charges?.razorpayFeePercent ?? 2) * (1 + (settings.charges?.razorpayGstPercent ?? 18) / 100)) /
      100;

    const failedPayments: RazorpayPaymentSummary[] = [];
    const paymentsById: Record<string, RazorpayPaymentSummary> = {};
    const rawItems = Array.isArray(payData.items) ? payData.items : [];

    for (const p of rawItems) {
      const amtInr = (Number(p.amount) || 0) / 100;
      const feeInr = p.fee !== null && p.fee !== undefined ? Number(p.fee) / 100 : Number((amtInr * feeRate).toFixed(2));
      const taxInr = p.tax !== null && p.tax !== undefined ? Number(p.tax) / 100 : 0;
      const summary: RazorpayPaymentSummary = {
        id: p.id,
        order_id: p.order_id,
        amount: amtInr,
        fee: feeInr,
        tax: taxInr,
        status: p.status,
        method: p.method,
        contact: p.contact,
        email: p.email,
        description: p.description || p.notes?.product_name || "",
        error_description: p.error_description || p.error_reason || "",
        settlement_id: p.settlement_id,
        created_at: p.created_at ? new Date(p.created_at * 1000).toISOString() : new Date().toISOString(),
      };
      paymentsById[p.id] = summary;

      if (p.status === "failed") {
        failedPayments.push(summary);
        continue;
      }

      if (p.status === "captured") {
        const matchedOrder = orders.find(
          (o) =>
            (o.razorpay_payment_id && o.razorpay_payment_id === p.id) ||
            (o.razorpay_order_id && p.order_id && o.razorpay_order_id === p.order_id)
        );
        if (matchedOrder) {
          const st = p.settlement_id ? settlementMap.get(p.settlement_id) : undefined;
          const netReceived = Number((amtInr - feeInr).toFixed(2));
          const isEstimated = p.fee === null || p.fee === undefined ? 1 : 0;
          try {
            await executeD1Query(
              `UPDATE orders
               SET payment_gateway_fee = ?,
                   payment_fee_estimated = ?,
                   received_amount = CASE WHEN ? IS NOT NULL THEN ? ELSE received_amount END,
                   received_date = COALESCE(?, received_date),
                   received_utr = COALESCE(?, received_utr),
                   payment_status = CASE WHEN ? IS NOT NULL THEN 'Settled' ELSE payment_status END
               WHERE id = ?`,
              [
                feeInr,
                isEstimated,
                st ? netReceived : null,
                netReceived,
                st ? st.settled_at.split("T")[0] : null,
                st ? st.utr : null,
                st ? "Settled" : null,
                matchedOrder.id,
              ]
            );
          } catch {
            // Non-fatal
          }
        }
      }
    }

    return {
      success: true,
      paymentsCount: rawItems.length,
      settlementsCount: settlements.length,
      failedPayments,
      settlements,
      paymentsById,
    };
  } catch (err: any) {
    return {
      success: false,
      paymentsCount: 0,
      settlementsCount: 0,
      failedPayments: [],
      settlements: [],
      paymentsById: {},
      error: err?.message || "Razorpay sync error",
    };
  }
}
