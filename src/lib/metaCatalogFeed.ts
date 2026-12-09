import { executeD1Query } from "@/lib/d1";
import { DEFAULT_PRODUCTS } from "@/data/zupeProducts";
import { siteConfig } from "@/config/siteConfig";
import { getMemoryStockOverride } from "@/lib/inventoryService";

const CANONICAL_STORE_ORIGIN = "https://vittallifestyle.com";

function getStoreOrigin(requestOrigin?: string): string {
  const configured = (siteConfig.url || CANONICAL_STORE_ORIGIN).trim().replace(/\/+$/, "");
  if (
    configured.startsWith("http") &&
    !configured.includes("workers.dev") &&
    !configured.includes("localhost")
  ) {
    return configured;
  }
  if (
    requestOrigin &&
    requestOrigin.startsWith("http") &&
    !requestOrigin.includes("workers.dev") &&
    !requestOrigin.includes("localhost") &&
    !requestOrigin.includes("admin.")
  ) {
    return requestOrigin.replace(/\/+$/, "");
  }
  return CANONICAL_STORE_ORIGIN;
}

function toAbsoluteUrl(rawUrl: string | undefined, origin: string): string {
  const s = String(rawUrl || "").trim();
  if (!s) return `${origin}/vl-logo-nobg.png`;
  if (/^https?:\/\//i.test(s)) return s;
  if (s.startsWith("//")) return `https:${s}`;
  return `${origin}${s.startsWith("/") ? s : `/${s}`}`;
}

function cleanText(raw: string | undefined, maxLen = 4000): string {
  const noHtml = String(raw || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
  return noHtml.length > maxLen ? noHtml.slice(0, maxLen - 3).trim() + "..." : noHtml;
}

function escapeCsvCell(val: string): string {
  const s = String(val ?? "");
  if (s.includes('"') || s.includes(",") || s.includes("\n") || s.includes("\r")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function parseJsonArray(val: unknown): string[] {
  if (Array.isArray(val)) {
    return val.map((v) => String(v || "").trim()).filter(Boolean);
  }
  if (typeof val === "string" && val.trim()) {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) {
        return parsed.map((v) => String(v || "").trim()).filter(Boolean);
      }
    } catch {
      if (val.startsWith("http") || val.startsWith("/")) {
        return [val.trim()];
      }
    }
  }
  return [];
}

function isProductHiddenOrDeleted(p: any): boolean {
  if (!p) return true;
  if (p.is_active === 0 || p.is_active === false) return true;
  if (p.active === 0 || p.active === false) return true;
  if (p.hidden === 1 || p.hidden === true || p.is_hidden === 1 || p.is_hidden === true) return true;
  const status = String(p.status || "").toLowerCase().trim();
  if (status === "hidden" || status === "draft" || status === "archived" || status === "deleted" || status === "inactive") {
    return true;
  }
  return false;
}

/**
 * Generates an RFC 4180 CSV product feed formatted for Meta Commerce Manager
 * (Facebook / Instagram / WhatsApp Catalogs).
 */
export async function generateMetaCatalogCsv(requestOrigin?: string): Promise<string> {
  const origin = getStoreOrigin(requestOrigin);

  // Query D1 directly so deleted/edited products immediately reflect in the feed
  let rawProducts: any[] = [];
  let loadedFromD1 = false;

  try {
    const d1Rows = await executeD1Query<any>("SELECT * FROM products ORDER BY created_at DESC;");
    if (d1Rows !== null && Array.isArray(d1Rows)) {
      rawProducts = d1Rows;
      loadedFromD1 = true;
    }
  } catch (err) {
    console.warn("[Meta Catalog Feed] D1 query error, falling back:", err);
  }

  // Only fall back to static defaults when D1 itself is unreachable/unseeded (never re-inject deleted D1 products)
  if (!loadedFromD1 || rawProducts.length === 0) {
    if (!loadedFromD1) {
      rawProducts = [...DEFAULT_PRODUCTS];
    }
  }

  const headers = [
    "id",
    "title",
    "description",
    "availability",
    "condition",
    "price",
    "sale_price",
    "link",
    "image_link",
    "additional_image_link",
    "brand",
  ];

  const rows: string[] = [headers.join(",")];
  const seenIds = new Set<string>();

  for (const p of rawProducts) {
    if (isProductHiddenOrDeleted(p)) continue;

    const feedId = String(p.slug || p.id || "").trim();
    if (!feedId || seenIds.has(feedId)) continue;
    seenIds.add(feedId);

    const title = cleanText(p.name, 200) || feedId;
    const rawDesc =
      cleanText(p.description, 4500) ||
      cleanText(p.tagline, 500) ||
      cleanText(p.subtitle, 500) ||
      title;

    // Live stock + memory override alignment (matches /api/products)
    const stockOverride = getMemoryStockOverride(p.id || "") || getMemoryStockOverride(feedId);
    const d1Stock = p.stock_count !== undefined && p.stock_count !== null ? Number(p.stock_count) : 50;
    const finalStock = stockOverride ? Math.min(d1Stock, stockOverride.stock_count) : d1Stock;
    const d1InStock = p.in_stock !== undefined && p.in_stock !== null ? Number(p.in_stock) : 1;
    const isAvailable =
      finalStock > 0 &&
      d1InStock !== 0 &&
      (stockOverride ? stockOverride.in_stock !== 0 : true);

    const availability = isAvailable ? "in stock" : "out of stock";
    const condition = "new";

    const sellingNum = Math.max(0, Number(p.offer_price ?? p.price ?? 0) || 0);
    const baseMrpNum = Math.max(sellingNum, Number(p.mrp ?? p.price ?? sellingNum) || sellingNum);
    const price = `${baseMrpNum.toFixed(2)} INR`;
    const salePrice = sellingNum > 0 ? `${sellingNum.toFixed(2)} INR` : price;

    const link = `${origin}/products/${encodeURIComponent(feedId)}`;

    const poster = String(p.poster_image || "").trim();
    const gallery = parseJsonArray(p.images);
    const allImages = Array.from(
      new Set(
        [poster, ...gallery]
          .filter(Boolean)
          .map((img) => toAbsoluteUrl(img, origin))
      )
    );

    const imageLink = allImages[0] || `${origin}/vl-logo-nobg.png`;
    const additionalImageLink = allImages.slice(1, 11).join(",");
    const brand = "VittalLifestyle";

    const line = [
      feedId,
      title,
      rawDesc,
      availability,
      condition,
      price,
      salePrice,
      link,
      imageLink,
      additionalImageLink,
      brand,
    ]
      .map(escapeCsvCell)
      .join(",");

    rows.push(line);
  }

  return rows.join("\r\n");
}
