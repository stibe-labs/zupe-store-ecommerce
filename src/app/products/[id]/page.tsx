"use client";

import React, { useState, useEffect, useMemo } from "react";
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
  ChevronDown,
  MapPin,
  Tag,
  ShoppingBag,
  Dumbbell,
  Layers,
  Award,
  Sparkles,
  Droplets,
  Ruler,
  CheckCircle2,
  X,
  ArrowLeft,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { VittalVerifiedBadge } from "@/components/VittalBrandLoader";
import { CardAddToCartControl } from "@/components/CardAddToCartControl";
import { ProductReviewsSection } from "@/components/ProductReviewsSection";
import { Animated3DTruck } from "@/components/Animated3DTruck";
import { Product, BuyMoreSaveMoreConfig, BuyMoreSaveMoreTier, DEFAULT_BUNDLE_TIERS } from "@/types/product";
import { resolveProductVariants } from "@/lib/productVariants";
import { useCart } from "@/context/CartContext";
import { useWishlist } from "@/context/WishlistContext";
import { useAuth } from "@/context/AuthContext";
import { DEFAULT_PRODUCTS } from "@/data/zupeProducts";
import { addRecentlyViewed } from "@/lib/recentlyViewed";
import { trackMetaPixelEvent } from "@/components/MetaPixelTracker";
import { launchFastrrCheckout } from "@/lib/fastrrClient";

// ---------------------------------------------------------------------------
// Helper: Resolve product synchronously for instant SSR & 0ms client hydration
// ---------------------------------------------------------------------------
function resolveProduct(idOrSlug: string): Product {
  const rawId = decodeURIComponent(idOrSlug || "").trim().toLowerCase();
  const cleanId = rawId.replace(/[-_ ]+/g, "");

  // 1. Exact ID or exact Slug match
  const exact = DEFAULT_PRODUCTS.find(
    (p) => p.id.toLowerCase() === rawId || (p.slug && p.slug.toLowerCase() === rawId)
  );
  if (exact) return exact;

  // 2. Normalized alphanumeric match
  const norm = DEFAULT_PRODUCTS.find(
    (p) =>
      p.id.toLowerCase().replace(/[-_ ]+/g, "") === cleanId ||
      (p.slug && p.slug.toLowerCase().replace(/[-_ ]+/g, "") === cleanId)
  );
  if (norm) return norm;

  // 3. Keyword / partial matching
  if (rawId.includes("whey") || rawId.includes("protein")) {
    return DEFAULT_PRODUCTS.find((p) => p.id === "whey-protein-isolate") || DEFAULT_PRODUCTS[0];
  }
  if (rawId.includes("dates") || rawId.includes("ajwa")) {
    return DEFAULT_PRODUCTS.find((p) => p.id === "premium-royal-dates") || DEFAULT_PRODUCTS[0];
  }
  if (rawId.includes("tshirt") || rawId.includes("shirt")) {
    return DEFAULT_PRODUCTS.find((p) => p.id === "oversized-athletic-tshirt") || DEFAULT_PRODUCTS[0];
  }
  if (rawId.includes("creatine")) {
    return DEFAULT_PRODUCTS.find((p) => p.id === "creatine-monohydrate") || DEFAULT_PRODUCTS[0];
  }
  if (rawId.includes("chocolate") || rawId.includes("candy") || rawId.includes("box")) {
    return (
      DEFAULT_PRODUCTS.find((p) => p.id === "premium-black-candy-box") ||
      DEFAULT_PRODUCTS.find((p) => p.id === "artisan-dark-chocolates") ||
      DEFAULT_PRODUCTS[0]
    );
  }
  if (rawId.includes("set") || rawId.includes("gym")) {
    return DEFAULT_PRODUCTS.find((p) => p.id === "athletic-gym-set") || DEFAULT_PRODUCTS[0];
  }

  return DEFAULT_PRODUCTS[0];
}

// ---------------------------------------------------------------------------
// Helper: Category-specific 4 Feature Highlights (fallback when product.features is empty)
// ---------------------------------------------------------------------------
function getCategoryHighlights(category: string, name: string) {
  const cat = (category || "").toLowerCase();
  const n = (name || "").toLowerCase();

  if (cat.includes("supplement") || n.includes("protein") || n.includes("creatine") || n.includes("gainer")) {
    return [
      { icon: Dumbbell, label: "Build Lean Muscle" },
      { icon: Zap, label: "Boost Energy" },
      { icon: Flame, label: "Faster Recovery" },
      { icon: ShieldCheck, label: "Supports Immunity" },
    ];
  }
  if (cat.includes("outfit") || cat.includes("apparel") || n.includes("t-shirt") || n.includes("shirt") || n.includes("set")) {
    return [
      { icon: Sparkles, label: "Breathable Fit" },
      { icon: Droplets, label: "Sweat-Wicking" },
      { icon: Layers, label: "4-Way Stretch" },
      { icon: ShieldCheck, label: "Anti-Chafe Comfort" },
    ];
  }
  if (cat.includes("date") || cat.includes("nut") || n.includes("date") || n.includes("almond")) {
    return [
      { icon: Heart, label: "100% Pure & Raw" },
      { icon: Zap, label: "Natural Energy" },
      { icon: ShieldCheck, label: "Zero Additives" },
      { icon: Sparkles, label: "Antioxidant Rich" },
    ];
  }
  if (cat.includes("choc") || cat.includes("candy") || n.includes("choc")) {
    return [
      { icon: Award, label: "70% Dark Cocoa" },
      { icon: Zap, label: "Protein-Infused" },
      { icon: Heart, label: "Zero Trans Fats" },
      { icon: Sparkles, label: "Antioxidant Rich" },
    ];
  }

  return [
    { icon: Dumbbell, label: "Peak Performance" },
    { icon: Zap, label: "Daily Vitality" },
    { icon: ShieldCheck, label: "100% Authentic" },
    { icon: Award, label: "Premium Quality" },
  ];
}

export default function ProductDetailPage() {
  const params = useParams();
  const router = useRouter();
  const idOrSlug = (params?.id as string) || "";

  const { addItem, openCart } = useCart();
  const { isInWishlist, toggleWishlist } = useWishlist();
  const { user } = useAuth();

  const [product, setProduct] = useState<Product>(() => resolveProduct(idOrSlug));
  const [liveReviewStats, setLiveReviewStats] = useState<{ rating: number; reviewCount: number } | null>(null);
  const [selectedImageIndex, setSelectedImageIndex] = useState<number>(0);
  const [selectedVariantIndex, setSelectedVariantIndex] = useState<number>(0);
  const [selectedColorIndex, setSelectedColorIndex] = useState<number>(0);
  const [quantity, setQuantity] = useState<number>(1);
  const [isLightboxOpen, setIsLightboxOpen] = useState<boolean>(false);
  const [isSizeGuideOpen, setIsSizeGuideOpen] = useState<boolean>(false);
  const [sizeUnit, setSizeUnit] = useState<"in" | "cm">("in");
  const [showToast, setShowToast] = useState<string | null>(null);
  const [showStickyBar, setShowStickyBar] = useState<boolean>(false);

  // Accordion state (only 1 section expanded at a time)
  const [openAccordions, setOpenAccordions] = useState<{ [key: string]: boolean }>({
    details: true,
    nutrition: false,
    box: false,
  });

  const toggleAccordion = (key: string) => {
    setOpenAccordions((prev) => ({
      details: false,
      nutrition: false,
      box: false,
      [key]: !prev[key],
    }));
  };

  // Delivery estimation & Location auto-detection
  const [pincode, setPincode] = useState<string>("680001");
  const [deliveryLocation, setDeliveryLocation] = useState<string>("Thrissur, Kerala - 680001");
  const [editingPincode, setEditingPincode] = useState<boolean>(false);
  const [tempPincode, setTempPincode] = useState<string>("680001");
  const [detectedPlaceLive, setDetectedPlaceLive] = useState<string | null>(null);
  const [pincodeDetectingLive, setPincodeDetectingLive] = useState<boolean>(false);
  const [pincodeErrorLive, setPincodeErrorLive] = useState<string | null>(null);
  const [isDetectingLocation, setIsDetectingLocation] = useState<boolean>(false);

  // 1. Initial Auto-Detection of user's place & pincode
  useEffect(() => {
    try {
      const savedLoc = localStorage.getItem("vittal_delivery_location");
      const savedPin = localStorage.getItem("vittal_delivery_pincode");
      if (savedLoc && savedPin) {
        setDeliveryLocation(savedLoc);
        setPincode(savedPin);
        setTempPincode(savedPin);
        return;
      }
    } catch (e) {}

    setIsDetectingLocation(true);

    const applyDetectedLocation = (place: string, pin: string) => {
      const formatted = `${place} - ${pin}`;
      setDeliveryLocation(formatted);
      setPincode(pin);
      setTempPincode(pin);
      try {
        localStorage.setItem("vittal_delivery_location", formatted);
        localStorage.setItem("vittal_delivery_pincode", pin);
      } catch (e) {}
    };

    const fallbackAutoDetect = async () => {
      try {
        const res = await fetch("/api/location/auto-detect");
        const data = await res.json();
        if (data.success && data.pincode) {
          applyDetectedLocation(data.place || `${data.city}, ${data.state}`, data.pincode);
        }
      } catch (e) {}
      setIsDetectingLocation(false);
    };

    if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          try {
            const lat = pos.coords.latitude;
            const lng = pos.coords.longitude;
            const res = await fetch(
              `/api/location/reverse-geocode?lat=${lat}&lng=${lng}&accuracy=${pos.coords.accuracy || 0}`
            );
            const data = await res.json();
            if (data.success && data.pincode) {
              const place = data.district || data.city || data.area || "India";
              const state = data.state ? `, ${data.state}` : "";
              applyDetectedLocation(`${place}${state}`, data.pincode);
              setIsDetectingLocation(false);
              return;
            }
          } catch (e) {}
          fallbackAutoDetect();
        },
        () => {
          fallbackAutoDetect();
        },
        { timeout: 3500, maximumAge: 600000, enableHighAccuracy: false }
      );
    } else {
      fallbackAutoDetect();
    }
  }, []);

  // Fetch live product from API
  useEffect(() => {
    let isMounted = true;
    const targetProduct = resolveProduct(idOrSlug);
    if (isMounted) {
      setProduct(targetProduct);
      setSelectedImageIndex(0);
      setSelectedColorIndex(0);
      const variants = resolveProductVariants(targetProduct);
      setSelectedVariantIndex(variants.defaultIndex);
    }

    const rawId = decodeURIComponent(idOrSlug || "").trim();
    fetch(`/api/products?id=${encodeURIComponent(rawId)}&_t=${Date.now()}`)
      .then((r) => r.json())
      .then((data) => {
        if (isMounted && data.success && data.product) {
          setProduct(data.product);
          const liveVariants = resolveProductVariants(data.product);
          setSelectedVariantIndex((prev) =>
            prev < liveVariants.options.length ? prev : liveVariants.defaultIndex
          );
        }
      })
      .catch(() => {});

    return () => {
      isMounted = false;
    };
  }, [idOrSlug]);

  // Track Meta Pixel ViewContent & add to recently viewed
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

  // Handle sticky bar scroll
  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 450) {
        setShowStickyBar(true);
      } else {
        setShowStickyBar(false);
      }
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Toast auto-clear
  useEffect(() => {
    if (showToast) {
      const timer = setTimeout(() => setShowToast(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [showToast]);

  const activeProduct = product || DEFAULT_PRODUCTS[0];

  const activeColors = useMemo(() => {
    if (activeProduct?.has_colors && Array.isArray(activeProduct.colors) && activeProduct.colors.length > 0) {
      return activeProduct.colors;
    }
    return [];
  }, [activeProduct]);

  const selectedColor = activeColors[selectedColorIndex] || activeColors[0];

  const variantsConfig = useMemo(() => resolveProductVariants(activeProduct), [activeProduct]);
  const selectedVariant = variantsConfig.enabled
    ? variantsConfig.options[selectedVariantIndex] || variantsConfig.options[0]
    : undefined;

  // -------------------------------------------------------------------------
  // Product Gallery with vertical rail thumbnails (synced with Poster, Gallery & Color/Variant)
  // -------------------------------------------------------------------------
  const galleryImages = useMemo(() => {
    if (!activeProduct) return [];
    const poster = activeProduct.poster_image || "/vittal/product-whey-protein-jar.png";

    if (selectedColor && Array.isArray(selectedColor.images) && selectedColor.images.length > 0) {
      const colorImgs = selectedColor.images.filter(Boolean);
      if (selectedColor.image && !colorImgs.includes(selectedColor.image)) {
        return [selectedColor.image, ...colorImgs];
      }
      return colorImgs;
    }

    const rawImgs = Array.isArray(activeProduct.images)
      ? activeProduct.images.filter(Boolean)
      : [];
    const ordered = poster
      ? [poster, ...rawImgs.filter((img) => img !== poster)]
      : rawImgs.length > 0
      ? rawImgs
      : ["/vittal/product-whey-protein-jar.png"];

    if (selectedVariant?.image && !ordered.includes(selectedVariant.image)) {
      return [selectedVariant.image, ...ordered];
    }
    return ordered;
  }, [activeProduct, selectedColor, selectedVariant]);

  const currentDisplayImage = galleryImages[selectedImageIndex] || galleryImages[0];

  // 4 Key Highlight Points: use admin-configured features first, fallback to category defaults
  const categoryHighlights = useMemo(() => {
    const customFeatures = Array.isArray(activeProduct.features)
      ? activeProduct.features.map((f) => String(f || "").trim()).filter(Boolean)
      : [];
    if (customFeatures.length > 0) {
      return customFeatures.slice(0, 4).map((label) => ({ icon: Check, label }));
    }
    return getCategoryHighlights(activeProduct.category || "", activeProduct.name || "");
  }, [activeProduct]);

  const isWish = isInWishlist(activeProduct.id);

  // Base Unit Price & MRP (variant overrides if configured, else product price/MRP)
  const baseUnitPrice =
    selectedVariant?.price && Number(selectedVariant.price) > 0
      ? Number(selectedVariant.price)
      : Number(activeProduct.offer_price || activeProduct.price);

  const activeMrp =
    selectedVariant?.mrp && Number(selectedVariant.mrp) > 0
      ? Number(selectedVariant.mrp)
      : Number(activeProduct.mrp || baseUnitPrice);

  const discountPercent =
    activeMrp && baseUnitPrice && activeMrp > baseUnitPrice
      ? Math.round(((activeMrp - baseUnitPrice) / activeMrp) * 100)
      : 0;

  const effectiveStock =
    selectedVariant?.stock_count !== undefined && selectedVariant.stock_count !== null
      ? Number(selectedVariant.stock_count)
      : Number(activeProduct.stock_count ?? 50);

  const isOutOfStock = activeProduct.in_stock === 0 || effectiveStock <= 0;

  // Related products (from other items in the catalogue)
  const relatedProducts = useMemo(() => {
    return DEFAULT_PRODUCTS.filter((p) => p.id !== activeProduct.id).slice(0, 5);
  }, [activeProduct]);

  // Buy More Save More Configuration & Active Tiers
  const bundleConfig: BuyMoreSaveMoreConfig = useMemo(() => {
    if (activeProduct?.bundle_tiers && Array.isArray(activeProduct.bundle_tiers.tiers)) {
      return activeProduct.bundle_tiers;
    }
    return DEFAULT_BUNDLE_TIERS;
  }, [activeProduct]);

  const activeTiers = useMemo(() => {
    if (bundleConfig.enabled === false) return [];
    return (bundleConfig.tiers || []).filter((t) => t.enabled !== false && t.qty > 0);
  }, [bundleConfig]);

  const maxDiscountPercent = useMemo(() => {
    return activeTiers.reduce((max, t) => Math.max(max, Number(t.discountPercent || 0)), 0);
  }, [activeTiers]);

  // Compute active tier details based on selected quantity
  const currentTier = useMemo(() => {
    if (!activeTiers || activeTiers.length === 0) return null;
    return (
      activeTiers.find((t) => t.qty === quantity) ||
      [...activeTiers].reverse().find((t) => quantity >= t.qty && t.qty > 1) ||
      null
    );
  }, [activeTiers, quantity]);

  // Calculate tier pricing
  const tierPricing = useMemo(() => {
    const regTotal = baseUnitPrice * quantity;
    if (!currentTier || currentTier.qty <= 1) {
      return {
        tierTotal: regTotal,
        tierSavings: 0,
        unitPrice: baseUnitPrice,
        offerLabel: undefined,
      };
    }

    let tierTotal = regTotal;
    let tierSavings = 0;
    if (currentTier.customPrice && currentTier.customPrice > 0) {
      tierTotal = currentTier.customPrice;
      tierSavings = Math.max(0, regTotal - tierTotal);
    } else if (currentTier.discountPercent > 0) {
      tierSavings = Math.round(regTotal * (currentTier.discountPercent / 100));
      tierTotal = Math.max(0, regTotal - tierSavings);
    }

    const unitPrice = Math.round(tierTotal / quantity);
    const offerLabel =
      currentTier.badge || currentTier.tagText || `Buy ${currentTier.qty} Offer`;

    return {
      tierTotal,
      tierSavings,
      unitPrice,
      offerLabel,
    };
  }, [baseUnitPrice, quantity, currentTier]);

  const handleAddToCart = () => {
    if (!activeProduct || isOutOfStock) return;
    const selectedVariantLabel = selectedVariant?.label || "";
    const colorSuffix = selectedColor?.name && selectedColor.name.toLowerCase() !== "standard" ? ` - ${selectedColor.name}` : "";
    const variantSuffix = selectedVariantLabel ? ` (${selectedVariantLabel})` : "";

    const { unitPrice, tierSavings, tierTotal, offerLabel } = tierPricing;

    const added = addItem(
      {
        id: activeProduct.id,
        slug: activeProduct.slug || activeProduct.id,
        name: `${activeProduct.name}${variantSuffix}${colorSuffix}`,
        price: unitPrice,
        original_price: baseUnitPrice,
        mrp: activeMrp,
        offer_price: unitPrice,
        stock_count: effectiveStock || 50,
        poster_image: currentDisplayImage,
        in_stock: activeProduct.in_stock ?? 1,
        category: activeProduct.category || "Fitness",
        tagline: activeProduct.tagline || "",
        description: activeProduct.description || "",
        volume: selectedVariantLabel || activeProduct.volume || "",
        color: selectedColor?.name || activeProduct.color || "",
        bundle_tier: currentTier?.qty,
        bundle_savings: tierSavings,
        bundle_total: tierTotal,
        offer_label: offerLabel,
        bundle_tiers: bundleConfig,
      },
      quantity
    );
    if (!added) return;

    setShowToast(
      quantity > 1 && tierSavings > 0
        ? `Added ${quantity} units (Saved ₹${tierSavings.toLocaleString("en-IN")}) to Cart!`
        : "Added to Cart!"
    );

    try {
      trackMetaPixelEvent("AddToCart", {
        contentName: activeProduct.name,
        contentIds: [activeProduct.id],
        contentType: "product",
        value: tierTotal,
        currency: "INR",
        numItems: quantity,
      });
    } catch {}
  };

  const handleBuyNow = async () => {
    if (!activeProduct || isOutOfStock) return;
    const selectedVariantLabel = selectedVariant?.label || "";
    const colorSuffix = selectedColor?.name && selectedColor.name.toLowerCase() !== "standard" ? ` - ${selectedColor.name}` : "";
    const variantSuffix = selectedVariantLabel ? ` (${selectedVariantLabel})` : "";
    const id = activeProduct.id;
    const name = `${activeProduct.name}${variantSuffix}${colorSuffix}`;
    const image = currentDisplayImage;

    const { unitPrice, tierSavings, tierTotal, offerLabel } = tierPricing;

    const added = addItem(
      {
        id,
        slug: activeProduct.slug || id,
        name,
        price: unitPrice,
        original_price: baseUnitPrice,
        mrp: activeMrp,
        offer_price: unitPrice,
        stock_count: effectiveStock || 50,
        poster_image: image,
        in_stock: activeProduct.in_stock ?? 1,
        category: activeProduct.category || "Fitness",
        tagline: activeProduct.tagline || "",
        description: activeProduct.description || "",
        volume: selectedVariantLabel || activeProduct.volume || "",
        color: selectedColor?.name || activeProduct.color || "",
        bundle_tier: currentTier?.qty,
        bundle_savings: tierSavings,
        bundle_total: tierTotal,
        offer_label: offerLabel,
        bundle_tiers: bundleConfig,
      },
      quantity,
      {
        skipAutoOpen: true,
        redirectTo: `/checkout?productId=${id}&qty=${quantity}`,
        authNotice: "Sign in required: Please log in to complete your purchase ⚡",
      }
    );
    if (!added) return;

    try {
      const launched = await launchFastrrCheckout([{ id, name, price: unitPrice, quantity, image }]);
      if (!launched) {
        router.push(`/checkout?productId=${id}&qty=${quantity}`);
      }
    } catch {
      router.push(`/checkout?productId=${id}&qty=${quantity}`);
    }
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

  // Real-time Government India Post directory lookup as user types
  const handlePincodeInputChange = (val: string) => {
    const clean = val.replace(/\D/g, "").slice(0, 6);
    setTempPincode(clean);
    setPincodeErrorLive(null);

    if (clean.length === 6) {
      setPincodeDetectingLive(true);
      fetch(`/api/location/pincode?pincode=${clean}`)
        .then((r) => r.json())
        .then((data) => {
          setPincodeDetectingLive(false);
          if (data.success && (data.city || data.state || data.place)) {
            setDetectedPlaceLive(data.place || `${data.city}, ${data.state}`);
            setPincodeErrorLive(null);
          } else {
            setDetectedPlaceLive(null);
            setPincodeErrorLive(data.error || "Pincode not found in India Post directory");
          }
        })
        .catch(() => {
          setPincodeDetectingLive(false);
          setPincodeErrorLive("Unable to verify pincode. Please try again.");
        });
    } else {
      setDetectedPlaceLive(null);
      if (clean.length > 0 && clean.length < 6) {
        setPincodeErrorLive(null);
      }
    }
  };

  const handlePincodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = tempPincode.replace(/\D/g, "").slice(0, 6);
    if (clean.length === 6) {
      const place = detectedPlaceLive || "India";
      const fullDisplay = `${place} - ${clean}`;
      setPincode(clean);
      setDeliveryLocation(fullDisplay);
      setEditingPincode(false);
      try {
        localStorage.setItem("vittal_delivery_location", fullDisplay);
        localStorage.setItem("vittal_delivery_pincode", clean);
      } catch (e) {}
      setShowToast(`Delivery location set to ${place} (${clean})`);
    } else {
      setPincodeErrorLive("Please enter a valid 6-digit Indian pincode");
    }
  };

  return (
    <div className="min-h-screen bg-white text-neutral-900 font-mograph selection:bg-[#E8F3EC] selection:text-[#1D1D1F] pb-24 md:pb-12">
      {/* 1. Global Navigation Bar */}
      <Navbar />

      {/* 2. Flagship Breadcrumb & Quick Actions Sub-Header */}
      <div className="w-full bg-[#FAFBF9] border-b border-neutral-200/80">
        <div className="max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 py-2.5 sm:py-3 flex items-center justify-between gap-3">
          {/* Mobile Back + Desktop Structured Breadcrumb */}
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => router.back()}
              className="sm:hidden flex items-center gap-1 text-xs font-semibold text-neutral-600 hover:text-[#0B5D44] transition-colors cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-4 h-4 stroke-[2.5]" />
              <span>Back</span>
            </button>

            <nav
              aria-label="Breadcrumb"
              className="hidden sm:flex items-center gap-1.5 text-xs text-neutral-500 font-medium min-w-0"
            >
              <Link href="/" className="hover:text-[#0B5D44] transition-colors shrink-0">
                Home
              </Link>
              <ChevronRight className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
              <Link href="/products" className="hover:text-[#0B5D44] transition-colors shrink-0">
                Shop
              </Link>
              {activeProduct.category && (
                <>
                  <ChevronRight className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                  <Link
                    href={`/products?category=${encodeURIComponent(activeProduct.category)}`}
                    className="hover:text-[#0B5D44] transition-colors shrink-0"
                  >
                    {activeProduct.category}
                  </Link>
                </>
              )}
              <ChevronRight className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
              <span className="text-[#1D1D1F] font-semibold truncate">
                {activeProduct.name}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleShare}
              className="h-8 px-3 rounded-full bg-white hover:bg-[#FAFAFA] border border-neutral-200/90 hover:border-[#0B5D44]/40 text-neutral-700 hover:text-[#0B5D44] flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer shadow-2xs"
              title="Share Product"
              aria-label="Share product"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Share</span>
            </button>
            <button
              type="button"
              onClick={() => {
                toggleWishlist({
                  id: activeProduct.id,
                  name: activeProduct.name,
                  price: activeProduct.price,
                  image: currentDisplayImage,
                });
              }}
              className={`h-8 px-3 rounded-full bg-white border flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer shadow-2xs ${
                isWish
                  ? "text-rose-600 border-rose-200 bg-rose-50"
                  : "border-neutral-200/90 text-neutral-700 hover:border-[#0B5D44]/40 hover:text-[#0B5D44]"
              }`}
              title="Wishlist Product"
              aria-label={isWish ? "Remove from wishlist" : "Save to wishlist"}
            >
              <Heart className={`w-3.5 h-3.5 ${isWish ? "fill-rose-500 text-rose-500" : "stroke-current"}`} />
              <span className="hidden sm:inline">{isWish ? "Saved" : "Save"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* 3. Main Product Showcase */}
      <main className="w-full max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12 items-start">
          
          {/* =============================================================== */}
          {/* LEFT COLUMN: PRODUCT GALLERY WITH VERTICAL THUMBNAIL RAIL       */}
          {/* =============================================================== */}
          <div className="lg:col-span-6 lg:sticky lg:top-24 lg:self-start flex flex-row gap-3 sm:gap-4 items-start">
            {/* Vertical Thumbnail Rail (Matching mockup) */}
            <div className="flex flex-col gap-2.5 shrink-0 max-h-[calc(100vh-8rem)] overflow-y-auto no-scrollbar">
              {galleryImages.map((img, idx) => (
                <button
                  key={idx}
                  onClick={() => setSelectedImageIndex(idx)}
                  className={`relative w-13 h-13 sm:w-16 sm:h-16 rounded-2xl p-1.5 transition-all flex items-center justify-center overflow-hidden shrink-0 cursor-pointer ${
                    selectedImageIndex === idx
                      ? "bg-[#FAFAFA] border-2 border-[#0B5D44] shadow-xs"
                      : "bg-[#F7F8FA] hover:bg-[#EFF1F4] border border-neutral-200/80 opacity-80 hover:opacity-100"
                  }`}
                  aria-label={`View image ${idx + 1}`}
                >
                  <img
                    src={img}
                    alt={`${activeProduct.name} thumb ${idx + 1}`}
                    className="w-full h-full object-contain"
                  />
                </button>
              ))}
            </div>

            {/* Main Stage Image (Transparent Cutout floating on soft light backdrop) */}
            <div className="relative flex-1 aspect-square max-h-[calc(100vh-8rem)] rounded-3xl bg-gradient-to-b from-[#FAFAFA] via-[#FAFAFA] to-[#FFFFFF] border border-neutral-200/80 flex items-center justify-center p-6 sm:p-10 overflow-hidden group select-none shadow-[0_2px_16px_rgba(0,0,0,0.04)]">
              {/* Expand Fullscreen Button */}
              <button
                onClick={() => setIsLightboxOpen(true)}
                className="absolute top-4 right-4 z-10 w-9 h-9 rounded-full bg-white/90 hover:bg-white border border-neutral-200 text-neutral-700 hover:text-black flex items-center justify-center transition-all cursor-pointer shadow-xs"
                title="Expand fullscreen"
                aria-label="Expand fullscreen"
              >
                <Maximize2 className="w-4 h-4" />
              </button>

              {/* Prev / Next navigation for desktop gallery */}
              {galleryImages.length > 1 && (
                <>
                  <button
                    onClick={() =>
                      setSelectedImageIndex((prev) => (prev === 0 ? galleryImages.length - 1 : prev - 1))
                    }
                    className="absolute left-3 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-white/90 hover:bg-white border border-neutral-200 text-neutral-700 hover:text-black flex items-center justify-center transition-all cursor-pointer opacity-0 group-hover:opacity-100 shadow-xs"
                    aria-label="Previous image"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() =>
                      setSelectedImageIndex((prev) => (prev === galleryImages.length - 1 ? 0 : prev + 1))
                    }
                    className="absolute right-3 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-white/90 hover:bg-white border border-neutral-200 text-neutral-700 hover:text-black flex items-center justify-center transition-all cursor-pointer opacity-0 group-hover:opacity-100 shadow-xs"
                    aria-label="Next image"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}

              {/* Central Floating Product Photo */}
              <div className="relative w-full h-full flex items-center justify-center">
                <img
                  src={currentDisplayImage}
                  alt={activeProduct.name}
                  className="max-w-full max-h-full object-contain filter drop-shadow-[0_15px_25px_rgba(0,0,0,0.12)] group-hover:scale-105 transition-transform duration-500"
                />
              </div>

              {/* Soft Radial Backlight Glow */}
              <div className="absolute inset-0 bg-radial from-[#10B981]/10 via-transparent to-transparent pointer-events-none" />
            </div>
          </div>

          {/* =============================================================== */}
          {/* RIGHT COLUMN: PRODUCT INFO & PURCHASE CONTROLS                 */}
          {/* =============================================================== */}
          <div className="lg:col-span-6 flex flex-col justify-start">
            {/* Brand Header Line: VITTAL LIFESTYLE ───── */}
            <div className="flex items-center gap-3 mb-1.5">
              <span className="text-[11px] font-bold tracking-[0.2em] uppercase text-[#0B5D44]">
                VITTAL LIFESTYLE
              </span>
              <div className="h-[1px] w-12 bg-[#0B5D44]/30" />
            </div>

            {/* Product Title */}
            <h1 className="font-mograph text-2xl sm:text-3xl lg:text-4xl font-bold text-neutral-950 tracking-tight leading-tight mb-1.5">
              {activeProduct.name}
            </h1>

            {/* Subtitle (Shown below Title when configured) */}
            {activeProduct.subtitle && activeProduct.subtitle.trim() !== "" && activeProduct.subtitle !== activeProduct.tagline && (
              <p className="font-mograph text-xs sm:text-sm text-neutral-500 font-medium mb-2.5">
                {activeProduct.subtitle}
              </p>
            )}

            {/* Ratings & Reviews Row */}
            {(() => {
              const currentRating = liveReviewStats ? liveReviewStats.rating : (activeProduct.rating || 0);
              const currentCount = liveReviewStats ? liveReviewStats.reviewCount : (activeProduct.review_count || 0);
              return (
                <div className="flex items-center gap-2 mb-3">
                  <div className="flex items-center gap-0.5 text-amber-400">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className={`w-4 h-4 fill-current ${
                          currentCount > 0 && star <= Math.round(currentRating)
                            ? "text-amber-400 fill-amber-400"
                            : "text-neutral-200 fill-neutral-200"
                        }`}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const el = document.getElementById("reviews-section");
                      el?.scrollIntoView({ behavior: "smooth" });
                    }}
                    className="text-xs sm:text-sm text-neutral-500 hover:text-[#0B5D44] font-medium transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    {currentCount > 0 ? (
                      <>
                        <span className="font-bold text-neutral-800">{currentRating.toFixed(1)}</span>
                        <span>({currentCount.toLocaleString()} {currentCount === 1 ? "Review" : "Reviews"})</span>
                      </>
                    ) : (
                      <span className="text-neutral-400 hover:text-[#0B5D44]">No reviews yet · Be the first to review</span>
                    )}
                  </button>
                </div>
              );
            })()}

            {/* Price & Discount Row */}
            <div className="flex items-baseline gap-3 mb-1">
              <span className="font-mograph text-2xl sm:text-3xl lg:text-4xl font-extrabold text-neutral-950">
                ₹{baseUnitPrice.toLocaleString("en-IN")}
              </span>
              {activeMrp > baseUnitPrice && (
                <span className="font-mograph text-base sm:text-lg text-neutral-400 line-through">
                  ₹{activeMrp.toLocaleString("en-IN")}
                </span>
              )}
              {discountPercent > 0 && (
                <span className="bg-[#E8F3EC] text-[#0A2E22] border border-[#D9D9D9]/60 text-xs font-bold px-3 py-0.5 rounded-full">
                  {discountPercent}% OFF
                </span>
              )}
            </div>

            {/* Tagline / Subtitle */}
            <p className="font-mograph text-xs sm:text-sm text-neutral-500 font-medium mb-4">
              {activeProduct.tagline || activeProduct.subtitle || "Pure Protein. Maximum Performance."}
            </p>

            {/* ============================================================= */}
            {/* 4 FEATURE HIGHLIGHTS (2 rows, 2 points each)                  */}
            {/* ============================================================= */}
            <div className="grid grid-cols-2 gap-x-4 sm:gap-x-6 gap-y-2.5 py-3.5 my-2 border-y border-neutral-200/80">
              {categoryHighlights.slice(0, 4).map((hl, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#0A2E22] shrink-0" />
                  <span className="font-mograph text-xs sm:text-sm text-neutral-800 font-semibold">
                    {hl.label}
                  </span>
                </div>
              ))}
            </div>

            {/* ============================================================= */}
            {/* COLOR SWATCHES (When enabled in Admin)                        */}
            {/* ============================================================= */}
            {activeColors.length > 0 && (
              <div className="my-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-mograph text-xs sm:text-sm font-bold text-neutral-900">
                    Select Color:{" "}
                    <span className="font-semibold text-[#0B5D44]">
                      {selectedColor?.name || activeColors[0]?.name}
                    </span>
                  </span>
                </div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  {activeColors.map((c, idx) => {
                    const isColorSelected = selectedColorIndex === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setSelectedColorIndex(idx);
                          setSelectedImageIndex(0);
                        }}
                        className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                          isColorSelected
                            ? "border-2 border-[#0B5D44] bg-[#FAFAFA] text-[#0A2E22] shadow-xs"
                            : "border border-neutral-200 bg-[#F7F8FA] hover:bg-[#EFF1F4] text-neutral-700"
                        }`}
                      >
                        {c.colorHex && (
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-neutral-300 shrink-0"
                            style={{ backgroundColor: c.colorHex }}
                          />
                        )}
                        <span>{c.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ============================================================= */}
            {/* VARIANT / SIZE / WEIGHT SELECTOR                              */}
            {/* ============================================================= */}
            {variantsConfig.enabled && variantsConfig.options.length > 0 && (
              <div className="my-3">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="font-mograph text-xs sm:text-sm font-bold text-neutral-900">
                    {variantsConfig.label}
                  </span>
                  {variantsConfig.showGuide && (
                    <button
                      type="button"
                      onClick={() => setIsSizeGuideOpen(true)}
                      className="text-xs text-[#0A2E22] hover:text-[#1D1D1F] font-bold flex items-center gap-1.5 transition-colors cursor-pointer bg-[#E8F3EC]/60 hover:bg-[#E8F3EC] px-3 py-1 rounded-full border border-[#D9D9D9]/70"
                    >
                      <span>{variantsConfig.guideLabel || "Size Guide"}</span>
                      <Ruler className="w-3.5 h-3.5 text-[#0A2E22]" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2.5 flex-wrap">
                  {variantsConfig.options.map((opt, idx) => {
                    const isSelected = selectedVariantIndex === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setSelectedVariantIndex(idx);
                          if (opt.image) {
                            setSelectedImageIndex(0);
                          }
                        }}
                        className={`font-mograph text-xs sm:text-sm font-semibold px-5 py-2.5 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 ${
                          isSelected
                            ? "border-2 border-[#0B5D44] bg-[#FAFAFA] text-[#0A2E22] font-bold shadow-xs"
                            : "border border-neutral-200 bg-[#F7F8FA] hover:bg-[#EFF1F4] text-neutral-700 hover:text-neutral-950"
                        }`}
                      >
                        <span>{opt.label}</span>
                        {opt.price && Number(opt.price) > 0 && (
                          <span className="text-[11px] opacity-75 font-medium">
                            · ₹{Number(opt.price).toLocaleString("en-IN")}
                          </span>
                        )}
                        {isSelected && <Check className="w-3.5 h-3.5 text-[#0B5D44] stroke-[2.5]" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Quantity Stepper & In-Stock Status */}
            <div className="flex items-center justify-between gap-4 my-3 pt-2">
              <div className="flex items-center gap-3">
                <span className="font-mograph text-xs font-bold text-neutral-600">Qty:</span>
                <div className="flex items-center border border-neutral-200 rounded-xl bg-[#F7F8FA] px-2 py-1">
                  <button
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    disabled={quantity <= 1 || isOutOfStock}
                    className="w-7 h-7 flex items-center justify-center text-neutral-500 hover:text-neutral-950 disabled:opacity-30 transition-colors cursor-pointer"
                    aria-label="Decrease quantity"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-8 text-center text-sm font-bold text-neutral-900">
                    {quantity}
                  </span>
                  <button
                    onClick={() => setQuantity((q) => Math.min(10, q + 1))}
                    disabled={isOutOfStock}
                    className="w-7 h-7 flex items-center justify-center text-neutral-500 hover:text-neutral-950 disabled:opacity-30 transition-colors cursor-pointer"
                    aria-label="Increase quantity"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Honest In-Stock Badge */}
              {isOutOfStock ? (
                <div className="flex items-center gap-1.5 bg-rose-50 border border-rose-200 rounded-full px-3.5 py-1.5 text-xs font-bold text-rose-700">
                  <span>Out of Stock</span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 bg-[#E8F3EC] border border-[#D9D9D9]/70 rounded-full px-3.5 py-1.5 text-xs font-bold text-[#0A2E22]">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#0B5D44] shrink-0" />
                  <span>
                    {effectiveStock > 0 && effectiveStock <= 5
                      ? `In Stock · Only ${effectiveStock} left`
                      : "In Stock · Ships in 24–48h"}
                  </span>
                </div>
              )}
            </div>

            {/* ============================================================= */}
            {/* BUY MORE SAVE MORE - TIERED BUNDLE SELECTOR                   */}
            {/* ============================================================= */}
            {bundleConfig.enabled !== false && activeTiers.length > 0 && (
              <div className="my-3.5 pt-1 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="font-mograph text-xs sm:text-sm font-extrabold text-neutral-900 uppercase tracking-wider">
                    {bundleConfig.headerTitle || "Buy More Save More"}
                  </h3>
                  {maxDiscountPercent > 0 && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-[#E8F3EC] text-[#0A2E22] border border-[#D9D9D9]/60 shadow-xs">
                      Save up to {maxDiscountPercent}% OFF
                    </span>
                  )}
                </div>

                {/* Stack of Tier Options */}
                <div className="space-y-3.5 pt-2">
                  {activeTiers.map((tier) => {
                    const isSelected = quantity === tier.qty;
                    const regTotal = baseUnitPrice * tier.qty;
                    let tierTotal = regTotal;
                    let savings = 0;
                    if (tier.customPrice && tier.customPrice > 0) {
                      tierTotal = tier.customPrice;
                      savings = Math.max(0, regTotal - tierTotal);
                    } else if (tier.discountPercent > 0) {
                      savings = Math.round(regTotal * (tier.discountPercent / 100));
                      tierTotal = Math.max(0, regTotal - savings);
                    }
                    const perUnit = Math.round(tierTotal / tier.qty);
                    const tagText =
                      tier.tagText ||
                      (tier.qty === 1
                        ? "Single Pack"
                        : tier.qty === 2
                        ? `Just ₹${perUnit.toLocaleString("en-IN")} each`
                        : `Family Pack – ₹${perUnit.toLocaleString("en-IN")} each`);

                    const badgeStyle = tier.badge
                      ? tier.badge.toLowerCase().includes("popular")
                        ? "bg-[#0B5D44] text-white font-bold"
                        : tier.badge.toLowerCase().includes("deal")
                        ? "bg-[#F5EFE6] text-[#0A2E22] border border-[#0B5D44]/50 font-extrabold"
                        : "bg-[#1D1D1F] text-white font-bold"
                      : "";

                    return (
                      <div
                        key={tier.qty}
                        onClick={() => setQuantity(tier.qty)}
                        className={`relative p-3.5 sm:p-4 rounded-2xl transition-all cursor-pointer flex items-center justify-between gap-3 ${
                          isSelected
                            ? "border-2 border-[#0B5D44] bg-[#FAFAFA] shadow-xs ring-1 ring-[#0B5D44]/20"
                            : "border border-neutral-200 bg-white hover:border-neutral-300 hover:bg-[#FBFBFC]"
                        }`}
                      >
                        {/* Floating Reference Badge at Top-Right Border */}
                        {tier.badge && (
                          <span
                            className={`absolute -top-2.5 right-5 sm:right-6 z-10 px-3 py-0.5 rounded-full text-[10px] uppercase tracking-wider shadow-xs select-none ${badgeStyle}`}
                          >
                            {tier.badge}
                          </span>
                        )}

                        {/* Left: Radio Selector + Title + Tag */}
                        <div className="flex items-center gap-3 min-w-0">
                          {/* Radio circle matching brand theme */}
                          <div
                            className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                              isSelected
                                ? "border-2 border-[#0B5D44] bg-white"
                                : "border-2 border-neutral-300 bg-white"
                            }`}
                          >
                            {isSelected && <div className="w-2.5 h-2.5 rounded-full bg-[#0B5D44]" />}
                          </div>

                          {/* Title & Tag */}
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mograph text-xs sm:text-sm font-extrabold text-neutral-950">
                                Buy {tier.qty}
                              </span>

                              {tagText && (
                                <span className="border border-[#D9D9D9] text-[#0A2E22] bg-[#E8F3EC]/70 rounded-full px-2.5 py-0.5 text-[10px] font-bold tracking-tight">
                                  {tagText}
                                </span>
                              )}
                            </div>

                            {savings > 0 && (
                              <div className="text-xs font-bold text-[#0A2E22] mt-0.5">
                                You save ₹{savings.toLocaleString("en-IN")}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Right: Total Price */}
                        <div className="text-right shrink-0 tabular-nums">
                          <div className="font-mograph text-base sm:text-lg font-extrabold text-[#1D1D1F]">
                            ₹{tierTotal.toLocaleString("en-IN")}
                          </div>
                          {savings > 0 && (
                            <div className="text-[11px] sm:text-xs text-neutral-400 line-through">
                              ₹{regTotal.toLocaleString("en-IN")}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ============================================================= */}
            {/* PRIMARY ACTION BUTTONS: Add to Cart & Buy Now (AAA Contrast)  */}
            {/* ============================================================= */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 my-4 font-bold">
              <button
                onClick={handleAddToCart}
                disabled={isOutOfStock}
                className="bg-[#1D1D1F] hover:bg-black active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold py-3.5 px-6 min-h-[48px] rounded-2xl flex items-center justify-center gap-2 shadow-md transition-all text-sm sm:text-base cursor-pointer hover:-translate-y-0.5"
              >
                <ShoppingBag className="w-4 h-4 stroke-[2.2]" />
                <span>{isOutOfStock ? "Out of Stock" : "Add to Cart"}</span>
              </button>

              <button
                onClick={handleBuyNow}
                disabled={isOutOfStock}
                className="btn-shimmer relative overflow-hidden bg-[#0B5D44] hover:bg-[#0A2E22] active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold py-3.5 px-6 min-h-[48px] rounded-2xl flex items-center justify-center gap-2 shadow-md shadow-[#0B5D44]/20 transition-all text-sm sm:text-base cursor-pointer hover:-translate-y-0.5"
              >
                <span>{isOutOfStock ? "Unavailable" : "Buy Now"}</span>
              </button>
            </div>

            {/* Interactive Logo #80 100% Original Authenticity Seal */}
            <VittalVerifiedBadge className="my-2.5" />

            {/* Delivery Pincode Card */}
            <div className="rounded-2xl bg-[#F7F8FA] border border-neutral-200/80 p-3.5 my-2">
              <div className="flex items-center justify-between text-xs mb-1">
                <div className="flex items-center gap-1.5 text-neutral-600 font-medium">
                  <MapPin className="w-3.5 h-3.5 text-[#0B5D44]" />
                  <span className="font-semibold text-neutral-800">Deliver to</span>
                </div>
                {editingPincode ? (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPincode(false);
                      setTempPincode(pincode);
                      setDetectedPlaceLive(null);
                      setPincodeErrorLive(null);
                    }}
                    className="text-neutral-500 hover:text-neutral-900 text-xs cursor-pointer font-medium"
                  >
                    Cancel
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPincode(true);
                      setTempPincode(pincode);
                      if (pincode && pincode.length === 6) {
                        fetch(`/api/location/pincode?pincode=${pincode}`)
                          .then((r) => r.json())
                          .then((data) => {
                            if (data.success && (data.place || data.city)) {
                              setDetectedPlaceLive(data.place || `${data.city}, ${data.state}`);
                            }
                          })
                          .catch(() => {});
                      }
                    }}
                    className="text-[#0B5D44] hover:underline font-bold text-xs cursor-pointer"
                  >
                    Change
                  </button>
                )}
              </div>

              {editingPincode ? (
                <div className="mt-2">
                  <form onSubmit={handlePincodeSubmit} className="flex gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={tempPincode}
                      maxLength={6}
                      autoFocus
                      onChange={(e) => handlePincodeInputChange(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs bg-white border border-neutral-300 rounded-lg text-neutral-900 focus:outline-[#0B5D44] font-semibold tracking-wider placeholder:font-normal placeholder:tracking-normal"
                      placeholder="Enter 6-digit Pincode"
                    />
                    <button
                      type="submit"
                      disabled={tempPincode.length !== 6 || pincodeDetectingLive}
                      className="bg-[#111111] disabled:bg-neutral-400 text-white px-3.5 py-1.5 text-xs font-bold rounded-lg hover:bg-black shrink-0 cursor-pointer transition-colors"
                    >
                      Apply
                    </button>
                  </form>

                  {/* Real-time place detection feedback from India Post Government directory */}
                  {pincodeDetectingLive && (
                    <div className="flex items-center gap-1.5 mt-1.5 text-[11px] text-neutral-500 font-medium animate-pulse">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#0B5D44] animate-ping" />
                      <span>Detecting place from India Post directory...</span>
                    </div>
                  )}

                  {!pincodeDetectingLive && detectedPlaceLive && (
                    <div className="flex items-center gap-1.5 mt-1.5 text-[11px] text-[#0A2E22] font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#0B5D44] shrink-0" />
                      <span>Detected: {detectedPlaceLive}</span>
                    </div>
                  )}

                  {!pincodeDetectingLive && pincodeErrorLive && (
                    <div className="flex items-center gap-1 mt-1.5 text-[11px] text-rose-600 font-medium">
                      <span>{pincodeErrorLive}</span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-xs sm:text-sm font-semibold text-neutral-900 mt-0.5 flex items-center gap-2">
                  <span>{deliveryLocation}</span>
                  {isDetectingLocation && (
                    <span className="text-[10px] text-neutral-400 font-normal animate-pulse">
                      (Detecting...)
                    </span>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between mt-2 pt-2 border-t border-neutral-200/70 text-xs">
                <div className="flex items-center gap-2 text-neutral-700">
                  <Animated3DTruck className="w-6 h-4 sm:w-7 sm:h-4.5" />
                  <span className="font-semibold text-neutral-800">
                    Express Doorstep Delivery in 5–7 Days
                  </span>
                </div>
                <span className="bg-[#E8F3EC] text-[#0A2E22] font-bold px-2 py-0.5 rounded text-[10px]">
                  FREE
                </span>
              </div>
            </div>

            {/* ============================================================= */}
            {/* EXPANDABLE ACCORDIONS: Product Details, Nutrition, Reviews    */}
            {/* ============================================================= */}
            <div className="divide-y divide-neutral-200 border-t border-neutral-200 mt-4">
              {/* Accordion 1: Product Details */}
              <div className="py-3">
                <button
                  type="button"
                  onClick={() => toggleAccordion("details")}
                  className="w-full flex items-center justify-between text-left font-mograph text-sm sm:text-base font-bold text-neutral-950 hover:text-[#0B5D44] transition-colors cursor-pointer py-1"
                >
                  <span>Product Details</span>
                  <span className="text-lg font-light text-neutral-400">
                    {openAccordions.details ? "−" : "+"}
                  </span>
                </button>
                {openAccordions.details && (
                  <div className="pt-2 pb-1 text-xs sm:text-sm text-neutral-600 leading-relaxed font-normal space-y-2.5">
                    <p>{activeProduct.description}</p>
                    {activeProduct.features && activeProduct.features.length > 0 && (
                      <ul className="space-y-1.5 pt-1">
                        {activeProduct.features.map((feat, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <Check className="w-3.5 h-3.5 text-[#0B5D44] shrink-0 mt-0.5 stroke-[2.5]" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              {/* Accordion 2: Nutrition Facts / Specifications */}
              <div className="py-3">
                <button
                  type="button"
                  onClick={() => toggleAccordion("nutrition")}
                  className="w-full flex items-center justify-between text-left font-mograph text-sm sm:text-base font-bold text-neutral-950 hover:text-[#0B5D44] transition-colors cursor-pointer py-1"
                >
                  <span>Nutrition Facts &amp; Specifications</span>
                  <span className="text-lg font-light text-neutral-400">
                    {openAccordions.nutrition ? "−" : "+"}
                  </span>
                </button>
                {openAccordions.nutrition && (
                  <div className="pt-2 pb-1 text-xs sm:text-sm text-neutral-600 space-y-2">
                    {activeProduct.specifications && Object.keys(activeProduct.specifications).length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {Object.entries(activeProduct.specifications).map(([k, v]) => (
                          <div
                            key={k}
                            className="flex justify-between items-center p-2.5 bg-[#F7F8FA] rounded-xl border border-neutral-200/80"
                          >
                            <span className="text-neutral-500 font-medium">{k}</span>
                            <span className="font-bold text-neutral-900 text-right">{String(v)}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-neutral-500">
                        100% genuine formulation, tested for purity and quality assurance.
                      </p>
                    )}
                    {(activeProduct.volume || activeProduct.material) && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {activeProduct.volume && (
                          <div className="flex justify-between items-center p-2.5 bg-[#F7F8FA] rounded-xl border border-neutral-200/80">
                            <span className="text-neutral-500 font-medium">Pack / Capacity</span>
                            <span className="font-bold text-neutral-900 text-right">{activeProduct.volume}</span>
                          </div>
                        )}
                        {activeProduct.material && (
                          <div className="flex justify-between items-center p-2.5 bg-[#F7F8FA] rounded-xl border border-neutral-200/80">
                            <span className="text-neutral-500 font-medium">Material / Composition</span>
                            <span className="font-bold text-neutral-900 text-right">{activeProduct.material}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Accordion 3: What's in the Box (When configured in Admin) */}
              {activeProduct.whats_in_box && activeProduct.whats_in_box.length > 0 && (
                <div className="py-3">
                  <button
                    type="button"
                    onClick={() => toggleAccordion("box")}
                    className="w-full flex items-center justify-between text-left font-mograph text-sm sm:text-base font-bold text-neutral-950 hover:text-[#0B5D44] transition-colors cursor-pointer py-1"
                  >
                    <span>What&apos;s in the Box</span>
                    <span className="text-lg font-light text-neutral-400">
                      {openAccordions.box ? "−" : "+"}
                    </span>
                  </button>
                  {openAccordions.box && (
                    <ul className="pt-2 pb-1 text-xs sm:text-sm text-neutral-600 space-y-1.5">
                      {activeProduct.whats_in_box.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <Check className="w-3.5 h-3.5 text-[#0B5D44] shrink-0 mt-0.5 stroke-[2.5]" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {/* =============================================================== */}
            {/* PRODUCT OVERVIEW & VISUAL STORY (Synced from Admin Tab 5)       */}
            {/* =============================================================== */}
            {activeProduct.overview_blocks && activeProduct.overview_blocks.length > 0 && (
              <section className="mt-5 pt-4 border-t border-neutral-200 space-y-3">
                <div className="flex items-center gap-3">
                  <span className="text-[11px] font-bold tracking-[0.2em] uppercase text-[#0B5D44]">
                    PRODUCT OVERVIEW
                  </span>
                  <div className="h-[1px] w-12 bg-[#0B5D44]/30" />
                </div>
                <div className="space-y-4">
                  {activeProduct.overview_blocks.map((block, idx) => (
                    <div
                      key={block.id || idx}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center"
                    >
                      <div className={block.media_url ? "sm:col-span-7 space-y-1.5" : "sm:col-span-12 space-y-1.5"}>
                        {block.heading && (
                          <h3 className="font-mograph text-base sm:text-lg font-bold text-neutral-950">
                            {block.heading}
                          </h3>
                        )}
                        {block.details && (
                          <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed whitespace-pre-line">
                            {block.details}
                          </p>
                        )}
                      </div>
                      {block.media_url && (
                        <div className="sm:col-span-5 rounded-2xl overflow-hidden bg-white border border-neutral-200/80 p-2.5 flex items-center justify-center">
                          <img
                            src={block.media_url}
                            alt={block.heading || activeProduct.name}
                            className="max-h-52 w-full object-contain rounded-xl"
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>

        {/* ================================================================= */}
        {/* YOU MAY ALSO LIKE (Related Products Grid Matching Home Page)       */}
        {/* ================================================================= */}
        <section className="mt-8 sm:mt-10 pt-6 border-t border-neutral-200">
          <div className="flex items-center justify-between mb-4 sm:mb-6">
            <h2 className="text-lg sm:text-xl md:text-2xl font-bold text-[#111111] tracking-tight">
              You May Also Like
            </h2>
            <Link
              href="/products"
              className="text-xs sm:text-sm font-semibold text-[#0B5D44] hover:text-[#0B5D44] flex items-center gap-0.5 transition-colors"
            >
              <span>See all</span>
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4 lg:gap-5 w-full">
            {relatedProducts.map((prod) => {
              const isRelWish = isInWishlist(prod.id);
              const relDiscount =
                prod.mrp && prod.mrp > prod.price
                  ? Math.round(((prod.mrp - prod.price) / prod.mrp) * 100)
                  : null;

              return (
                <div
                  key={prod.id}
                  className="group relative rounded-3xl bg-white border border-neutral-200/80 hover:border-[#0B5D44]/50 p-3 sm:p-4 flex flex-col justify-between transition-all duration-300 shadow-[0_2px_12px_rgba(0,0,0,0.03)] hover:shadow-[0_8px_24px_rgba(0,0,0,0.06)] hover:-translate-y-1"
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      toggleWishlist({
                        id: prod.id,
                        name: prod.name,
                        price: prod.price,
                        image: prod.poster_image,
                      });
                    }}
                    className="absolute top-3 right-3 z-10 w-7 h-7 rounded-full bg-white/80 hover:bg-white text-neutral-400 hover:text-neutral-900 flex items-center justify-center transition-colors shadow-2xs"
                    aria-label="Wishlist"
                  >
                    <Heart
                      className={`w-3.5 h-3.5 transition-colors ${
                        isRelWish ? "fill-rose-500 text-rose-500" : "stroke-current"
                      }`}
                    />
                  </button>

                  <Link
                    href={`/products/${prod.id || prod.slug}`}
                    className="relative aspect-square w-full rounded-2xl bg-gradient-to-b from-[#FAFAFA] via-[#FAFAFA] to-[#FFFFFF] p-3 flex items-center justify-center overflow-hidden mb-2.5"
                  >
                    <img
                      src={prod.poster_image || "/vittal/product-whey-protein-jar.png"}
                      alt={prod.name}
                      className="max-w-full max-h-full object-contain p-1 group-hover:scale-105 transition-transform duration-300 drop-shadow-xs"
                    />
                  </Link>

                  <div className="flex-1 flex flex-col justify-between">
                    <div>
                      <Link href={`/products/${prod.id || prod.slug}`} className="block">
                        <h3 className="font-semibold text-xs sm:text-sm text-neutral-900 group-hover:text-[#0B5D44] transition-colors leading-snug line-clamp-2 min-h-[34px] sm:min-h-[38px] mb-1">
                          {prod.name}
                        </h3>
                      </Link>

                      <p className="font-mograph text-[10px] sm:text-xs text-neutral-400 font-medium mb-1.5 truncate">
                        {prod.category}
                      </p>
                    </div>

                    <div>
                      <div className="flex items-baseline gap-1.5 mb-2 flex-wrap">
                        <span className="font-mograph text-sm sm:text-base font-extrabold text-neutral-950">
                          ₹{prod.price.toLocaleString("en-IN")}
                        </span>
                        {prod.mrp && prod.mrp > prod.price && (
                          <span className="font-mograph text-[11px] sm:text-xs text-neutral-400 line-through">
                            ₹{prod.mrp.toLocaleString("en-IN")}
                          </span>
                        )}
                      </div>

                      {/* Discount Badge & Add to Cart Button */}
                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-neutral-100">
                        {relDiscount ? (
                          <span className="bg-[#E8F3EC] text-[#0A2E22] text-[10px] sm:text-[11px] font-bold px-2 py-0.5 rounded-full inline-flex items-center">
                            {relDiscount}% OFF
                          </span>
                        ) : (
                          <span className="font-mograph text-[10px] text-neutral-400 font-medium">In Stock</span>
                        )}

                        <CardAddToCartControl
                          product={prod}
                          onAfterAdd={() => setShowToast(`Added ${prod.name} to Cart!`)}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* ================================================================= */}
        {/* CUSTOMER REVIEWS & RATINGS SECTION (Positioned under You May Also Like) */}
        {/* ================================================================= */}
        <section id="reviews-section" className="mt-12 sm:mt-16 pt-8 border-t border-neutral-200 scroll-mt-24">
          <ProductReviewsSection
            productId={activeProduct.id}
            productSlug={activeProduct.slug}
            productName={activeProduct.name}
            productImage={activeProduct.poster_image}
            fallbackRating={activeProduct.rating || 0}
            fallbackReviewCount={activeProduct.review_count || 0}
            onStatsChange={(newStats) => {
              setLiveReviewStats({
                rating: newStats.averageRating,
                reviewCount: newStats.totalReviews,
              });
            }}
          />
        </section>
      </main>

      {/* =================================================================== */}
      {/* MOBILE STICKY ACTION BAR                                            */}
      {/* =================================================================== */}
      <AnimatePresence>
        {showStickyBar && (
          <motion.div
            initial={{ y: 100 }}
            animate={{ y: 0 }}
            exit={{ y: 100 }}
            className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-neutral-200/90 px-4 py-3 sm:hidden shadow-[0_-4px_20px_rgba(0,0,0,0.08)] flex items-center justify-between gap-3 font-bold"
          >
            <div className="flex items-center gap-2.5 overflow-hidden">
              <img
                src={currentDisplayImage}
                alt={activeProduct.name}
                className="w-10 h-10 rounded-xl object-contain bg-[#F7F8FA] border border-neutral-200 shrink-0 p-1"
              />
              <div className="truncate font-mograph">
                <span className="text-xs font-bold text-neutral-900 block truncate">
                  {activeProduct.name}
                </span>
                <span className="text-sm font-extrabold text-[#0B5D44]">
                  ₹{tierPricing.tierTotal.toLocaleString("en-IN")}
                  {quantity > 1 && (
                    <span className="text-[11px] text-neutral-500 font-normal ml-1">({quantity}x)</span>
                  )}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={handleAddToCart}
                className="bg-[#111111] hover:bg-black text-white px-3.5 py-2.5 rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-sm active:scale-95 transition-all"
              >
                <ShoppingBag className="w-3.5 h-3.5 stroke-[2.2]" />
                <span>Cart</span>
              </button>
              <button
                onClick={handleBuyNow}
                className="btn-shimmer relative overflow-hidden bg-[#0B5D44] hover:bg-[#0A2E22] text-white px-4 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition-all cursor-pointer"
              >
                <span>Buy Now</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* =================================================================== */}
      {/* SIZE GUIDE MODAL (Apparels & Outfits)                               */}
      {/* =================================================================== */}
      <AnimatePresence>
        {isSizeGuideOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
            onClick={() => setIsSizeGuideOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-xl bg-white rounded-3xl p-5 sm:p-7 shadow-2xl border border-neutral-100 max-h-[90vh] overflow-y-auto"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between pb-4 border-b border-neutral-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#E8F3EC] text-[#0A2E22] flex items-center justify-center shrink-0">
                    <Ruler className="w-5 h-5 stroke-[2.2]" />
                  </div>
                  <div>
                    <h3 className="font-mograph text-base sm:text-lg font-extrabold text-neutral-950">
                      Size Guide & Measurements
                    </h3>
                    <p className="text-xs text-neutral-500 font-medium">
                      {activeProduct.name} • Athletic Silhouette
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => setIsSizeGuideOpen(false)}
                  className="w-8 h-8 rounded-full bg-neutral-100 hover:bg-neutral-200 text-neutral-600 hover:text-black flex items-center justify-center transition-colors cursor-pointer"
                  aria-label="Close size guide"
                >
                  <X className="w-4 h-4 stroke-[2.5]" />
                </button>
              </div>

              {/* Unit Switcher */}
              <div className="flex items-center justify-between my-4">
                <span className="text-xs font-bold text-neutral-700 uppercase tracking-wider font-mograph">
                  Unit Measurement:
                </span>
                <div className="flex items-center p-1 bg-neutral-100 rounded-xl border border-neutral-200/80">
                  <button
                    type="button"
                    onClick={() => setSizeUnit("in")}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      sizeUnit === "in"
                        ? "bg-white text-neutral-950 shadow-xs"
                        : "text-neutral-500 hover:text-neutral-900"
                    }`}
                  >
                    Inches (in)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSizeUnit("cm")}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      sizeUnit === "cm"
                        ? "bg-white text-neutral-950 shadow-xs"
                        : "text-neutral-500 hover:text-neutral-900"
                    }`}
                  >
                    Centimeters (cm)
                  </button>
                </div>
              </div>

              {/* Custom Size Guide Image (if uploaded in Admin) */}
              {activeProduct.size_guide_image && (
                <div className="mb-4 rounded-2xl overflow-hidden border border-neutral-200 bg-[#FBFBFC] p-2 flex items-center justify-center">
                  <img
                    src={activeProduct.size_guide_image}
                    alt={`${activeProduct.name} Size Chart`}
                    className="w-full max-h-[320px] object-contain rounded-xl"
                  />
                </div>
              )}

              {/* Standard Apparel Size Table */}
              <div className="overflow-x-auto rounded-2xl border border-neutral-200 shadow-xs mb-4">
                <table className="w-full text-left text-xs font-mograph">
                  <thead className="bg-[#FAFAFA] text-neutral-700 uppercase tracking-wider text-[11px] font-extrabold border-b border-neutral-200">
                    <tr>
                      <th className="py-2.5 px-3.5">Size</th>
                      <th className="py-2.5 px-3">Chest ({sizeUnit})</th>
                      <th className="py-2.5 px-3">Length ({sizeUnit})</th>
                      <th className="py-2.5 px-3">Shoulder ({sizeUnit})</th>
                      <th className="py-2.5 px-3">Sleeve ({sizeUnit})</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {[
                      { size: "S", in: [38, 27, 16.5, 8], cm: [96, 68, 42, 20], idx: 0 },
                      { size: "M", in: [40, 28, 17.5, 8.5], cm: [101, 71, 44, 21.5], idx: 1 },
                      { size: "L", in: [42, 29, 18.5, 9], cm: [106, 73, 47, 23], idx: 2 },
                      { size: "XL", in: [44, 30, 19.5, 9.5], cm: [111, 76, 49, 24], idx: 3 },
                      { size: "XXL", in: [46, 31, 20.5, 10], cm: [117, 78, 52, 25], idx: 4 },
                    ].map((row) => {
                      const isRowSelected = selectedVariantIndex === row.idx;
                      const vals = sizeUnit === "in" ? row.in : row.cm;
                      return (
                        <tr
                          key={row.size}
                          onClick={() => {
                            setSelectedVariantIndex(row.idx);
                            setShowToast(`Selected size ${row.size}`);
                          }}
                          className={`cursor-pointer transition-colors ${
                            isRowSelected
                              ? "bg-[#E8F3EC]/50 font-bold text-[#0A2E22]"
                              : "hover:bg-neutral-50 text-neutral-800"
                          }`}
                        >
                          <td className="py-2.5 px-3.5 font-extrabold flex items-center gap-1.5">
                            <span>{row.size}</span>
                            {isRowSelected && (
                              <span className="text-[10px] bg-[#0B5D44] text-white px-1.5 py-0.5 rounded font-bold">
                                Selected
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3">{vals[0]}</td>
                          <td className="py-2.5 px-3">{vals[1]}</td>
                          <td className="py-2.5 px-3">{vals[2]}</td>
                          <td className="py-2.5 px-3">{vals[3]}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* How to Measure Guidelines */}
              <div className="p-3.5 rounded-2xl bg-[#F7F8FA] border border-neutral-200/80 mb-4 space-y-2 text-xs">
                <span className="font-bold text-neutral-900 block font-mograph uppercase tracking-wider text-[11px]">
                  How to Measure Accurately:
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-neutral-600">
                  <div>
                    <span className="font-bold text-neutral-800 block">1. Chest:</span>
                    Measure around fullest part of chest under arms.
                  </div>
                  <div>
                    <span className="font-bold text-neutral-800 block">2. Body Length:</span>
                    Measure from top of shoulder down to hemline.
                  </div>
                  <div>
                    <span className="font-bold text-neutral-800 block">3. Shoulder:</span>
                    Measure across back from shoulder tip to shoulder tip.
                  </div>
                </div>
              </div>

              {/* Fit Tip Alert */}
              <div className="p-3 rounded-xl bg-amber-50/80 border border-amber-200/80 text-xs text-amber-900 font-medium mb-4 flex items-start gap-2">
                <span className="text-base shrink-0">💡</span>
                <span>
                  <strong>Fit Tip:</strong> Our performance apparel is crafted with an athletic structured drape. If you prefer a loose or oversized street fit, we recommend selecting one size up.
                </span>
              </div>

              {/* Close Action */}
              <button
                type="button"
                onClick={() => setIsSizeGuideOpen(false)}
                className="w-full py-3 rounded-2xl bg-[#111111] hover:bg-black text-white font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer font-mograph"
              >
                Close Guide
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* =================================================================== */}
      {/* IMAGE LIGHTBOX MODAL                                                */}
      {/* =================================================================== */}
      {isLightboxOpen && (
        <div
          className="fixed inset-0 z-50 bg-white/95 flex items-center justify-center p-4 backdrop-blur-md"
          onClick={() => setIsLightboxOpen(false)}
        >
          <button
            onClick={() => setIsLightboxOpen(false)}
            className="absolute top-5 right-5 text-neutral-700 hover:text-neutral-950 p-2 rounded-full bg-neutral-100 hover:bg-neutral-200 border border-neutral-200 shadow-sm transition-colors cursor-pointer"
            aria-label="Close lightbox"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={currentDisplayImage}
            alt={activeProduct.name}
            className="max-h-[85vh] max-w-[90vw] object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {/* Toast Notification */}
      <AnimatePresence>
        {showToast && (
          <motion.div
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 50 }}
            className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 bg-[#111111] text-white border border-[#0B5D44]/40 px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold shadow-2xl flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
            <span>{showToast}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile Sticky Thumb-Zone Purchase Bar (safe-area aware, Amazon/Farfetch ergonomics) */}
      <div
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-xl border-t border-neutral-200/90 px-3.5 pt-2.5 shadow-[0_-8px_28px_rgba(12,20,18,0.08)]"
        style={{ paddingBottom: "calc(10px + env(safe-area-inset-bottom, 0px))" }}
      >
        <div className="flex items-center justify-between gap-2.5 max-w-lg mx-auto">
          <div className="min-w-0 tabular-nums">
            <div className="text-[10px] font-semibold text-[#0B5D44] uppercase tracking-wider leading-none mb-0.5">
              Qty {quantity} • {tierPricing.tierSavings > 0 ? `Save ₹${tierPricing.tierSavings.toLocaleString("en-IN")}` : "100% Original"}
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-base font-extrabold text-[#1D1D1F] leading-tight">
                ₹{tierPricing.tierTotal.toLocaleString("en-IN")}
              </span>
              {((activeMrp && activeMrp * quantity > tierPricing.tierTotal) || tierPricing.tierSavings > 0) && (
                <span className="text-[11px] text-neutral-400 line-through">
                  ₹{Math.max((activeMrp || baseUnitPrice) * quantity, baseUnitPrice * quantity).toLocaleString("en-IN")}
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleAddToCart}
              disabled={isOutOfStock}
              className="px-3.5 min-h-[44px] rounded-xl bg-[#1D1D1F] active:scale-95 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
              aria-label="Add to Cart"
            >
              <ShoppingBag className="w-3.5 h-3.5 stroke-[2.2]" />
              <span>{isOutOfStock ? "Out" : "Add"}</span>
            </button>
            <button
              type="button"
              onClick={handleBuyNow}
              disabled={isOutOfStock}
              className="btn-shimmer relative overflow-hidden px-4 min-h-[44px] rounded-xl bg-[#0B5D44] active:scale-95 disabled:opacity-40 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
            >
              <span>{isOutOfStock ? "Unavailable" : "Buy Now"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Global Footer */}
      <Footer />
    </div>
  );
}
