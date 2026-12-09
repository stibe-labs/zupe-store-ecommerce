import { NextRequest, NextResponse } from "next/server";
import {
  getMonthCloses,
  saveMonthClose,
  getRemittances,
  getExpenses,
  getERPOrders,
  isCodPaymentMethod,
  isOrderCancelled,
} from "@/lib/erpStore";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const monthParam = searchParams.get("month") || new Date().toISOString().slice(0, 7);

    const [closes, remittances, expenses, orders] = await Promise.all([
      getMonthCloses(),
      getRemittances(),
      getExpenses(),
      getERPOrders(),
    ]);

    // Find most recent previous month close
    const prevCloses = closes.filter((c) => c.month < monthParam);
    const prevClosingBalance = prevCloses.length > 0 ? Number(prevCloses[0].closing_balance) || 0 : 0;

    // Money received in month: COD Remittances + Settled Razorpay + Direct UPI orders
    const remReceived = remittances
      .filter((r) => (r.remittance_date || "").startsWith(monthParam))
      .reduce((s, r) => s + (Number(r.net_remitted_amount) || 0), 0);

    const rzSettled = orders
      .filter(
        (o) =>
          !isOrderCancelled(o) &&
          (o.settlement_date || o.created_at || "").startsWith(monthParam) &&
          (!isCodPaymentMethod(o.payment_method) || Number(o.advance_paid) > 0)
      )
      .reduce((s, o) => {
        if (Number(o.net_settled) > 0) return s + Number(o.net_settled);
        const gross = isCodPaymentMethod(o.payment_method)
          ? Number(o.advance_paid) || 0
          : Number(o.total_amount) || 0;
        return s + gross;
      }, 0);

    const directUpiReceived = orders
      .filter(
        (o) =>
          !isOrderCancelled(o) &&
          o.payout_owner === "Direct to me" &&
          !o.settlement_batch_id &&
          (o.received_date || o.created_at || "").startsWith(monthParam) &&
          Number(o.received_amount) > 0
      )
      .reduce((s, o) => s + (Number(o.received_amount) || 0), 0);

    const moneyReceived = remReceived + rzSettled + directUpiReceived;

    const moneyPaid = expenses
      .filter((e) => (e.date || "").startsWith(monthParam))
      .reduce((s, e) => s + (Number(e.amount) || 0), 0);

    const expectedClosing = Number((prevClosingBalance + moneyReceived - moneyPaid).toFixed(2));

    return NextResponse.json({
      success: true,
      month: monthParam,
      prevClosingBalance,
      moneyReceived: Number(moneyReceived.toFixed(2)),
      remReceived: Number(remReceived.toFixed(2)),
      rzSettled: Number(rzSettled.toFixed(2)),
      directUpiReceived: Number(directUpiReceived.toFixed(2)),
      moneyPaid: Number(moneyPaid.toFixed(2)),
      expectedClosing,
      history: closes,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { month, closing_balance, expected_balance, notes } = body;

    if (!month || closing_balance === undefined) {
      return NextResponse.json(
        { success: false, error: "Month and bank closing balance are required" },
        { status: 400 }
      );
    }

    const closing = Number(closing_balance);
    const expected = Number(expected_balance || 0);
    const difference = Number((closing - expected).toFixed(2));

    const record = await saveMonthClose({
      month,
      closing_balance: closing,
      expected_balance: expected,
      difference,
      notes,
    });

    return NextResponse.json({ success: true, record });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
