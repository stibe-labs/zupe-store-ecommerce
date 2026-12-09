import { NextResponse } from "next/server";
import { executeD1Query } from "@/lib/d1";
import { getMemoryStockOverride } from "@/lib/inventoryService";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const STORE_BASE_URL = (
  process.env.STORE_BASE_URL ||
  process.env.NEXT_PUBLIC_BASE_URL ||
  "https://zupestore.in"
).replace(/\/+$/, "");

function parseJsonSafe<T>(val: unknown, fallback: T): T {
  if (val === null || val === undefined || val === "") return fallback;
  if (typeof val === "object") return val as T;
  if (typeof val === "string") {
    try {
      const parsed = JSON.parse(val);
      return parsed !== null && parsed !== undefined ? (parsed as T) : fallback;
    } catch {
      return fallback;
    }
  }
  return fallback;
}

function toAbsoluteUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    return trimmed;
  }
  if (trimmed.startsWith("//")) {
    return `https:${trimmed}`;
  }
  return `${STORE_BASE_URL}${trimmed.startsWith("/") ? "" : "/"}${trimmed}`;
}

function cleanText(raw: unknown): string {
  if (raw === null || raw === undefined) return "";
  return String(raw)
    .replace(/<[^>]*>/g, " ")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function isHiddenOrInactive(p: Record<string, any>): boolean {
  if (p.deleted_at) return true;
  if (p.is_hidden === 1 || p.is_hidden === true) return true;
  if (p.is_active === 0 || p.is_active === false) return true;
  const status = String(p.status || "").trim().toLowerCase();
  if (status === "hidden" || status === "draft" || status === "archived" || status === "deleted" || status === "inactive") {
    return true;
  }
  return false;
}

export async function GET() {
  try {
    const rows = await executeD1Query<Record<string, any>>(
      "SELECT * FROM products ORDER BY created_at DESC;"
    );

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

    const lines: string[] = [headers.join(",")];

    for (const p of rows || []) {
      if (!p || isHiddenOrInactive(p)) continue;

      const slug = String(p.slug || p.id || "").trim();
      if (!slug) continue;

      const title = cleanText(p.name);
      if (!title) continue;

      const description =
        cleanText(p.description) ||
        cleanText(p.tagline) ||
        cleanText(p.subtitle) ||
        title;

      const sellingRaw = Number(p.offer_price) > 0 ? Math.min(Number(p.offer_price), Number(p.price) || Number(p.offer_price)) : Number(p.price);
      if (!Number.isFinite(sellingRaw) || sellingRaw <= 0) continue;

      const mrpRaw = Number(p.mrp) > 0 ? Math.max(Number(p.mrp), sellingRaw) : sellingRaw;

      const stockOverride = getMemoryStockOverride(String(p.id || "")) || getMemoryStockOverride(slug);
      const stockCount = stockOverride
        ? Number(stockOverride.stock_count)
        : p.stock_count !== null && p.stock_count !== undefined
          ? Number(p.stock_count)
          : 1;
      const inStockFlag = stockOverride
        ? Number(stockOverride.in_stock)
        : p.in_stock !== null && p.in_stock !== undefined
          ? Number(p.in_stock)
          : 1;
      const availability = inStockFlag > 0 && stockCount > 0 ? "in stock" : "out of stock";

      const isIronProduct = String(p.id || "") === "mini-portable-steam-iron" || slug.includes("iron");
      const rawImages = parseJsonSafe<string[]>(p.images, []);
      const candidateImages = [
        typeof p.poster_image === "string" ? p.poster_image : "",
        ...(Array.isArray(rawImages) ? rawImages : []),
      ]
        .map((img) => (typeof img === "string" ? toAbsoluteUrl(img) : ""))
        .filter((img) => {
          if (!img) return false;
          if (!isIronProduct && (img.includes("steam-iron") || img.includes("/products/iron/"))) {
            return false;
          }
          return true;
        });

      const uniqueImages = Array.from(new Set(candidateImages));
      const mainImage = uniqueImages[0] || "";
      if (!mainImage) continue;

      const additionalImages = uniqueImages.slice(1, 11).join(",");
      const productUrl = `${STORE_BASE_URL}/products/${encodeURIComponent(slug)}`;

      const rowCells = [
        slug,
        title,
        description,
        availability,
        "new",
        `${mrpRaw.toFixed(2)} INR`,
        `${sellingRaw.toFixed(2)} INR`,
        productUrl,
        mainImage,
        additionalImages,
        "Zupe Store",
      ];

      lines.push(rowCells.map(escapeCsvCell).join(","));
    }

    const csvBody = lines.join("\r\n");

    return new NextResponse(csvBody, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'inline; filename="meta-catalog.csv"',
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0",
        "Access-Control-Allow-Origin": "*",
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to generate Meta catalog feed" },
      { status: 500 }
    );
  }
}
