"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Heart,
  Share2,
  Star,
  Flame,
  ShoppingCart,
  ShoppingBag,
  Zap,
  Truck,
  ShieldCheck,
  RotateCcw,
  CreditCard,
  Check,
  Plus,
  Minus,
  Maximize2,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Tag,
  Volume2,
  Headphones,
  BatteryCharging,
  Droplets,
  Radio,
  Play,
  X,
  CheckCircle2,
  Sparkles,
  HelpCircle,
  ChevronDown,
  Info,
  Tv,
  Gamepad2,
  HardDrive,
  Cpu,
  Camera,
  Watch,
  Smartphone,
  Laptop,
  LocateFixed,
  Loader2,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ProductReviewsSection } from "@/components/ProductReviewsSection";
import { CollectionBannerCard } from "@/components/CollectionBannerCard";
import { Product } from "@/types/product";
import { useCart } from "@/context/CartContext";
import { useWishlist } from "@/context/WishlistContext";
import { useAuth } from "@/context/AuthContext";
import { DEFAULT_PRODUCTS } from "@/data/zupeProducts";
import { getCachedClientProductsSync } from "@/lib/productsClientCache";
import { addRecentlyViewed } from "@/lib/recentlyViewed";
import { trackMetaPixelEvent } from "@/components/MetaPixelTracker";
import {
  DEFAULT_PRODUCT_FAQS,
  getDefaultHighlightsForCategory,
  getDefaultSpotlightForCategory,
  getHighlightIconComponent,
} from "@/lib/productHighlightIcons";

// ---------------------------------------------------------------------------
// Helper: Resolve product synchronously for instant SSR & 0ms client hydration
// ---------------------------------------------------------------------------
function resolveProduct(idOrSlug: string): { product: Product; matched: boolean } {
  const rawId = decodeURIComponent(idOrSlug || "").trim().toLowerCase();
  const cleanId = rawId.replace(/[-_ ]+/g, "");
  const cached = getCachedClientProductsSync() || [];
  const pool = [...cached, ...DEFAULT_PRODUCTS];

  // 1. Exact ID or exact Slug match (checking live client cache first, then defaults)
  const exact = pool.find(
    (p) => p.id.toLowerCase() === rawId || (p.slug && p.slug.toLowerCase() === rawId)
  );
  if (exact) return { product: exact, matched: true };

  // 2. Normalized alphanumeric match
  const norm = pool.find(
    (p) =>
      p.id.toLowerCase().replace(/[-_ ]+/g, "") === cleanId ||
      (p.slug && p.slug.toLowerCase().replace(/[-_ ]+/g, "") === cleanId)
  );
  if (norm) return { product: norm, matched: true };

  // 3. Keyword / partial matching on known default slugs
  if (rawId.includes("victus") || rawId.includes("hp")) {
    return { product: DEFAULT_PRODUCTS.find((p) => p.id === "hp-victus-15") || DEFAULT_PRODUCTS[0], matched: true };
  }
  if (rawId.includes("dualsense") || rawId.includes("ps5") || rawId.includes("controller")) {
    return { product: DEFAULT_PRODUCTS.find((p) => p.id === "dualsense-ps5") || DEFAULT_PRODUCTS[0], matched: true };
  }
  if (rawId.includes("s24") || rawId.includes("galaxy-s24")) {
    return { product: DEFAULT_PRODUCTS.find((p) => p.id === "galaxy-s24-256") || DEFAULT_PRODUCTS[0], matched: true };
  }
  if (rawId.includes("watch6") || rawId.includes("galaxy-watch")) {
    return { product: DEFAULT_PRODUCTS.find((p) => p.id === "galaxy-watch6") || DEFAULT_PRODUCTS[0], matched: true };
  }
  if (rawId.includes("iphone") || rawId.includes("iphone-15")) {
    return { product: DEFAULT_PRODUCTS.find((p) => p.id === "iphone-15-128") || DEFAULT_PRODUCTS[0], matched: true };
  }
  if (rawId.includes("jbl") || rawId.includes("charge")) {
    return { product: DEFAULT_PRODUCTS.find((p) => p.id === "jbl-charge-5") || DEFAULT_PRODUCTS[0], matched: true };
  }
  if (rawId.includes("ideapad") || rawId.includes("lenovo")) {
    return { product: DEFAULT_PRODUCTS.find((p) => p.id === "lenovo-ideapad-slim5") || DEFAULT_PRODUCTS[0], matched: true };
  }
  if (rawId.includes("tab") || rawId.includes("s9")) {
    return { product: DEFAULT_PRODUCTS.find((p) => p.id === "galaxy-tab-s9-124") || DEFAULT_PRODUCTS[0], matched: true };
  }
  if (rawId.includes("ultragear") || rawId.includes("monitor")) {
    return { product: DEFAULT_PRODUCTS.find((p) => p.id === "lg-ultragear-27") || DEFAULT_PRODUCTS[0], matched: true };
  }
  if (rawId.includes("oneplus") || rawId.includes("12r")) {
    return { product: DEFAULT_PRODUCTS.find((p) => p.id === "oneplus-12r-16gb") || DEFAULT_PRODUCTS[0], matched: true };
  }
  if (rawId.includes("max") && rawId.includes("airpod")) {
    return { product: DEFAULT_PRODUCTS.find((p) => p.id === "airpods-max-pink") || DEFAULT_PRODUCTS[0], matched: true };
  }
  if (rawId.includes("airpod")) {
    return { product: DEFAULT_PRODUCTS.find((p) => p.id === "airpods-pro-2") || DEFAULT_PRODUCTS[0], matched: true };
  }
  if (rawId.includes("speaker")) {
    return { product: DEFAULT_PRODUCTS.find((p) => p.id === "portable-bluetooth-speaker") || DEFAULT_PRODUCTS[0], matched: true };
  }
  if (rawId.includes("power") || rawId.includes("bank")) {
    return { product: DEFAULT_PRODUCTS.find((p) => p.id === "compact-power-bank") || DEFAULT_PRODUCTS[0], matched: true };
  }
  if (rawId.includes("watch")) {
    return { product: DEFAULT_PRODUCTS.find((p) => p.id === "smart-watch-pro") || DEFAULT_PRODUCTS[0], matched: true };
  }
  if (rawId.includes("laptop")) {
    return { product: DEFAULT_PRODUCTS.find((p) => p.id === "ultraslim-laptop-14") || DEFAULT_PRODUCTS[0], matched: true };
  }

  return { product: DEFAULT_PRODUCTS[0], matched: false };
}

export function ProductDetailClient() {
  const params = useParams();
  const router = useRouter();
  const idOrSlug = params?.id as string;
  const { user } = useAuth();
  const { addToCart, openCart } = useCart();
  const { isInWishlist, toggleWishlist } = useWishlist();

  // Initialize synchronously with exact matching product (zero fake review flash before live API sync)
  const initialResolution = resolveProduct(idOrSlug);
  const [product, setProduct] = useState<Product>(() => ({
    ...initialResolution.product,
    rating: 0,
    review_count: 0,
  }));
  const [isLoadingProduct, setIsLoadingProduct] = useState<boolean>(!initialResolution.matched);
  const [selectedImageIndex, setSelectedImageIndex] = useState<number>(0);
  const [selectedColor, setSelectedColor] = useState<string>(() => {
    const p = initialResolution.product;
    return p.colors && p.colors.length > 0 ? p.colors[0].name : p.color || "Standard";
  });
  const [quantity, setQuantity] = useState<number>(1);
  const [activeSection, setActiveSection] = useState<string>("overview");
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [liveReviewStats, setLiveReviewStats] = useState<{ averageRating: number; totalReviews: number } | null>(null);
  const [isLightboxOpen, setIsLightboxOpen] = useState<boolean>(false);
  const [pincode, setPincode] = useState<string>("680001");
  const [deliveryLocation, setDeliveryLocation] = useState<string>("Thrissur, Kerala - 680001");
  const [deliveryEtaRange, setDeliveryEtaRange] = useState<[number, number]>([5, 7]);
  const [editingPincode, setEditingPincode] = useState<boolean>(false);
  const [tempPincode, setTempPincode] = useState<string>("680001");
  const [pincodeLoading, setPincodeLoading] = useState<boolean>(false);
  const [pincodeError, setPincodeError] = useState<string | null>(null);
  const [showToast, setShowToast] = useState<string | null>(null);

  const scrollToSection = (sectionId: string) => {
    setActiveSection(sectionId);
    const element = document.getElementById(sectionId);
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  useEffect(() => {
    const sectionIds = ["overview", "specifications", "faq", "related-products", "reviews"];
    const handleScroll = () => {
      const scrollPos = window.scrollY + 240;
      for (let i = sectionIds.length - 1; i >= 0; i--) {
        const el = document.getElementById(sectionIds[i]);
        if (el && el.offsetTop <= scrollPos) {
          setActiveSection(sectionIds[i]);
          break;
        }
      }
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Record to Recently Viewed & Track Meta Pixel ViewContent
  useEffect(() => {
    if (product && (product.id || product.slug)) {
      addRecentlyViewed(product);
      try {
        trackMetaPixelEvent("ViewContent", {
          contentName: product.name,
          contentIds: [product.id],
          contentType: "product",
          value: product.offer_price || product.price,
          currency: "INR",
        });
      } catch {}
    }
  }, [product]);

  // -------------------------------------------------------------------------
  // Dynamic Product Resolution (Sync & Live Fetch)
  // -------------------------------------------------------------------------
  useEffect(() => {
    let isMounted = true;
    const { product: targetProduct, matched } = resolveProduct(idOrSlug);
    const canonicalSlug = targetProduct.slug || targetProduct.id;
    const rawIdLower = decodeURIComponent(idOrSlug || "").trim().toLowerCase();
    if (matched && canonicalSlug && rawIdLower && rawIdLower !== canonicalSlug.toLowerCase() && rawIdLower !== targetProduct.id.toLowerCase()) {
      router.replace(`/products/${encodeURIComponent(canonicalSlug)}`);
    }
    if (isMounted) {
      setIsLoadingProduct(!matched);
      if (matched) {
        setProduct(targetProduct);
        setSelectedImageIndex(0);
        if (targetProduct.colors && targetProduct.colors.length > 0) {
          setSelectedColor(targetProduct.colors[0].name);
        } else if (targetProduct.color) {
          setSelectedColor(targetProduct.color);
        }
      }
    }

    // Try fetching fresh live product from API
    const rawId = decodeURIComponent(idOrSlug || "").trim();
    fetch(`/api/products?id=${encodeURIComponent(rawId)}&_t=${Date.now()}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (isMounted && data.success && data.product) {
          setProduct(data.product);
          setSelectedImageIndex(0);
          if (data.product.colors && data.product.colors.length > 0) {
            setSelectedColor(data.product.colors[0].name);
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (isMounted) setIsLoadingProduct(false);
      });

    return () => {
      isMounted = false;
    };
  }, [idOrSlug]);

  // Toast auto-clear
  useEffect(() => {
    if (showToast) {
      const timer = setTimeout(() => setShowToast(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [showToast]);

  // Automatic delivery location detection on mount (saved localStorage -> Cloudflare geo)
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const saved = localStorage.getItem("vittal_delivery_location");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.location) {
          setDeliveryLocation(parsed.location);
          if (parsed.pincode) {
            setPincode(parsed.pincode);
            setTempPincode(parsed.pincode);
          }
          return;
        }
      }
    } catch (_) {}

    fetch("/api/location/pincode?auto=1")
      .then((res) => res.json())
      .then((data) => {
        if (data?.success && data.location) {
          setDeliveryLocation(data.location);
          if (data.deliveryDaysMin && data.deliveryDaysMax) {
            setDeliveryEtaRange([Number(data.deliveryDaysMin), Number(data.deliveryDaysMax)]);
          }
          if (data.pincode) {
            setPincode(data.pincode);
            setTempPincode(data.pincode);
          }
        }
      })
      .catch(() => {});
  }, []);

  // Dynamic express delivery date window (business days based on pincode zone: metro 5-6, remote 7-8, standard 5-7)
  const deliveryDateRange = useMemo(() => {
    const addBusinessDays = (base: Date, bizDays: number) => {
      const d = new Date(base);
      let added = 0;
      while (added < bizDays) {
        d.setDate(d.getDate() + 1);
        const day = d.getDay();
        if (day !== 0 && day !== 6) added += 1;
      }
      return d;
    };
    const now = new Date();
    const fmt = (d: Date) =>
      d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
    return `${fmt(addBusinessDays(now, deliveryEtaRange[0]))} – ${fmt(addBusinessDays(now, deliveryEtaRange[1]))} (${deliveryEtaRange[0]}–${deliveryEtaRange[1]} business days)`;
  }, [deliveryEtaRange]);

  const [liveCatalog, setLiveCatalog] = useState<Product[]>(DEFAULT_PRODUCTS);

  useEffect(() => {
    fetch(`/api/products?_t=${Date.now()}`)
      .then((r) => r.json())
      .then((data) => {
        if (data?.success && Array.isArray(data.products) && data.products.length > 0) {
          setLiveCatalog(data.products);
        }
      })
      .catch(() => {});
  }, []);

  const activeProduct = product || DEFAULT_PRODUCTS[0];
  const isOutOfStock = activeProduct.in_stock === 0 || (activeProduct.stock_count ?? 0) <= 0;
  const syncedReviewCount = liveReviewStats ? liveReviewStats.totalReviews : (activeProduct.review_count ?? 0);
  const syncedRating = liveReviewStats
    ? (liveReviewStats.totalReviews > 0 ? liveReviewStats.averageRating : 0)
    : (syncedReviewCount > 0 ? (activeProduct.rating ?? 0) : 0);

  // -------------------------------------------------------------------------
  // Product Gallery (Dynamic per product & color swatch)
  // -------------------------------------------------------------------------
  const galleryImages = useMemo(() => {
    if (!activeProduct) return [];
    const baseGallery =
      activeProduct.images && activeProduct.images.length > 0
        ? activeProduct.images.filter(Boolean)
        : [activeProduct.poster_image || "/vittal/products/airpods-pro-gallery-1.jpg"];

    if (
      activeProduct.has_colors !== false &&
      activeProduct.colors &&
      activeProduct.colors.length > 0
    ) {
      const matchedColor = activeProduct.colors.find(
        (c) => c.name.toLowerCase() === selectedColor.toLowerCase()
      );
      if (matchedColor?.image) {
        const extraColorImgs = (matchedColor.images || []).filter(
          (img) => img && img !== matchedColor.image
        );
        const filteredBase = baseGallery.filter((img) => {
          // Avoid leaving Pink spotlight photo as first/active image when viewing Silver/Black variant
          if (matchedColor.name.toLowerCase() !== "pink" && img.includes("airpods-max-spotlight")) {
            return false;
          }
          return true;
        });
        return Array.from(new Set([matchedColor.image, ...extraColorImgs, ...filteredBase].filter(Boolean)));
      }
      if (matchedColor?.images && matchedColor.images.length > 0) {
        return Array.from(new Set(matchedColor.images.filter(Boolean)));
      }
    }

    return Array.from(new Set(baseGallery));
  }, [activeProduct, selectedColor]);

  const currentDisplayImage = galleryImages[selectedImageIndex] || galleryImages[0];

  const handlePrevImage = () => {
    setSelectedImageIndex((prev) => (prev === 0 ? galleryImages.length - 1 : prev - 1));
  };

  const handleNextImage = () => {
    setSelectedImageIndex((prev) => (prev === galleryImages.length - 1 ? 0 : prev + 1));
  };

  const handleAddToCart = () => {
    if (!activeProduct) return;
    addToCart(
      {
        id: activeProduct.id,
        name: activeProduct.name,
        subtitle: activeProduct.subtitle,
        category: activeProduct.category,
        price: activeProduct.offer_price || activeProduct.price,
        mrp: activeProduct.mrp,
        poster_image: currentDisplayImage,
        color: selectedColor,
      },
      quantity
    );
    setShowToast("Added to Cart successfully!");
    openCart();

    // Track Meta Pixel & CAPI AddToCart
    try {
      trackMetaPixelEvent("AddToCart", {
        contentName: activeProduct.name,
        contentIds: [activeProduct.id],
        contentType: "product",
        value: (activeProduct.offer_price || activeProduct.price) * quantity,
        currency: "INR",
        numItems: quantity,
      });
    } catch {}
  };

  const handleBuyNow = () => {
    if (!activeProduct) return;
    const buyNowPayload = {
      id: activeProduct.id,
      slug: activeProduct.slug || activeProduct.id,
      name: activeProduct.name,
      subtitle: activeProduct.subtitle,
      category: activeProduct.category,
      price: activeProduct.offer_price || activeProduct.price,
      mrp: activeProduct.mrp,
      original_price: activeProduct.offer_price || activeProduct.price,
      poster_image: currentDisplayImage,
      color: selectedColor,
      quantity,
    };
    try {
      sessionStorage.setItem("vittal_buy_now_item", JSON.stringify(buyNowPayload));
    } catch {}

    // Track Meta Pixel & CAPI InitiateCheckout
    try {
      trackMetaPixelEvent("InitiateCheckout", {
        contentName: activeProduct.name,
        contentIds: [activeProduct.id],
        contentType: "product",
        value: (activeProduct.offer_price || activeProduct.price) * quantity,
        currency: "INR",
        numItems: quantity,
      });
    } catch {}

    router.push("/checkout?mode=buy_now");
  };

  const handleShare = () => {
    if (typeof window !== "undefined") {
      if (navigator.share) {
        navigator.share({
          title: activeProduct.name,
          url: window.location.href,
        }).catch(() => {});
      } else {
        navigator.clipboard.writeText(window.location.href);
        setShowToast("Link copied to clipboard!");
      }
    }
  };

  const lookupAndApplyPincode = async (cleanPin: string, closeEditor = true) => {
    if (!/^\d{6}$/.test(cleanPin)) {
      setPincodeError("Enter a valid 6-digit Indian pincode");
      return;
    }

    setPincodeError(null);
    setPincodeLoading(true);
    try {
      let locationStr = "";
      const res = await fetch(`/api/location/pincode?pincode=${cleanPin}`);
      const data = await res.json();
      if (data?.success && data.location) {
        locationStr = data.location;
        if (data.deliveryDaysMin && data.deliveryDaysMax) {
          setDeliveryEtaRange([Number(data.deliveryDaysMin), Number(data.deliveryDaysMax)]);
        }
      } else {
        // Fallback direct lookup in case worker request fails
        const poRes = await fetch(`https://api.postalpincode.in/pincode/${cleanPin}`);
        const poData = await poRes.json();
        if (Array.isArray(poData) && poData[0]?.Status === "Success" && poData[0]?.PostOffice?.length > 0) {
          const po = poData[0].PostOffice[0];
          const city = (po.District || po.Block || po.Division || "").trim();
          const st = (po.State || "").trim();
          if (city && st) locationStr = `${city}, ${st} - ${cleanPin}`;
          else if (city || st) locationStr = `${city || st} - ${cleanPin}`;
        }
      }

      if (!locationStr) {
        setPincodeError("Invalid or unserviceable pincode");
        return;
      }

      setPincode(cleanPin);
      setTempPincode(cleanPin);
      setDeliveryLocation(locationStr);
      try {
        localStorage.setItem(
          "vittal_delivery_location",
          JSON.stringify({ pincode: cleanPin, location: locationStr })
        );
      } catch (_) {}
      if (closeEditor) {
        setEditingPincode(false);
        setShowToast(`Delivery updated to ${locationStr}`);
      }
    } catch {
      setPincodeError("Could not verify pincode. Please try again.");
    } finally {
      setPincodeLoading(false);
    }
  };

  const handlePincodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    lookupAndApplyPincode(tempPincode.trim(), true);
  };

  const handleDetectLocation = () => {
    if (typeof window === "undefined" || !navigator.geolocation) {
      setPincodeError("Geolocation not supported. Enter 6-digit pincode.");
      return;
    }
    setPincodeError(null);
    setPincodeLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude, accuracy } = pos.coords;
          const res = await fetch(
            `/api/location/reverse-geocode?lat=${latitude}&lng=${longitude}&accuracy=${accuracy}`
          );
          const data = await res.json();
          if (data?.success && (data.city || data.state || data.pincode)) {
            const loc =
              data.city && data.state
                ? `${data.city}, ${data.state}${data.pincode ? ` - ${data.pincode}` : ""}`
                : data.pincode
                ? `Pincode ${data.pincode}`
                : data.formatted_address;
            if (data.pincode) {
              setPincode(data.pincode);
              setTempPincode(data.pincode);
            }
            setDeliveryLocation(loc);
            try {
              localStorage.setItem(
                "vittal_delivery_location",
                JSON.stringify({ pincode: data.pincode || "", location: loc })
              );
            } catch (_) {}
            setEditingPincode(false);
            setShowToast(`Location detected: ${loc}`);
          } else {
            setPincodeError("Unable to detect location. Enter pincode manually.");
          }
        } catch {
          setPincodeError("Location detection failed. Enter pincode manually.");
        } finally {
          setPincodeLoading(false);
        }
      },
      () => {
        setPincodeLoading(false);
        setPincodeError("Location permission denied. Enter 6-digit pincode.");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const isFavorited = activeProduct ? isInWishlist(activeProduct.id) : false;

  const discountPercent =
    activeProduct.mrp && activeProduct.price
      ? Math.round(((activeProduct.mrp - activeProduct.price) / activeProduct.mrp) * 100)
      : 30;

  // -------------------------------------------------------------------------
  // Dynamic Category Highlights & Spotlight (Synced with Admin or Smart Defaults)
  // -------------------------------------------------------------------------
  const categoryHighlights = useMemo(() => {
    const custom = Array.isArray(activeProduct.key_highlights)
      ? activeProduct.key_highlights.filter((h) => h && h.label?.trim())
      : [];
    const source =
      custom.length > 0
        ? custom
        : getDefaultHighlightsForCategory(activeProduct.category, activeProduct.name);

    return source.map((item) => ({
      icon: getHighlightIconComponent(item.icon),
      label: item.label,
    }));
  }, [activeProduct]);

  const spotlightBanner = useMemo(() => {
    const defaults = getDefaultSpotlightForCategory(activeProduct.category, activeProduct.name);
    const custom = activeProduct.spotlight_data;
    const rawPills =
      custom?.pills && Array.isArray(custom.pills) && custom.pills.some((p) => p.label?.trim())
        ? custom.pills.filter((p) => p.label?.trim())
        : defaults.pills;

    return {
      title: custom?.title?.trim() || defaults.title,
      highlight: custom?.highlight?.trim() || defaults.highlight,
      desc:
        custom?.desc?.trim() ||
        (activeProduct.description?.trim() && activeProduct.description.trim().length > 20
          ? activeProduct.description.trim()
          : defaults.desc),
      image: custom?.image?.trim() || "",
      imageFit: custom?.image?.trim()
        ? custom.imageFit === "contain"
          ? "contain"
          : "cover"
        : "contain",
      pills: rawPills.map((p) => ({
        icon: getHighlightIconComponent(p.icon),
        label: p.label,
      })),
    };
  }, [activeProduct]);

  const productFaqs = useMemo(() => {
    const custom = Array.isArray(activeProduct.faqs)
      ? activeProduct.faqs.filter((f) => f && f.q?.trim() && f.a?.trim())
      : [];
    return custom.length > 0 ? custom : DEFAULT_PRODUCT_FAQS;
  }, [activeProduct]);

  const mergedSpecifications = useMemo(() => {
    const specs: Record<string, string> = {};
    if (activeProduct.brand?.trim() && !activeProduct.specifications?.Brand) {
      specs["Brand"] = activeProduct.brand.trim();
    }
    if (activeProduct.specifications && typeof activeProduct.specifications === "object") {
      Object.entries(activeProduct.specifications).forEach(([k, v]) => {
        if (k.trim() && String(v ?? "").trim()) {
          specs[k] = String(v);
        }
      });
    }
    return specs;
  }, [activeProduct]);

  // -------------------------------------------------------------------------
  // Dynamic Related Products ("You May Also Like")
  // -------------------------------------------------------------------------
  const relatedProducts = useMemo(() => {
    const sourceList = liveCatalog.length > 0 ? liveCatalog : DEFAULT_PRODUCTS;
    const list = sourceList.filter((p) => p.id !== activeProduct.id);
    // Prioritize products in the same category
    const sameCat = list.filter((p) => p.category === activeProduct.category);
    const otherCat = list.filter((p) => p.category !== activeProduct.category);
    return [...sameCat, ...otherCat].slice(0, 6);
  }, [activeProduct, liveCatalog]);

  const deliveryAndHighlightsCards = (
    <>
      {/* Deliver to Card */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs">
        <div className="flex items-center justify-between text-xs mb-1.5">
          <div className="flex items-center gap-1.5 text-slate-500 font-medium">
            <MapPin className="w-4 h-4 text-[#061B2B]" />
            <span>Deliver to</span>
          </div>
          {editingPincode ? (
            <button
              onClick={() => {
                setEditingPincode(false);
                setPincodeError(null);
              }}
              className="text-slate-500 hover:text-slate-800 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
          ) : (
            <button
              onClick={() => {
                setTempPincode(pincode);
                setPincodeError(null);
                setEditingPincode(true);
              }}
              className="text-[#061B2B] hover:underline font-semibold text-xs cursor-pointer"
            >
              Change
            </button>
          )}
        </div>

        {editingPincode ? (
          <div className="mt-2 space-y-1.5">
            <form onSubmit={handlePincodeSubmit} className="flex gap-1.5">
              <input
                type="text"
                inputMode="numeric"
                value={tempPincode}
                maxLength={6}
                onChange={(e) => {
                  const clean = e.target.value.replace(/\D/g, "").slice(0, 6);
                  setTempPincode(clean);
                  setPincodeError(null);
                  if (clean.length === 6) {
                    lookupAndApplyPincode(clean, true);
                  }
                }}
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-[#061B2B]"
                placeholder="Enter 6-digit Pincode"
              />
              <button
                type="button"
                onClick={handleDetectLocation}
                disabled={pincodeLoading}
                title="Detect current location"
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[#061B2B] text-xs font-semibold shrink-0 cursor-pointer flex items-center gap-1 disabled:opacity-50"
              >
                <LocateFixed className="w-3.5 h-3.5 text-[#27AAE1]" />
              </button>
              <button
                type="submit"
                disabled={pincodeLoading || tempPincode.length !== 6}
                className="bg-[#061B2B] text-white px-3 py-1.5 text-xs font-semibold rounded-lg hover:bg-blue-900 shrink-0 cursor-pointer disabled:opacity-50 flex items-center gap-1"
              >
                {pincodeLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Apply"}
              </button>
            </form>
            {pincodeError && (
              <p className="text-[11px] font-medium text-rose-600">{pincodeError}</p>
            )}
          </div>
        ) : (
          <div className="text-sm font-semibold text-slate-900">{deliveryLocation}</div>
        )}

        <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-100 text-xs">
          <div className="flex items-center gap-1.5 text-slate-700">
            <Truck className="w-4 h-4 text-slate-400" />
            <span>Delivery by <strong className="text-slate-900">{deliveryDateRange}</strong></span>
          </div>
          <span className="bg-emerald-100 text-emerald-800 font-semibold px-2 py-0.5 rounded text-[11px]">
            Free
          </span>
        </div>
      </div>

      {/* Key Highlights Card (Dynamic based on Category) */}
      <div className="bg-slate-50/90 border border-slate-200/80 rounded-2xl p-4 sm:p-5 shadow-xs">
        <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wider mb-3.5">
          Key Highlights
        </h3>
        <ul className="space-y-3 text-xs text-slate-700">
          {categoryHighlights.map((hl, idx) => {
            const Icon = hl.icon;
            return (
              <li key={idx} className="flex items-center gap-2.5">
                <Icon className="w-4 h-4 text-[#061B2B] shrink-0" />
                <span className="font-semibold text-slate-800">{hl.label}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );

  if (isLoadingProduct) {
    return (
      <div className="min-h-screen bg-[#F4F7FA] text-slate-900 font-sans antialiased">
        <Navbar />
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="bg-white rounded-2xl border border-slate-200 p-8 flex items-center justify-center min-h-[420px]">
            <div className="flex items-center gap-3 text-slate-500 text-sm font-medium">
              <Loader2 className="w-5 h-5 animate-spin text-[#27AAE1]" />
              <span>Loading product details...</span>
            </div>
          </div>
        </div>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F7FA] text-slate-900 font-sans antialiased selection:bg-[#061B2B] selection:text-white pb-20 sm:pb-0">
      {/* 1. Global Navbar */}
      <Navbar />

      {/* Toast Notification */}
      <AnimatePresence>
        {showToast && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-20 right-6 z-50 bg-[#061B2B] text-white px-5 py-3 rounded-xl shadow-xl flex items-center gap-2.5 text-sm font-semibold border border-blue-400/30"
          >
            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
            <span>{showToast}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <main className="max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 py-3 sm:py-5">
        {/* ================================================================= */}
        {/* BREADCRUMB & TOP ACTIONS ROW                                      */}
        {/* ================================================================= */}
        <div className="flex items-center justify-between py-2 border-b border-slate-200/70 mb-4 sm:mb-6">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm text-slate-500 overflow-x-auto scrollbar-hide">
            <Link href="/" className="hover:text-[#061B2B] transition-colors shrink-0 flex items-center gap-1">
              <svg className="w-4 h-4 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                <polyline points="9 22 9 12 15 12 15 22" />
              </svg>
              <span className="hidden sm:inline">Home</span>
            </Link>
            <span className="text-slate-300">›</span>
            <Link href={`/products?category=${encodeURIComponent(activeProduct.category || "All")}`} className="hover:text-[#061B2B] transition-colors shrink-0">
              {activeProduct.category || "Electronics"}
            </Link>
            {activeProduct.subcategory && (
              <>
                <span className="text-slate-300">›</span>
                <span className="hover:text-[#061B2B] transition-colors shrink-0">
                  {activeProduct.subcategory}
                </span>
              </>
            )}
            <span className="text-slate-300">›</span>
            <span className="text-slate-900 font-medium truncate max-w-[160px] sm:max-w-xs md:max-w-md">
              {activeProduct.name}
            </span>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleShare}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 hover:text-slate-900 flex items-center justify-center transition-colors shadow-xs"
              title="Share Product"
              aria-label="Share product"
            >
              <Share2 className="w-4 h-4" />
            </button>
            <button
              onClick={() => activeProduct && toggleWishlist(activeProduct)}
              className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full border flex items-center justify-center transition-all shadow-xs ${
                isFavorited
                  ? "bg-rose-50 border-rose-200 text-rose-500"
                  : "bg-white hover:bg-slate-100 border-slate-200 text-slate-600 hover:text-rose-500"
              }`}
              title="Wishlist Product"
              aria-label="Add to wishlist"
            >
              <Heart className={`w-4 h-4 ${isFavorited ? "fill-rose-500" : ""}`} />
            </button>
          </div>
        </div>

        {/* ================================================================= */}
        {/* MAIN PRODUCT SHOWCASE (3-COLUMN DESKTOP / STACKED MOBILE)         */}
        {/* ================================================================= */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* --------------------------------------------------------------- */}
          {/* COLUMN 1: PRODUCT GALLERY (5 COLUMNS ON DESKTOP)                */}
          {/* --------------------------------------------------------------- */}
          <div className="lg:col-span-5 flex flex-col-reverse sm:flex-row gap-3 sm:gap-4">
            {/* Vertical Thumbnails (Desktop / Tablet) */}
            <div className="flex sm:flex-col gap-2.5 overflow-x-auto sm:overflow-y-auto max-h-[460px] scrollbar-hide py-1 shrink-0">
              {galleryImages.map((img, idx) => (
                <button
                  key={idx}
                  onClick={() => setSelectedImageIndex(idx)}
                  className={`relative w-15 h-15 sm:w-18 sm:h-18 rounded-xl sm:rounded-2xl p-1 bg-white border-2 transition-all flex items-center justify-center overflow-hidden shrink-0 group ${
                    selectedImageIndex === idx
                      ? "border-[#061B2B] ring-2 ring-blue-500/20 shadow-xs"
                      : "border-slate-200/90 hover:border-slate-400"
                  }`}
                  aria-label={`View product image ${idx + 1}`}
                >
                  <img
                    src={img}
                    alt={`${activeProduct.name} thumbnail ${idx + 1}`}
                    className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-200 rounded-lg"
                    loading="lazy"
                  />
                  {idx === galleryImages.length - 1 && galleryImages.length > 3 && (
                    <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
                      <div className="w-5 h-5 rounded-full bg-white/90 text-slate-900 flex items-center justify-center shadow-xs">
                        <Play className="w-2.5 h-2.5 fill-current ml-0.5" />
                      </div>
                    </div>
                  )}
                </button>
              ))}
            </div>

            {/* ------------------------------------------------------------- */}
            {/* MAIN STAGE IMAGE BOX - 100% FILLED IN THAT SQUARE             */}
            {/* ------------------------------------------------------------- */}
            <div className="relative flex-1 aspect-square rounded-2xl sm:rounded-3xl border border-slate-200/90 bg-white overflow-hidden select-none group shadow-sm">
              {/* Product Badge */}
              {activeProduct.badge !== "none" && (
                <div className="absolute top-4 left-4 z-10 bg-[#27AAE1] text-white px-3 py-1 rounded-md text-xs font-semibold tracking-wide flex items-center gap-1.5 shadow-sm">
                  <span>👑</span>
                  <span>{activeProduct.badge || "Bestseller"}</span>
                </div>
              )}

              {/* Fullscreen Zoom Button */}
              <button
                onClick={() => setIsLightboxOpen(true)}
                className="absolute top-4 right-4 z-10 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-slate-700 shadow-md flex items-center justify-center transition-all hover:scale-105"
                title="Expand fullscreen"
                aria-label="Expand image fullscreen"
              >
                <Maximize2 className="w-4 h-4" />
              </button>

              {/* Left & Right Chevrons */}
              <button
                onClick={handlePrevImage}
                className="absolute left-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-white/95 hover:bg-white text-slate-800 shadow-md flex items-center justify-center transition-all hover:scale-105 active:scale-95"
                aria-label="Previous image"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                onClick={handleNextImage}
                className="absolute right-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-white/95 hover:bg-white text-slate-800 shadow-md flex items-center justify-center transition-all hover:scale-105 active:scale-95"
                aria-label="Next image"
              >
                <ChevronRight className="w-5 h-5" />
              </button>

              {/* Product Main Image - Full original image by default + optional per-image admin zoom */}
              <div className="w-full h-full flex items-center justify-center overflow-hidden bg-white p-3 sm:p-4">
                <img
                  src={currentDisplayImage}
                  alt={activeProduct.name}
                  style={{
                    transform: `scale(${Number(activeProduct.image_zooms?.[currentDisplayImage] ?? 1)})`,
                  }}
                  className="w-full h-full object-contain object-center transition-transform duration-300"
                />
              </div>

              {/* Dots Carousel Indicator */}
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-1.5 z-10 bg-white/80 backdrop-blur-xs px-3 py-1 rounded-full shadow-xs">
                {galleryImages.map((_, i) => (
                  <button
                    key={i}
                    onClick={() => setSelectedImageIndex(i)}
                    className={`transition-all rounded-full ${
                      selectedImageIndex === i
                        ? "bg-[#061B2B] w-5 h-2"
                        : "bg-slate-300 hover:bg-slate-400 w-2 h-2"
                    }`}
                    aria-label={`Go to slide ${i + 1}`}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* --------------------------------------------------------------- */}
          {/* COLUMN 2: TITLE, PRICING, VARIANTS, ACTIONS (4 COLUMNS)         */}
          {/* --------------------------------------------------------------- */}
          <div className="lg:col-span-4 flex flex-col">
            {/* Brand Header */}
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 tracking-wide uppercase mb-1">
              <span>{activeProduct.brand || activeProduct.specifications?.Brand || activeProduct.category || "Vittal Digital"}</span>
            </div>

            {/* Product Title */}
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 leading-tight tracking-tight">
              {activeProduct.name}
            </h1>

            {/* Subtitle / Key Spec Badges */}
            <p className="text-xs sm:text-sm text-slate-500 font-normal mt-1 leading-relaxed">
              {activeProduct.subtitle || activeProduct.tagline}
            </p>

            {/* Ratings & Sold Count */}
            <div className="flex items-center gap-3 text-xs sm:text-sm mt-3 pb-3 border-b border-slate-200/70">
              <button
                type="button"
                onClick={() => scrollToSection("reviews")}
                className="flex items-center gap-1.5 font-semibold text-slate-900 hover:text-blue-700 cursor-pointer transition-colors text-left"
                aria-label="Scroll to reviews"
              >
                <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
                <span>{syncedReviewCount > 0 ? syncedRating.toFixed(1) : "0.0"}</span>
                <span className="text-slate-500 font-normal">
                  ({syncedReviewCount.toLocaleString()} {syncedReviewCount === 1 ? "Review" : "Reviews"})
                </span>
              </button>
              <span className="text-slate-300">|</span>
              <div className="flex items-center gap-1 font-semibold text-slate-900">
                <Flame className="w-4 h-4 text-orange-500 fill-orange-500" />
                <span>{activeProduct.sold_count || "4,800+ Sold"}</span>
              </div>
            </div>

            {/* Price Block */}
            <div className="flex items-baseline gap-3 mt-4">
              <span className="text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight">
                ₹{(activeProduct.offer_price || activeProduct.price).toLocaleString("en-IN")}
              </span>
              {activeProduct.mrp && activeProduct.mrp > (activeProduct.offer_price || activeProduct.price) && (
                <>
                  <span className="text-base sm:text-lg text-slate-400 line-through font-normal">
                    ₹{activeProduct.mrp.toLocaleString("en-IN")}
                  </span>
                  <span className="bg-red-500 text-white font-semibold text-xs px-2.5 py-1 rounded-md tracking-wide">
                    -{discountPercent}%
                  </span>
                </>
              )}
            </div>

            {/* UPI 5% Off Discount Callout Card */}
            <div className="bg-[#CFEAF9]/40 border border-blue-200/80 rounded-xl p-3 sm:p-3.5 flex items-center gap-3 mt-3.5 shadow-xs">
              <div className="w-8 h-8 rounded-lg bg-[#061B2B] text-white flex items-center justify-center shrink-0">
                <Tag className="w-4 h-4" />
              </div>
              <div className="text-xs">
                <p className="font-semibold text-slate-900 leading-tight">
                  Get extra 5% off on UPI Payments
                </p>
                <p className="text-slate-600 mt-0.5">
                  Use code <span className="font-semibold text-[#061B2B]">VITTAL5</span> at checkout
                </p>
              </div>
            </div>

            {/* Color Swatches */}
            {activeProduct.has_colors !== false && activeProduct.colors && activeProduct.colors.length > 0 && (
              <div className="mt-4">
                <div className="text-xs font-semibold text-slate-700 mb-2">
                  Color: <span className="text-slate-900 font-semibold">{selectedColor}</span>
                </div>
                <div className="flex items-center gap-2.5">
                  {activeProduct.colors.map((c) => (
                    <button
                      key={c.name}
                      type="button"
                      onClick={() => {
                        setSelectedColor(c.name);
                        setSelectedImageIndex(0);
                      }}
                      className={`w-7 h-7 rounded-full border-2 transition-all flex items-center justify-center cursor-pointer ${
                        selectedColor === c.name
                          ? "border-[#061B2B] ring-2 ring-blue-500/30 scale-105"
                          : "border-slate-300 hover:border-slate-500"
                      }`}
                      style={{ backgroundColor: c.colorHex || "#000" }}
                      aria-label={`Color ${c.name}`}
                    >
                      <span className="sr-only">{c.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Quantity Stepper & Stock status */}
            <div className="flex items-center justify-between gap-4 mt-5">
              <div className="flex items-center gap-3">
                <span className="text-xs font-semibold text-slate-700">Quantity:</span>
                <div className="flex items-center border border-slate-300/80 rounded-xl bg-white shadow-xs px-2 py-1">
                  <button
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    disabled={quantity <= 1}
                    className="w-7 h-7 flex items-center justify-center text-slate-600 hover:text-slate-900 disabled:opacity-30 transition-colors cursor-pointer"
                    aria-label="Decrease quantity"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-8 text-center text-sm font-semibold text-slate-900">
                    {quantity}
                  </span>
                  <button
                    onClick={() => setQuantity((q) => Math.min(10, q + 1))}
                    className="w-7 h-7 flex items-center justify-center text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                    aria-label="Increase quantity"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Stock Badge (Compact, visible on tablet/mobile) */}
              <div
                className={`lg:hidden flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold border ${
                  isOutOfStock
                    ? "bg-rose-50 border-rose-200/80 text-rose-700"
                    : "bg-emerald-50 border-emerald-200/80 text-emerald-700"
                }`}
              >
                <CheckCircle2
                  className={`w-4 h-4 shrink-0 ${isOutOfStock ? "text-rose-600" : "text-emerald-600"}`}
                />
                <div>
                  <span className="block leading-none">{isOutOfStock ? "Out of Stock" : "In Stock"}</span>
                  <span className="text-[10px] font-normal text-slate-500">
                    {isOutOfStock ? "Currently unavailable" : `Only ${activeProduct.stock_count} units left!`}
                  </span>
                </div>
              </div>
            </div>

            {/* CTA Buttons: Add to Cart & Buy Now */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 mt-5">
              <button
                onClick={handleAddToCart}
                disabled={isOutOfStock}
                className="w-full bg-[#061B2B] hover:bg-[#0B2942] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold py-3.5 px-4 rounded-xl flex items-center justify-center gap-2 shadow-sm transition-all text-sm sm:text-base cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                <span>{isOutOfStock ? "Out of Stock" : "Add to Cart"}</span>
              </button>

              <button
                onClick={handleBuyNow}
                disabled={isOutOfStock}
                className="btn-shimmer w-full bg-[#27AAE1] hover:bg-[#1D96CA] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold py-3.5 px-4 rounded-xl flex items-center justify-center shadow-md transition-all text-sm sm:text-base cursor-pointer"
              >
                <span>{isOutOfStock ? "Unavailable" : "Buy Now"}</span>
              </button>
            </div>

            {/* Mobile Deliver to & Key Highlights (shown directly under Buy Now) */}
            <div className="lg:hidden space-y-3.5 mt-4">
              {deliveryAndHighlightsCards}
            </div>

            {/* 4-Item Trust Grid */}
            <div className="grid grid-cols-4 gap-1.5 sm:gap-3 py-2.5 sm:py-3 mt-3 sm:mt-4 border-t border-slate-200/70 text-center">
              {[
                { Icon: Truck, title: "Express Delivery", sub: "5–7 Days" },
                { Icon: ShieldCheck, title: "1 Year Warranty", sub: "Official Support" },
                { Icon: RotateCcw, title: "7 Days Return", sub: "Hassle Free" },
                { Icon: CreditCard, title: "Secure Payment", sub: "UPI, Cards & More" },
              ].map(({ Icon, title, sub }) => (
                <div key={title} className="flex flex-col items-center px-0.5">
                  <Icon className="w-4 h-4 sm:w-5 sm:h-5 text-[#061B2B] mb-0.5 sm:mb-1 shrink-0" />
                  <span className="text-[9.5px] sm:text-[11px] font-semibold text-slate-900 leading-tight">
                    {title}
                  </span>
                  <span className="text-[8.5px] sm:text-[10px] text-slate-500 leading-tight mt-0.5">
                    {sub}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* --------------------------------------------------------------- */}
          {/* COLUMN 3: DESKTOP SIDEBAR (IN-STOCK, DELIVERY, HIGHLIGHTS)      */}
          {/* --------------------------------------------------------------- */}
          <div className="hidden lg:flex lg:col-span-3 flex-col gap-4">
            {/* Stock Card */}
            <div
              className={`rounded-2xl p-4 flex items-center gap-3 shadow-xs border ${
                isOutOfStock
                  ? "bg-rose-50/70 border-rose-200/70"
                  : "bg-emerald-50/70 border-emerald-200/70"
              }`}
            >
              <div
                className={`w-9 h-9 rounded-full text-white flex items-center justify-center shrink-0 ${
                  isOutOfStock ? "bg-rose-600" : "bg-emerald-600"
                }`}
              >
                {isOutOfStock ? <X className="w-5 h-5 stroke-[2.5]" /> : <Check className="w-5 h-5 stroke-[2.5]" />}
              </div>
              <div>
                <span
                  className={`block text-sm font-semibold leading-tight ${
                    isOutOfStock ? "text-rose-800" : "text-emerald-800"
                  }`}
                >
                  {isOutOfStock ? "Out of Stock" : "In Stock"}
                </span>
                <span className={`text-xs ${isOutOfStock ? "text-rose-700" : "text-emerald-700"}`}>
                  {isOutOfStock ? "Restocking soon" : `Only ${activeProduct.stock_count} units left!`}
                </span>
              </div>
            </div>

            {deliveryAndHighlightsCards}
          </div>
        </div>

        {/* ================================================================= */}
        {/* SECTION QUICK-JUMP NAVIGATION (OVERVIEW, SPECS, FAQ, REVIEWS)     */}
        {/* ================================================================= */}
        <div className="hidden md:block sticky top-[72px] sm:top-[76px] z-20 bg-[#F4F7FA]/95 backdrop-blur-md py-2.5 -mx-4 px-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8 border-b border-slate-200/80 mt-6 lg:mt-8 transition-all">
          <div className="flex items-center gap-2 sm:gap-3 overflow-x-auto scrollbar-hide">
            <button
              type="button"
              onClick={() => scrollToSection("overview")}
              className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all shrink-0 cursor-pointer ${
                activeSection === "overview"
                  ? "bg-[#061B2B] text-white shadow-sm"
                  : "bg-white hover:bg-slate-100 text-slate-700 border border-slate-200/80"
              }`}
            >
              Overview
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("specifications")}
              className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all shrink-0 cursor-pointer ${
                activeSection === "specifications"
                  ? "bg-[#061B2B] text-white shadow-sm"
                  : "bg-white hover:bg-slate-100 text-slate-700 border border-slate-200/80"
              }`}
            >
              Specifications
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("faq")}
              className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all shrink-0 cursor-pointer ${
                activeSection === "faq"
                  ? "bg-[#061B2B] text-white shadow-sm"
                  : "bg-white hover:bg-slate-100 text-slate-700 border border-slate-200/80"
              }`}
            >
              Questions &amp; Answers
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("related-products")}
              className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all shrink-0 cursor-pointer ${
                activeSection === "related-products"
                  ? "bg-[#061B2B] text-white shadow-sm"
                  : "bg-white hover:bg-slate-100 text-slate-700 border border-slate-200/80"
              }`}
            >
              You May Also Like
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("reviews")}
              className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all shrink-0 cursor-pointer ${
                activeSection === "reviews"
                  ? "bg-[#061B2B] text-white shadow-sm"
                  : "bg-white hover:bg-slate-100 text-slate-700 border border-slate-200/80"
              }`}
            >
              Reviews ({syncedReviewCount.toLocaleString()})
            </button>
          </div>
        </div>

        {/* ================================================================= */}
        {/* 1. PRODUCT OVERVIEW                                               */}
        {/* ================================================================= */}
        {/* ================================================================= */}
        {/* 1. PRODUCT OVERVIEW                                               */}
        {/* ================================================================= */}
        <section id="overview" className="mt-4 sm:mt-6 scroll-mt-24 sm:scroll-mt-32 space-y-5 sm:space-y-6">
          {/* Feature Spotlight (Dynamic based on product category) */}
          <div className="flex flex-col md:flex-row items-center justify-between gap-5 sm:gap-6 py-0 sm:py-1">
            <div className="flex-1 max-w-xl">
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight leading-tight">
                {spotlightBanner.title} <span className="text-[#27AAE1]">{spotlightBanner.highlight}</span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 font-normal leading-relaxed mt-2">
                {spotlightBanner.desc}
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 mt-4 sm:mt-5">
                {spotlightBanner.pills.map((pill, i) => {
                  const Icon = pill.icon;
                  return (
                    <div key={i} className="bg-slate-50 border border-slate-200/70 rounded-2xl p-3 text-center flex flex-col items-center">
                      <Icon className="w-5 h-5 text-[#061B2B] mb-1.5" />
                      <span className="text-[11px] font-semibold text-slate-900 leading-tight">
                        {pill.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right Visual: Clean Whole Overview Image Card */}
            <div className="w-full md:w-auto shrink-0 flex items-center justify-center">
              <div className="relative w-full md:w-[380px] lg:w-[440px] h-[220px] sm:h-[260px] rounded-2xl bg-white border border-slate-200/80 overflow-hidden flex items-center justify-center shadow-sm">
                <img
                  src={spotlightBanner.image || currentDisplayImage}
                  alt={activeProduct.name}
                  className={
                    spotlightBanner.imageFit === "cover"
                      ? "w-full h-full object-cover"
                      : "w-full h-full object-contain p-3"
                  }
                />
              </div>
            </div>
          </div>

          {/* Product Feature Highlights List */}
          {activeProduct.features && activeProduct.features.length > 0 && (
            <div className="pt-0">
              <h3 className="text-lg font-semibold text-slate-900 mb-3">Key Features &amp; Benefits</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {activeProduct.features.map((feat, idx) => (
                  <div key={idx} className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                    <span className="font-medium leading-relaxed">{feat}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* ================================================================= */}
        {/* 2. PRODUCT SPECIFICATIONS (UNDER OVERVIEW)                        */}
        {/* ================================================================= */}
        <section id="specifications" className="mt-6 sm:mt-8 scroll-mt-24 sm:scroll-mt-32">
          <h3 className="text-lg sm:text-xl font-semibold text-slate-900 mb-3 sm:mb-4 flex items-center gap-2">
            <span>Technical Specifications</span>
          </h3>
          {Object.keys(mergedSpecifications).length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
              {Object.entries(mergedSpecifications).map(([key, value]) => (
                <div key={key} className="flex justify-between items-center p-3.5 bg-slate-50 rounded-xl border border-slate-200/60 text-xs sm:text-sm">
                  <span className="font-semibold text-slate-600">{key}</span>
                  <span className="font-semibold text-slate-900 text-right max-w-xs">{String(value)}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/60 text-xs sm:text-sm text-slate-500">
              Official manufacturer specifications included in retail packaging.
            </div>
          )}
        </section>

        {/* ================================================================= */}
        {/* 3. FAQ (QUESTIONS & ANSWERS)                                      */}
        {/* ================================================================= */}
        <section id="faq" className="mt-6 sm:mt-8 scroll-mt-24 sm:scroll-mt-32 space-y-3">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-lg sm:text-xl font-semibold text-slate-900">
              Frequently Asked Questions
            </h3>
          </div>
          <div className="space-y-3">
            {productFaqs.map((item, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div
                  key={item.q}
                  className="bg-slate-50 rounded-xl border border-slate-200/80 text-xs sm:text-sm overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="w-full p-4 font-semibold text-slate-900 flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-200 ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-4 -mt-1">
                      <p className="text-slate-600 leading-relaxed font-normal">{item.a}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* ================================================================= */}
        {/* 4. YOU MAY ALSO LIKE (DYNAMIC RELATED PRODUCTS GRID)              */}
        {/* ================================================================= */}
        <section id="related-products" className="mt-7 sm:mt-10 scroll-mt-24 sm:scroll-mt-32">
          <div className="flex items-center justify-between mb-4 sm:mb-5">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              You May Also Like
            </h2>
            <Link
              href={`/products?category=${encodeURIComponent(activeProduct.category || "All")}`}
              className="text-xs sm:text-sm font-semibold text-[#061B2B] hover:underline flex items-center gap-1"
            >
              <span>View All</span>
              <span>→</span>
            </Link>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
            {relatedProducts.map((prod) => {
              const relDiscount = prod.mrp && prod.price ? Math.round(((prod.mrp - prod.price) / prod.mrp) * 100) : 25;
              return (
                <div
                  key={prod.id}
                  className="bg-white rounded-2xl border border-slate-200/80 p-3 sm:p-4 flex flex-col justify-between hover:shadow-lg transition-all group"
                >
                  {/* Top Badges */}
                  <div className="flex items-center justify-between mb-2">
                    <span className="bg-red-500 text-white text-[10px] font-semibold px-2 py-0.5 rounded">
                      -{relDiscount}%
                    </span>
                    <button
                      onClick={() => toggleWishlist(prod)}
                      className="text-slate-400 hover:text-rose-500 transition-colors"
                      aria-label="Wishlist item"
                    >
                      <Heart className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Product Photo - Filled Square */}
                  <Link href={`/products/${prod.slug || prod.id}`} className="relative w-full aspect-square rounded-xl overflow-hidden bg-slate-50 flex items-center justify-center">
                    <img
                      src={prod.poster_image || prod.images?.[0] || "/vittal/products/airpods-pro.jpg"}
                      alt={prod.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      loading="lazy"
                    />
                  </Link>

                  {/* Information */}
                  <div className="mt-2.5">
                    <Link href={`/products/${prod.slug || prod.id}`} className="block">
                      <h3 className="text-xs sm:text-sm font-semibold text-slate-900 hover:text-[#061B2B] line-clamp-1">
                        {prod.name}
                      </h3>
                    </Link>

                    <div className="flex items-center gap-1 text-[11px] text-slate-500 mt-1">
                      <Star className="w-3 h-3 text-amber-400 fill-amber-400" />
                      <span className="font-semibold text-slate-800">
                        {(prod.review_count ?? 0) > 0 ? Number(prod.rating || 0).toFixed(1) : "0.0"}
                      </span>
                      <span>({(prod.review_count ?? 0).toLocaleString()})</span>
                    </div>

                    <div className="flex items-baseline gap-1.5 mt-2">
                      <span className="text-sm sm:text-base font-semibold text-slate-900">
                        ₹{(prod.offer_price || prod.price).toLocaleString("en-IN")}
                      </span>
                      {prod.mrp && (
                        <span className="text-[11px] text-slate-400 line-through">
                          ₹{prod.mrp.toLocaleString("en-IN")}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Yellow Add to Cart Button */}
                  <button
                    onClick={() => {
                      addToCart(
                        {
                          id: prod.id,
                          name: prod.name,
                          price: prod.offer_price || prod.price,
                          mrp: prod.mrp,
                          poster_image: prod.poster_image,
                        },
                        1
                      );
                      setShowToast(`Added ${prod.name} to Cart!`);
                      openCart();
                    }}
                    className="mt-3 w-full bg-[#27AAE1] hover:bg-[#1D96CA] text-white font-semibold py-2 rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                  >
                    <ShoppingCart className="w-3.5 h-3.5" />
                    <span>Add to Cart</span>
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* ================================================================= */}
        {/* BOTTOM PROMOTIONAL BANNER (Synced Homepage Collection Banner)     */}
        {/* ================================================================= */}
        <section className="mt-7 sm:mt-10 mb-4 sm:mb-6">
          <CollectionBannerCard />
        </section>

        {/* ================================================================= */}
        {/* 6. REVIEWS AND RATINGS                                            */}
        {/* ================================================================= */}
        <div className="mt-5 sm:mt-8 mb-4 sm:mb-6 scroll-mt-24 sm:scroll-mt-32">
          <ProductReviewsSection
            productId={activeProduct.slug || activeProduct.id}
            productName={activeProduct.name}
            fallbackRating={activeProduct.rating ?? 0}
            fallbackReviewCount={activeProduct.review_count ?? 0}
            onStatsChange={(s) =>
              setLiveReviewStats({ averageRating: s.averageRating, totalReviews: s.totalReviews })
            }
          />
        </div>
      </main>

      {/* =================================================================== */}
      {/* MOBILE FIXED PURCHASE BAR (REPLACES MOBILE BOTTOM NAV ON PRODUCT)   */}
      {/* =================================================================== */}
      <div
        style={{ paddingBottom: "max(10px, env(safe-area-inset-bottom, 10px))" }}
        className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/90 px-4 pt-2.5 sm:hidden shadow-[0_-6px_24px_rgba(6,27,43,0.08)] flex items-center justify-between gap-3"
      >
        <div className="min-w-0">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#27AAE1] leading-tight">
            QTY {quantity} • 100% GENUINE
          </span>
          <div className="flex items-baseline gap-1.5 mt-0.5">
            <span className="text-lg font-semibold text-[#061B2B] leading-none">
              ₹{((activeProduct.offer_price || activeProduct.price) * quantity).toLocaleString("en-IN")}
            </span>
            {activeProduct.mrp && activeProduct.mrp > (activeProduct.offer_price || activeProduct.price) && (
              <span className="text-xs font-medium text-slate-400 line-through leading-none">
                ₹{(activeProduct.mrp * quantity).toLocaleString("en-IN")}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={handleAddToCart}
            disabled={isOutOfStock}
            className="bg-[#061B2B] hover:bg-[#0B2942] active:scale-[0.98] disabled:opacity-50 text-white px-4 py-2.5 rounded-xl font-semibold text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5 text-white" />
            <span>{isOutOfStock ? "Out" : "Add"}</span>
          </button>
          <button
            onClick={handleBuyNow}
            disabled={isOutOfStock}
            className="btn-shimmer bg-[#27AAE1] hover:bg-[#1D96CA] active:scale-[0.98] disabled:opacity-50 text-white px-5 py-2.5 rounded-xl font-semibold text-xs flex items-center justify-center shadow-md transition-all cursor-pointer"
          >
            <span>{isOutOfStock ? "Sold Out" : "Buy Now"}</span>
          </button>
        </div>
      </div>

      {/* =================================================================== */}
      {/* IMAGE LIGHTBOX MODAL                                                */}
      {/* =================================================================== */}
      {isLightboxOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4 backdrop-blur-sm"
          onClick={() => setIsLightboxOpen(false)}
        >
          <button
            onClick={() => setIsLightboxOpen(false)}
            className="absolute top-5 right-5 text-white/80 hover:text-white p-2 rounded-full bg-white/10"
            aria-label="Close lightbox"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={currentDisplayImage}
            alt={activeProduct.name}
            className="max-h-[85vh] max-w-[90vw] object-contain rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {/* Global Footer */}
      <Footer />
    </div>
  );
}
