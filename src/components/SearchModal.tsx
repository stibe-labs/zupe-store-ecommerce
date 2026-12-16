"use client";

import React, { useRef, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search,
  X,
  Sparkles,
  ArrowRight,
  Star,
  ChevronRight,
} from "lucide-react";
import { useSearch } from "@/context/SearchContext";
import { DEFAULT_PRODUCTS } from "@/data/zupeProducts";
import { Product } from "@/types/product";
import { getClientProducts, getCachedClientProductsSync } from "@/lib/productsClientCache";
import {
  useSyncedStoreCategories,
  renderIconOrCustom,
  resolveCategoryHref,
  isAllCategoryItem,
} from "@/components/CategoryPills";

export function SearchModal() {
  const router = useRouter();
  const { isSearchOpen, closeSearch, searchQuery, setSearchQuery } = useSearch();
  const inputRef = useRef<HTMLInputElement>(null);
  const syncedCategories = useSyncedStoreCategories();
  const modalCategories = useMemo(
    () => syncedCategories.filter((c) => !isAllCategoryItem(c)),
    [syncedCategories]
  );

  // Auto focus input when modal opens
  useEffect(() => {
    if (isSearchOpen) {
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [isSearchOpen]);

  // Handle Escape key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isSearchOpen) {
        closeSearch();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isSearchOpen, closeSearch]);

  // Lock background scroll when SearchModal is open
  useEffect(() => {
    if (isSearchOpen) {
      const origBody = document.body.style.overflow;
      const origHtml = document.documentElement.style.overflow;
      document.body.style.overflow = "hidden";
      document.documentElement.style.overflow = "hidden";
      document.body.classList.add("modal-open");
      document.documentElement.classList.add("modal-open");
      return () => {
        document.body.style.overflow = origBody;
        document.documentElement.style.overflow = origHtml;
        document.body.classList.remove("modal-open");
        document.documentElement.classList.remove("modal-open");
      };
    }
  }, [isSearchOpen]);

  const [catalogProducts, setCatalogProducts] = useState<Product[]>(
    () => getCachedClientProductsSync() || DEFAULT_PRODUCTS
  );

  // Refresh live catalog whenever SearchModal opens
  useEffect(() => {
    if (!isSearchOpen) return;
    let active = true;
    getClientProducts()
      .then((items) => {
        if (active && Array.isArray(items) && items.length > 0) {
          setCatalogProducts(items);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isSearchOpen]);

  // Live matching products
  const liveResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return catalogProducts.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.brand?.toLowerCase().includes(q) ||
        p.subtitle?.toLowerCase().includes(q) ||
        p.tagline?.toLowerCase().includes(q) ||
        p.description?.toLowerCase().includes(q)
    ).slice(0, 6);
  }, [searchQuery, catalogProducts]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      closeSearch();
      router.push(`/products?search=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  return (
    <AnimatePresence>
      {isSearchOpen && (
        <div data-lenis-prevent className="fixed inset-0 z-50 flex flex-col justify-start overflow-hidden font-sans">
          {/* Dimmed Blurred Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={closeSearch}
            className="fixed inset-0 bg-[#061B2B]/60 backdrop-blur-sm"
          />

          {/* Animated Dropdown Search Container */}
          <motion.div
            data-lenis-prevent
            initial={{ opacity: 0, y: -25, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.98 }}
            transition={{ type: "spring", damping: 26, stiffness: 320 }}
            className="relative z-10 w-full max-w-4xl mx-auto px-3 sm:px-4 pt-3 sm:pt-6"
          >
            <div className="bg-white rounded-3xl shadow-2xl border border-slate-200/80 overflow-hidden flex flex-col min-h-0 max-h-[85vh]">
              {/* Search Bar Header */}
              <div className="p-3.5 sm:p-5 border-b border-slate-100 shrink-0 bg-white">
                <form
                  onSubmit={handleSearchSubmit}
                  className="flex items-center gap-2 sm:gap-3"
                >
                  <div className="relative flex-1 flex items-center">
                    <Search className="absolute left-4 w-4 h-4 sm:w-5 sm:h-5 text-[#27AAE1] pointer-events-none stroke-[2.2]" />
                    <input
                      ref={inputRef}
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search electronics, laptops, phones, audio..."
                      className="w-full pl-11 sm:pl-12 pr-10 py-3 sm:py-3.5 rounded-2xl bg-[#F4F7FA] border border-slate-200 text-sm sm:text-base text-[#171C24] placeholder:text-slate-400 focus:outline-none focus:border-[#27AAE1] focus:bg-white focus:ring-2 focus:ring-[#27AAE1]/20 transition-all font-medium"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery("")}
                        className="absolute right-3.5 p-1 rounded-full text-slate-400 hover:text-[#061B2B] hover:bg-slate-100 transition-colors cursor-pointer"
                        aria-label="Clear search query"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {/* Close [✕] Button */}
                  <button
                    type="button"
                    onClick={closeSearch}
                    className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-[#F4F7FA] hover:bg-[#CFEAF9]/60 text-slate-600 hover:text-[#061B2B] flex items-center justify-center transition-colors flex-shrink-0 cursor-pointer border border-slate-200/70"
                    aria-label="Close search"
                  >
                    <X className="w-5 h-5 stroke-[2.2]" />
                  </button>
                </form>
              </div>

              {/* Scrollable Body: Categories or Live Search Results */}
              <div data-lenis-prevent className="overflow-y-auto flex-1 min-h-0 overscroll-contain p-4 sm:p-6 scrollbar-thin space-y-5" style={{ WebkitOverflowScrolling: "touch" }}>
                {/* 1. Live Search Results (when typing) */}
                {searchQuery.trim().length > 0 ? (
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Search Results ({liveResults.length})
                      </span>
                      {liveResults.length > 0 && (
                        <button
                          onClick={handleSearchSubmit}
                          className="text-xs font-semibold text-[#27AAE1] hover:text-[#061B2B] hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <span>View all</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {liveResults.length === 0 ? (
                      <div className="py-10 text-center">
                        <div className="w-12 h-12 rounded-full bg-[#CFEAF9]/60 text-[#27AAE1] flex items-center justify-center mx-auto mb-3">
                          <Search className="w-6 h-6" />
                        </div>
                        <p className="text-sm font-semibold text-[#171C24] mb-1">
                          No matching products found
                        </p>
                        <p className="text-xs text-slate-500 mb-4">
                          Try searching for laptops, smartphones, earbuds, or monitors
                        </p>
                        <Link
                          href="/products"
                          onClick={closeSearch}
                          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#061B2B] text-white text-xs font-semibold shadow-sm hover:bg-[#171C24] transition-all"
                        >
                          Browse All Products
                        </Link>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {liveResults.map((product) => (
                          <Link
                            key={product.id}
                            href={`/products/${product.slug || product.id}`}
                            onClick={closeSearch}
                            className="flex items-center gap-3 p-2.5 rounded-2xl bg-[#F4F7FA]/70 hover:bg-[#CFEAF9]/35 border border-slate-100 hover:border-[#27AAE1]/40 transition-all group"
                          >
                            <div className="relative w-14 h-14 rounded-xl overflow-hidden bg-white flex-shrink-0 border border-slate-100 p-1">
                              <Image
                                src={product.poster_image}
                                alt={product.name}
                                fill
                                sizes="56px"
                                className="object-contain group-hover:scale-105 transition-transform duration-300"
                              />
                            </div>
                            <div className="flex-1 min-w-0">
                              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#27AAE1] block">
                                {product.category}
                              </span>
                              <h4 className="text-xs sm:text-sm font-semibold text-[#171C24] group-hover:text-[#061B2B] transition-colors truncate">
                                {product.name}
                              </h4>
                              <div className="flex items-center gap-2 mt-0.5">
                                <span className="text-xs font-semibold text-[#061B2B]">
                                  ₹{product.price.toLocaleString("en-IN")}
                                </span>
                                {(product.review_count ?? 0) > 0 && product.rating ? (
                                  <span className="text-[10px] font-semibold text-slate-500 flex items-center gap-0.5">
                                    <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                                    {product.rating.toFixed(1)}
                                  </span>
                                ) : null}
                              </div>
                            </div>
                            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#27AAE1] group-hover:translate-x-0.5 transition-all flex-shrink-0" />
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  /* 2. Synced Product Categories */
                  <div>
                    <div className="flex items-center justify-between mb-2.5">
                      <span className="text-[11px] font-semibold uppercase tracking-widest text-slate-500 flex items-center gap-1.5 font-display">
                        <Sparkles className="w-3.5 h-3.5 text-[#27AAE1]" />
                        Product Categories
                      </span>
                      <Link
                        href="/products"
                        onClick={closeSearch}
                        className="text-xs font-semibold text-[#27AAE1] hover:text-[#061B2B] hover:underline flex items-center gap-0.5"
                      >
                        <span>Explore All</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>

                    <div className="bg-[#F4F7FA]/80 rounded-2xl p-2.5 sm:p-3.5 border border-slate-200/70">
                      <div className="grid grid-rows-2 grid-flow-col auto-cols-[156px] sm:auto-cols-[192px] gap-2 sm:gap-2.5 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-0.5">
                        {modalCategories.map((cat, idx) => (
                          <motion.div
                            key={cat.id || cat.name}
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: idx * 0.03, duration: 0.18 }}
                            className="snap-start h-full"
                          >
                            <Link
                              href={resolveCategoryHref(cat)}
                              onClick={closeSearch}
                              className="group flex items-center gap-2.5 p-2.5 sm:p-3 rounded-xl bg-white border border-slate-200/80 hover:border-[#27AAE1] hover:shadow-sm hover:ring-2 hover:ring-[#27AAE1]/15 transition-all text-left h-full active:scale-95"
                            >
                              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#CFEAF9]/55 border border-[#CFEAF9] flex items-center justify-center shrink-0 text-[#061B2B] group-hover:bg-[#27AAE1]/15 [&>svg]:w-4.5 [&>svg]:h-4.5 transition-colors overflow-hidden">
                                {renderIconOrCustom({
                                  iconName: cat.icon,
                                  customIcon: cat.customIcon,
                                  iconSize: cat.iconSize || 85,
                                  fallbackName: cat.name,
                                })}
                              </div>
                              <span className="text-[11px] sm:text-xs font-semibold text-[#171C24] group-hover:text-[#061B2B] transition-colors leading-tight line-clamp-2">
                                {cat.name}
                              </span>
                            </Link>
                          </motion.div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
