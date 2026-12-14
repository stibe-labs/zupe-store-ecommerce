import { executeD1Query } from "@/lib/d1";
import { DEFAULT_PRODUCTS } from "@/data/zupeProducts";
import { validateCoupon } from "@/lib/couponStore";
import { Product } from "@/types/product";

export interface AuthoritativeItemInput {
  id?: string;
  product_id?: string;
  name?: string;
  product_name?: string;
  quantity?: number;
  price?: number;
  unit_price?: number;
  bundle_tier?: number;
  image?: string;
  poster_image?: string;
  color?: string;
}

export interface PendingCheckoutSnapshot {
  razorpay_order_id: string;
  amount: number;
  order_payload: any;
  created_at: string;
}

const inMemoryPendingCheckouts = new Map<string, PendingCheckoutSnapshot>();

async function getAuthoritativeCatalog(): Promise<Product[]> {
  const byId = new Map<string, Product>();
  for (const dp of DEFAULT_PRODUCTS) {
    byId.set(dp.id.toLowerCase(), dp);
  }
  try {
    const rows = await executeD1Query<any>("SELECT * FROM products");
    if (Array.isArray(rows)) {
      for (const r of rows) {
        const pid = String(r.id || "").toLowerCase();
        if (!pid) continue;
        const base = byId.get(pid);
        let parsedTiers = base?.bundle_tiers;
        if (typeof r.bundle_tiers === "string") {
          try {
            parsedTiers = JSON.parse(r.bundle_tiers);
          } catch {}
        } else if (Array.isArray(r.bundle_tiers)) {
          parsedTiers = r.bundle_tiers;
        }
        byId.set(pid, {
          ...(base || {}),
          ...r,
          price: Number(r.price ?? base?.price ?? 0),
          offer_price:
            r.offer_price !== null && r.offer_price !== undefined
              ? Number(r.offer_price)
              : base?.offer_price,
          bundle_tiers: parsedTiers,
        } as Product);
      }
    }
  } catch (err) {
    console.warn("Authoritative catalog D1 load warning, using defaults:", err);
  }
  return Array.from(byId.values());
}

function findCatalogProduct(catalog: Product[], it: AuthoritativeItemInput): Product | undefined {
  const pid = String(it.product_id || it.id || "").toLowerCase().trim();
  const pname = String(it.product_name || it.name || "").toLowerCase().trim();
  if (pid) {
    const exact = catalog.find(
      (p) => p.id.toLowerCase() === pid || (p.slug && p.slug.toLowerCase() === pid)
    );
    if (exact) return exact;
    // Alias support (e.g. victus-15 -> hp-victus-15)
    const cleanPid = pid.replace(/[-_ ]+/g, "");
    const norm = catalog.find(
      (p) =>
        p.id.toLowerCase().replace(/[-_ ]+/g, "") === cleanPid ||
        (p.slug && p.slug.toLowerCase().replace(/[-_ ]+/g, "") === cleanPid) ||
        (cleanPid === "victus15" && p.id === "hp-victus-15")
    );
    if (norm) return norm;
  }
  if (pname) {
    return catalog.find((p) => p.name.toLowerCase().trim() === pname);
  }
  return undefined;
}

export async function computeAuthoritativeOrderTotal(params: {
  items: AuthoritativeItemInput[];
  paymentMethod?: string;
  promoCode?: string;
  customerPhone?: string;
  customerEmail?: string;
}): Promise<{
  valid: boolean;
  error?: string;
  subtotal: number;
  shippingFee: number;
  discountAmount: number;
  grandTotal: number;
  appliedPromo?: string;
  normalizedItems: any[];
}> {
  const items = Array.isArray(params.items) ? params.items : [];
  if (items.length === 0) {
    return {
      valid: false,
      error: "Cart is empty.",
      subtotal: 0,
      shippingFee: 0,
      discountAmount: 0,
      grandTotal: 0,
      normalizedItems: [],
    };
  }

  const catalog = await getAuthoritativeCatalog();
  let subtotal = 0;
  const normalizedItems: any[] = [];

  for (const it of items) {
    const qty = Math.max(1, Math.min(99, Math.floor(Number(it.quantity) || 1)));
    const prod = findCatalogProduct(catalog, it);
    if (!prod) {
      return {
        valid: false,
        error: `Unknown or unavailable product in cart: ${it.product_name || it.name || it.product_id || it.id || "item"}`,
        subtotal: 0,
        shippingFee: 0,
        discountAmount: 0,
        grandTotal: 0,
        normalizedItems: [],
      };
    }

    const baseUnitPrice = Number(prod.offer_price || prod.price) || 0;
    let lineTotal = baseUnitPrice * qty;
    let effectiveUnitPrice = baseUnitPrice;
    let bundleTotal: number | undefined;
    let bundleSavings: number | undefined;
    let offerLabel: string | undefined;

    if (it.bundle_tier && Number(it.bundle_tier) > 1 && Array.isArray(prod.bundle_tiers)) {
      const matchedTier: any = prod.bundle_tiers.find(
        (t: any) => Number(t.tier || t.qty || t.quantity) === Number(it.bundle_tier)
      );
      if (matchedTier) {
        const tierTotal = Number(matchedTier.total_price ?? matchedTier.price ?? 0);
        if (tierTotal > 0) {
          lineTotal = tierTotal;
          effectiveUnitPrice = Math.round(tierTotal / qty);
          bundleTotal = tierTotal;
          bundleSavings = Math.max(0, baseUnitPrice * qty - tierTotal);
          offerLabel = matchedTier.label || matchedTier.badge || offerLabel;
        }
      }
    }

    subtotal += lineTotal;
    normalizedItems.push({
      ...it,
      id: prod.id,
      product_id: prod.id,
      name: prod.name,
      product_name: prod.name,
      quantity: qty,
      price: effectiveUnitPrice,
      unit_price: effectiveUnitPrice,
      original_price: baseUnitPrice,
      bundle_total: bundleTotal,
      bundle_savings: bundleSavings,
      offer_label: offerLabel,
      image: it.image || it.poster_image || prod.poster_image,
    });
  }

  const pmLower = (params.paymentMethod || "").toLowerCase();
  const isCod = pmLower === "cod" || pmLower.includes("cash on delivery");
  const shippingFee = subtotal >= 2999 ? 0 : isCod ? 49 : 0;

  let discountAmount = 0;
  let appliedPromo: string | undefined;
  const rawPromo = (params.promoCode || "").trim().toUpperCase();

  if (rawPromo) {
    const couponRes = await validateCoupon(
      rawPromo,
      subtotal,
      normalizedItems.map((ni) => ({
        id: ni.product_id,
        name: ni.name,
        price: ni.unit_price,
        quantity: ni.quantity,
      })),
      {
        paymentMethod: params.paymentMethod,
        customerPhone: params.customerPhone,
        customerEmail: params.customerEmail,
      }
    );
    if (!couponRes.valid) {
      return {
        valid: false,
        error: couponRes.error || `Promo code "${rawPromo}" cannot be applied.`,
        subtotal,
        shippingFee,
        discountAmount: 0,
        grandTotal: Math.max(0, subtotal + shippingFee),
        normalizedItems,
      };
    }
    discountAmount = couponRes.discount;
    appliedPromo = couponRes.code || rawPromo;
  }

  const grandTotal = Math.max(0, subtotal + shippingFee - discountAmount);
  return {
    valid: true,
    subtotal,
    shippingFee,
    discountAmount,
    grandTotal,
    appliedPromo,
    normalizedItems,
  };
}

export async function savePendingCheckout(snapshot: PendingCheckoutSnapshot): Promise<void> {
  inMemoryPendingCheckouts.set(snapshot.razorpay_order_id, snapshot);
  try {
    await executeD1Query(`
      CREATE TABLE IF NOT EXISTS razorpay_pending_orders (
        razorpay_order_id TEXT PRIMARY KEY,
        amount REAL NOT NULL DEFAULT 0,
        order_payload TEXT NOT NULL,
        created_at TEXT
      )
    `);
    await executeD1Query(
      `INSERT OR REPLACE INTO razorpay_pending_orders (razorpay_order_id, amount, order_payload, created_at)
       VALUES (?, ?, ?, ?)`,
      [
        snapshot.razorpay_order_id,
        snapshot.amount,
        JSON.stringify(snapshot.order_payload || {}),
        snapshot.created_at,
      ]
    );
  } catch (err) {
    console.warn("Could not persist pending checkout snapshot:", err);
  }
}

export async function getPendingCheckout(razorpayOrderId: string): Promise<PendingCheckoutSnapshot | null> {
  if (!razorpayOrderId) return null;
  const mem = inMemoryPendingCheckouts.get(razorpayOrderId);
  if (mem) return mem;
  try {
    const rows = await executeD1Query<any>(
      `SELECT * FROM razorpay_pending_orders WHERE razorpay_order_id = ? LIMIT 1`,
      [razorpayOrderId]
    );
    if (rows && rows.length > 0) {
      let payload = {};
      try {
        payload = typeof rows[0].order_payload === "string" ? JSON.parse(rows[0].order_payload) : rows[0].order_payload;
      } catch {}
      return {
        razorpay_order_id: rows[0].razorpay_order_id,
        amount: Number(rows[0].amount) || 0,
        order_payload: payload,
        created_at: rows[0].created_at || new Date().toISOString(),
      };
    }
  } catch {}
  return null;
}
