import { NextRequest, NextResponse } from "next/server";
import {
  getERPOrders,
  updateERPOrder,
} from "@/lib/erpStore";
import {
  fetchRazorpayPayment,
  fetchRazorpayPayments,
  fetchRazorpayRecon,
  fetchRazorpaySettlements,
} from "@/lib/razorpay";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  try {
    const payments = await fetchRazorpayPayments(100);
    const failed = payments
      .filter((p) => p.status === "failed")
      .map((p) => ({
        id: p.id,
        order_id: p.order_id || "",
        amount: Math.round((Number(p.amount) || 0) / 100),
        contact: p.contact || "",
        email: p.email || "",
        product:
          p.notes?.product_name ||
          p.notes?.items ||
          (Math.round((Number(p.amount) || 0) / 100) === 1
            ? "₹1 COD Verification Advance"
            : "Storefront Checkout"),
        error: p.error_description || "Payment timed out or failed",
        method: p.method || "online",
        created_at: new Date((p.created_at || 0) * 1000).toISOString(),
      }));

    return NextResponse.json({
      success: true,
      failedPayments: failed,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message, failedPayments: [] }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const orders = await getERPOrders();
    const ordersWithRz = orders.filter((o) => Boolean(o.razorpay_payment_id));

    // Fetch current + previous month settlement recon + recent settlements
    const now = new Date();
    const curYear = now.getUTCFullYear();
    const curMonth = now.getUTCMonth() + 1;
    const prevDate = new Date(Date.UTC(curYear, curMonth - 2, 1));

    const [reconCur, reconPrev, settlements] = await Promise.all([
      fetchRazorpayRecon(curYear, curMonth),
      fetchRazorpayRecon(prevDate.getUTCFullYear(), prevDate.getUTCMonth() + 1),
      fetchRazorpaySettlements(50),
    ]);

    const settlementMap = new Map<string, { utr?: string; created_at?: number }>();
    for (const s of settlements) {
      settlementMap.set(s.id, { utr: s.utr, created_at: s.created_at });
    }

    const reconByPayment = new Map<
      string,
      { fee: number; tax: number; net: number; utr?: string; settledAt?: string }
    >();
    for (const r of [...reconCur, ...reconPrev]) {
      if (r.type !== "payment" || !r.entity_id) continue;
      const feeRs = Number(((Number(r.fee) || 0) / 100).toFixed(2));
      const taxRs = Number(((Number(r.tax) || 0) / 100).toFixed(2));
      const grossRs = Number(((Number(r.amount) || 0) / 100).toFixed(2));
      const netRs = Number(Math.max(0, grossRs - feeRs - taxRs).toFixed(2));
      const setInfo = settlementMap.get(r.settlement_id);
      const ts = r.settled_at || setInfo?.created_at;
      reconByPayment.set(r.entity_id, {
        fee: feeRs,
        tax: taxRs,
        net: netRs,
        utr: r.settlement_utr || setInfo?.utr || r.settlement_id,
        settledAt: ts ? new Date(ts * 1000).toISOString().split("T")[0] : undefined,
      });
    }

    let updatedCount = 0;
    for (const ord of ordersWithRz) {
      const pid = ord.razorpay_payment_id!;
      const recon = reconByPayment.get(pid);
      if (recon) {
        await updateERPOrder(ord.id, {
          gateway_fee: recon.fee,
          gateway_tax: recon.tax,
          net_settled: recon.net,
          settlement_date: recon.settledAt,
          settlement_utr: recon.utr,
          is_fee_estimated: false,
        });
        updatedCount += 1;
        continue;
      }

      // Fallback: fetch individual payment fee/tax if not yet settled
      if (ord.is_fee_estimated !== false && ord.is_fee_estimated !== 0) {
        const pay = await fetchRazorpayPayment(pid);
        if (pay && pay.fee !== undefined) {
          const totalFeePaise = Number(pay.fee) || 0;
          const taxPaise = Number(pay.tax) || 0;
          const baseFeeRs = Number(((totalFeePaise - taxPaise) / 100).toFixed(2));
          const taxRs = Number((taxPaise / 100).toFixed(2));
          const grossRs = Number(((Number(pay.amount) || 0) / 100).toFixed(2));
          const netRs = Number(Math.max(0, grossRs - totalFeePaise / 100).toFixed(2));
          await updateERPOrder(ord.id, {
            gateway_fee: Math.max(0, baseFeeRs),
            gateway_tax: taxRs,
            net_settled: netRs,
            is_fee_estimated: false,
          });
          updatedCount += 1;
        }
      }
    }

    return NextResponse.json({
      success: true,
      syncedOrders: updatedCount,
      settlementsFound: settlements.length,
      message: `Synced ${updatedCount} Razorpay payment(s) across ${settlements.length} settlement(s).`,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
