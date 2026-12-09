import { NextRequest, NextResponse } from "next/server";
import {
  getRemittances,
  addRemittance,
  getERPOrders,
  getSuppliers,
  getSettings,
  updateERPOrder,
} from "@/lib/erpStore";
import { buildBatchedOrderIdSet, getOrderPaymentBreakdown } from "@/lib/payments";
import { fetchRazorpayPayments, fetchRazorpaySettlementRecon } from "@/lib/razorpay";

export async function GET() {
  try {
    const now = new Date();
    const istNow = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
    const curYear = istNow.getUTCFullYear();
    const curMonth = istNow.getUTCMonth() + 1;
    const prevMonth = curMonth === 1 ? 12 : curMonth - 1;
    const prevYear = curMonth === 1 ? curYear - 1 : curYear;

    const [remittances, orders, suppliers, settings, rzpPayments, reconCur, reconPrev] = await Promise.all([
      getRemittances(),
      getERPOrders(),
      getSuppliers(),
      getSettings(),
      fetchRazorpayPayments(100),
      fetchRazorpaySettlementRecon(curYear, curMonth),
      fetchRazorpaySettlementRecon(prevYear, prevMonth),
    ]);

    const chargesCfg = settings.charges;
    const baseRzpPct = Number(chargesCfg?.razorpayFeePct ?? 2);
    const gstPct = Number(chargesCfg?.razorpayGstPct ?? 18);
    const effectiveRzpRate = (baseRzpPct * (1 + gstPct / 100)) / 100;

    const batchedOrderIds = buildBatchedOrderIdSet(remittances);
    const batchMetaByOrderId = new Map<string, { crn_id: string; date: string; utr: string }>();
    for (const rem of remittances) {
      let oids: any = rem.order_ids;
      if (typeof oids === "string" && oids.trim()) {
        try { oids = JSON.parse(oids); } catch { oids = []; }
      }
      if (Array.isArray(oids)) {
        for (const oid of oids) {
          const k = String(oid || "").trim();
          if (k) {
            batchMetaByOrderId.set(k, {
              crn_id: rem.crn_id,
              date: rem.remittance_date,
              utr: rem.bank_utr || rem.crn_id,
            });
          }
        }
      }
    }

    const supplierById = new Map(suppliers.map((s) => [s.id, s]));
    const reconByPaymentId = new Map(
      [...reconPrev, ...reconCur]
        .filter((r) => r.entity_id)
        .map((r) => [r.entity_id, r])
    );
    const rzpPaymentById = new Map(rzpPayments.map((p) => [p.id, p]));

    const totalCollected = remittances.reduce(
      (s, r) => s + Number(r.total_cod_collected || 0),
      0
    );
    const totalDeducted = remittances.reduce(
      (s, r) => s + Number(r.courier_charges_deducted || 0),
      0
    );
    const totalRemitted = remittances.reduce(
      (s, r) => s + Number(r.net_remitted_amount || 0),
      0
    );

    const codOrders: any[] = [];
    const onlineTransactions: any[] = [];

    let processingUnshippedCOD = 0;
    let expectedShippedCOD = 0;
    let receivableDeliveredCOD = 0;
    let receivableShiprocketCOD = 0;
    let receivableSupplierCOD = 0;
    let receivableDirectCOD = 0;
    let pendingShiprocketCOD = 0;
    let pendingSupplierCOD = 0;
    let pendingDirectCOD = 0;
    let fullPrepaidAmount = 0;
    let fullPrepaidCount = 0;
    let codAdvanceAmount = 0;
    let codAdvanceCount = 0;
    let razorpayUnsettledTotal = 0;
    let totalRazorpayFees = 0;

    let totalShiprocketCodCharges = 0;

    for (const o of orders) {
      const sup = o.supplier_id ? supplierById.get(o.supplier_id) : undefined;
      const bd = getOrderPaymentBreakdown(o, sup, chargesCfg, batchedOrderIds);
      const isRefunded = (o.payment_status || "").toLowerCase().includes("refund");

      if (bd.isCod) {
        if (!bd.isCancelled && !bd.isRto && bd.codPayoutOwner === "shiprocket") {
          totalShiprocketCodCharges += bd.codCharge || 0;
        }
        const batchMeta =
          batchMetaByOrderId.get(o.id) ||
          (o.shopify_order_id ? batchMetaByOrderId.get(o.shopify_order_id) : undefined);
        codOrders.push({
          ...o,
          supplier_name: sup?.name || "",
          supplier_payout_model: o.payout_model || sup?.payout_model || "full_cod",
          online_advance: bd.onlinePaid,
          cod_balance: bd.codBalance,
          expected_payout: bd.expectedPayout,
          payout_owner: bd.codPayoutOwner,
          payout_owner_label: bd.payoutOwnerLabel,
          effective_remittance_status: bd.effectiveRemittanceStatus,
          cod_stage: bd.codStage,
          remittance_crn: batchMeta?.crn_id || null,
          remittance_date: batchMeta?.date || o.remittance_date || null,
          remittance_utr: batchMeta?.utr || o.remittance_utr || null,
        });

        if (bd.effectiveRemittanceStatus === "Pending") {
          if (bd.codStage === "processing") {
            processingUnshippedCOD += bd.expectedPayout;
          } else if (bd.codStage === "expected") {
            expectedShippedCOD += bd.expectedPayout;
          } else if (bd.codStage === "receivable") {
            receivableDeliveredCOD += bd.expectedPayout;
            if (bd.codPayoutOwner === "shiprocket") receivableShiprocketCOD += bd.expectedPayout;
            else if (bd.codPayoutOwner === "direct_to_me") receivableDirectCOD += bd.expectedPayout;
            else receivableSupplierCOD += bd.expectedPayout;
          }

          if (bd.codPayoutOwner === "shiprocket") {
            pendingShiprocketCOD += bd.expectedPayout;
          } else if (bd.codPayoutOwner === "direct_to_me") {
            pendingDirectCOD += bd.expectedPayout;
          } else {
            pendingSupplierCOD += bd.expectedPayout;
          }
        }
      }

      if (bd.hasOnlinePayment) {
        const paymentKind = bd.isCod ? "COD Advance" : "Full Prepaid";
        const rzpId = (o.razorpay_payment_id || "").trim();
        const recon = rzpId ? reconByPaymentId.get(rzpId) : undefined;
        const rzpPay = rzpId ? rzpPaymentById.get(rzpId) : undefined;

        const paidAmt = bd.onlinePaid;
        const estimatedFee = Number((paidAmt * effectiveRzpRate).toFixed(2));
        const feeAmt = recon
          ? recon.fee
          : rzpPay && rzpPay.fee > 0
          ? rzpPay.fee
          : Number((o as any).razorpay_fee) > 0
          ? Number((o as any).razorpay_fee)
          : estimatedFee;
        const isEstimatedFee = !recon && !(rzpPay && rzpPay.fee > 0) && !(Number((o as any).razorpay_fee) > 0);
        const netSettled = Number((paidAmt - feeAmt).toFixed(2));
        const feePct = paidAmt > 0 ? Number(((feeAmt / paidAmt) * 100).toFixed(2)) : 0;

        if (!isRefunded && (!bd.isCancelled || bd.isCod)) {
          totalRazorpayFees += feeAmt;
          if (!recon?.settled) {
            razorpayUnsettledTotal += netSettled;
          }
        }

        onlineTransactions.push({
          ...o,
          payment_kind: paymentKind,
          online_paid: paidAmt,
          cod_balance: bd.codBalance,
          razorpay_fee: feeAmt,
          razorpay_fee_pct: feePct,
          razorpay_net_settled: netSettled,
          razorpay_settlement_date: recon?.settled_date || null,
          razorpay_utr: recon?.settlement_utr || null,
          razorpay_settled: Boolean(recon?.settled),
          is_estimated_fee: isEstimatedFee,
        });

        if (!isRefunded && (!bd.isCancelled || bd.isCod)) {
          if (bd.isCod) {
            if (!bd.isCancelled) {
              codAdvanceAmount += bd.onlinePaid;
              codAdvanceCount += 1;
            }
          } else {
            fullPrepaidAmount += bd.onlinePaid;
            fullPrepaidCount += 1;
          }
        }
      }
    }

    // Build failed Razorpay payments list (not matching any captured order)
    const capturedOrderRzpIds = new Set(
      orders.map((o) => (o.razorpay_payment_id || "").trim()).filter(Boolean)
    );
    const failedPayments = rzpPayments
      .filter((p) => p.status === "failed" && !capturedOrderRzpIds.has(p.id))
      .map((p) => ({
        id: p.id,
        order_id: p.order_id,
        amount: p.amount,
        method: p.method || "upi",
        contact: p.contact || "",
        email: p.email || "",
        description: p.description || p.notes?.product_name || "Checkout Attempt",
        error_description: p.error_description || p.error_code || "Payment failed / timed out",
        created_at: new Date(p.created_at * 1000).toISOString(),
      }));

    const pendingCODRemittance = expectedShippedCOD + receivableDeliveredCOD;
    const totalPrepaidAmount = fullPrepaidAmount + codAdvanceAmount;

    return NextResponse.json({
      success: true,
      remittances,
      codOrders,
      onlineTransactions,
      prepaidOrders: onlineTransactions,
      failedPayments,
      metrics: {
        totalCollected,
        totalDeducted,
        totalRemitted,
        processingUnshippedCOD,
        expectedShippedCOD,
        receivableDeliveredCOD,
        receivableShiprocketCOD,
        receivableSupplierCOD,
        receivableDirectCOD,
        pendingCODRemittance,
        pendingShiprocketCOD,
        pendingSupplierCOD,
        pendingDirectCOD,
        pendingDeliveredCOD: receivableDeliveredCOD,
        comingIn7Days: Number((receivableDeliveredCOD + razorpayUnsettledTotal).toFixed(2)),
        totalPrepaidAmount,
        fullPrepaidAmount,
        fullPrepaidCount,
        codAdvanceAmount,
        codAdvanceCount,
        prepaidOrdersCount: onlineTransactions.length,
        totalRazorpayFees: Number(totalRazorpayFees.toFixed(2)),
        totalShiprocketCharges: Number((totalDeducted + totalShiprocketCodCharges).toFixed(2)),
        pendingCodCount: codOrders.filter(
          (o) => o.effective_remittance_status === "Pending" && o.cod_stage !== "processing"
        ).length,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      crn_id,
      courier,
      source,
      order_ids,
      total_cod_collected,
      courier_charges_deducted,
      remittance_date,
      bank_utr,
      status,
      orders_count,
    } = body;

    if (!crn_id || !courier || total_cod_collected === undefined || !remittance_date) {
      return NextResponse.json(
        { success: false, error: "Missing required remittance fields" },
        { status: 400 }
      );
    }

    const normalizedSource =
      source === "supplier" || source === "direct_to_me" ? source : "shiprocket";

    const newRem = await addRemittance({
      crn_id,
      courier,
      source: normalizedSource === "direct_to_me" ? "supplier" : normalizedSource,
      order_ids: Array.isArray(order_ids) ? order_ids : [],
      total_cod_collected: Number(total_cod_collected),
      courier_charges_deducted: Number(courier_charges_deducted || 0),
      remittance_date,
      bank_utr,
      status: status || "Remitted",
      orders_count: Number(orders_count || (Array.isArray(order_ids) && order_ids.length) || 1),
    });

    return NextResponse.json({ success: true, remittance: newRem });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { order_id, payout_owner, supplier_quote, extra_cost, remittance_status } = body;

    if (!order_id) {
      return NextResponse.json(
        { success: false, error: "order_id is required" },
        { status: 400 }
      );
    }

    if (remittance_status === "Remitted") {
      return NextResponse.json(
        {
          success: false,
          error: "One-click Mark Remitted is disabled. Use Record Remittance with amount, date, and UTR.",
        },
        { status: 400 }
      );
    }

    const updates: Record<string, any> = {};
    if (payout_owner !== undefined) {
      if (!["shiprocket", "supplier", "direct_to_me"].includes(payout_owner)) {
        return NextResponse.json(
          { success: false, error: "Invalid payout_owner" },
          { status: 400 }
        );
      }
      updates.payout_owner = payout_owner;
    }
    if (supplier_quote !== undefined) {
      updates.supplier_quote = Number(supplier_quote) || 0;
    }
    if (extra_cost !== undefined) {
      updates.extra_cost = Number(extra_cost) || 0;
    }
    if (remittance_status === "Pending") {
      updates.remittance_status = "Pending";
    }

    const updated = await updateERPOrder(order_id, updates);

    if (!updated) {
      return NextResponse.json(
        { success: false, error: `Order ${order_id} not found` },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, order: updated });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: 500 }
    );
  }
}
