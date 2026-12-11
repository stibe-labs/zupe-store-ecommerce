import { NextRequest, NextResponse } from "next/server";
import {
  getRemittances,
  addRemittance,
  getERPOrders,
  getSettings,
  ensureExtendedERPSchema,
  isCODOrder,
  getOrderCodDue,
  isOrderActuallyRemitted,
} from "@/lib/erpStore";
import { executeD1Query } from "@/lib/d1";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await ensureExtendedERPSchema();
    const [remittances, orders, settings] = await Promise.all([
      getRemittances(),
      getERPOrders(),
      getSettings(),
    ]);

    const rzpFeePct = settings.charges?.razorpayFeePercent ?? 2;
    const rzpGstPct = settings.charges?.razorpayGstPercent ?? 18;
    const rzpRate = (rzpFeePct * (1 + rzpGstPct / 100)) / 100;
    const codRemitRate = (settings.charges?.shiprocketCodRemittancePercent ?? 0.99) / 100;
    const codServicePct = (settings.charges?.shiprocketCodPercent ?? 1.9) / 100;
    const codMinFee = settings.charges?.shiprocketCodMinFee ?? 47;

    const now = new Date();
    const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

    const totalCollected = remittances.reduce((s, r) => s + Number(r.total_cod_collected), 0);
    const totalDeducted = remittances.reduce((s, r) => s + Number(r.courier_charges_deducted), 0);
    const totalRemitted = remittances.reduce((s, r) => s + Number(r.net_remitted_amount), 0);

    const codOrders = orders.filter((o) => isCODOrder(o.payment_method) && o.status !== "Cancelled");
    const deliveredUnpaidCod = codOrders.filter(
      (o) => o.delivery_status === "Delivered" && !isOrderActuallyRemitted(o)
    );
    const inTransitCod = codOrders.filter(
      (o) =>
        o.delivery_status === "In Transit" ||
        o.delivery_status === "Out for Delivery" ||
        o.delivery_status === "NDR"
    );

    const receivableShiprocket = deliveredUnpaidCod
      .filter((o) => (o.payout_owner || "Shiprocket") === "Shiprocket")
      .reduce((s, o) => s + getOrderCodDue(o), 0);
    const receivableDirect = deliveredUnpaidCod
      .filter((o) => o.payout_owner === "Direct to me")
      .reduce((s, o) => s + getOrderCodDue(o), 0);
    const receivableCOD = receivableShiprocket + receivableDirect;
    const expectedCOD = inTransitCod.reduce((s, o) => s + getOrderCodDue(o), 0);

    const prepaidOrders = orders
      .filter((o) => !isCODOrder(o.payment_method) && o.status !== "Cancelled")
      .map((o) => {
        const amt = Number(o.total_amount) || 0;
        const hasExplicitFee =
          o.payment_gateway_fee !== undefined &&
          o.payment_gateway_fee !== null &&
          o.payment_fee_estimated === false;
        const fee =
          hasExplicitFee || Number(o.payment_gateway_fee) > 0
            ? Number(o.payment_gateway_fee)
            : Number((amt * rzpRate).toFixed(2));
        const feePct = amt > 0 ? Number(((fee / amt) * 100).toFixed(2)) : Number((rzpRate * 100).toFixed(2));
        const netSettled =
          Number(o.received_amount) > 0 ? Number(o.received_amount) : Number((amt - fee).toFixed(2));
        const estimated = o.payment_fee_estimated !== false && !(Number(o.payment_gateway_fee) > 0);
        return {
          ...o,
          computed_fee: fee,
          computed_fee_pct: feePct,
          computed_net_settled: netSettled,
          is_fee_estimated: estimated,
        };
      });

    const totalPrepaidAmount = prepaidOrders.reduce((s, o) => s + Number(o.total_amount), 0);
    const unsettledPrepaidNet = prepaidOrders
      .filter((o) => o.payment_status !== "Settled" && !o.received_utr)
      .reduce((s, o) => s + o.computed_net_settled, 0);

    const monthRemittedCOD = remittances
      .filter((r) => (r.remittance_date || "").startsWith(monthPrefix) && r.status === "Remitted")
      .reduce((s, r) => s + Number(r.net_remitted_amount), 0);
    const monthPrepaidSettled = prepaidOrders
      .filter(
        (o) =>
          (o.received_date || o.created_at || "").startsWith(monthPrefix) &&
          (o.payment_status === "Settled" || o.payment_status === "Completed")
      )
      .reduce((s, o) => s + o.computed_net_settled, 0);
    const receivedThisMonth = Number((monthRemittedCOD + monthPrepaidSettled).toFixed(2));
    const comingIn7Days = Number((receivableCOD + unsettledPrepaidNet).toFixed(2));

    // Charges summary for current month
    const monthPrepaidOrders = prepaidOrders.filter((o) => (o.created_at || "").startsWith(monthPrefix));
    const monthRazorpayFees = Number(
      monthPrepaidOrders.reduce((s, o) => s + o.computed_fee, 0).toFixed(2)
    );
    const monthCodOrders = codOrders.filter((o) => (o.created_at || "").startsWith(monthPrefix));
    const monthShiprocketCharges = Number(
      monthCodOrders
        .reduce((s, o) => {
          const explicit = Number(o.cod_remittance_fee) || 0;
          if (explicit > 0) return s + explicit;
          if (o.delivery_status !== "Delivered") return s;
          const due = getOrderCodDue(o);
          const codHandling = due > 0 ? Math.max(codMinFee, due * codServicePct) : 0;
          return s + Math.max(due * codRemitRate, codHandling > 0 ? due * codRemitRate : 0);
        }, 0)
        .toFixed(2)
    );
    const totalChargesThisMonth = Number((monthRazorpayFees + monthShiprocketCharges).toFixed(2));
    const totalCollectionsThisMonth =
      monthPrepaidOrders.reduce((s, o) => s + (Number(o.total_amount) || 0), 0) +
      monthCodOrders.filter((o) => o.delivery_status === "Delivered").reduce((s, o) => s + getOrderCodDue(o), 0);
    const chargesPercent =
      totalCollectionsThisMonth > 0
        ? Number(((totalChargesThisMonth / totalCollectionsThisMonth) * 100).toFixed(2))
        : 0;

    return NextResponse.json({
      success: true,
      remittances,
      codOrders,
      prepaidOrders,
      metrics: {
        totalCollected,
        totalDeducted,
        totalRemitted,
        pendingCODRemittance: receivableCOD,
        expectedCOD,
        receivableCOD,
        receivableShiprocket,
        receivableDirect,
        receivedThisMonth,
        comingIn7Days,
        totalPrepaidAmount,
        prepaidOrdersCount: prepaidOrders.length,
        chargesSummary: {
          razorpayFees: monthRazorpayFees,
          shiprocketCharges: monthShiprocketCharges,
          totalCharges: totalChargesThisMonth,
          totalCollections: totalCollectionsThisMonth,
          chargesPercent,
        },
      },
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureExtendedERPSchema();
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
    } = body;

    if (!crn_id || !courier || total_cod_collected === undefined || !remittance_date) {
      return NextResponse.json(
        { success: false, error: "Missing required remittance fields" },
        { status: 400 }
      );
    }

    const totalCod = Number(total_cod_collected);
    const deducted = Number(courier_charges_deducted || 0);
    const netRemitted = Number((totalCod - deducted).toFixed(2));
    const orderIds: string[] = Array.isArray(order_ids) ? order_ids : [];

    const newRem = await addRemittance({
      crn_id,
      courier,
      total_cod_collected: totalCod,
      courier_charges_deducted: deducted,
      remittance_date,
      bank_utr,
      status: status || "Remitted",
      orders_count: orderIds.length > 0 ? orderIds.length : Number(orders_count || 1),
    });

    // Mark selected orders as Remitted with proportional net received & UTR
    if (orderIds.length > 0) {
      const feeRatio = totalCod > 0 ? deducted / totalCod : 0;
      for (const oid of orderIds) {
        try {
          const rows = await executeD1Query<{ total_amount: number; advance_amount?: number; expected_payout?: number; cod_remittance_fee?: number }>(
            "SELECT total_amount, advance_amount, expected_payout, cod_remittance_fee FROM orders WHERE id = ?",
            [oid]
          );
          const ord = rows?.[0];
          const due = ord ? getOrderCodDue(ord) : netRemitted / orderIds.length;
          const existingFee = Number(ord?.cod_remittance_fee || 0);
          const orderFee = deducted > 0 ? Number((due * feeRatio).toFixed(2)) : existingFee;
          const orderNet = Number((due - orderFee).toFixed(2));
          const remState = (status || "").trim() === "Pending" ? "Pending" : "Remitted";

          await executeD1Query(
            `UPDATE orders
             SET remittance_status = ?,
                 cod_remittance_fee = COALESCE(NULLIF(?, 0), cod_remittance_fee),
                 received_amount = ?,
                 received_date = ?,
                 received_utr = ?,
                 remittance_batch_id = ?
             WHERE id = ?`,
            [remState, orderFee, orderNet, remittance_date, bank_utr || "", crn_id, oid]
          );
        } catch {
          // Non-fatal per-order update
        }
      }
    }

    return NextResponse.json({ success: true, remittance: newRem });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    await ensureExtendedERPSchema();
    const body = await req.json();
    const { order_id, payout_owner } = body;
    if (!order_id || !payout_owner) {
      return NextResponse.json({ success: false, error: "order_id and payout_owner are required" }, { status: 400 });
    }
    await executeD1Query("UPDATE orders SET payout_owner = ? WHERE id = ?", [payout_owner, order_id]);
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
