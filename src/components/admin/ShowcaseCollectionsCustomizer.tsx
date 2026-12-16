"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import {
  Sparkles,
  Flame,
  Tag,
  Zap,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  Save,
  Search,
  Check,
  X,
  ShoppingBag,
  Grid3X3,
  Star,
  CheckSquare,
} from "lucide-react";
import { Product } from "@/types/product";
import { DEFAULT_PRODUCTS } from "@/data/zupeProducts";
import {
  ShowcaseCollectionsConfig,
  DEFAULT_SHOWCASE_COLLECTIONS,
} from "@/lib/storeContent";
import ConfirmActionModal from "@/components/admin/ConfirmActionModal";

interface ShowcaseCollectionsCustomizerProps {
  showToast: (type: "success" | "error", text: string) => void;
}

type ShowcaseKey = "featured_deals" | "trending" | "explore_all";
type ShowcaseListKey =
  | "featuredDealsProductIds"
  | "trendingProductIds"
  | "exploreAllProductIds";

interface ShowcaseMeta {
  key: ShowcaseKey;
  configKey: ShowcaseListKey;
  title: string;
  badge: string;
  icon: React.ElementType;
  color: string;
  badgeBg: string;
  badgeText: string;
  description: string;
  destination: string;
}

const SHOWCASE_SECTIONS: ShowcaseMeta[] = [
  {
    key: "featured_deals",
    configKey: "featuredDealsProductIds",
    title: "Today's Featured Deals",
    badge: "Homepage Featured Deals",
    icon: Tag,
    color: "#27AAE1",
    badgeBg: "bg-sky-50 border-sky-200",
    badgeText: "text-sky-800",
    description:
      "Curated deal products displayed in the 6-card Today's Featured Deals grid with live countdown timer on the homepage.",
    destination: "Homepage › Today's Featured Deals",
  },
  {
    key: "trending",
    configKey: "trendingProductIds",
    title: "Trending This Week",
    badge: "2×2 Grids + Big Spotlight Card",
    icon: Zap,
    color: "#F59E0B",
    badgeBg: "bg-amber-50 border-amber-200",
    badgeText: "text-amber-800",
    description:
      "Select the featured center Big Spotlight product card and up to 8 small cards (4 Left + 4 Right) shown in Trending This Week.",
    destination: "Homepage › Trending This Week",
  },
  {
    key: "explore_all",
    configKey: "exploreAllProductIds",
    title: "Explore All Products",
    badge: "Full Storefront Grid",
    icon: Grid3X3,
    color: "#10B981",
    badgeBg: "bg-emerald-50 border-emerald-200",
    badgeText: "text-emerald-800",
    description:
      "Show your entire catalog automatically with Select All Products, or hand-pick and reorder specific products for the Explore All Products grid.",
    destination: "Homepage › Explore All Products",
  },
];

export function ShowcaseCollectionsCustomizer({
  showToast,
}: ShowcaseCollectionsCustomizerProps) {
  const [activeTab, setActiveTab] = useState<ShowcaseKey>("featured_deals");
  const [collections, setCollections] = useState<ShowcaseCollectionsConfig>(
    DEFAULT_SHOWCASE_COLLECTIONS
  );
  const [allProducts, setAllProducts] = useState<Product[]>(DEFAULT_PRODUCTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"collection" | "spotlight">("collection");
  const [modalSearch, setModalSearch] = useState("");
  const [modalCategory, setModalCategory] = useState("All");

  // Fetch collections & products on mount
  useEffect(() => {
    let isMounted = true;
    async function loadData() {
      try {
        const [showcaseRes, productsRes] = await Promise.all([
          fetch("/api/content/showcase"),
          fetch("/api/products"),
        ]);

        if (showcaseRes.ok) {
          const showcaseData = await showcaseRes.json();
          if (showcaseData.collections && isMounted) {
            setCollections(showcaseData.collections);
          }
        }

        if (productsRes.ok) {
          const productsData = await productsRes.json();
          const items = Array.isArray(productsData)
            ? productsData
            : productsData?.products;
          if (Array.isArray(items) && items.length > 0 && isMounted) {
            setAllProducts(items);
          }
        }
      } catch (err) {
        console.error("Failed to load showcase data:", err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    loadData();
    return () => {
      isMounted = false;
    };
  }, []);

  const activeMeta = SHOWCASE_SECTIONS.find((s) => s.key === activeTab)!;
  const currentProductIds: string[] = collections[activeMeta.configKey] || [];
  const isExploreSelectAll =
    activeTab === "explore_all" && Boolean(collections.exploreSelectAll);

  // Effective displayed IDs when Explore All has Select All enabled
  const effectiveProductIds = isExploreSelectAll
    ? allProducts.map((p) => p.id)
    : currentProductIds;

  // Map IDs to actual product objects in order
  const currentSelectedProducts = effectiveProductIds
    .map((id) => allProducts.find((p) => p.id === id || p.slug === id))
    .filter(Boolean) as Product[];

  // Resolve spotlight product for Trending This Week center big card
  const spotlightProduct =
    allProducts.find(
      (p) =>
        p.id === collections.trendingSpotlightProductId ||
        p.slug === collections.trendingSpotlightProductId
    ) || null;

  // Save changes to API
  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/content/showcase", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ collections }),
      });
      const data = await res.json();
      if (data.success) {
        if (data.collections) {
          setCollections(data.collections);
        }
        showToast("success", "Showcase collections saved successfully!");
      } else {
        showToast("error", data.error || "Failed to save collections.");
      }
    } catch {
      showToast("error", "Network error saving collections.");
    } finally {
      setSaving(false);
    }
  };

  // Reset to default
  const executeResetDefaults = async () => {
    setShowResetConfirm(false);
    setSaving(true);
    try {
      const res = await fetch("/api/content/showcase", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset_defaults" }),
      });
      const data = await res.json();
      if (data.success && data.collections) {
        setCollections(data.collections);
        showToast("success", "Reset to default showcase collections.");
      } else {
        showToast("error", data.error || "Failed to reset defaults.");
      }
    } catch {
      showToast("error", "Error resetting defaults.");
    } finally {
      setSaving(false);
    }
  };

  // Toggle "Select All Products" for Explore All Products section
  const toggleExploreSelectAll = (nextState?: boolean) => {
    setCollections((prev) => {
      const target =
        typeof nextState === "boolean" ? nextState : !prev.exploreSelectAll;
      return {
        ...prev,
        exploreSelectAll: target,
        exploreAllProductIds: target
          ? allProducts.map((p) => p.id)
          : prev.exploreAllProductIds && prev.exploreAllProductIds.length > 0
            ? prev.exploreAllProductIds
            : allProducts.map((p) => p.id),
      };
    });
  };

  // Move product up/down in current collection
  const moveProduct = (index: number, direction: "up" | "down") => {
    const list = [...effectiveProductIds];
    const targetIdx = direction === "up" ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= list.length) return;
    const temp = list[index];
    list[index] = list[targetIdx];
    list[targetIdx] = temp;
    setCollections((prev) => ({
      ...prev,
      ...(activeTab === "explore_all" ? { exploreSelectAll: false } : {}),
      [activeMeta.configKey]: list,
    }));
  };

  // Remove single product from current collection
  const removeProduct = (id: string) => {
    const baseList = isExploreSelectAll
      ? allProducts.map((p) => p.id)
      : currentProductIds;
    setCollections((prev) => ({
      ...prev,
      ...(activeTab === "explore_all" ? { exploreSelectAll: false } : {}),
      [activeMeta.configKey]: baseList.filter((item) => item !== id),
    }));
  };

  // Select single spotlight product or toggle collection product in modal
  const toggleModalProduct = (id: string) => {
    if (modalMode === "spotlight") {
      setCollections((prev) => ({
        ...prev,
        trendingSpotlightProductId: id,
      }));
      setIsModalOpen(false);
      return;
    }

    const baseList = isExploreSelectAll
      ? allProducts.map((p) => p.id)
      : currentProductIds;
    const isSelected = baseList.includes(id);
    const updated = isSelected
      ? baseList.filter((item) => item !== id)
      : [...baseList, id];

    setCollections((prev) => ({
      ...prev,
      ...(activeTab === "explore_all" ? { exploreSelectAll: false } : {}),
      [activeMeta.configKey]: updated,
    }));
  };

  const selectAllInModal = () => {
    const allIds = allProducts.map((p) => p.id);
    setCollections((prev) => ({
      ...prev,
      ...(activeTab === "explore_all" ? { exploreSelectAll: true } : {}),
      [activeMeta.configKey]: allIds,
    }));
  };

  const clearAllInModal = () => {
    setCollections((prev) => ({
      ...prev,
      ...(activeTab === "explore_all" ? { exploreSelectAll: false } : {}),
      [activeMeta.configKey]: [],
    }));
  };

  // Categories list for modal filter
  const uniqueCategories = [
    "All",
    ...Array.from(new Set(allProducts.map((p) => p.category).filter(Boolean))),
  ];

  // Filter products inside modal
  const filteredModalProducts = allProducts.filter((product) => {
    if (modalCategory !== "All" && product.category !== modalCategory) {
      return false;
    }
    if (modalSearch.trim()) {
      const q = modalSearch.toLowerCase();
      const matchName = product.name?.toLowerCase().includes(q);
      const matchCat = product.category?.toLowerCase().includes(q);
      const matchSub = product.subcategory?.toLowerCase().includes(q);
      const matchId = product.id?.toLowerCase().includes(q);
      if (!matchName && !matchCat && !matchSub && !matchId) return false;
    }
    return true;
  });

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-xs">
        <div className="w-8 h-8 border-3 border-[#FF7A00] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-sm font-semibold text-slate-500">
          Loading Showcase Collections...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Controls Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-orange-50 text-[#061B2B]">
              <Sparkles className="w-5 h-5" />
            </span>
            <h2 className="text-lg font-semibold text-slate-900 tracking-tight">
              Showcase Collections Manager
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl leading-relaxed">
            Select and reorder products displayed in{" "}
            <strong>Today&apos;s Featured Deals</strong>,{" "}
            <strong>Trending This Week</strong> (including the Big Spotlight card), and{" "}
            <strong>Explore All Products</strong>. Changes sync live to the storefront.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={() => setShowResetConfirm(true)}
            disabled={saving}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
            title="Reset to default selections"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
            <span>Reset Defaults</span>
          </button>

          <button
            onClick={handleSave}
            disabled={saving}
            className="px-5 py-2 rounded-xl bg-[#27AAE1] hover:bg-[#1D96CA] text-white text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer shadow-sm disabled:opacity-50"
          >
            {saving ? (
              <>
                <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Save className="w-3.5 h-3.5" />
                <span>Save Showcase Collections</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* 3 Showcase Tabs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {SHOWCASE_SECTIONS.map((sec) => {
          const isAllMode =
            sec.key === "explore_all" && Boolean(collections.exploreSelectAll);
          const count = isAllMode
            ? allProducts.length
            : (collections[sec.configKey] || []).length;
          const isActive = activeTab === sec.key;
          const Icon = sec.icon;

          return (
            <button
              key={sec.key}
              onClick={() => setActiveTab(sec.key)}
              className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                isActive
                  ? "bg-white border-[#27AAE1] ring-2 ring-[#27AAE1]/20 shadow-md"
                  : "bg-white/80 border-slate-200 hover:border-slate-300 hover:bg-white shadow-xs"
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span
                  className="w-8 h-8 rounded-xl flex items-center justify-center text-white"
                  style={{ backgroundColor: sec.color }}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <span
                  className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                    isActive
                      ? "bg-sky-50 border-sky-200 text-[#061B2B]"
                      : "bg-slate-100 border-slate-200 text-slate-600"
                  }`}
                >
                  {isAllMode
                    ? `All (${count})`
                    : `${count} ${count === 1 ? "Product" : "Products"}`}
                </span>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-800">{sec.title}</p>
                <p className="text-[10px] text-slate-400 truncate mt-0.5">
                  {sec.destination}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Section Panel */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-5">
        {/* Section Info Card */}
        <div className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${activeMeta.badgeBg}`}>
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`text-xs font-semibold uppercase tracking-wider ${activeMeta.badgeText}`}>
                {activeMeta.title}
              </span>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-white/80 text-slate-700 border border-slate-200/50">
                {isExploreSelectAll
                  ? `All ${allProducts.length} Products Selected`
                  : `${currentSelectedProducts.length} Selected`}
              </span>
              {activeTab === "trending" && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-white/80 text-amber-800 border border-amber-200">
                  8 Grid Cards + 1 Big Card
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {activeMeta.description}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {activeTab === "explore_all" && (
              <button
                onClick={() => toggleExploreSelectAll(!isExploreSelectAll)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs border ${
                  isExploreSelectAll
                    ? "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600"
                    : "bg-white hover:bg-emerald-50 text-emerald-700 border-emerald-300"
                }`}
              >
                <CheckSquare className="w-3.5 h-3.5" />
                <span>
                  {isExploreSelectAll
                    ? "All Products Selected"
                    : "Select All Products"}
                </span>
              </button>
            )}

            <button
              onClick={() => {
                setModalMode("collection");
                setModalSearch("");
                setModalCategory("All");
                setIsModalOpen(true);
              }}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Select / Add Products</span>
            </button>
          </div>
        </div>

        {/* EXTRA OPTION FOR TRENDING THIS WEEK: Big Spotlight Product Card Selector */}
        {activeTab === "trending" && (
          <div className="rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50/70 via-white to-sky-50/50 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-semibold uppercase tracking-wider">
                    <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                    Center Big Product Card
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500">
                    Large Spotlight Showcase Column
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  Pick the single featured product shown in the large center column between the two 2×2 product grids.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {collections.trendingSpotlightProductId !== "airpods-max-pink" && (
                  <button
                    onClick={() =>
                      setCollections((prev) => ({
                        ...prev,
                        trendingSpotlightProductId: "airpods-max-pink",
                      }))
                    }
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-[11px] font-semibold cursor-pointer transition-colors"
                  >
                    Default AirPods Max
                  </button>
                )}
                <button
                  onClick={() => {
                    setModalMode("spotlight");
                    setModalSearch("");
                    setModalCategory("All");
                    setIsModalOpen(true);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#27AAE1] hover:bg-[#1D96CA] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    {spotlightProduct
                      ? "Change Big Card Product"
                      : "Select Big Card Product"}
                  </span>
                </button>
              </div>
            </div>

            {spotlightProduct ? (
              <div className="p-3 bg-white rounded-xl border border-amber-200/80 flex items-center justify-between gap-3 shadow-2xs">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative w-14 h-14 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden shrink-0">
                    {spotlightProduct.poster_image ? (
                      <Image
                        src={spotlightProduct.poster_image}
                        alt={spotlightProduct.name}
                        fill
                        sizes="56px"
                        className="object-contain p-1"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-300">
                        <ShoppingBag className="w-5 h-5" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-xs font-semibold text-slate-900 truncate max-w-md">
                        {spotlightProduct.name}
                      </p>
                      {spotlightProduct.id === "airpods-max-pink" && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-pink-50 text-pink-700 border border-pink-200">
                          3-Color Stage Carousel
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {spotlightProduct.category || "Electronics"} · ₹
                      {spotlightProduct.price.toLocaleString("en-IN")}
                      {spotlightProduct.mrp &&
                        spotlightProduct.mrp > spotlightProduct.price && (
                          <span className="line-through ml-1.5 text-slate-400">
                            ₹{spotlightProduct.mrp.toLocaleString("en-IN")}
                          </span>
                        )}
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 shrink-0">
                  Spotlight Active
                </span>
              </div>
            ) : (
              <div className="p-3 bg-white/80 rounded-xl border border-dashed border-amber-300 text-xs text-slate-500">
                No custom big card selected — storefront uses the default Apple AirPods Max spotlight showcase.
              </div>
            )}
          </div>
        )}

        {/* EXTRA OPTION FOR EXPLORE ALL PRODUCTS: Select All Info Banner */}
        {activeTab === "explore_all" && isExploreSelectAll && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-emerald-900 font-semibold">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                <strong>Select All Products</strong> is active — all{" "}
                <strong>{allProducts.length}</strong> catalog products (plus any new products you add in the future) will appear in <strong>Explore All Products</strong>.
              </span>
            </div>
            <button
              onClick={() => toggleExploreSelectAll(false)}
              className="text-[11px] font-semibold text-emerald-800 hover:underline self-start sm:self-auto cursor-pointer shrink-0"
            >
              Switch to Custom Selection
            </button>
          </div>
        )}

        {/* Selected Products List */}
        {currentSelectedProducts.length === 0 ? (
          <div className="border-2 border-dashed border-slate-200 rounded-2xl p-10 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto text-slate-400">
              <ShoppingBag className="w-6 h-6" />
            </div>
            <p className="text-sm font-semibold text-slate-700">
              No products selected for {activeMeta.title}
            </p>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              Click the button below to pick products from your store catalog to showcase in this section.
            </p>
            <button
              onClick={() => {
                setModalMode("collection");
                setModalSearch("");
                setModalCategory("All");
                setIsModalOpen(true);
              }}
              className="px-4 py-2 rounded-xl bg-[#27AAE1] hover:bg-[#1D96CA] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Products to {activeMeta.title}</span>
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-400 uppercase tracking-wider px-2">
              <span>Selected Products & Display Order</span>
              <span>Reorder / Remove</span>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden">
              {currentSelectedProducts.map((product, index) => {
                const isFirst = index === 0;
                const isLast = index === currentSelectedProducts.length - 1;
                const isOutOfStock =
                  product.in_stock === 0 ||
                  (product.stock_count !== undefined && product.stock_count <= 0);

                return (
                  <div
                    key={product.id}
                    className="p-3 bg-white hover:bg-slate-50/70 transition-colors flex items-center justify-between gap-3"
                  >
                    {/* Left: Index + Image + Info */}
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-6 text-center text-xs font-semibold text-slate-400">
                        #{index + 1}
                      </span>

                      <div className="relative w-12 h-12 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden shrink-0">
                        {product.poster_image ? (
                          <Image
                            src={product.poster_image}
                            alt={product.name}
                            fill
                            sizes="48px"
                            className="object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-slate-300">
                            <ShoppingBag className="w-5 h-5" />
                          </div>
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-xs font-semibold text-slate-800 truncate max-w-xs sm:max-w-md">
                            {product.name}
                          </p>
                          {isOutOfStock ? (
                            <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded-sm bg-red-100 text-red-700 shrink-0">
                              Out of Stock
                            </span>
                          ) : (
                            <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded-sm bg-emerald-100 text-emerald-700 shrink-0">
                              In Stock
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400 truncate mt-0.5">
                          {product.category || "General"}
                          {product.subcategory ? ` › ${product.subcategory}` : ""} · ₹{product.price}
                          {product.mrp && product.mrp > product.price && (
                            <span className="line-through ml-1 text-slate-300">
                              ₹{product.mrp}
                            </span>
                          )}
                        </p>
                      </div>
                    </div>

                    {/* Right: Move Up / Down & Remove */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => moveProduct(index, "up")}
                        disabled={isFirst}
                        className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
                        title="Move Up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => moveProduct(index, "down")}
                        disabled={isLast}
                        className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
                        title="Move Down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => removeProduct(product.id)}
                        className="p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600 transition-colors cursor-pointer ml-1"
                        title="Remove from collection"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Product Selection Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl border border-slate-100 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <span>
                    {modalMode === "spotlight"
                      ? "Select Big Spotlight Product"
                      : `Select Products for ${activeMeta.title}`}
                  </span>
                  {modalMode === "collection" && (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-sky-100 text-[#061B2B] font-semibold">
                      {effectiveProductIds.length} Selected
                    </span>
                  )}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {modalMode === "spotlight"
                    ? "Pick one product to highlight in the large center column of Trending This Week."
                    : "Check or uncheck products to include them in this showcase collection."}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {modalMode === "collection" && (
                  <>
                    <button
                      onClick={selectAllInModal}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] font-semibold cursor-pointer transition-colors"
                    >
                      Select All
                    </button>
                    <button
                      onClick={clearAllInModal}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[11px] font-semibold cursor-pointer transition-colors"
                    >
                      Clear
                    </button>
                  </>
                )}
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Search & Filters */}
            <div className="p-4 bg-slate-50 border-b border-slate-100 space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={modalSearch}
                  onChange={(e) => setModalSearch(e.target.value)}
                  placeholder="Search products by title, category, or ID..."
                  className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#061B2B]/20 focus:border-[#061B2B]"
                />
              </div>

              {/* Category Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs scrollbar-none">
                {uniqueCategories.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setModalCategory(cat)}
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      modalCategory === cat
                        ? "bg-[#27AAE1] text-white"
                        : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Modal Products List */}
            <div className="p-4 overflow-y-auto flex-1 divide-y divide-slate-100 space-y-1">
              {filteredModalProducts.length === 0 ? (
                <div className="py-12 text-center text-slate-400 text-xs">
                  No products found matching &ldquo;{modalSearch}&rdquo;
                </div>
              ) : (
                filteredModalProducts.map((product) => {
                  const isChecked =
                    modalMode === "spotlight"
                      ? collections.trendingSpotlightProductId === product.id ||
                        collections.trendingSpotlightProductId === product.slug
                      : effectiveProductIds.includes(product.id) ||
                        effectiveProductIds.includes(product.slug);
                  const isOutOfStock =
                    product.in_stock === 0 ||
                    (product.stock_count !== undefined && product.stock_count <= 0);

                  return (
                    <div
                      key={product.id}
                      onClick={() => toggleModalProduct(product.id)}
                      className={`p-2.5 rounded-xl flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                        isChecked
                          ? "bg-sky-50/70 border border-sky-200"
                          : "hover:bg-slate-50 border border-transparent"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {/* Checkbox / Radio */}
                        <div
                          className={`w-5 h-5 ${
                            modalMode === "spotlight" ? "rounded-full" : "rounded-md"
                          } border flex items-center justify-center shrink-0 transition-colors ${
                            isChecked
                              ? "bg-[#27AAE1] border-[#27AAE1] text-white"
                              : "border-slate-300 bg-white"
                          }`}
                        >
                          {isChecked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                        </div>

                        {/* Thumbnail */}
                        <div className="relative w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden shrink-0">
                          {product.poster_image ? (
                            <Image
                              src={product.poster_image}
                              alt={product.name}
                              fill
                              sizes="40px"
                              className="object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-slate-300">
                              <ShoppingBag className="w-4 h-4" />
                            </div>
                          )}
                        </div>

                        {/* Title & Info */}
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-800 truncate">
                            {product.name}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate mt-0.5">
                            {product.category} · ₹{product.price}
                            {isOutOfStock && (
                              <span className="ml-2 text-rose-500 font-semibold">
                                · Out of Stock
                              </span>
                            )}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg shrink-0 ${
                          isChecked
                            ? "bg-sky-100 text-[#061B2B]"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {isChecked
                          ? modalMode === "spotlight"
                            ? "Spotlight"
                            : "Selected"
                          : modalMode === "spotlight"
                            ? "Pick"
                            : "Add"}
                      </span>
                    </div>
                  );
                })
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs text-slate-500 font-medium">
                {modalMode === "spotlight"
                  ? spotlightProduct
                    ? `Spotlight: ${spotlightProduct.name}`
                    : "Select a product for the big spotlight card"
                  : `${effectiveProductIds.length} products currently in ${activeMeta.title}`}
              </span>
              <button
                onClick={() => setIsModalOpen(false)}
                className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors cursor-pointer shadow-xs"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
      <ConfirmActionModal
        open={showResetConfirm}
        title="Reset Showcase Collections?"
        message="This will reset Today's Featured Deals, Trending This Week, Big Spotlight, and Explore All Products back to default catalog selections."
        confirmLabel="Reset Defaults"
        tone="warning"
        loading={saving}
        onConfirm={executeResetDefaults}
        onCancel={() => setShowResetConfirm(false)}
      />
    </div>
  );
}
