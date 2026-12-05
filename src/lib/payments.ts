import { isIndiaPostShipment } from "@/lib/couriers";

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
  whatsapp_confirm_status?: string;
  courier_partner?: string;
  shiprocket_awb?: string;
  tracking_number?: string;
  shiprocket_shipment_id?: string | null;
  razorpay_payment_id?: string | null;
  razorpay_order_id?: string | null;
  advance_paid?: number | string | null;
  is_cod_partial?: boolean | number | null;
}

export type CodPayoutOwner = "shiprocket" | "supplier";
export type EffectiveCodRemittanceStatus = "Pending" | "Remitted" | "Cancelled / RTO";

export interface OrderPaymentBreakdown {
  isCod: boolean;
  isCancelled: boolean;
  isRto: boolean;
  totalAmount: number;
  /** Amount actually paid online via Razorpay (full total for Prepaid, ₹19/₹49 advance for Checkout COD, 0 for manual COD without Razorpay). */
  onlinePaid: number;
  /** Remaining COD amount to be collected at doorstep (0 for Prepaid, Cancelled, or RTO). */
  codBalance: number;
  hasOnlinePayment: boolean;
  codPayoutOwner: CodPayoutOwner;
  effectiveRemittanceStatus: EffectiveCodRemittanceStatus;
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

/**
 * Determines whether the doorstep COD balance is settled by Shiprocket (CRN) or by the Supplier directly (e.g. India Post / manual dispatch).
 */
export function getCodPayoutOwner(order: PaymentComparableOrder): CodPayoutOwner {
  const awb = (order.shiprocket_awb || order.tracking_number || "").trim();
  if (isIndiaPostShipment(order.courier_partner, awb)) {
    return "supplier";
  }
  if (!order.shiprocket_shipment_id) {
    return "supplier";
  }
  return "shiprocket";
}

/**
 * Normalizes COD remittance status without corrupting historical orders:
 * - Cancelled/RTO orders owe ₹0 COD remittance.
 * - Explicit "Remitted" (or "Settled" on a Delivered order) counts as Remitted.
 * - Orders mistakenly created as "Settled" while still Processing/In Transit/Out for Delivery are treated as Pending.
 */
export function getEffectiveCodRemittanceStatus(
  order: PaymentComparableOrder
): EffectiveCodRemittanceStatus {
  if (isOrderCancelled(order) || isOrderRTO(order)) {
    return "Cancelled / RTO";
  }
  const rem = (order.remittance_status || "").trim();
  if (rem === "Remitted") {
    return "Remitted";
  }
  if (rem === "Settled" && (order.delivery_status || "").toLowerCase() === "delivered") {
    return "Remitted";
  }
  return "Pending";
}

export function getOrderPaymentBreakdown(
  order: PaymentComparableOrder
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

  return {
    isCod,
    isCancelled: cancelled,
    isRto: rto,
    totalAmount,
    onlinePaid,
    codBalance,
    hasOnlinePayment: onlinePaid > 0,
    codPayoutOwner: getCodPayoutOwner(order),
    effectiveRemittanceStatus: getEffectiveCodRemittanceStatus(order),
  };
}
