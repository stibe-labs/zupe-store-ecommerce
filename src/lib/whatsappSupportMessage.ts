export const ZUPE_SUPPORT_WHATSAPP_NUMBER = "919744122853";

export interface SupportOrderMessageInput {
  orderNumber: string;
  items: Array<{ name?: string; product_name?: string; quantity?: number }>;
  isCod: boolean;
  totalAmount: number;
  codFee?: number;
  doorstepBalance?: number;
  city?: string;
  pincode?: string;
  customerName?: string;
}

/**
 * Extracts clean city and 6-digit pincode from structured fields or a combined shipping address string.
 */
export function extractCityAndPincode(
  shippingAddress?: string,
  explicitCity?: string,
  explicitPincode?: string
): { city: string; pincode: string } {
  const addr = (shippingAddress || "").trim();
  let pincode = (explicitPincode || "").trim();
  if (!pincode && addr) {
    const pinMatch = addr.match(/\b(\d{6})\b\s*$/);
    if (pinMatch) pincode = pinMatch[1];
  }

  let city = (explicitCity || "").split(",")[0].trim();
  if (!city && addr) {
    const withoutPin = addr.replace(/\b\d{6}\b\s*$/, "").replace(/[,\s]+$/, "");
    const parts = withoutPin
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length >= 3) {
      city = parts[parts.length - 2];
    } else if (parts.length >= 1) {
      city = parts[parts.length - 1];
    }
  }

  return { city, pincode };
}

/**
 * Formats the pre-filled WhatsApp support/order-update message for customers.
 */
export function buildWhatsAppSupportMessage(input: SupportOrderMessageInput): string {
  const cleanOrderNum = (input.orderNumber || "").trim().replace(/^#+/, "");
  const orderIdLabel = cleanOrderNum ? `#${cleanOrderNum}` : "Pending";

  const itemsList = (input.items || [])
    .map((it) => {
      const title = (it.product_name || it.name || "Product").trim();
      const qty = Math.max(1, Number(it.quantity || 1));
      return `${title} × ${qty}`;
    })
    .filter(Boolean);
  const productLine = itemsList.length > 0 ? itemsList.join(", ") : "Zupe Store Order";

  const totalAmt = Math.round(Number(input.totalAmount || 0));
  let paymentLines: string;
  if (input.isCod) {
    const fee = Number(input.codFee) || (totalAmt < 500 ? 19 : 49);
    const balance =
      input.doorstepBalance !== undefined
        ? Math.round(Number(input.doorstepBalance))
        : Math.max(0, totalAmt - fee);
    paymentLines =
      `💰 Total: ₹${totalAmt.toLocaleString("en-IN")} (₹${fee.toLocaleString("en-IN")} COD FEE ✅)\n` +
      `➡️ Balance: ₹${balance.toLocaleString("en-IN")} on Delivery 🚚`;
  } else {
    paymentLines = `💰 Total: ₹${totalAmt.toLocaleString("en-IN")} | Paid online ✅`;
  }

  const deliveryParts = [input.city?.trim(), input.pincode?.trim()].filter(Boolean);
  const deliveryLine = deliveryParts.length > 0 ? deliveryParts.join(" – ") : "India";
  const customerName = (input.customerName || "Customer").trim();

  return (
    `Hi Zupestore 👋\n\n` +
    `I just placed an order ✅\n` +
    `🧾 Order ID: ${orderIdLabel}\n` +
    `🛍️ Product: ${productLine}\n` +
    `${paymentLines}\n` +
    `📍 Delivery: ${deliveryLine}\n\n` +
    `Please confirm my order & share tracking updates 🙏\n` +
    `– ${customerName}`
  );
}

export function buildWhatsAppSupportUrl(input: SupportOrderMessageInput): string {
  const msg = buildWhatsAppSupportMessage(input);
  return `https://wa.me/${ZUPE_SUPPORT_WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`;
}
