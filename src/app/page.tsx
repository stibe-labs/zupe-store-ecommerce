import React from "react";
import { Navbar } from "@/components/Navbar";
import { VittalDigitalStorefront } from "@/components/TurkiyeJamStorefront";
import { Footer } from "@/components/Footer";
import { executeD1Query } from "@/lib/d1";
import { getProductReviewStatsMap } from "@/lib/reviewStore";
import { Product } from "@/types/product";
import { DEFAULT_PRODUCTS } from "@/data/zupeProducts";

export const dynamic = "force-dynamic";
export const revalidate = 0;

async function getInitialProducts(): Promise<Product[]> {
  let reviewStatsMap: Map<string, { count: number; rating: number }> | undefined;
  try {
    reviewStatsMap = await getProductReviewStatsMap();
  } catch {}

  const applyReviewStats = (list: Product[]): Product[] =>
    list.map((p) => {
      const pid = String(p.id || "").toLowerCase().trim();
      const pslug = String(p.slug || "").toLowerCase().trim();
      const stats = reviewStatsMap?.get(pslug) || reviewStatsMap?.get(pid);
      return {
        ...p,
        rating: stats && stats.count > 0 ? stats.rating : 0,
        review_count: stats && stats.count > 0 ? stats.count : 0,
      };
    });

  try {
    const d1Results = await executeD1Query<Product>(
      "SELECT id, slug, name, subtitle, category, price, mrp, stock_count, poster_image, in_stock, rating, review_count, badge FROM products;"
    );
    if (d1Results && Array.isArray(d1Results) && d1Results.length > 0) {
      return applyReviewStats(d1Results);
    }
  } catch (err) {
    console.warn("Could not load products on SSR:", err);
  }
  return applyReviewStats(DEFAULT_PRODUCTS);
}

export default async function Home() {
  const initialProducts = await getInitialProducts();

  return (
    <main className="min-h-screen bg-[#F4F7FA] text-[#171C24] selection:bg-[#27AAE1] selection:text-white">
      {/* 1. Vittal Digital Navigation Bar */}
      <Navbar />

      {/* 2. Dedicated High-Conversion Vittal Digital Storefront Experience (No hero banner) */}
      <VittalDigitalStorefront
        initialProducts={initialProducts}
      />

      {/* 3. Brand Footer */}
      <Footer />
    </main>
  );
}
