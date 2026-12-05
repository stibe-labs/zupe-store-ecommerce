import { NextRequest, NextResponse } from "next/server";
import {
  getRemittances,
  addRemittance,
  getERPOrders,
  isCodPaymentMethod,
  isOrderCancelled,
  isOrderDelivered,
} from "@/lib/erpStore";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: NextRequest) {
  try {
    const [remittances, orders] = await Promise.all([
      getRemittances(),
      getERPOrders(),
    ]);

    const totalCollected = remittances.reduce((s, r) => s + Number(r.total_cod_collected), 0);
    const totalDeducted = remittances.reduce((s, r) => s + Number(r.courier_charges_deducted), 0);
    const totalRemitted = remittances.reduce((s, r) => s + Number(r.net_remitted_amount), 0);

    const pendingCODRemittance = orders
      .filter(
        (o) =>
          isCodPaymentMethod(o.payment_method) &&
          isOrderDelivered(o) &&
          (o.remittance_status === "Pending" || !o.remittance_status)
      )
      .reduce((s, o) => {
        const due =
          Number(o.balance_due) > 0
            ? Number(o.balance_due)
            : Math.max(0, (Number(o.total_amount) || 0) - (Number(o.advance_paid) || 0));
        return s + due;
      }, 0);

    const prepaidOrders = orders.filter(
      (o) => !isCodPaymentMethod(o.payment_method) && !isOrderCancelled(o)
    );
    const totalPrepaidAmount = prepaidOrders.reduce((s, o) => s + (Number(o.total_amount) || 0), 0);

    return NextResponse.json({
      success: true,
      remittances,
      prepaidOrders,
      metrics: {
        totalCollected,
        totalDeducted,
        totalRemitted,
        pendingCODRemittance,
        totalPrepaidAmount,
        prepaidOrdersCount: prepaidOrders.length,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      crn_id,
      courier,
      total_cod_collected,
      courier_charges_deducted,
      remittance_date,
      bank_utr,
      status,
      orders_count,
    } = body;

    if (!crn_id || !courier || !total_cod_collected || !remittance_date) {
      return NextResponse.json(
        { success: false, error: "Missing required remittance fields" },
        { status: 400 }
      );
    }

    const newRem = await addRemittance({
      crn_id,
      courier,
      total_cod_collected: Number(total_cod_collected),
      courier_charges_deducted: Number(courier_charges_deducted || 0),
      remittance_date,
      bank_utr,
      status: status || "Remitted",
      orders_count: Number(orders_count || 1),
    });

    return NextResponse.json({ success: true, remittance: newRem });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
