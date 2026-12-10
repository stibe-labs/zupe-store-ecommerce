import { NextRequest, NextResponse } from "next/server";
import { executeD1Query } from "@/lib/d1";
import {
  ensureExtendedERPSchema,
  getERPOrders,
  getExpenses,
  getRemittances,
  isCODOrder,
} from "@/lib/erpStore";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await ensureExtendedERPSchema();
    const { searchParams } = new URL(req.url);
    const now = new Date();
    const defaultPeriod = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const period = searchParams.get("period") || defaultPeriod;

    const [orders, expenses, remittances, savedCloses, settlements] = await Promise.all([
      getERPOrders(),
      getExpenses(),
      getRemittances(),
      executeD1Query<any>("SELECT * FROM month_close_records ORDER BY period DESC LIMIT 24").catch(() => []),
      executeD1Query<any>("SELECT * FROM razorpay_settlements ORDER BY settled_at DESC LIMIT 100").catch(() => []),
    ]);

    const prevClose = (savedCloses || []).find((c: any) => c.period < period);
    const openingBalance = Number(prevClose?.actual_closing || 0);

    // Money received in this period: Remittances + Razorpay settlements + Direct UPI/advances
    const periodRemittances = remittances
      .filter((r) => (r.remittance_date || "").startsWith(period) && r.status === "Remitted")
      .reduce((s, r) => s + (Number(r.net_remitted_amount) || 0), 0);

    const periodRzpSettlements = (settlements || [])
      .filter((st: any) => (st.settled_at || "").startsWith(period))
      .reduce((s: number, st: any) => s + (Number(st.amount) || 0), 0);

    // Fallback prepaid settled from orders if razorpay_settlements table is empty
    const periodPrepaidFallback =
      (settlements || []).length > 0
        ? 0
        : orders
            .filter(
              (o) =>
                !isCODOrder(o.payment_method) &&
                (o.created_at || "").startsWith(period) &&
                (o.payment_status === "Completed" || o.payment_status === "Settled")
            )
            .reduce(
              (s, o) =>
                s +
                ((Number(o.received_amount) || Number(o.total_amount) || 0) -
                  (Number(o.payment_gateway_fee) || 0)),
              0
            );

    const periodDirectUpi = orders
      .filter(
        (o) =>
          o.payout_owner === "Direct to me" &&
          (o.received_date || o.created_at || "").startsWith(period) &&
          (o.remittance_status === "Remitted" || o.remittance_status === "Settled")
      )
      .reduce((s, o) => s + (Number(o.received_amount) || Number(o.total_amount) || 0), 0);

    const moneyReceived = Number(
      (periodRemittances + periodRzpSettlements + periodPrepaidFallback + periodDirectUpi).toFixed(2)
    );

    // Money paid out in this period: all logged expenses (including inventory purchases, transfers out, owner withdrawals)
    const moneyPaid = expenses
      .filter((e) => (e.date || "").startsWith(period))
      .reduce((s, e) => s + (Number(e.amount) || 0), 0);

    const expectedClosing = Number((openingBalance + moneyReceived - moneyPaid).toFixed(2));

    return NextResponse.json({
      success: true,
      period,
      openingBalance,
      moneyReceived,
      moneyPaid,
      expectedClosing,
      breakdown: {
        periodRemittances,
        periodRzpSettlements,
        periodPrepaidFallback,
        periodDirectUpi,
      },
      history: savedCloses || [],
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureExtendedERPSchema();
    const body = await req.json();
    const period = String(body.period || "").trim();
    const openingBalance = Number(body.opening_balance || 0);
    const moneyReceived = Number(body.money_received || 0);
    const moneyPaid = Number(body.money_paid || 0);
    const expectedClosing = Number((openingBalance + moneyReceived - moneyPaid).toFixed(2));
    const actualClosing = Number(body.actual_closing || 0);
    const difference = Number((actualClosing - expectedClosing).toFixed(2));
    const notes = String(body.notes || "").trim();

    if (!period) {
      return NextResponse.json({ success: false, error: "Period is required" }, { status: 400 });
    }

    const id = `mc_${period}_${Date.now()}`;
    const closedAt = new Date().toISOString();

    await executeD1Query(
      `INSERT INTO month_close_records
       (id, period, opening_balance, money_received, money_paid, expected_closing, actual_closing, difference, notes, closed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, period, openingBalance, moneyReceived, moneyPaid, expectedClosing, actualClosing, difference, notes, closedAt]
    );

    return NextResponse.json({
      success: true,
      record: {
        id,
        period,
        opening_balance: openingBalance,
        money_received: moneyReceived,
        money_paid: moneyPaid,
        expected_closing: expectedClosing,
        actual_closing: actualClosing,
        difference,
        notes,
        closed_at: closedAt,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message }, { status: 500 });
  }
}
