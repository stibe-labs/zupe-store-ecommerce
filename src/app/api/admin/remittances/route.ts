import { NextRequest, NextResponse } from "next/server";
import {
  getRemittances,
  addRemittance,
  getERPOrders,
  updateERPOrder,
} from "@/lib/erpStore";
import { getOrderPaymentBreakdown } from "@/lib/payments";

export async function GET() {
  try {
    const [remittances, orders] = await Promise.all([
      getRemittances(),
      getERPOrders(),
    ]);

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

    let pendingShiprocketCOD = 0;
    let pendingSupplierCOD = 0;
    let pendingDeliveredCOD = 0;
    let fullPrepaidAmount = 0;
    let fullPrepaidCount = 0;
    let codAdvanceAmount = 0;
    let codAdvanceCount = 0;

    for (const o of orders) {
      const bd = getOrderPaymentBreakdown(o);
      const isRefunded = (o.payment_status || "").toLowerCase().includes("refund");

      if (bd.isCod) {
        codOrders.push({
          ...o,
          online_advance: bd.onlinePaid,
          cod_balance: bd.codBalance,
          payout_owner: bd.codPayoutOwner,
          effective_remittance_status: bd.effectiveRemittanceStatus,
        });

        if (bd.effectiveRemittanceStatus === "Pending") {
          if (bd.codPayoutOwner === "shiprocket") {
            pendingShiprocketCOD += bd.codBalance;
          } else {
            pendingSupplierCOD += bd.codBalance;
          }
          if ((o.delivery_status || "").toLowerCase() === "delivered") {
            pendingDeliveredCOD += bd.codBalance;
          }
        }
      }

      if (bd.hasOnlinePayment) {
        const paymentKind = bd.isCod ? "COD Advance" : "Full Prepaid";
        onlineTransactions.push({
          ...o,
          payment_kind: paymentKind,
          online_paid: bd.onlinePaid,
          cod_balance: bd.codBalance,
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

    const pendingCODRemittance = pendingShiprocketCOD + pendingSupplierCOD;
    const totalPrepaidAmount = fullPrepaidAmount + codAdvanceAmount;

    return NextResponse.json({
      success: true,
      remittances,
      codOrders,
      onlineTransactions,
      // Keep prepaidOrders field for compatibility with consumers
      prepaidOrders: onlineTransactions,
      metrics: {
        totalCollected,
        totalDeducted,
        totalRemitted,
        pendingCODRemittance,
        pendingShiprocketCOD,
        pendingSupplierCOD,
        pendingDeliveredCOD,
        totalPrepaidAmount,
        fullPrepaidAmount,
        fullPrepaidCount,
        codAdvanceAmount,
        codAdvanceCount,
        prepaidOrdersCount: onlineTransactions.length,
        pendingCodCount: codOrders.filter(
          (o) => o.effective_remittance_status === "Pending"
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

    const newRem = await addRemittance({
      crn_id,
      courier,
      source: source === "supplier" ? "supplier" : "shiprocket",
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
    const { order_id, remittance_status } = body;

    if (!order_id || !["Pending", "Remitted"].includes(remittance_status)) {
      return NextResponse.json(
        { success: false, error: "Valid order_id and remittance_status ('Pending' | 'Remitted') required" },
        { status: 400 }
      );
    }

    const updated = await updateERPOrder(order_id, {
      remittance_status,
    });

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
