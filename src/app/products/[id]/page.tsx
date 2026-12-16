import { notFound, permanentRedirect } from "next/navigation";
import { DEFAULT_PRODUCTS } from "@/data/zupeProducts";
import { executeD1Query } from "@/lib/d1";
import { ProductDetailClient } from "./ProductDetailClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const SLUG_ALIASES: Record<string, string> = {
  "victus-15": "hp-victus-15",
  victus: "hp-victus-15",
};

export default async function ProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const raw = decodeURIComponent(id || "").trim().toLowerCase();
  const clean = raw.replace(/[-_ ]+/g, "");

  if (SLUG_ALIASES[raw]) {
    permanentRedirect(`/products/${SLUG_ALIASES[raw]}`);
  }

  // 1. Check DEFAULT_PRODUCTS
  const defaultMatch = DEFAULT_PRODUCTS.find(
    (p) =>
      p.id.toLowerCase() === raw ||
      (p.slug && p.slug.toLowerCase() === raw) ||
      p.id.toLowerCase().replace(/[-_ ]+/g, "") === clean ||
      (p.slug && p.slug.toLowerCase().replace(/[-_ ]+/g, "") === clean)
  );

  let foundProduct = defaultMatch
    ? { id: defaultMatch.id, slug: defaultMatch.slug || defaultMatch.id }
    : null;

  // 2. Check Cloudflare D1 catalog if not matched in defaults
  if (!foundProduct) {
    try {
      const rows = await executeD1Query<{ id: string; slug: string }>(
        `SELECT id, slug FROM products WHERE LOWER(id) = ? OR LOWER(slug) = ? LIMIT 1`,
        [raw, raw]
      );
      if (rows && rows.length > 0) {
        foundProduct = rows[0];
      }
    } catch {}
  }

  if (!foundProduct) {
    notFound();
  }

  const canonical = (foundProduct.slug || foundProduct.id).toLowerCase();
  if (raw !== canonical && raw !== foundProduct.id.toLowerCase()) {
    permanentRedirect(`/products/${foundProduct.slug || foundProduct.id}`);
  }

  return <ProductDetailClient />;
}
