import { NextRequest, NextResponse } from "next/server";
import {
  getRemittances,
  addRemittance,
  getERPOrders,
  updateERPOrder,
  getSettings,
  isCodPaymentMethod,
  isOrderCancelled,
  isOrderDelivered,
  isOrderRTO,
  isAwaitingWhatsApp,
  extractISTDateStr,
} from "@/lib/erpStore";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function getOrderCodDue(o: any): number {
  if (Number(o.balance_due) > 0) return Number(o.balance_due);
  return Math.max(0, (Number(o.total_amount) || 0) - (Number(o.advance_paid) || 0));
}

export async function GET(req: NextRequest) {
  try {
    const [remittances, orders, settings] = await Promise.all([
      getRemittances(),
      getERPOrders(),
      getSettings(),
    ]);

    const chargesCfg = settings.charges || {
      razorpayFeePct: 2,
      razorpayGstPct: 18,
      shiprocketRemittanceFeePct: 0.99,
      shiprocketCodChargeMin: 47,
      shiprocketCodChargePct: 1.9,
      shiprocketRtoChargeEstimate: 52,
      shiprocketWalletLowThreshold: 300,
    };
    const effectiveRzPct =
      (Number(chargesCfg.razorpayFeePct || 2) * (1 + Number(chargesCfg.razorpayGstPct || 18) / 100)) / 100;

    const totalCollected = remittances.reduce((s, r) => s + Number(r.total_cod_collected || 0), 0);
    const totalDeducted = remittances.reduce((s, r) => s + Number(r.courier_charges_deducted || 0), 0);
    const totalRemitted = remittances.reduce((s, r) => s + Number(r.net_remitted_amount || 0), 0);

    const activeCodOrders = orders.filter(
      (o) =>
        isCodPaymentMethod(o.payment_method) &&
        !isOrderCancelled(o) &&
        !isOrderRTO(o) &&
        !isAwaitingWhatsApp(o)
    );

    const codExpectedOrders = activeCodOrders.filter(
      (o) =>
        !isOrderDelivered(o) &&
        (o.delivery_status === "In Transit" ||
          o.delivery_status === "Out for Delivery" ||
          o.delivery_status === "NDR" ||
          Boolean(o.shiprocket_awb))
    );

    const codReceivableOrders = activeCodOrders.filter(
      (o) =>
        isOrderDelivered(o) &&
        o.remittance_status !== "Remitted" &&
        o.remittance_status !== "Settled"
    );

    const codReceivedOrders = activeCodOrders.filter(
      (o) =>
        o.remittance_status === "Remitted" ||
        o.remittance_status === "Settled"
    );

    const expectedTotal = codExpectedOrders.reduce((s, o) => s + getOrderCodDue(o), 0);
    const pendingCODRemittance = codReceivableOrders.reduce((s, o) => s + getOrderCodDue(o), 0);

    const receivableByOwner: Record<string, number> = {};
    for (const o of codReceivableOrders) {
      const owner = o.payout_owner || "Shiprocket";
      receivableByOwner[owner] = (receivableByOwner[owner] || 0) + getOrderCodDue(o);
    }

    // Online receipts = Full Prepaid orders + COD orders with online advance_paid > 0
    const prepaidOrders = orders
      .filter(
        (o) =>
          !isOrderCancelled(o) &&
          (!isCodPaymentMethod(o.payment_method) || Number(o.advance_paid) > 0)
      )
      .map((o) => {
        const isCodAdv = isCodPaymentMethod(o.payment_method);
        const onlinePaid = isCodAdv ? Number(o.advance_paid) || 0 : Number(o.total_amount) || 0;
        const hasRealFee = o.is_fee_estimated === false || o.is_fee_estimated === 0;
        const fee = hasRealFee
          ? Number(o.gateway_fee || 0) + Number(o.gateway_tax || 0)
          : Number((onlinePaid * effectiveRzPct).toFixed(2));
        const net = hasRealFee && Number(o.net_settled) > 0
          ? Number(o.net_settled)
          : Number(Math.max(0, onlinePaid - fee).toFixed(2));
        return {
          ...o,
          online_paid_amount: onlinePaid,
          is_cod_advance: isCodAdv,
          computed_fee: fee,
          computed_fee_pct: onlinePaid > 0 ? Number(((fee / onlinePaid) * 100).toFixed(2)) : 0,
          computed_net_settled: net,
          fee_is_estimated: !hasRealFee,
        };
      });

    const totalPrepaidAmount = prepaidOrders.reduce((s, o) => s + o.online_paid_amount, 0);

    // Current IST month metrics
    const curMonthPrefix = extractISTDateStr(new Date().toISOString()).slice(0, 7);
    const receivedCodThisMonth = remittances
      .filter((r) => (r.remittance_date || "").startsWith(curMonthPrefix))
      .reduce((s, r) => s + Number(r.net_remitted_amount || 0), 0);
    const directUpiThisMonth = codReceivedOrders
      .filter(
        (o) =>
          o.payout_owner === "Direct to me" &&
          !o.settlement_batch_id &&
          (o.received_date || extractISTDateStr(o.created_at)).startsWith(curMonthPrefix)
      )
      .reduce((s, o) => s + (Number(o.received_amount) || getOrderCodDue(o)), 0);
    const settledOnlineThisMonth = prepaidOrders
      .filter((o) => (o.settlement_date || extractISTDateStr(o.created_at)).startsWith(curMonthPrefix))
      .reduce((s, o) => s + o.computed_net_settled, 0);
    const receivedThisMonth = Number(
      (receivedCodThisMonth + directUpiThisMonth + settledOnlineThisMonth).toFixed(2)
    );

    const unsettledRazorpay = prepaidOrders
      .filter((o) => !o.settlement_utr)
      .reduce((s, o) => s + o.computed_net_settled, 0);
    const comingNext7Days = Number((pendingCODRemittance + unsettledRazorpay).toFixed(2));

    // Charges Summary for current month
    const monthOnlineOrders = prepaidOrders.filter((o) =>
      extractISTDateStr(o.created_at).startsWith(curMonthPrefix)
    );
    const razorpayChargesMonth = Number(
      monthOnlineOrders.reduce((s, o) => s + o.computed_fee, 0).toFixed(2)
    );
    const shiprocketChargesMonth = Number(
      remittances
        .filter((r) => (r.remittance_date || "").startsWith(curMonthPrefix))
        .reduce((s, r) => s + Number(r.courier_charges_deducted || 0), 0)
        .toFixed(2)
    );
    const totalChargesMonth = Number((razorpayChargesMonth + shiprocketChargesMonth).toFixed(2));
    const collectionsMonth = Number(
      (
        monthOnlineOrders.reduce((s, o) => s + o.online_paid_amount, 0) +
        remittances
          .filter((r) => (r.remittance_date || "").startsWith(curMonthPrefix))
          .reduce((s, r) => s + Number(r.total_cod_collected || 0), 0)
      ).toFixed(2)
    );
    const chargesPct =
      collectionsMonth > 0 ? Number(((totalChargesMonth / collectionsMonth) * 100).toFixed(2)) : 0;

    return NextResponse.json({
      success: true,
      remittances,
      prepaidOrders,
      codExpectedOrders,
      codReceivableOrders,
      codReceivedOrders,
      moneyOverview: {
        expectedTotal,
        receivableTotal: pendingCODRemittance,
        receivableByOwner,
        receivedThisMonth,
        comingNext7Days,
      },
      chargesSummary: {
        razorpayChargesMonth,
        shiprocketChargesMonth,
        totalChargesMonth,
        collectionsMonth,
        chargesPct,
      },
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
      order_ids,
      payout_owner,
    } = body;

    if (!crn_id || !courier || total_cod_collected === undefined || !remittance_date) {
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
      orders_count: Number(orders_count || order_ids?.length || 1),
      order_ids: Array.isArray(order_ids) ? order_ids : undefined,
      payout_owner,
    });

    return NextResponse.json({ success: true, remittance: newRem });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { order_id, payout_owner } = body;
    if (!order_id || !payout_owner) {
      return NextResponse.json(
        { success: false, error: "order_id and payout_owner are required" },
        { status: 400 }
      );
    }
    const updated = await updateERPOrder(order_id, { payout_owner });
    return NextResponse.json({ success: true, order: updated });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
