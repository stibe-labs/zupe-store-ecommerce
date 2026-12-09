import { isIndiaPostShipment } from "@/lib/couriers";

export interface ChargesConfig {
  razorpayFeePct: number;
  razorpayGstPct: number;
  shiprocketCodRemittancePct: number;
  shiprocketCodMinFee: number;
  shiprocketCodPct: number;
  shiprocketRtoEstimate: number;
  shiprocketWalletMin: number;
}

export interface PaymentComparableOrder {
  id?: string;
  shopify_order_id?: string;
  total_amount?: number | string;
  payment_method?: string;
  payment_status?: string;
  delivery_status?: string;
  status?: string;
  order_status?: string;
  rto_status?: string;
  remittance_status?: string;
  remittance_date?: string | null;
  remittance_utr?: string | null;
  whatsapp_confirm_status?: string;
  courier_partner?: string;
  shiprocket_awb?: string;
  tracking_number?: string;
  shiprocket_shipment_id?: string | null;
  razorpay_payment_id?: string | null;
  razorpay_order_id?: string | null;
  advance_paid?: number | string | null;
  is_cod_partial?: boolean | number | null;
  supplier_id?: string | null;
  product_cost?: number | string | null;
  payout_owner?: string | null;
  payout_model?: string | null;
  rto_policy?: string | null;
  supplier_quote?: number | string | null;
  extra_cost?: number | string | null;
  cod_charge?: number | string | null;
  razorpay_fee?: number | string | null;
  items?: Array<{ quantity?: number | string }> | string | null;
}

export type CodPayoutOwner = "shiprocket" | "supplier" | "direct_to_me";
export type EffectiveCodRemittanceStatus = "Pending" | "Remitted" | "Cancelled / RTO";
export type CodLifecycleStage =
  | "processing"
  | "expected"
  | "receivable"
  | "received"
  | "cancelled_rto";

export interface SupplierPayoutConfig {
  id?: string;
  name?: string;
  code?: string;
  cod_collector?: "shiprocket" | "supplier_courier" | "direct_upi" | string;
  payout_model?: "full_cod" | "cod_minus_quote" | "nothing" | string;
  cod_advance_amount?: number;
  cod_advance_refundable?: boolean | number;
  payout_days?: number;
  rto_policy?: "credit_balance" | "refund_to_bank" | "swap_next_order" | "none" | string;
}

export interface OrderPaymentBreakdown {
  isCod: boolean;
  canonicalPaymentMethod: "COD" | "Prepaid";
  isCancelled: boolean;
  isRto: boolean;
  totalAmount: number;
  /** Amount actually paid online via Razorpay or recorded advance (full total for Prepaid, advance for COD, 0 if none recorded). */
  onlinePaid: number;
  /** Remaining COD amount to be collected at doorstep (0 for Prepaid, Cancelled, or RTO). */
  codBalance: number;
  /** Expected payout to Zupestore bank account after supplier quote deductions (for quote-deducting suppliers like SR Gadgets). */
  expectedPayout: number;
  hasOnlinePayment: boolean;
  codPayoutOwner: CodPayoutOwner;
  payoutOwnerLabel: string;
  effectiveRemittanceStatus: EffectiveCodRemittanceStatus;
  codStage: CodLifecycleStage;
  razorpayFee: number;
  codCharge: number;
}

export function isNonPLExpenseCategory(category?: string): boolean {
  const c = (category || "").trim().toLowerCase();
  return (
    c === "product cost" ||
    c === "supplier payment" ||
    c === "transfer (wallet / ad-account top-up)" ||
    c === "transfer" ||
    c === "owner withdrawal"
  );
}

export function isSupplierPaymentExpenseCategory(category?: string): boolean {
  const c = (category || "").trim().toLowerCase();
  return c === "product cost" || c === "supplier payment";
}

export function isCodPaymentMethod(paymentMethod?: string): boolean {
  const pm = (paymentMethod || "").trim().toLowerCase();
  return (
    pm === "cod" ||
    pm.includes("cash on delivery") ||
    pm.includes("cod") ||
    pm.includes("partial")
  );
}

/**
 * Canonicalizes all COD variants ("Cash on Delivery", "COD", "Partial COD") to "COD"
 * and all online variants to "Prepaid".
 */
export function canonicalizePaymentMethod(paymentMethod?: string): "COD" | "Prepaid" {
  return isCodPaymentMethod(paymentMethod) ? "COD" : "Prepaid";
}

/**
 * Sums total item quantity on an order (handles multi-item arrays or JSON strings).
 */
export function getOrderTotalQuantity(order: { items?: any }): number {
  let items: any[] = [];
  if (Array.isArray(order?.items)) {
    items = order.items;
  } else if (typeof order?.items === "string" && order.items.trim()) {
    try {
      const parsed = JSON.parse(order.items);
      if (Array.isArray(parsed)) items = parsed;
    } catch {
      items = [];
    }
  }
  if (items.length === 0) return 1;
  const total = items.reduce((sum, it) => sum + Math.max(1, Number(it?.quantity) || 1), 0);
  return Math.max(1, total);
}

export function isOrderCancelled(order: PaymentComparableOrder): boolean {
  const ds = (order.delivery_status || "").toLowerCase();
  const st = (order.status || "").toLowerCase();
  const os = (order.order_status || "").toLowerCase();
  const wa = (order.whatsapp_confirm_status || "").toLowerCase();
  return (
    ds.includes("cancel") ||
    st.includes("cancel") ||
    os.includes("cancel") ||
    wa === "cancelled"
  );
}

export function isOrderRTO(order: PaymentComparableOrder): boolean {
  const ds = (order.delivery_status || "").toLowerCase();
  const st = (order.status || "").toLowerCase();
  const rs = (order.rto_status || "").toLowerCase();
  return (
    ds.includes("rto") ||
    st === "returned" ||
    (rs !== "" && rs !== "none" && rs !== "-")
  );
}

export function isOrderShipped(order: PaymentComparableOrder): boolean {
  if (isOrderCancelled(order) || isOrderRTO(order)) return false;
  const ds = (order.delivery_status || "").trim().toLowerCase();
  return (
    ds === "delivered" ||
    ds === "in transit" ||
    ds === "out for delivery" ||
    ds === "ndr" ||
    ds === "shipped" ||
    ds === "pickup exception"
  );
}

/**
 * Determines whether the doorstep COD balance is settled by Shiprocket, Supplier, or Direct to me (customer UPI).
 * Respects explicit per-order override first, then supplier payout profile, then shipment/courier heuristics.
 */
export function getCodPayoutOwner(
  order: PaymentComparableOrder,
  supplier?: SupplierPayoutConfig | null
): CodPayoutOwner {
  const explicit = (order.payout_owner || "").trim().toLowerCase();
  if (explicit === "direct_to_me" || explicit === "direct") return "direct_to_me";
  if (explicit === "supplier") return "supplier";
  if (explicit === "shiprocket") return "shiprocket";

  const awb = (order.shiprocket_awb || order.tracking_number || "").trim();
  if (isIndiaPostShipment(order.courier_partner, awb)) {
    return "supplier";
  }
  if (supplier?.cod_collector === "direct_upi") {
    return "direct_to_me";
  }
  if (supplier?.cod_collector === "supplier_courier") {
    return "supplier";
  }
  if (order.shiprocket_shipment_id) {
    return "shiprocket";
  }
  if (supplier?.cod_collector === "shiprocket") {
    return "shiprocket";
  }
  return "supplier";
}

export function getPayoutOwnerLabel(
  owner: CodPayoutOwner,
  order: PaymentComparableOrder,
  supplier?: SupplierPayoutConfig | null
): string {
  if (owner === "direct_to_me") return "Direct to me (customer UPI)";
  if (owner === "shiprocket") {
    return order.courier_partner
      ? `Shiprocket (${order.courier_partner})`
      : "Shiprocket";
  }
  const supName = supplier?.name ? supplier.name : "Supplier";
  const awb = (order.shiprocket_awb || order.tracking_number || "").trim();
  if (isIndiaPostShipment(order.courier_partner, awb)) {
    return `${supName} (India Post)`;
  }
  return `${supName} (Direct)`;
}

/**
 * Normalizes COD remittance status without corrupting historical orders:
 * - Cancelled/RTO orders owe ₹0 COD remittance.
 * - Explicit "Remitted" (or "Settled" on a Delivered order) counts as Remitted.
 * - Orders mistakenly created as "Settled" while still Processing/In Transit/Out for Delivery are treated as Pending.
 */
export function getEffectiveCodRemittanceStatus(
  order: PaymentComparableOrder,
  batchedOrderIds?: Set<string> | null
): EffectiveCodRemittanceStatus {
  if (isOrderCancelled(order) || isOrderRTO(order)) {
    return "Cancelled / RTO";
  }
  const oid = (order.id || "").trim();
  const displayId = (order.shopify_order_id || "").trim();
  const inSavedBatch = Boolean(
    batchedOrderIds &&
      ((oid && batchedOrderIds.has(oid)) || (displayId && batchedOrderIds.has(displayId)))
  );

  // Only show Received / Remitted when the order is inside a saved settlement batch (or batchedOrderIds wasn't passed & has UTR/batch date)
  if (batchedOrderIds !== undefined && batchedOrderIds !== null) {
    return inSavedBatch ? "Remitted" : "Pending";
  }

  const rem = (order.remittance_status || "").trim();
  const hasBatchProof = Boolean(
    (order.remittance_utr && String(order.remittance_utr).trim()) ||
      (order.remittance_date && String(order.remittance_date).trim())
  );
  if (rem === "Remitted" && hasBatchProof) {
    return "Remitted";
  }
  return "Pending";
}

export function getOrderPaymentBreakdown(
  order: PaymentComparableOrder,
  supplier?: SupplierPayoutConfig | null,
  charges?: Partial<ChargesConfig> | null,
  batchedOrderIds?: Set<string> | null
): OrderPaymentBreakdown {
  const totalAmount = Math.max(0, Number(order.total_amount) || 0);
  const isCod = isCodPaymentMethod(order.payment_method);
  const cancelled = isOrderCancelled(order);
  const rto = isOrderRTO(order);

  let onlinePaid = 0;
  let codBalance = 0;

  if (!isCod) {
    onlinePaid = totalAmount;
    codBalance = 0;
  } else {
    const storedAdvance = Number(order.advance_paid) || 0;
    const hasRazorpayAdvance = Boolean(
      storedAdvance > 0 ||
        order.is_cod_partial ||
        order.razorpay_payment_id ||
        order.razorpay_order_id
    );
    if (storedAdvance > 0) {
      onlinePaid = Math.min(totalAmount, storedAdvance);
    } else if (hasRazorpayAdvance) {
      const inferredFee = totalAmount < 500 ? 19 : 49;
      onlinePaid = Math.min(totalAmount, inferredFee);
    } else {
      onlinePaid = 0;
    }

    codBalance = cancelled || rto ? 0 : Math.max(0, totalAmount - onlinePaid);
  }

  const codPayoutOwner = getCodPayoutOwner(order, supplier);
  const effectiveRemittanceStatus = getEffectiveCodRemittanceStatus(order, batchedOrderIds);
  const payoutModel = (order.payout_model || supplier?.payout_model || "full_cod").trim();
  let expectedPayout = codBalance;
  if (cancelled || rto || !isCod) {
    expectedPayout = 0;
  } else if (payoutModel === "nothing") {
    expectedPayout = 0;
  } else if (payoutModel === "cod_minus_quote" && codPayoutOwner !== "direct_to_me") {
    const quote =
      order.supplier_quote !== undefined && order.supplier_quote !== null && Number(order.supplier_quote) > 0
        ? Number(order.supplier_quote)
        : Number(order.product_cost) || 0;
    expectedPayout = Math.max(0, codBalance - quote);
  }

  let codStage: CodLifecycleStage = "processing";
  if (cancelled || rto) {
    codStage = "cancelled_rto";
  } else if (effectiveRemittanceStatus === "Remitted") {
    codStage = "received";
  } else if ((order.delivery_status || "").trim().toLowerCase() === "delivered") {
    codStage = "receivable";
  } else if (isOrderShipped(order)) {
    codStage = "expected";
  } else {
    codStage = "processing";
  }

  const baseRzpPct = Number(charges?.razorpayFeePct ?? 2);
  const gstPct = Number(charges?.razorpayGstPct ?? 18);
  const effectiveRzpRate = (baseRzpPct * (1 + gstPct / 100)) / 100;
  const storedRzpFee = Number(order.razorpay_fee) || 0;
  const razorpayFee =
    storedRzpFee > 0 && !cancelled
      ? storedRzpFee
      : onlinePaid > 0 && !cancelled
        ? Math.round(onlinePaid * effectiveRzpRate * 100) / 100
        : 0;

  const codMinFee = Number(charges?.shiprocketCodMinFee ?? 47);
  const codPctRate = Number(charges?.shiprocketCodPct ?? 1.9) / 100;
  const storedCodCharge = Number(order.cod_charge) || 0;
  const codCharge =
    cancelled || rto
      ? 0
      : storedCodCharge > 0
        ? storedCodCharge
        : isCod && codPayoutOwner === "shiprocket" && codBalance > 0
          ? Math.max(codMinFee, Math.round(codBalance * codPctRate * 100) / 100)
          : 0;

  return {
    isCod,
    canonicalPaymentMethod: canonicalizePaymentMethod(order.payment_method),
    isCancelled: cancelled,
    isRto: rto,
    totalAmount,
    onlinePaid,
    codBalance,
    expectedPayout,
    hasOnlinePayment: onlinePaid > 0,
    codPayoutOwner,
    payoutOwnerLabel: getPayoutOwnerLabel(codPayoutOwner, order, supplier),
    effectiveRemittanceStatus,
    codStage,
    razorpayFee,
    codCharge,
  };
}

/**
 * Builds a Set of order IDs and display order IDs present in saved settlement batches.
 */
export function buildBatchedOrderIdSet(
  remittances: Array<{ order_ids?: string[] | string | null }>
): Set<string> {
  const ids = new Set<string>();
  for (const r of remittances || []) {
    let list = r.order_ids;
    if (typeof list === "string" && list.trim()) {
      try {
        list = JSON.parse(list);
      } catch {
        list = [];
      }
    }
    if (Array.isArray(list)) {
      for (const id of list) {
        const clean = String(id || "").trim();
        if (clean) ids.add(clean);
      }
    }
  }
  return ids;
}
