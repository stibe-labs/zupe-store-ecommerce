"use client";

import React, { useState, useMemo, useEffect, Suspense, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  ShoppingBag,
  ShoppingCart,
  Heart,
  Star,
  Search,
  SlidersHorizontal,
  ArrowUp,
  ArrowDown,
  ChevronRight,
  ChevronDown,
  Sparkles,
  Tag,
  X,
  Laptop,
  Smartphone,
  Watch,
  Headphones,
  Gamepad2,
  Tablet,
  Plug,
  Camera,
  Layers,
  LayoutGrid,
  ChevronLeft,
  Check,
  RotateCcw,
  ShieldCheck,
  Truck,
  Package,
  Award,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { DEFAULT_PRODUCTS, doesCategoryMatch } from "@/data/zupeProducts";
import { addRecentlyViewed } from "@/lib/recentlyViewed";
import { Product } from "@/types/product";
import { useCart } from "@/context/CartContext";
import { getClientProducts, getCachedClientProductsSync } from "@/lib/productsClientCache";
import { useWishlist } from "@/context/WishlistContext";
import { launchFastrrCheckout } from "@/lib/fastrrClient";
import {
  useSyncedStoreCategories,
  renderIconOrCustom,
  resolveCategoryQueryValue,
  isAllCategoryItem,
} from "@/components/CategoryPills";

interface CategoryFilterOption {
  label: string;
  keywords: string[];
}

interface CategoryFilterGroup {
  key: string;
  label: string;
  options: CategoryFilterOption[];
}

interface CategoryFilterConfig {
  brandsLabel: string;
  brands: string[];
  groups: CategoryFilterGroup[];
}

const CATEGORY_FILTERS: Record<string, CategoryFilterConfig> = {
  All: {
    brandsLabel: "Popular Brands",
    brands: ["Apple", "Samsung", "Sony", "JBL", "HP", "Lenovo", "boAt"],
    groups: [],
  },
  Smartphones: {
    brandsLabel: "Smartphone Brands",
    brands: ["Apple", "Samsung", "OnePlus", "Google", "Xiaomi", "Vivo", "Nothing"],
    groups: [
      {
        key: "platform",
        label: "Operating System",
        options: [
          { label: "iOS (iPhone)", keywords: ["ios", "iphone", "apple"] },
          { label: "Android", keywords: ["android", "samsung", "oneplus", "pixel", "xiaomi", "vivo", "nothing"] },
        ],
      },
      {
        key: "storage",
        label: "Storage Capacity",
        options: [
          { label: "128 GB", keywords: ["128gb", "128 gb"] },
          { label: "256 GB", keywords: ["256gb", "256 gb"] },
          { label: "512 GB & Above", keywords: ["512gb", "512 gb", "1tb", "1 tb"] },
        ],
      },
    ],
  },
  Laptops: {
    brandsLabel: "Laptop Brands",
    brands: ["Apple", "HP", "Lenovo", "Dell", "Asus", "Acer", "MSI"],
    groups: [
      {
        key: "type",
        label: "Laptop Series",
        options: [
          { label: "Gaming Laptops", keywords: ["gaming", "victus", "rog", "tuf", "legion", "rtx"] },
          { label: "Ultrabooks & MacBooks", keywords: ["macbook", "ultrabook", "air", "zenbook", "xps"] },
          { label: "Business & Everyday", keywords: ["thinkpad", "ideapad", "pavilion", "inspiron", "business"] },
        ],
      },
      {
        key: "processor",
        label: "Processor",
        options: [
          { label: "Intel Core", keywords: ["intel", "core i5", "core i7", "core i9", "ultra"] },
          { label: "Apple M-Series", keywords: ["m1", "m2", "m3", "m4", "apple silicon"] },
          { label: "AMD Ryzen", keywords: ["amd", "ryzen"] },
        ],
      },
    ],
  },
  Cameras: {
    brandsLabel: "Camera Brands",
    brands: ["Sony", "Canon", "Nikon", "Fujifilm", "GoPro", "DJI", "Insta360"],
    groups: [
      {
        key: "type",
        label: "Camera Type",
        options: [
          { label: "Mirrorless & DSLR", keywords: ["mirrorless", "dslr", "alpha", "eos"] },
          { label: "Action & 360 Cameras", keywords: ["action", "gopro", "insta360", "osmo"] },
          { label: "Drones & Gimbals", keywords: ["drone", "gimbal", "mavic", "dji"] },
        ],
      },
    ],
  },
  Tablets: {
    brandsLabel: "Tablet Brands",
    brands: ["Apple", "Samsung", "Lenovo", "Xiaomi", "OnePlus"],
    groups: [
      {
        key: "connectivity",
        label: "Connectivity",
        options: [
          { label: "Wi-Fi Only", keywords: ["wi-fi", "wifi"] },
          { label: "Wi-Fi + 5G / Cellular", keywords: ["5g", "cellular", "lte"] },
        ],
      },
    ],
  },
  Smartwatches: {
    brandsLabel: "Smartwatch Brands",
    brands: ["Apple", "Samsung", "Garmin", "Amazfit", "boAt", "Noise"],
    groups: [
      {
        key: "style",
        label: "Watch Type",
        options: [
          { label: "Fitness & Lifestyle", keywords: ["fitness", "lifestyle", "amoled", "health"] },
          { label: "Rugged & GPS", keywords: ["ultra", "rugged", "gps", "titanium"] },
        ],
      },
    ],
  },
  "Gaming & Accessories": {
    brandsLabel: "Gaming Brands",
    brands: ["Sony PlayStation", "Xbox", "Nintendo", "Logitech", "Razer", "Asus"],
    groups: [
      {
        key: "type",
        label: "Gaming Gear",
        options: [
          { label: "Controllers", keywords: ["controller", "dualsense", "gamepad"] },
          { label: "Consoles & Handhelds", keywords: ["console", "ps5", "xbox", "switch"] },
          { label: "Headsets & Peripherals", keywords: ["headset", "mouse", "keyboard"] },
        ],
      },
    ],
  },
  "Headphones & Earbuds": {
    brandsLabel: "Audio Brands",
    brands: ["Apple", "Sony", "JBL", "Bose", "boAt", "Sennheiser", "Marshall"],
    groups: [
      {
        key: "type",
        label: "Audio Category",
        options: [
          { label: "Wireless Earbuds (TWS)", keywords: ["earbuds", "tws", "airpods", "buds"] },
          { label: "Over-Ear Headphones", keywords: ["headphone", "anc", "over-ear"] },
          { label: "Bluetooth Speakers", keywords: ["speaker", "soundbar", "portable"] },
        ],
      },
    ],
  },
  "Smart Gadgets": {
    brandsLabel: "Accessory Brands",
    brands: ["Apple", "Samsung", "Anker", "Belkin", "Spigen", "Portronics"],
    groups: [
      {
        key: "type",
        label: "Accessory Type",
        options: [
          { label: "Power Banks", keywords: ["power bank", "mah", "magsafe"] },
          { label: "Chargers & Cables", keywords: ["charger", "adapter", "cable", "gan", "usb-c"] },
          { label: "Cases & Hubs", keywords: ["case", "cover", "hub", "dock"] },
        ],
      },
    ],
  },
};

function getProductBrand(product: Product): string {
  const specs = product.specifications || {};
  const specBrandKey = Object.keys(specs).find((k) => k.toLowerCase() === "brand");
  if (specBrandKey && specs[specBrandKey]?.trim()) {
    return specs[specBrandKey].trim();
  }
  const name = (product.name || "").toLowerCase();
  const knownBrands: [string, string[]][] = [
    ["Apple", ["apple", "iphone", "macbook", "ipad", "airpods"]],
    ["Samsung", ["samsung", "galaxy"]],
    ["Sony PlayStation", ["playstation", "ps5", "dualsense"]],
    ["Sony", ["sony"]],
    ["JBL", ["jbl"]],
    ["HP", ["hp ", "victus", "pavilion", "envy"]],
    ["Lenovo", ["lenovo", "thinkpad", "ideapad", "legion"]],
    ["Dell", ["dell", "xps", "inspiron"]],
    ["Asus", ["asus", "rog", "zenbook"]],
    ["boAt", ["boat"]],
    ["OnePlus", ["oneplus"]],
    ["Google", ["google", "pixel"]],
    ["Xiaomi", ["xiaomi", "redmi"]],
    ["Nothing", ["nothing"]],
    ["Bose", ["bose"]],
    ["Canon", ["canon"]],
    ["Nikon", ["nikon"]],
    ["GoPro", ["gopro"]],
    ["DJI", ["dji"]],
    ["Anker", ["anker"]],
    ["Logitech", ["logitech"]],
  ];
  for (const [brand, keywords] of knownBrands) {
    if (keywords.some((kw) => name.includes(kw))) return brand;
  }
  return "";
}

function getProductSearchableText(product: Product): string {
  const specValues = product.specifications ? Object.values(product.specifications).join(" ") : "";
  return [
    product.name,
    product.subtitle,
    product.category,
    product.subcategory,
    product.description,
    specValues,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

const SORT_OPTIONS: {
  value: "featured" | "price-asc" | "price-desc" | "rating";
  label: string;
  icon: React.ReactNode;
}[] = [
  {
    value: "featured",
    label: "Featured & Curated",
    icon: <Sparkles className="w-3.5 h-3.5 text-amber-500" />,
  },
  {
    value: "price-asc",
    label: "Price: Low to High",
    icon: <ArrowUp className="w-3.5 h-3.5 text-emerald-600" />,
  },
  {
    value: "price-desc",
    label: "Price: High to Low",
    icon: <ArrowDown className="w-3.5 h-3.5 text-blue-600" />,
  },
  {
    value: "rating",
    label: "Highest Customer Rating",
    icon: <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />,
  },
];

function ProductsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialCat = searchParams.get("category") || "All";
  const initialSearch = searchParams.get("search") || searchParams.get("q") || "";

  const [products, setProducts] = useState<Product[]>(() => getCachedClientProductsSync() || DEFAULT_PRODUCTS);
  const [catalogLoading, setCatalogLoading] = useState<boolean>(false);
  const storeCategories = useSyncedStoreCategories();
  const [selectedCategory, setSelectedCategory] = useState<string>(initialCat);
  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [sortBy, setSortBy] = useState<"featured" | "price-asc" | "price-desc" | "rating">("featured");
  const [maxPrice, setMaxPrice] = useState<number | null>(null);
  const [onlyInStock, setOnlyInStock] = useState(false);
  const [selectedBrands, setSelectedBrands] = useState<string[]>([]);
  const [selectedOptionFilters, setSelectedOptionFilters] = useState<Record<string, string[]>>({});
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [sortDropdownOpen, setSortDropdownOpen] = useState(false);

  const sortDropdownRef = useRef<HTMLDivElement>(null);
  const categoryScrollRef = useRef<HTMLDivElement>(null);
  const { addItem, openCart } = useCart();
  const { isInWishlist, toggleWishlist } = useWishlist();

  // Fetch updated catalog on mount
  useEffect(() => {
    let active = true;
    async function loadCatalog() {
      try {
        const productsList = await getClientProducts();
        if (!active) return;
        if (Array.isArray(productsList) && productsList.length > 0) {
          setProducts(productsList);
        } else {
          setProducts(DEFAULT_PRODUCTS);
        }
      } catch (err) {
        console.warn("Could not fetch fresh catalog:", err);
        if (active) setProducts(DEFAULT_PRODUCTS);
      } finally {
        if (active) setCatalogLoading(false);
      }
    }
    loadCatalog();
    return () => {
      active = false;
    };
  }, []);

  const exploreCategories = useMemo(() => {
    return [...storeCategories]
      .filter((c) => c.active !== false)
      .sort((a, b) => (a.order ?? 999) - (b.order ?? 999))
      .map((c) => ({
        ...c,
        query: resolveCategoryQueryValue(c),
        isAll: isAllCategoryItem(c),
      }));
  }, [storeCategories]);

  const isCategorySelected = (cat: { query: string; name: string; slug?: string; isAll?: boolean }) => {
    if (cat.isAll && (!selectedCategory || selectedCategory === "All" || selectedCategory === "All Categories")) {
      return true;
    }
    const sel = selectedCategory.toLowerCase().trim();
    return (
      sel === cat.query.toLowerCase().trim() ||
      sel === cat.name.toLowerCase().trim() ||
      (cat.slug ? sel === cat.slug.toLowerCase().trim() : false)
    );
  };

  // Sync state if URL query params change
  useEffect(() => {
    const cat = searchParams.get("category") || "All";
    setSelectedCategory(cat);
    setSelectedBrands([]);
    setSelectedOptionFilters({});
    const q = searchParams.get("search") || searchParams.get("q");
    setSearchQuery(q || "");
  }, [searchParams]);

  // Close sort dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (sortDropdownRef.current && !sortDropdownRef.current.contains(e.target as Node)) {
        setSortDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Lock body scroll on mobile filter open
  useEffect(() => {
    if (mobileFilterOpen) {
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = "auto";
      };
    }
  }, [mobileFilterOpen]);

  const handleCategorySelect = (catQuery: string) => {
    setSelectedCategory(catQuery);
    setSelectedBrands([]);
    setSelectedOptionFilters({});
    const params = new URLSearchParams(searchParams.toString());
    if (catQuery === "All") {
      params.delete("category");
    } else {
      params.set("category", catQuery);
    }
    router.push(`/products?${params.toString()}`, { scroll: false });
  };

  const toggleBrandFilter = (brand: string) => {
    setSelectedBrands((prev) =>
      prev.includes(brand) ? prev.filter((b) => b !== brand) : [...prev, brand]
    );
  };

  const toggleOptionFilter = (groupKey: string, optionLabel: string) => {
    setSelectedOptionFilters((prev) => {
      const current = prev[groupKey] || [];
      const updated = current.includes(optionLabel)
        ? current.filter((item) => item !== optionLabel)
        : [...current, optionLabel];
      return { ...prev, [groupKey]: updated };
    });
  };

  const activeCategoryConfig = useMemo(() => {
    if (!selectedCategory || selectedCategory === "All") return CATEGORY_FILTERS.All;
    if (CATEGORY_FILTERS[selectedCategory]) return CATEGORY_FILTERS[selectedCategory];
    const lower = selectedCategory.toLowerCase();
    const matchedKey = Object.keys(CATEGORY_FILTERS).find((k) => k.toLowerCase() === lower);
    if (matchedKey) return CATEGORY_FILTERS[matchedKey];
    if (lower.includes("headphone") || lower.includes("earbud") || lower.includes("audio") || lower.includes("speaker")) {
      return CATEGORY_FILTERS["Headphones & Earbuds"];
    }
    if (lower.includes("gaming")) return CATEGORY_FILTERS["Gaming & Accessories"];
    if (lower.includes("laptop") || lower.includes("computer")) return CATEGORY_FILTERS.Laptops;
    if (lower.includes("phone")) return CATEGORY_FILTERS.Smartphones;
    if (lower.includes("tablet") || lower.includes("ipad")) return CATEGORY_FILTERS.Tablets;
    if (lower.includes("watch")) return CATEGORY_FILTERS.Smartwatches;
    if (lower.includes("camera") || lower.includes("video")) return CATEGORY_FILTERS.Cameras;
    if (lower.includes("gadget") || lower.includes("accessor")) return CATEGORY_FILTERS["Smart Gadgets"];
    return CATEGORY_FILTERS.All;
  }, [selectedCategory]);

  // Products in the active category (used to compute available brand counts)
  const categoryProducts = useMemo(() => {
    if (!selectedCategory || selectedCategory === "All") return products;
    return products.filter((product) => {
      const match = doesCategoryMatch(product.category || "", selectedCategory, storeCategories);
      const subMatch = product.subcategory
        ? doesCategoryMatch(product.subcategory, selectedCategory, storeCategories)
        : false;
      return match || subMatch;
    });
  }, [products, selectedCategory, storeCategories]);

  // Merge curated category brands with any brands found on products in that category
  const availableBrands = useMemo(() => {
    const counts = new Map<string, number>();
    const orderedBrands: string[] = [];
    const seenLower = new Set<string>();

    const registerBrand = (b: string) => {
      const clean = b.trim();
      if (!clean) return;
      const lower = clean.toLowerCase();
      if (!seenLower.has(lower)) {
        seenLower.add(lower);
        orderedBrands.push(clean);
      }
    };

    activeCategoryConfig.brands.forEach(registerBrand);

    categoryProducts.forEach((product) => {
      const brand = getProductBrand(product);
      if (brand) {
        // Match against curated brand names if substring matches (e.g. "JBL by HARMAN" -> "JBL")
        const matchedCurated = activeCategoryConfig.brands.find(
          (cb) => brand.toLowerCase().includes(cb.toLowerCase()) || cb.toLowerCase().includes(brand.toLowerCase())
        );
        const key = matchedCurated || brand;
        registerBrand(key);
        counts.set(key, (counts.get(key) || 0) + 1);
      }
    });

    return orderedBrands.map((brand) => ({
      name: brand,
      count: counts.get(brand) || 0,
    }));
  }, [activeCategoryConfig, categoryProducts]);

  const catalogMaxPrice = useMemo(() => {
    const highest = products.reduce((maxVal, p) => Math.max(maxVal, Number(p.price) || 0), 100000);
    return Math.ceil(highest / 10000) * 10000;
  }, [products]);
  const effectiveMaxPrice = maxPrice ?? catalogMaxPrice;

  const hasActiveFilters =
    selectedCategory !== "All" ||
    Boolean(searchQuery) ||
    effectiveMaxPrice < catalogMaxPrice ||
    onlyInStock ||
    selectedBrands.length > 0 ||
    Object.values(selectedOptionFilters).some((arr) => arr.length > 0);

  const resetAllFilters = () => {
    setSelectedCategory("All");
    setSearchQuery("");
    setMaxPrice(null);
    setOnlyInStock(false);
    setSelectedBrands([]);
    setSelectedOptionFilters({});
    router.push("/products");
  };

  // Filter and sort products
  const filteredProducts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return categoryProducts
      .filter((product) => {
        // Search filter
        if (query) {
          const name = (product.name || "").toLowerCase();
          const desc = (product.description || "").toLowerCase();
          const cat = (product.category || "").toLowerCase();
          const subcat = (product.subcategory || "").toLowerCase();
          const matches =
            name.includes(query) ||
            desc.includes(query) ||
            cat.includes(query) ||
            subcat.includes(query);
          if (!matches) return false;
        }

        // Price filter
        if (product.price > effectiveMaxPrice) {
          return false;
        }

        // In-stock filter
        if (onlyInStock) {
          if (product.in_stock === 0 || (product.stock_count !== undefined && product.stock_count <= 0)) {
            return false;
          }
        }

        // Brand filter
        if (selectedBrands.length > 0) {
          const productBrand = getProductBrand(product).toLowerCase();
          const productName = (product.name || "").toLowerCase();
          const brandMatched = selectedBrands.some((sb) => {
            const sbLower = sb.toLowerCase();
            return (
              productBrand === sbLower ||
              productBrand.includes(sbLower) ||
              sbLower.includes(productBrand) ||
              productName.includes(sbLower)
            );
          });
          if (!brandMatched) return false;
        }

        // Category-specific attribute filters
        for (const group of activeCategoryConfig.groups) {
          const selectedLabels = selectedOptionFilters[group.key] || [];
          if (selectedLabels.length > 0) {
            const searchable = getProductSearchableText(product);
            const matchedGroup = selectedLabels.some((label) => {
              const optionDef = group.options.find((o) => o.label === label);
              if (!optionDef) return false;
              return optionDef.keywords.some((kw) => searchable.includes(kw.toLowerCase()));
            });
            if (!matchedGroup) return false;
          }
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === "price-asc") return a.price - b.price;
        if (sortBy === "price-desc") return b.price - a.price;
        if (sortBy === "rating") return (b.rating || 0) - (a.rating || 0);
        return 0; // featured default
      });
  }, [categoryProducts, searchQuery, effectiveMaxPrice, onlyInStock, selectedBrands, selectedOptionFilters, activeCategoryConfig, sortBy]);

  const handleAddToCart = (product: Product) => {
    addItem(product, 1);
    openCart();
  };

  const handleBuyNow = (product: Product) => {
    const price = product.offer_price || product.price;
    const buyNowPayload = {
      id: product.id,
      slug: product.slug || product.id,
      name: product.name,
      subtitle: product.subtitle,
      category: product.category || "Electronics",
      price,
      mrp: product.mrp,
      original_price: price,
      poster_image: product.poster_image,
      quantity: 1,
    };
    try {
      sessionStorage.setItem("vittal_buy_now_item", JSON.stringify(buyNowPayload));
    } catch {}
    router.push(`/checkout?mode=buy_now&productId=${encodeURIComponent(product.id)}`);
  };

  const handleToggleWishlist = (e: React.MouseEvent, product: Product) => {
    e.preventDefault();
    e.stopPropagation();
    toggleWishlist(product);
  };

  const currentSortOption = SORT_OPTIONS.find((o) => o.value === sortBy) || SORT_OPTIONS[0];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col justify-between font-sans">
      <Navbar />

      {/* ===================================================================== */}
      {/* HERO BANNER: Royal Navy with Radiant Studio Glow                       */}
      {/* ===================================================================== */}
      <div className="pt-5 sm:pt-7 pb-6 sm:pb-8 bg-gradient-to-r from-[#061B2B] via-[#0F172A] to-[#061B2B] text-white border-b border-slate-800 relative overflow-hidden">
        {/* Subtle Ambient Radial Glow */}
        <div className="absolute top-1/2 left-1/4 -translate-y-1/2 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute top-1/2 right-1/4 -translate-y-1/2 w-96 h-96 bg-[#27AAE1]/15 rounded-full blur-3xl pointer-events-none" />

        <div className="max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          {/* Breadcrumb */}
          <div className="flex items-center gap-2 text-xs text-slate-400 mb-2">
            <Link href="/" className="hover:text-white transition-colors font-medium">
              Home
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
            <span className="text-[#5CC9FF] font-semibold">Explore All Products</span>
          </div>

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div>
              <h1 className="text-2xl sm:text-4xl font-bold text-white tracking-tight">
                Explore All Products
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-xl font-medium leading-relaxed">
                Discover genuine electronics products with express delivery across India.
              </p>
            </div>

            {/* Fast Search Input */}
            <div className="w-full md:w-80 lg:w-96 relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search gadgets, phones, laptops..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 focus:bg-white text-white focus:text-slate-900 placeholder:text-slate-400 border border-white/20 focus:border-white text-xs sm:text-sm font-medium transition-all focus:outline-none shadow-sm"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* HORIZONTAL CATEGORY ICONS BAR (No Outer Card, Compact Spacing)        */}
      {/* ===================================================================== */}
      <div className="max-w-[1680px] mx-auto w-full px-4 sm:px-6 lg:px-8 pt-4 sm:pt-5 pb-1">
        <div
          ref={categoryScrollRef}
          className="flex items-start justify-start gap-2.5 sm:gap-3.5 lg:gap-4 overflow-x-auto no-scrollbar scroll-smooth py-0.5"
        >
          {exploreCategories.map((cat) => {
            const isSelected = isCategorySelected(cat);
            const shapeClass = cat.iconShape === "square" ? "rounded-xl" : "rounded-full";

            return (
              <button
                key={cat.id}
                onClick={() => handleCategorySelect(cat.query)}
                className="flex flex-col items-center gap-1 group min-w-[70px] sm:min-w-[84px] shrink-0 text-center cursor-pointer transition-all focus:outline-none"
                title={cat.name}
              >
                <div
                  className={`w-8 h-8 sm:w-10 sm:h-10 ${shapeClass} flex items-center justify-center overflow-hidden transition-all shadow-xs ${
                    isSelected
                      ? "bg-[#061B2B] border-2 border-[#061B2B] text-[#5CC9FF] ring-2 ring-[#061B2B]/20 scale-105 shadow-sm"
                      : "bg-white border border-slate-200/80 text-[#061B2B] group-hover:border-[#27AAE1] group-hover:bg-[#CFEAF9]/50 group-hover:scale-105"
                  }`}
                >
                  <span
                    className={`flex items-center justify-center [&>svg]:w-4 [&>svg]:h-4 sm:[&>svg]:w-4.5 sm:[&>svg]:h-4.5 transition-colors ${
                      isSelected ? "text-[#5CC9FF]" : "text-[#061B2B] group-hover:text-[#27AAE1]"
                    }`}
                  >
                    {renderIconOrCustom({
                      iconName: cat.icon,
                      customIcon: cat.customIcon,
                      iconSize: cat.iconSize || 85,
                      fallbackName: cat.name,
                    })}
                  </span>
                </div>
                <span
                  className={`text-[10px] sm:text-[11px] leading-tight text-center max-w-[85px] line-clamp-2 transition-colors ${
                    isSelected
                      ? "font-semibold text-[#061B2B]"
                      : "font-semibold text-slate-700 group-hover:text-[#27AAE1]"
                  }`}
                >
                  {cat.name}
                </span>
                <span
                  className={`w-1.5 h-1.5 rounded-full transition-all mt-0.5 ${
                    isSelected ? "bg-[#061B2B] opacity-100 scale-100" : "bg-transparent opacity-0 scale-0"
                  }`}
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* MAIN CATALOG WORKSPACE: Sidebar Filters + Products Grid               */}
      {/* ===================================================================== */}
      <div className="max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 flex-1 w-full">
        {/* Controls Bar: Result Count & Sort Options */}
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="text-xs sm:text-sm font-semibold text-slate-600">
            {catalogLoading ? (
              <span className="text-slate-500">Loading devices...</span>
            ) : (
              <>
                Showing <span className="text-slate-900 font-semibold">{filteredProducts.length}</span> {filteredProducts.length === 1 ? "device" : "devices"}
                {selectedCategory !== "All" && (
                  <span className="ml-1 text-slate-500 font-medium">
                    in &ldquo;{exploreCategories.find((c) => isCategorySelected(c))?.name || selectedCategory}&rdquo;
                  </span>
                )}
              </>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {/* Mobile Filters Trigger */}
            <button
              onClick={() => setMobileFilterOpen(true)}
              className="lg:hidden flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 shadow-xs hover:bg-slate-50 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600" />
              <span>Filters</span>
            </button>

            {/* Custom Sort Dropdown */}
            <div ref={sortDropdownRef} className="relative">
              <button
                type="button"
                onClick={() => setSortDropdownOpen(!sortDropdownOpen)}
                className="flex items-center gap-2 px-3.5 py-2 bg-white border border-slate-200 hover:border-slate-300 rounded-xl text-xs font-semibold text-slate-900 shadow-xs cursor-pointer transition-colors"
              >
                {currentSortOption.icon}
                <span className="hidden sm:inline text-slate-400 font-normal">Sort:</span>
                <span>{currentSortOption.label}</span>
                <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${sortDropdownOpen ? "rotate-180" : ""}`} />
              </button>

              <AnimatePresence>
                {sortDropdownOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    className="absolute right-0 top-full mt-1.5 w-56 bg-white rounded-xl shadow-xl border border-slate-200/90 p-1.5 z-40"
                  >
                    {SORT_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        onClick={() => {
                          setSortBy(opt.value);
                          setSortDropdownOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                          sortBy === opt.value
                            ? "bg-slate-100 text-blue-600"
                            : "text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          {opt.icon}
                          <span>{opt.label}</span>
                        </div>
                        {sortBy === opt.value && <Check className="w-3.5 h-3.5" />}
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] xl:grid-cols-[260px_1fr] gap-6 items-start">
          {/* ================================================================= */}
          {/* DESKTOP SIDEBAR FILTERS (Category-Aware, Independently Scrollable) */}
          {/* ================================================================= */}
          <aside
            data-lenis-prevent
            data-lenis-prevent-wheel
            className="hidden lg:block bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs sticky top-[136px] max-h-[calc(100vh-152px)] overflow-y-auto overscroll-contain space-y-5 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-200 hover:[&::-webkit-scrollbar-thumb]:bg-slate-300"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600" />
                Filters
              </span>
              {hasActiveFilters && (
                <button
                  onClick={resetAllFilters}
                  className="text-[11px] font-semibold text-red-600 hover:underline flex items-center gap-0.5 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset All</span>
                </button>
              )}
            </div>

            {/* Price Filter Slider (Always Visible) */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-semibold text-slate-800">Max Budget</label>
                <span className="text-xs font-semibold text-slate-900 font-mono">
                  ₹{effectiveMaxPrice.toLocaleString("en-IN")}
                </span>
              </div>
              <input
                type="range"
                min={1000}
                max={catalogMaxPrice}
                step={2000}
                value={effectiveMaxPrice}
                onChange={(e) => setMaxPrice(Number(e.target.value))}
                className="w-full accent-[#061B2B] cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-slate-400 font-medium mt-1">
                <span>₹1,000</span>
                <span>₹{catalogMaxPrice.toLocaleString("en-IN")}+</span>
              </div>
            </div>

            {/* In-Stock Toggle (Always Visible) */}
            <div className="pt-3 border-t border-slate-100">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={onlyInStock}
                  onChange={(e) => setOnlyInStock(e.target.checked)}
                  className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 accent-[#061B2B] cursor-pointer"
                />
                <span className="text-xs font-semibold text-slate-800">
                  In-Stock Items Only
                </span>
              </label>
            </div>

            {/* Category-Specific Brands */}
            <div className="pt-4 border-t border-slate-100">
              <label className="block text-xs font-semibold text-slate-800 mb-2.5 uppercase tracking-wider">
                {activeCategoryConfig.brandsLabel}
              </label>
              <div className="space-y-1.5">
                {availableBrands.map((b) => {
                  const checked = selectedBrands.includes(b.name);
                  return (
                    <label
                      key={b.name}
                      className="flex items-center justify-between py-1 cursor-pointer select-none group"
                    >
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleBrandFilter(b.name)}
                          className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 accent-[#061B2B] cursor-pointer"
                        />
                        <span
                          className={`text-xs transition-colors ${
                            checked
                              ? "font-semibold text-[#061B2B]"
                              : "font-medium text-slate-600 group-hover:text-slate-900"
                          }`}
                        >
                          {b.name}
                        </span>
                      </span>
                      {b.count > 0 && (
                        <span className="text-[10px] font-semibold text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded-full">
                          {b.count}
                        </span>
                      )}
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Category-Specific Attribute Groups (OS, Storage, Type, etc.) */}
            {activeCategoryConfig.groups.map((group) => (
              <div key={group.key} className="pt-4 border-t border-slate-100">
                <label className="block text-xs font-semibold text-slate-800 mb-2.5 uppercase tracking-wider">
                  {group.label}
                </label>
                <div className="space-y-1.5">
                  {group.options.map((opt) => {
                    const checked = (selectedOptionFilters[group.key] || []).includes(opt.label);
                    return (
                      <label
                        key={opt.label}
                        className="flex items-center gap-2 py-1 cursor-pointer select-none group"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleOptionFilter(group.key, opt.label)}
                          className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 accent-[#061B2B] cursor-pointer"
                        />
                        <span
                          className={`text-xs transition-colors ${
                            checked
                              ? "font-semibold text-[#061B2B]"
                              : "font-medium text-slate-600 group-hover:text-slate-900"
                          }`}
                        >
                          {opt.label}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}

            {/* Departments List (shown when browsing All Products) */}
            {selectedCategory === "All" && (
              <div className="pt-4 border-t border-slate-100">
                <label className="block text-xs font-semibold text-slate-800 mb-2 uppercase tracking-wider">
                  Departments
                </label>
                <div className="space-y-1">
                  {exploreCategories.map((cat) => {
                    const isSelected = isCategorySelected(cat);
                    return (
                      <button
                        key={cat.id}
                        onClick={() => handleCategorySelect(cat.query)}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-colors cursor-pointer text-left ${
                          isSelected
                            ? "bg-blue-50 text-blue-900 font-semibold border border-blue-200/60"
                            : "text-slate-600 hover:bg-slate-50 font-medium"
                        }`}
                      >
                        <span>{cat.name}</span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-blue-600" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Trust Warranty Card */}
            <div className="p-4 rounded-xl bg-gradient-to-br from-blue-50 to-indigo-50 border border-blue-100 text-center space-y-1">
              <ShieldCheck className="w-5 h-5 text-blue-700 mx-auto mb-1" />
              <p className="text-xs font-semibold text-slate-900">100% Genuine Electronics</p>
              <p className="text-[11px] text-slate-500 leading-snug">
                Every unit is sealed with manufacturer serial verification & 1-year brand warranty.
              </p>
            </div>
          </aside>

          {/* ================================================================= */}
          {/* PRODUCT CARDS GRID (4 per row on desktop, consistent card sizing) */}
          {/* ================================================================= */}
          <main className="min-w-0">
            {catalogLoading ? (
              <div
                key="loading-grid"
                className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5 items-start"
              >
                {[1, 2, 3, 4].map((idx) => (
                  <div
                    key={idx}
                    className="w-full bg-white rounded-2xl border border-slate-200/90 overflow-hidden animate-pulse"
                  >
                    <div className="aspect-square bg-slate-100" />
                    <div className="p-4 space-y-2.5">
                      <div className="h-3 w-16 bg-slate-100 rounded" />
                      <div className="h-4 w-full bg-slate-100 rounded" />
                      <div className="h-5 w-20 bg-slate-100 rounded" />
                      <div className="h-8 w-full bg-slate-100 rounded-xl" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredProducts.length === 0 ? (
              <div
                key="empty-state"
                className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-xs"
              >
                <div className="w-16 h-16 mx-auto rounded-2xl bg-slate-100 flex items-center justify-center mb-4 text-slate-400">
                  <Search className="w-8 h-8" />
                </div>
                <h3 className="text-lg font-semibold text-slate-900 mb-1">
                  No devices found
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 mb-6 max-w-sm mx-auto">
                  Try adjusting your budget slider, clear search keywords, or select a different department.
                </p>
                <button
                  onClick={resetAllFilters}
                  className="px-6 py-2.5 rounded-xl bg-[#27AAE1] hover:bg-[#1D96CA] text-white text-xs font-semibold transition-all shadow-sm cursor-pointer"
                >
                  Reset All Filters
                </button>
              </div>
            ) : (
              <div
                key="products-grid"
                className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5 items-start"
              >
                {filteredProducts.map((product) => {
                  const wishlisted = isInWishlist(product.id);
                  const discount =
                    product.mrp && product.price < product.mrp
                      ? Math.round(((product.mrp - product.price) / product.mrp) * 100)
                      : 0;

                  return (
                    <div
                      key={product.id}
                      className="w-full bg-white rounded-2xl border border-slate-200/90 overflow-hidden hover:shadow-xl transition-all duration-300 flex flex-col justify-between group relative"
                    >
                      {/* Product Image Frame */}
                      <div className="relative aspect-square bg-slate-50/80 p-3 flex items-center justify-center">
                        {discount > 0 && (
                          <span className="absolute top-2.5 left-2.5 z-10 px-2 py-0.5 rounded-md bg-[#EF4444] text-white text-[10px] font-semibold uppercase shadow-xs">
                            -{discount}% OFF
                          </span>
                        )}

                        {/* Wishlist Button */}
                        <button
                          onClick={(e) => handleToggleWishlist(e, product)}
                          className={`absolute top-2.5 right-2.5 p-1.5 rounded-full z-10 transition-colors shadow-xs ${
                            wishlisted
                              ? "bg-rose-50 text-rose-500 border border-rose-200"
                              : "bg-white/90 text-slate-400 hover:text-rose-500 hover:bg-white border border-slate-200"
                          }`}
                          aria-label="Wishlist"
                        >
                          <Heart className={`w-3.5 h-3.5 ${wishlisted ? "fill-rose-500" : ""}`} />
                        </button>

                        <Link
                          href={`/products/${product.slug || product.id}`}
                          className="block w-full h-full relative"
                        >
                          <Image
                            src={product.poster_image}
                            alt={product.name}
                            fill
                            style={{
                              transform: `scale(${Number(product.image_zooms?.[product.poster_image] ?? 1)})`,
                            }}
                            className="object-contain p-3 group-hover:scale-105 transition-transform duration-300"
                            sizes="(max-width: 768px) 50vw, (max-width: 1024px) 33vw, 240px"
                          />
                        </Link>
                      </div>

                      {/* Details & Actions */}
                      <div className="p-4 flex flex-col flex-1 justify-between">
                        <div>
                          <div className="flex items-center gap-1 mb-1.5">
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                            <span className="text-xs font-semibold text-slate-800">
                              {(product.review_count ?? 0) > 0 ? Number(product.rating || 0).toFixed(1) : "0.0"}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              ({(product.review_count ?? 0).toLocaleString()})
                            </span>
                          </div>

                          <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block mb-1">
                            {product.category || "Electronics"}
                          </span>

                          <Link href={`/products/${product.slug || product.id}`}>
                            <h3 className="text-xs sm:text-sm font-semibold text-slate-900 hover:text-blue-600 transition-colors line-clamp-2 leading-snug mb-2 min-h-[34px]">
                              {product.name}
                            </h3>
                          </Link>
                        </div>

                        <div>
                          <div className="flex items-baseline gap-1.5 mb-3 pt-2 border-t border-slate-100">
                            <span className="text-base font-semibold text-slate-900">
                              ₹{product.price.toLocaleString("en-IN")}
                            </span>
                            {product.mrp && product.mrp > product.price && (
                              <span className="text-xs text-slate-400 line-through">
                                ₹{product.mrp.toLocaleString("en-IN")}
                              </span>
                            )}
                          </div>

                          <div className="flex gap-2">
                            <button
                              onClick={() => handleAddToCart(product)}
                              className="flex-1 py-2 rounded-xl bg-[#27AAE1] hover:bg-[#1D96CA] active:bg-[#167EAD] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                            >
                              <ShoppingCart className="w-3.5 h-3.5 stroke-[2.5]" />
                              <span>Add</span>
                            </button>
                            <button
                              onClick={() => handleBuyNow(product)}
                              className="flex-1 py-2 rounded-xl bg-[#061B2B] hover:bg-blue-900 active:bg-blue-950 text-white text-xs font-semibold transition-colors shadow-xs cursor-pointer"
                            >
                              Buy Now
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </main>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* MOBILE FILTER MODAL                                                   */}
      {/* ===================================================================== */}
      <AnimatePresence>
        {mobileFilterOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 lg:hidden"
              onClick={() => setMobileFilterOpen(false)}
            />
            <motion.div
              data-lenis-prevent
              data-lenis-prevent-wheel
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 280 }}
              className="fixed inset-x-0 bottom-0 bg-white rounded-t-3xl p-6 z-50 lg:hidden max-h-[85vh] overflow-y-auto overscroll-contain space-y-6 shadow-2xl"
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h3 className="font-semibold text-lg text-slate-900">Filter Products</h3>
                <button
                  onClick={() => setMobileFilterOpen(false)}
                  className="p-1 rounded-full text-slate-400 hover:text-slate-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Price Slider */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold text-slate-800">Max Budget</label>
                  <span className="text-xs font-semibold text-slate-900 font-mono">
                    ₹{effectiveMaxPrice.toLocaleString("en-IN")}
                  </span>
                </div>
                <input
                  type="range"
                  min={1000}
                  max={catalogMaxPrice}
                  step={2000}
                  value={effectiveMaxPrice}
                  onChange={(e) => setMaxPrice(Number(e.target.value))}
                  className="w-full accent-[#061B2B]"
                />
              </div>

              {/* In-Stock Toggle */}
              <div>
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={onlyInStock}
                    onChange={(e) => setOnlyInStock(e.target.checked)}
                    className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 accent-[#061B2B]"
                  />
                  <span className="text-xs font-semibold text-slate-800">
                    In-Stock Items Only
                  </span>
                </label>
              </div>

              {/* Category-Specific Brands (Mobile) */}
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-2 uppercase tracking-wider">
                  {activeCategoryConfig.brandsLabel}
                </label>
                <div className="flex flex-wrap gap-2">
                  {availableBrands.map((b) => {
                    const checked = selectedBrands.includes(b.name);
                    return (
                      <button
                        key={b.name}
                        type="button"
                        onClick={() => toggleBrandFilter(b.name)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                          checked
                            ? "bg-[#061B2B] text-white"
                            : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                        }`}
                      >
                        {b.name}{b.count > 0 ? ` (${b.count})` : ""}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Category-Specific Groups (Mobile) */}
              {activeCategoryConfig.groups.map((group) => (
                <div key={group.key}>
                  <label className="block text-xs font-semibold text-slate-800 mb-2 uppercase tracking-wider">
                    {group.label}
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {group.options.map((opt) => {
                      const checked = (selectedOptionFilters[group.key] || []).includes(opt.label);
                      return (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => toggleOptionFilter(group.key, opt.label)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                            checked
                              ? "bg-[#061B2B] text-white"
                              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

              {/* Categories (Mobile when browsing All Products) */}
              {selectedCategory === "All" && (
                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-2 uppercase tracking-wider">
                    Departments
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {exploreCategories.map((cat) => {
                      const isSelected = isCategorySelected(cat);
                      return (
                        <button
                          key={cat.id}
                          onClick={() => {
                            handleCategorySelect(cat.query);
                            setMobileFilterOpen(false);
                          }}
                          className={`p-2.5 rounded-xl text-xs font-semibold text-left transition-colors ${
                            isSelected
                              ? "bg-[#061B2B] text-white"
                              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                          }`}
                        >
                          {cat.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <button
                onClick={() => setMobileFilterOpen(false)}
                className="w-full py-3.5 bg-[#27AAE1] hover:bg-[#1D96CA] text-white font-semibold text-sm rounded-xl shadow-md"
              >
                Apply Filters ({filteredProducts.length} devices)
              </button>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <Footer />
    </div>
  );
}

function StaticCatalogFallback() {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      <Navbar />
      <main className="max-w-[1680px] mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 flex-1">
        <h1 className="text-2xl font-bold text-slate-900 mb-6">All Electronics &amp; Gadgets</h1>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
          {DEFAULT_PRODUCTS.map((p) => (
            <Link
              key={p.id}
              href={`/products/${p.slug || p.id}`}
              className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col justify-between"
            >
              <img
                src={p.poster_image || "/vittal-digital-logo.png"}
                alt={p.name}
                className="w-full aspect-square object-contain rounded-xl bg-slate-50 mb-3"
              />
              <div>
                <h2 className="text-sm font-semibold text-slate-900 line-clamp-2">{p.name}</h2>
                <p className="text-base font-semibold text-slate-900 mt-1">
                  ₹{(p.offer_price || p.price).toLocaleString("en-IN")}
                </p>
              </div>
            </Link>
          ))}
        </div>
      </main>
      <Footer />
    </div>
  );
}

export default function ProductsPage() {
  return (
    <Suspense fallback={<StaticCatalogFallback />}>
      <ProductsContent />
    </Suspense>
  );
}
