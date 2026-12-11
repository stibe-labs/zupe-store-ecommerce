"use client";

import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { launchFastrrCheckout } from "@/lib/fastrrClient";
import { useCart } from "@/context/CartContext";
import { useWishlist } from "@/context/WishlistContext";
import { useAuth } from "@/context/AuthContext";
import {
  Star,
  ShoppingCart,
  Zap,
  ShieldCheck,
  Headphones,
  Laptop,
  Smartphone,
  Watch,
  Tablet,
  Gamepad2,
  Camera,
  Plug,
  Heart,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Check,
  Sparkles,
} from "lucide-react";
import { Product } from "@/types/product";
import type { ShowcaseCollectionsConfig, CollectionBannerConfig } from "@/lib/storeContent";
import { addRecentlyViewed, useRecentlyViewed } from "@/lib/recentlyViewed";
import {
  DEFAULT_PRODUCTS,
  VITTAL_DIGITAL_DEALS,
  VittalDigitalProduct,
} from "@/data/zupeProducts";

import {
  useSyncedStoreCategories,
  renderIconOrCustom,
  resolveCategoryHref,
  isAllCategoryItem,
} from "@/components/CategoryPills";

interface StorefrontProps {
  initialProducts?: Product[];
}


// ---------------------------------------------------------------------------
// Three Promo Banners Data (All background-removed transparent PNGs)
// ---------------------------------------------------------------------------
export interface StorefrontPromoCard {
  id: string;
  badge: string;
  badgeBg?: string;
  badgeText?: string;
  titleLine1: string;
  titleLine2?: string;
  subtitle: string;
  link: string;
  ctaText?: string;
  btnBgColor?: string;
  btnTextColor?: string;
  image: string;
  imageAlt?: string;
  imageClass?: string;
  imageScale?: number;
  bgGradient?: string;
  bgColor?: string;
  textColor?: string;
  subtitleColor?: string;
}

const PROMO_CARDS: StorefrontPromoCard[] = [
  {
    id: "smartphones",
    badge: "BEST DEALS",
    titleLine1: "Save Up To",
    titleLine2: "50% Off",
    subtitle: "On Smartphones",
    link: "/products?category=Smartphones",
    image: "/vittal/products/iphone-15-transparent.png",
    imageAlt: "Smartphone Sale",
    imageClass: "w-40 sm:w-44 h-44 sm:h-48",
    bgGradient: "bg-gradient-to-br from-[#EAEBFF] via-[#E2E6FF] to-[#D5DCFF] border-indigo-100",
  },
  {
    id: "earbuds",
    badge: "NEW ARRIVAL",
    titleLine1: "B&O Beoplay E8",
    titleLine2: "3.0 Wireless",
    subtitle: "True Wireless Earbuds with Rich Sound",
    link: "/products?category=Headphones+%26+Earbuds",
    image: "/vittal/products/airpods-pro-transparent.png",
    imageAlt: "B&O Beoplay E8 3.0",
    imageClass: "w-40 sm:w-44 h-40 sm:h-44",
    bgGradient: "bg-gradient-to-br from-[#FFF4EB] via-[#FCEAE0] to-[#F5D8CA] border-orange-100",
  },
  {
    id: "smartwatches",
    badge: "TOP SELLER",
    titleLine1: "Beauty on",
    titleLine2: "Your Wrist",
    subtitle: "Shop Smartwatches for Every Lifestyle",
    link: "/products?category=Smartwatches",
    image: "/vittal/products/smart-watch-1-transparent.png",
    imageAlt: "Smartwatches",
    imageClass: "w-36 sm:w-40 h-44 sm:h-48",
    bgGradient: "bg-gradient-to-br from-[#E6F3FA] via-[#D8ECF7] to-[#C9E4F4] border-sky-100",
  },
];

// ---------------------------------------------------------------------------
// Featured deals product data (6 items with ultra-sharp studio photos)
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Middle 3 Promo Banners Data (Section 6) with plain background in round frame
// ---------------------------------------------------------------------------
export interface StorefrontMidPromoCard {
  id: string;
  badge?: string;
  titleLine1: string;
  titleLine2?: string;
  subtitle: string;
  theme?: "dark" | "light";
  cardBg?: string;
  bgColor?: string;
  bgGradient?: string;
  textColor?: string;
  subtitleColor?: string;
  ctaType: "button" | "price" | "badge";
  ctaText?: string;
  ctaLink: string;
  btnBgColor?: string;
  btnTextColor?: string;
  priceText?: string;
  priceColor?: string;
  badgeText?: string;
  badgeBgColor?: string;
  badgeTextColor?: string;
  image: string;
  imageAlt?: string;
  imageBg?: string;
  imageScale?: number;
}

const MID_PROMO_CARDS: StorefrontMidPromoCard[] = [
  {
    id: "speaker",
    badge: "AUDIO DEAL",
    titleLine1: "Super",
    titleLine2: "Cheap Price",
    subtitle: "Earn 20% Back in Rewards",
    theme: "light",
    bgColor: "#F4F7FA",
    bgGradient: "linear-gradient(135deg, #FFFFFF 0%, #F4F7FA 55%, #E3F3FC 100%)",
    textColor: "#061B2B",
    subtitleColor: "#475569",
    btnBgColor: "#27AAE1",
    btnTextColor: "#FFFFFF",
    cardBg: "bg-gradient-to-br from-[#FFFFFF] via-[#F4F7FA] to-[#E3F3FC] border border-slate-200/70 text-[#061B2B]",
    ctaText: "Shop Now",
    ctaLink: "/products?category=Speakers",
    ctaType: "button",
    image: "/vittal/promo-speaker-nobg.png",
    imageAlt: "Wireless Bluetooth Speaker",
  },
  {
    id: "powerbank",
    badge: "COMPACT CHARGER",
    titleLine1: "Power Bank",
    titleLine2: "10000mAh",
    subtitle: "Compact, Fast & Reliable",
    priceText: "₹799",
    priceColor: "#061B2B",
    theme: "light",
    bgColor: "#F4F7FA",
    bgGradient: "linear-gradient(135deg, #FFFFFF 0%, #F4F7FA 55%, #E3F3FC 100%)",
    textColor: "#061B2B",
    subtitleColor: "#475569",
    cardBg: "bg-gradient-to-br from-[#FFFFFF] via-[#F4F7FA] to-[#E3F3FC] border border-slate-200/70 text-[#061B2B]",
    ctaLink: "/products?category=Accessories",
    ctaType: "price",
    image: "/vittal/promo-powerbank-nobg.png",
    imageAlt: "Power Bank 10000mAh",
  },
  {
    id: "console",
    badge: "GAMING GEAR",
    titleLine1: "Console",
    titleLine2: "Accessories",
    subtitle: "for PS5 & Xbox",
    badgeText: "Up to 30% Off",
    badgeBgColor: "#27AAE1",
    badgeTextColor: "#FFFFFF",
    theme: "light",
    bgColor: "#F4F7FA",
    bgGradient: "linear-gradient(135deg, #FFFFFF 0%, #F4F7FA 55%, #E3F3FC 100%)",
    textColor: "#061B2B",
    subtitleColor: "#475569",
    cardBg: "bg-gradient-to-br from-[#FFFFFF] via-[#F4F7FA] to-[#E3F3FC] border border-slate-200/70 text-[#061B2B]",
    ctaLink: "/products?category=Gaming+%26+Accessories",
    ctaType: "badge",
    image: "/vittal/promo-console-nobg.png",
    imageAlt: "DualSense Wireless Controller",
  },
];

const FEATURED_DEALS = [
  {
    id: "hp-victus-15",
    name: "HP Victus 15 Gaming Laptop (i5, 16GB, 512GB)",
    price: 74990,
    mrp: 99990,
    discount: 25,
    rating: 4.6,
    reviews: "1,234",
    image: "/vittal/products/hp-victus.jpg",
  },
  {
    id: "airpods-pro-2",
    name: "Apple AirPods Pro (2nd Generation)",
    price: 19990,
    mrp: 28990,
    discount: 30,
    rating: 4.6,
    reviews: "2,417",
    image: "/vittal/products/airpods-pro.jpg",
  },
  {
    id: "galaxy-watch6",
    name: "Samsung Galaxy Watch6 (44mm)",
    price: 27999,
    mrp: 34999,
    discount: 20,
    rating: 4.5,
    reviews: "997",
    image: "/vittal/smart-watch-pro-2.png",
  },
  {
    id: "dualsense-ps5",
    name: "PS5 DualSense Wireless Controller",
    price: 4799,
    mrp: 7490,
    discount: 35,
    rating: 4.7,
    reviews: "3,102",
    image: "/vittal/products/ps5-controller.jpg",
  },
  {
    id: "jbl-charge-5",
    name: "JBL Charge 5 Portable Speaker",
    price: 9999,
    mrp: 13999,
    discount: 28,
    rating: 4.6,
    reviews: "1,876",
    image: "/vittal/products/jbl-charge5.jpg",
  },
  {
    id: "iphone-15-128",
    name: "iPhone 15 (128GB) Imported",
    price: 62990,
    mrp: 92990,
    discount: 32,
    rating: 4.8,
    reviews: "4,205",
    image: "/vittal/products/iphone-15.jpg",
  },
];

// ---------------------------------------------------------------------------
// Trending Section data (Left 4 + Center Spotlight + Right 4)
// ---------------------------------------------------------------------------
const TRENDING_LEFT = [
  {
    id: "galaxy-s24-256",
    name: "Samsung Galaxy S24 (256GB)",
    price: 74999,
    mrp: 91999,
    discount: 18,
    rating: 4.6,
    reviews: "2,135",
    image: "/vittal/products/galaxy-s24.jpg",
  },
  {
    id: "lenovo-ideapad-slim5",
    name: "Lenovo IdeaPad Slim 5 (i5, 16GB, 512GB)",
    price: 59990,
    mrp: 76990,
    discount: 22,
    rating: 4.5,
    reviews: "843",
    image: "/vittal/products/lenovo-ideapad.jpg",
  },
  {
    id: "galaxy-tab-s9-124",
    name: "Samsung Galaxy Tab S9 (12.4\", 256GB)",
    price: 64999,
    mrp: 81999,
    discount: 20,
    rating: 4.5,
    reviews: "679",
    image: "/vittal/products/galaxy-tabs9.jpg",
  },
  {
    id: "boat-rockerz-255pro",
    name: "boAt Rockerz 255 Pro+ Neckband",
    price: 1699,
    mrp: 1999,
    discount: 15,
    rating: 4.4,
    reviews: "3,921",
    image: "/vittal/wireless-earbuds.png",
  },
];

const SPOTLIGHT_VARIANTS = [
  {
    id: "airpods-max-pink",
    slug: "airpods-max-pink",
    name: "Apple AirPods Max",
    colorName: "Pink",
    sub: "Wireless Headphones (USB-C)",
    price: 59990,
    mrp: 69990,
    rating: 4.7,
    reviews: "1,029",
    image: "/vittal/products/airpods-max-pink-stage-trans.png",
    swatchColor: "#F472B6",
  },
  {
    id: "airpods-max-silver",
    slug: "airpods-max-pink",
    name: "Apple AirPods Max",
    colorName: "Silver",
    sub: "Wireless Headphones (USB-C)",
    price: 59990,
    mrp: 69990,
    rating: 4.7,
    reviews: "1,029",
    image: "/vittal/products/airpods-max-silver-stage-trans.png",
    swatchColor: "#E2E8F0",
  },
  {
    id: "airpods-max-black",
    slug: "airpods-max-pink",
    name: "Apple AirPods Max",
    colorName: "Space Black",
    sub: "Wireless Headphones (USB-C)",
    price: 59990,
    mrp: 69990,
    rating: 4.7,
    reviews: "1,029",
    image: "/vittal/products/airpods-max-black-stage-trans.png",
    swatchColor: "#1E2024",
  },
];

const TRENDING_SPOTLIGHT = SPOTLIGHT_VARIANTS[0];

const TRENDING_RIGHT = [
  {
    id: "apple-watch-se-2",
    name: "Apple Watch SE (2nd Gen)",
    price: 28990,
    mrp: 38990,
    discount: 25,
    rating: 4.6,
    reviews: "1,987",
    image: "/vittal/smart-watch-pro.png",
  },
  {
    id: "wireless-charger-3in1",
    name: "3-in-1 Wireless Charging Station",
    price: 2799,
    mrp: 3999,
    discount: 30,
    rating: 4.4,
    reviews: "612",
    image: "/vittal/compact-power-bank.png",
  },
  {
    id: "lg-ultragear-27",
    name: "LG UltraGear 27\" Monitor (144Hz, IPS)",
    price: 18990,
    mrp: 23990,
    discount: 20,
    rating: 4.6,
    reviews: "744",
    image: "/vittal/products/lg-ultragear.jpg",
  },
  {
    id: "oneplus-12r-16gb",
    name: "OnePlus 12R (16GB, 256GB)",
    price: 42999,
    mrp: 52999,
    discount: 18,
    rating: 4.5,
    reviews: "1,349",
    image: "/vittal/products/oneplus-12r.jpg",
  },
];

const TREND_TABS = ["Best Seller", "Sales", "Featured", "New Products"];

export function VittalDigitalStorefront({
  initialProducts,
}: StorefrontProps) {
  const router = useRouter();
  const { addItem, openCart } = useCart();
  const { toggleWishlist: toggleWishlistContext, isInWishlist } = useWishlist();
  const { user } = useAuth();
  const { items: recentlyViewedItems } = useRecentlyViewed();

  // Customer Name State (Personalized "Ijas, still looking for this?" or fallback "Are you still looking for this?")
  const [customerName, setCustomerName] = useState<string | null>(null);

  useEffect(() => {
    // Only accept real human customer names; reject auto-generated placeholders like "Customer 2385", "Customer", "User", etc.
    const isValidCustomerName = (rawName?: string | null): boolean => {
      if (!rawName) return false;
      const trimmed = rawName.trim();
      if (!trimmed) return false;
      const lower = trimmed.toLowerCase();

      if (
        lower.startsWith("customer") ||
        lower.startsWith("user") ||
        lower.startsWith("guest") ||
        lower === "valued customer" ||
        lower === "admin" ||
        lower === "null" ||
        lower === "undefined" ||
        /^\+?\d+$/.test(trimmed)
      ) {
        return false;
      }
      return true;
    };

    const resolveName = () => {
      if (isValidCustomerName(user?.name)) {
        const first = user!.name.trim().split(/\s+/)[0];
        setCustomerName(first.charAt(0).toUpperCase() + first.slice(1).toLowerCase());
        return;
      }
      if (typeof window !== "undefined") {
        try {
          const candidates = [
            localStorage.getItem("vittal_customer_name"),
            localStorage.getItem("customer_name"),
            localStorage.getItem("fastrr_customer_name"),
            localStorage.getItem("zupe_checkout_name"),
            localStorage.getItem("user_name"),
          ];
          for (const c of candidates) {
            if (isValidCustomerName(c)) {
              const first = c!.trim().split(/\s+/)[0];
              setCustomerName(first.charAt(0).toUpperCase() + first.slice(1).toLowerCase());
              return;
            }
          }
          const session = localStorage.getItem("zp_user_session");
          if (session) {
            const parsed = JSON.parse(session);
            if (isValidCustomerName(parsed?.name)) {
              const first = parsed.name.trim().split(/\s+/)[0];
              setCustomerName(first.charAt(0).toUpperCase() + first.slice(1).toLowerCase());
              return;
            }
          }
        } catch {}
      }
      setCustomerName(null);
    };

    resolveName();
    window.addEventListener("storage", resolveName);
    return () => window.removeEventListener("storage", resolveName);
  }, [user?.name]);

  // Combined product list for "Still Looking For These?" (recently viewed + top purchased suggestions >= 8 items)
  const stillLookingProducts = useMemo(() => {
    const list: Array<{
      id: string;
      slug: string;
      name: string;
      price: number;
      mrp: number;
      image: string;
      badge?: string;
    }> = [];
    const seen = new Set<string>();

    // 1. Prioritize customer's recently viewed products (from search or detail pages)
    if (Array.isArray(recentlyViewedItems) && recentlyViewedItems.length > 0) {
      for (const item of recentlyViewedItems) {
        const id = item.id || item.slug || "";
        if (!id || seen.has(id)) continue;
        seen.add(id);
        list.push({
          id,
          slug: item.slug || id,
          name: item.name,
          price: item.price || 999,
          mrp: item.mrp && item.mrp > (item.price || 999) ? item.mrp : Math.round((item.price || 999) * 1.3),
          image: item.poster_image || "/vittal-digital-logo.png",
          badge: item.badge || "Recently Viewed",
        });
      }
    }

    // 2. Supplement with top-purchased flagship suggestions so there are always at least 8 products
    const topPurchased = [
      {
        id: "airpods-pro-2",
        slug: "airpods-pro-2",
        name: "Apple AirPods Pro (2nd Gen)",
        price: 19990,
        mrp: 28990,
        image: "/vittal/products/airpods-pro-gallery-1.jpg",
        badge: "Top Seller",
      },
      {
        id: "smart-watch-pro",
        slug: "smart-watch-pro",
        name: "Smart Watch Pro AMOLED",
        price: 5999,
        mrp: 7999,
        image: "/vittal/smart-watch-pro.png",
        badge: "Trending",
      },
      {
        id: "wireless-earbuds",
        slug: "wireless-earbuds",
        name: "Wireless Earbuds Hybrid ANC",
        price: 2999,
        mrp: 3999,
        image: "/vittal/wireless-earbuds.png",
        badge: "Deal",
      },
      {
        id: "portable-bluetooth-speaker",
        slug: "portable-bluetooth-speaker",
        name: "Portable Bluetooth Speaker 24W",
        price: 3999,
        mrp: 4999,
        image: "/vittal/portable-bluetooth-speaker.png",
        badge: "Top Seller",
      },
      {
        id: "compact-power-bank",
        slug: "compact-power-bank",
        name: "Compact Power Bank 10000mAh",
        price: 1499,
        mrp: 2499,
        image: "/vittal/compact-power-bank.png",
        badge: "Fast Charge",
      },
      {
        id: "galaxy-tab-s9",
        slug: "galaxy-tab-s9",
        name: "Samsung Galaxy Tab S9 (12.4\")",
        price: 64999,
        mrp: 81999,
        image: "/vittal/products/galaxy-tabs9.jpg",
        badge: "Flagship",
      },
      {
        id: "victus-15",
        slug: "victus-15",
        name: "HP Victus 15 Gaming Laptop",
        price: 58990,
        mrp: 74990,
        image: "/vittal/products/victus-15.jpg",
        badge: "Best Deal",
      },
      {
        id: "sony-wh1000xm5",
        slug: "sony-wh1000xm5",
        name: "Sony WH-1000XM5 ANC",
        price: 26990,
        mrp: 34990,
        image: "/vittal/products/airpods-max-black-stage-trans.png",
      },
      {
        id: "dualsense-ps5",
        slug: "dualsense-ps5",
        name: "PS5 DualSense Controller",
        price: 4799,
        mrp: 7490,
        image: "/vittal/products/ps5-controller.jpg",
      },
      {
        id: "iphone-15-128",
        slug: "iphone-15-128",
        name: "iPhone 15 (128GB)",
        price: 62990,
        mrp: 92990,
        image: "/vittal/products/iphone-15.jpg",
      },
    ];

    for (const p of topPurchased) {
      if (list.length >= 10) break;
      if (!seen.has(p.id) && !seen.has(p.slug)) {
        seen.add(p.id);
        list.push(p);
      }
    }

    return list;
  }, [recentlyViewedItems]);

  // Carousel ref & auto-slide state
  const stillLookingTrackRef = useRef<HTMLDivElement>(null);
  const [isStillLookingHovered, setIsStillLookingHovered] = useState(false);

  const scrollStillLookingNext = useCallback(() => {
    const track = stillLookingTrackRef.current;
    if (!track) return;
    const firstChild = track.firstElementChild as HTMLElement | null;
    if (!firstChild) return;

    const gap = 12;
    const step = firstChild.offsetWidth + gap;
    const maxScroll = track.scrollWidth - track.clientWidth;

    if (track.scrollLeft + step >= maxScroll - 8) {
      track.scrollTo({ left: 0, behavior: "smooth" });
    } else {
      track.scrollBy({ left: step, behavior: "smooth" });
    }
  }, []);

  const scrollStillLookingPrev = useCallback(() => {
    const track = stillLookingTrackRef.current;
    if (!track) return;
    const firstChild = track.firstElementChild as HTMLElement | null;
    if (!firstChild) return;

    const gap = 12;
    const step = firstChild.offsetWidth + gap;

    if (track.scrollLeft <= 8) {
      const maxScroll = track.scrollWidth - track.clientWidth;
      track.scrollTo({ left: maxScroll, behavior: "smooth" });
    } else {
      track.scrollBy({ left: -step, behavior: "smooth" });
    }
  }, []);

  // Auto-scroll every 5 seconds (left side's product slides out, new product enters from right)
  useEffect(() => {
    if (isStillLookingHovered) return;

    const timer = setInterval(() => {
      scrollStillLookingNext();
    }, 5000);

    return () => clearInterval(timer);
  }, [isStillLookingHovered, scrollStillLookingNext]);

  const products =
    initialProducts && initialProducts.length > 0
      ? initialProducts
      : DEFAULT_PRODUCTS;

  const syncedCategories = useSyncedStoreCategories();
  const visiblePillCategories = useMemo(
    () => syncedCategories.filter((c) => c.active !== false && c.showInPills !== false && !isAllCategoryItem(c)),
    [syncedCategories]
  );

  // Mobile 3-Card Promo Carousel auto-slides every 3 seconds (came from right side)
  const [promoSlide, setPromoSlide] = useState(0);
  // Promo 3-Cards Dynamic State (customizable via Admin Website Content)
  const [promoCards, setPromoCards] = useState<StorefrontPromoCard[]>(PROMO_CARDS);

  useEffect(() => {
    async function fetchPromoBanners() {
      try {
        const res = await fetch("/api/content/promo-banners");
        const data = await res.json();
        if (data.success && Array.isArray(data.banners) && data.banners.length === 3) {
          setPromoCards(
            data.banners.map((b: any, idx: number) => ({
              id: b.id || `card-${idx + 1}`,
              badge: b.badge || PROMO_CARDS[idx].badge,
              badgeBg: b.badgeBg || "#061B2B",
              badgeText: b.badgeText || "#FFFFFF",
              titleLine1: b.titleLine1 || PROMO_CARDS[idx].titleLine1,
              titleLine2: b.titleLine2 || PROMO_CARDS[idx].titleLine2,
              subtitle: b.subtitle || PROMO_CARDS[idx].subtitle,
              link: b.ctaLink || b.link || PROMO_CARDS[idx].link,
              ctaText: b.ctaText || "Shop Now",
              btnBgColor: b.btnBgColor || "#27AAE1",
              btnTextColor: b.btnTextColor || "#FFFFFF",
              image: b.image || b.image1 || PROMO_CARDS[idx].image,
              imageAlt: b.imageAlt || PROMO_CARDS[idx].imageAlt,
              imageClass: b.imageClass || PROMO_CARDS[idx].imageClass,
              imageScale: typeof b.imageScale === "number" ? b.imageScale : 100,
              bgGradient:
                b.bgGradient || b.bgColor || PROMO_CARDS[idx].bgGradient,
              textColor: b.textColor || "#061B2B",
              subtitleColor: b.subtitleColor || "#475569",
            }))
          );
        }
      } catch (err) {
        console.warn("Could not fetch customized promo banners, using defaults:", err);
      }
    }
    fetchPromoBanners();
  }, []);

  // Middle 3 Promo feature cards auto-slide on mobile every 3 seconds
  const [midPromoSlide, setMidPromoSlide] = useState(0);
  const [midPromoCards, setMidPromoCards] = useState<StorefrontMidPromoCard[]>(MID_PROMO_CARDS);

  useEffect(() => {
    async function fetchMidPromoCards() {
      try {
        const res = await fetch("/api/content/mid-promo-banners");
        const data = await res.json();
        if (data.success && Array.isArray(data.cards) && data.cards.length === 3) {
          setMidPromoCards(
            data.cards.map((c: any, idx: number) => ({
              id: c.id || MID_PROMO_CARDS[idx].id,
              badge: c.badge || MID_PROMO_CARDS[idx].badge,
              titleLine1: c.titleLine1 || MID_PROMO_CARDS[idx].titleLine1,
              titleLine2: c.titleLine2 || MID_PROMO_CARDS[idx].titleLine2,
              subtitle: c.subtitle || MID_PROMO_CARDS[idx].subtitle,
              theme: c.theme || MID_PROMO_CARDS[idx].theme || "light",
              bgColor: c.bgColor,
              bgGradient: c.bgGradient || c.bgColor,
              textColor: c.textColor,
              subtitleColor: c.subtitleColor,
              ctaType: c.ctaType || MID_PROMO_CARDS[idx].ctaType || "button",
              ctaText: c.ctaText || MID_PROMO_CARDS[idx].ctaText || "Shop Now",
              ctaLink: c.ctaLink || MID_PROMO_CARDS[idx].ctaLink,
              btnBgColor: c.btnBgColor || "#27AAE1",
              btnTextColor: c.btnTextColor || "#FFFFFF",
              priceText: c.priceText || MID_PROMO_CARDS[idx].priceText || "₹799",
              priceColor: c.priceColor,
              badgeText: c.badgeText || MID_PROMO_CARDS[idx].badgeText || "Up to 30% Off",
              badgeBgColor: c.badgeBgColor || "#27AAE1",
              badgeTextColor: c.badgeTextColor || "#FFFFFF",
              image: c.image || MID_PROMO_CARDS[idx].image,
              imageAlt: c.imageAlt || MID_PROMO_CARDS[idx].imageAlt,
              imageBg: c.imageBg || "#FFFFFF",
              imageScale: typeof c.imageScale === "number" ? c.imageScale : 100,
            }))
          );
        }
      } catch (err) {
        console.warn("Could not fetch customized middle promo cards, using defaults:", err);
      }
    }
    fetchMidPromoCards();
  }, []);

  // Showcase Collections Dynamic State (customizable via Admin Website Content -> Showcase Collections)
  const [showcaseConfig, setShowcaseConfig] = useState<ShowcaseCollectionsConfig | null>(null);

  useEffect(() => {
    async function fetchShowcaseCollections() {
      try {
        const res = await fetch("/api/content/showcase", { cache: "no-store" });
        const data = await res.json();
        if (data.success && data.collections) {
          setShowcaseConfig(data.collections);
        }
      } catch (err) {
        console.warn("Could not fetch customized showcase collections, using defaults:", err);
      }
    }
    fetchShowcaseCollections();
  }, []);

  // Section 8 Collection Banner Dynamic State (customizable via Admin Website Content -> Collection Banner)
  const [collectionBanner, setCollectionBanner] = useState<CollectionBannerConfig>({
    active: true,
    showBadge: true,
    badgeText: "NEW COLLECTION",
    badgeBgColor: "rgba(39, 170, 225, 0.2)",
    badgeTextColor: "#CFEAF9",
    badgeBorderColor: "rgba(39, 170, 225, 0.4)",
    titleLine1: "Up to 30% Off",
    titleLine2: "Instant Discount",
    subtitle: "Laptops, Tablets, Smartphones, Accessories & More",
    ctaText: "Shop the Collection",
    ctaLink: "/products",
    bgGradient: "linear-gradient(90deg, #061B2B 0%, #0B2A43 50%, #171C24 100%)",
    textColor: "#FFFFFF",
    subtitleColor: "rgba(207, 234, 249, 0.85)",
    btnBgColor: "#27AAE1",
    btnTextColor: "#FFFFFF",
    image: "/vittal/products/bottom-banner-devices-transparent.png",
    imageAlt: "Electronics Collection",
    imageScale: 100,
  });

  useEffect(() => {
    async function fetchCollectionBanner() {
      try {
        const res = await fetch("/api/content/collection-banner", { cache: "no-store" });
        const data = await res.json();
        if (data.success && data.banner) {
          setCollectionBanner(data.banner);
        }
      } catch (err) {
        console.warn("Could not fetch customized collection banner, using default:", err);
      }
    }
    fetchCollectionBanner();
  }, []);

  // Resolve Showcase 1: Today's Featured Deals
  const featuredDealCards = useMemo(() => {
    const ids = showcaseConfig?.featuredDealsProductIds;
    if (!Array.isArray(ids) || ids.length === 0) {
      return FEATURED_DEALS;
    }
    const resolved = ids
      .map((id) => {
        const p = products.find((item) => item.id === id || item.slug === id);
        if (p) {
          const mrp = p.mrp && p.mrp > p.price ? p.mrp : Math.round(p.price * 1.25);
          const discount = mrp > p.price ? Math.round(((mrp - p.price) / mrp) * 100) : 0;
          return {
            id: p.id,
            slug: p.slug || p.id,
            name: p.name,
            price: p.price,
            mrp,
            discount,
            rating: (p.review_count ?? 0) > 0 ? Number(Number(p.rating || 0).toFixed(1)) : 0,
            reviews: String(p.review_count ?? 0),
            image: p.poster_image || "/vittal-digital-logo.png",
          };
        }
        const fallback = FEATURED_DEALS.find((f) => f.id === id);
        return fallback ? { ...fallback, slug: fallback.id } : null;
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    return resolved.length > 0 ? resolved : FEATURED_DEALS;
  }, [showcaseConfig, products]);

  // Resolve Showcase 2: Trending This Week (Left 4 + Right 4 + Center Big Card)
  const { trendingLeftCards, trendingRightCards, customSpotlightProduct } = useMemo(() => {
    const normalizeSmallCard = (id: string) => {
      const p = products.find((item) => item.id === id || item.slug === id);
      if (p) {
        const mrp = p.mrp && p.mrp > p.price ? p.mrp : Math.round(p.price * 1.25);
        const discount = mrp > p.price ? Math.round(((mrp - p.price) / mrp) * 100) : 15;
        return {
          id: p.id,
          name: p.name,
          price: p.price,
          mrp,
          discount,
          rating: (p.review_count ?? 0) > 0 ? Number(Number(p.rating || 0).toFixed(1)) : 0,
          reviews: Number(p.review_count ?? 0).toLocaleString("en-IN"),
          image: p.poster_image || "/vittal-digital-logo.png",
        };
      }
      return (
        TRENDING_LEFT.find((item) => item.id === id) ||
        TRENDING_RIGHT.find((item) => item.id === id) ||
        null
      );
    };

    const rawTrendingIds = showcaseConfig?.trendingProductIds;
    let leftCards = TRENDING_LEFT.map((item) => normalizeSmallCard(item.id) || item);
    let rightCards = TRENDING_RIGHT.map((item) => normalizeSmallCard(item.id) || item);

    if (Array.isArray(rawTrendingIds) && rawTrendingIds.length > 0) {
      const resolved = rawTrendingIds
        .map(normalizeSmallCard)
        .filter((x): x is NonNullable<typeof x> => Boolean(x));
      if (resolved.length > 0) {
        leftCards = resolved.slice(0, 4);
        rightCards = resolved.slice(4, 8);
      }
    }

    const spotlightId = showcaseConfig?.trendingSpotlightProductId?.trim();
    const resolvedSpotlight =
      spotlightId && spotlightId !== "airpods-max-pink"
        ? products.find((item) => item.id === spotlightId || item.slug === spotlightId) || null
        : null;

    return {
      trendingLeftCards: leftCards,
      trendingRightCards: rightCards,
      customSpotlightProduct: resolvedSpotlight,
    };
  }, [showcaseConfig, products]);

  // Resolve Showcase 3: Explore All Products
  const exploreDisplayProducts = useMemo(() => {
    if (!products || products.length === 0) return [];
    if (!showcaseConfig) return products;
    if (showcaseConfig.exploreSelectAll) {
      return products;
    }
    const ids = showcaseConfig.exploreAllProductIds;
    if (Array.isArray(ids) && ids.length > 0) {
      const mapped = ids
        .map((id) => products.find((p) => p.id === id || p.slug === id))
        .filter((x): x is Product => Boolean(x));
      if (mapped.length > 0) return mapped;
    }
    return products.slice(0, 15);
  }, [showcaseConfig, products]);

  // Auto-slide middle 3 promo cards on mobile every 3 seconds
  useEffect(() => {
    const midTimer = setInterval(() => {
      setMidPromoSlide((prev) => (prev + 1) % midPromoCards.length);
    }, 3000);
    return () => clearInterval(midTimer);
  }, [midPromoCards.length]);

  // Countdown timer state matching reference: [06] : [15] : [48]
  const [timeLeft, setTimeLeft] = useState({ hours: 6, minutes: 15, seconds: 48 });
  // Trending tab state
  const [activeTrendTab, setActiveTrendTab] = useState("Best Seller");
  // Local quick wishlist tracker
  const [localWishlist, setLocalWishlist] = useState<Set<string>>(new Set());

  // Center Spotlight AirPods Max color carousel (auto-switches every 3 seconds from right)
  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const [isSpotlightPaused, setIsSpotlightPaused] = useState(false);

  const categoryScrollRef = useRef<HTMLDivElement>(null);

  // Auto-slide mobile promo cards every 3 seconds
  useEffect(() => {
    const promoTimer = setInterval(() => {
      setPromoSlide((prev) => (prev + 1) % promoCards.length);
    }, 3000);
    return () => clearInterval(promoTimer);
  }, [promoCards.length]);

  // Auto-slide center AirPods Max spotlight colors every 3 seconds
  useEffect(() => {
    if (isSpotlightPaused) return;
    const spotlightTimer = setInterval(() => {
      setSpotlightIndex((prev) => (prev + 1) % SPOTLIGHT_VARIANTS.length);
    }, 3000);
    return () => clearInterval(spotlightTimer);
  }, [isSpotlightPaused]);

  // Countdown timer
  useEffect(() => {
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev.seconds > 0) return { ...prev, seconds: prev.seconds - 1 };
        if (prev.minutes > 0) return { ...prev, minutes: prev.minutes - 1, seconds: 59 };
        if (prev.hours > 0) return { hours: prev.hours - 1, minutes: 59, seconds: 59 };
        return { hours: 6, minutes: 15, seconds: 48 };
      });
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const handleToggleWishlist = (id: string, name: string, price: number, image: string) => {
    setLocalWishlist((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    try {
      toggleWishlistContext({
        id,
        name,
        price,
        mrp: price * 1.3,
        poster_image: image,
        category: "Electronics",
        in_stock: 1,
      } as any);
    } catch {}
  };

  const handleAddToCart = (product: {
    id: string;
    name: string;
    price: number;
    mrp: number;
    image: string;
  }) => {
    addItem(
      {
        id: product.id,
        slug: product.id,
        name: product.name,
        price: product.price,
        mrp: product.mrp,
        offer_price: product.price,
        stock_count: 50,
        poster_image: product.image,
        in_stock: 1,
        category: "Electronics",
        tagline: "100% Genuine Product",
        description: "",
      },
      1
    );
    openCart();
  };

  const handleBuyNow = (product: Product | VittalDigitalProduct) => {
    const variantId = product.id;
    const price = product.price;
    const name = product.name;
    const image =
      "poster_image" in product ? product.poster_image : product.image;

    addItem(
      {
        id: variantId,
        slug: "slug" in product ? product.slug : variantId,
        name,
        price,
        mrp: product.mrp,
        offer_price: price,
        stock_count: 50,
        poster_image: image,
        in_stock: 1,
        category: "category" in product ? product.category : "Electronics",
        tagline: "100% Genuine Product",
        description: "",
      },
      1
    );

    try {
      launchFastrrCheckout([
        { id: variantId, name, price, quantity: 1, image },
      ]);
    } catch {
      router.push(`/checkout?productId=${variantId}&qty=1`);
    }
  };

  const scrollCategories = (dir: "left" | "right") => {
    if (!categoryScrollRef.current) return;
    categoryScrollRef.current.scrollBy({
      left: dir === "right" ? 320 : -320,
      behavior: "smooth",
    });
  };

  const currentSpotlight = SPOTLIGHT_VARIANTS[spotlightIndex];

  return (
    <div className="bg-[#FFFFFF] text-slate-900 font-sans min-h-screen">
      {/* ===================================================================== */}
      {/* SECTION 1: CATEGORY CAPSULE BAR                                       */}
      {/* ===================================================================== */}
      <section className="relative z-20 max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 pt-3 sm:pt-4 mb-1.5 sm:mb-2">
        <div className="bg-white rounded-2xl shadow-lg border border-slate-200/80 py-2 sm:py-2.5 px-3 sm:px-6 flex items-center justify-between">
          <div
            ref={categoryScrollRef}
            className="flex items-center justify-between gap-3 sm:gap-5 overflow-x-auto scrollbar-hide py-0.5 w-full"
            style={{ scrollbarWidth: "none" }}
          >
            {visiblePillCategories.map((cat) => {
              const shapeClass = cat.iconShape === "square" ? "rounded-xl" : "rounded-full";
              return (
                <Link
                  key={cat.id || cat.name}
                  href={resolveCategoryHref(cat)}
                  className="flex flex-col items-center gap-1 group min-w-[70px] sm:min-w-[90px] shrink-0 text-center flex-1"
                >
                  <div className={`w-8 h-8 sm:w-10 sm:h-10 ${shapeClass} overflow-hidden bg-[#F4F7FA] border border-slate-100 group-hover:border-[#27AAE1] group-hover:bg-[#CFEAF9]/50 flex items-center justify-center transition-all group-hover:scale-105 shadow-xs`}>
                    <span className="flex items-center justify-center [&>svg]:w-4 [&>svg]:h-4 sm:[&>svg]:w-4.5 sm:[&>svg]:h-4.5 text-[#061B2B] group-hover:text-[#27AAE1] transition-colors">
                      {renderIconOrCustom({
                        iconName: cat.icon,
                        customIcon: cat.customIcon,
                        iconSize: cat.iconSize || 85,
                        fallbackName: cat.name,
                      })}
                    </span>
                  </div>
                  <span className="text-[10px] sm:text-[11px] font-semibold text-slate-700 group-hover:text-[#27AAE1] leading-tight max-w-[85px]">
                    {cat.name}
                  </span>
                </Link>
              );
            })}
          </div>

          {/* Right Chevron Button */}
          <button
            onClick={() => scrollCategories("right")}
            className="hidden md:flex shrink-0 ml-3 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#061B2B] hover:bg-[#27AAE1] text-white items-center justify-center shadow-md transition-colors"
            aria-label="Scroll categories right"
          >
            <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* SECTION 3: THREE-COLUMN PROMO BANNERS (Auto-sliding Carousel on Mobile) */}
      {/* ===================================================================== */}
      <section className="max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 pt-1 sm:pt-1.5 pb-2 sm:pb-3">
        {/* Desktop View: All 3 cards side-by-side in 3-column grid */}
        <div className="hidden md:grid md:grid-cols-3 gap-6">
          {promoCards.map((card) => {
            const hasCustomBg = card.bgGradient?.includes("gradient") || card.bgGradient?.startsWith("#") || card.bgColor;
            return (
              <div
                key={card.id}
                style={{
                  background: hasCustomBg ? (card.bgGradient || card.bgColor) : undefined,
                }}
                className={`group relative rounded-2xl overflow-hidden ${!hasCustomBg ? card.bgGradient : ""} border border-slate-200/70 p-6 sm:p-7 flex flex-col justify-between min-h-[240px] shadow-sm hover:shadow-lg transition-all duration-300`}
              >
                <div className="z-10 max-w-[210px]">
                  <span
                    style={{
                      backgroundColor: card.badgeBg || "#061B2B",
                      color: card.badgeText || "#FFFFFF",
                    }}
                    className="text-[10px] font-bold tracking-wider uppercase px-2.5 py-1 rounded shadow-xs inline-block mb-2"
                  >
                    {card.badge}
                  </span>
                  <h3
                    style={{ color: card.textColor || "#061B2B" }}
                    className="text-xl sm:text-2xl font-bold leading-tight mt-1"
                  >
                    {card.titleLine1}
                    {card.titleLine2 ? (
                      <>
                        <br />
                        {card.titleLine2}
                      </>
                    ) : null}
                  </h3>
                  <p
                    style={{ color: card.subtitleColor || "#475569" }}
                    className="text-xs font-medium mt-1"
                  >
                    {card.subtitle}
                  </p>
                  <Link
                    href={card.link}
                    style={{
                      backgroundColor: card.btnBgColor || "#27AAE1",
                      color: card.btnTextColor || "#FFFFFF",
                    }}
                    className="inline-flex items-center gap-1.5 mt-5 font-bold text-xs px-4 py-2.5 rounded-md transition-colors shadow-sm hover:opacity-90 active:scale-95"
                  >
                    <span>{card.ctaText || "Shop Now"}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
                <div className={`absolute right-3 bottom-2 ${card.imageClass} z-0 transition-transform duration-300 ease-out group-hover:-translate-y-2.5 group-hover:scale-105`}>
                  <Image
                    src={card.image}
                    alt={card.imageAlt || card.titleLine1 || "Promo product"}
                    fill
                    style={{ transform: card.imageScale ? `scale(${card.imageScale / 100})` : undefined }}
                    className="object-contain object-bottom-right drop-shadow-md group-hover:drop-shadow-xl transition-all duration-300"
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Mobile View: Single card position with 3-second auto-slide animation from the right */}
        <div className="block md:hidden">
          <div className="relative w-full overflow-hidden rounded-2xl min-h-[220px]">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={promoSlide}
                initial={{ x: "100%", opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: "-100%", opacity: 0 }}
                transition={{ duration: 0.55, ease: [0.25, 1, 0.5, 1] }}
                className="w-full"
              >
                {(() => {
                  const currentCard = promoCards[promoSlide] || promoCards[0];
                  const hasCustomBg = currentCard.bgGradient?.includes("gradient") || currentCard.bgGradient?.startsWith("#") || currentCard.bgColor;
                  return (
                    <div
                      style={{
                        background: hasCustomBg ? (currentCard.bgGradient || currentCard.bgColor) : undefined,
                      }}
                      className={`relative rounded-2xl overflow-hidden ${!hasCustomBg ? currentCard.bgGradient : ""} border border-slate-200/70 p-6 flex flex-col justify-between min-h-[220px] shadow-sm`}
                    >
                      <div className="z-10 max-w-[200px]">
                        <span
                          style={{
                            backgroundColor: currentCard.badgeBg || "#061B2B",
                            color: currentCard.badgeText || "#FFFFFF",
                          }}
                          className="text-[10px] font-bold tracking-wider uppercase px-2.5 py-1 rounded shadow-xs inline-block mb-2"
                        >
                          {currentCard.badge}
                        </span>
                        <h3
                          style={{ color: currentCard.textColor || "#061B2B" }}
                          className="text-xl font-bold leading-tight mt-1"
                        >
                          {currentCard.titleLine1}
                          {currentCard.titleLine2 ? (
                            <>
                              <br />
                              {currentCard.titleLine2}
                            </>
                          ) : null}
                        </h3>
                        <p
                          style={{ color: currentCard.subtitleColor || "#475569" }}
                          className="text-xs font-medium mt-1"
                        >
                          {currentCard.subtitle}
                        </p>
                        <Link
                          href={currentCard.link}
                          style={{
                            backgroundColor: currentCard.btnBgColor || "#27AAE1",
                            color: currentCard.btnTextColor || "#FFFFFF",
                          }}
                          className="inline-flex items-center gap-1.5 mt-4 font-bold text-xs px-4 py-2 rounded-md transition-colors shadow-sm hover:opacity-90 active:scale-95"
                        >
                          <span>{currentCard.ctaText || "Shop Now"}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                      <div
                        className={`absolute right-3 bottom-2 ${currentCard.imageClass} z-0`}
                      >
                        <Image
                          src={currentCard.image}
                          alt={currentCard.imageAlt || currentCard.titleLine1 || "Promo product"}
                          fill
                          priority
                          style={{ transform: currentCard.imageScale ? `scale(${currentCard.imageScale / 100})` : undefined }}
                          className="object-contain object-bottom-right drop-shadow-md"
                        />
                      </div>
                    </div>
                  );
                })()}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Mobile Dots Indicator (3 dots for 3 cards) */}
          <div className="flex items-center justify-center gap-2 mt-2">
            {promoCards.map((_, idx) => (
              <button
                key={idx}
                onClick={() => setPromoSlide(idx)}
                className={`transition-all duration-300 rounded-full ${
                  idx === promoSlide
                    ? "bg-[#27AAE1] w-6 h-1.5"
                    : "bg-slate-300 hover:bg-slate-400 w-1.5 h-1.5"
                }`}
                aria-label={`Go to promo card ${idx + 1}`}
              />
            ))}
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* SECTION 4: STILL LOOKING FOR THIS? (Personalized Product Carousel)    */}
      {/* Mobile: 3 cards + 25% of 4th; Desktop: 6 cards + 25% of 7th in 1 row   */}
      {/* ===================================================================== */}
      <section className="max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 pt-1 pb-2 sm:pt-1.5 sm:pb-2.5">
        <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-gradient-to-r from-[#061B2B] via-[#0A273F] to-[#171C24] p-3 sm:p-4 lg:py-3.5 lg:px-5 shadow-xl border border-white/10">
          {/* Ambient decorative glowing lights */}
          <div className="absolute -top-16 -right-16 w-56 h-56 bg-[#27AAE1]/20 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-16 -left-16 w-56 h-56 bg-[#5CC9FF]/15 rounded-full blur-3xl pointer-events-none" />

          {/* Banner Header (Star icon removed as requested) */}
          <div className="relative z-10 flex items-center justify-between gap-3 mb-2.5 sm:mb-3">
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base lg:text-lg font-bold text-white tracking-tight truncate">
                {customerName ? (
                  <>
                    <span className="text-[#5CC9FF] font-black">{customerName}</span>, still looking for this?
                  </>
                ) : (
                  "Are you still looking for this?"
                )}
              </h2>
              <p className="text-[11px] sm:text-xs text-[#CFEAF9]/80 font-medium hidden sm:block mt-0.5">
                Handpicked favorites based on your browsing and trending electronics
              </p>
            </div>

            {/* Right Controls */}
            <div className="flex items-center gap-2 shrink-0">
              <Link
                href="/products"
                className="text-[11px] sm:text-xs font-semibold text-[#5CC9FF] hover:text-[#CFEAF9] flex items-center gap-1 transition-colors px-2 py-1 rounded-md hover:bg-white/10"
              >
                <span>View All</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <div className="hidden sm:flex items-center gap-1.5 ml-1">
                <button
                  onClick={scrollStillLookingPrev}
                  className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white/10 hover:bg-white/20 active:bg-white/30 text-white flex items-center justify-center transition-all border border-white/15 cursor-pointer"
                  aria-label="Previous products"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={scrollStillLookingNext}
                  className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white/10 hover:bg-white/20 active:bg-white/30 text-white flex items-center justify-center transition-all border border-white/15 cursor-pointer"
                  aria-label="Next products"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Product Carousel Track: 3 + 25% on mobile, 6 + 25% on desktop */}
          <div
            ref={stillLookingTrackRef}
            onMouseEnter={() => setIsStillLookingHovered(true)}
            onMouseLeave={() => setIsStillLookingHovered(false)}
            onTouchStart={() => setIsStillLookingHovered(true)}
            onTouchEnd={() => setIsStillLookingHovered(false)}
            className="relative z-10 flex items-stretch gap-2.5 overflow-x-auto scrollbar-hide py-1 snap-x select-none"
            style={{
              scrollbarWidth: "none",
              msOverflowStyle: "none",
              WebkitOverflowScrolling: "touch",
            }}
          >
            {stillLookingProducts.map((item, idx) => (
              <Link
                key={`${item.id}-${idx}`}
                href={`/products/${item.slug || item.id}`}
                onClick={() => {
                  try {
                    addRecentlyViewed({
                      id: item.id,
                      slug: item.slug,
                      name: item.name,
                      price: item.price,
                      mrp: item.mrp,
                      poster_image: item.image,
                      category: "Electronics",
                    });
                  } catch {}
                }}
                className="shrink-0 snap-start bg-white rounded-xl sm:rounded-2xl p-2 sm:p-2.5 shadow-sm hover:shadow-md transition-all duration-300 border border-slate-100 flex flex-col justify-between group hover:-translate-y-0.5 cursor-pointer w-[calc((100%-25px)/3.25)] sm:w-[calc((100%-35px)/4.25)] md:w-[calc((100%-45px)/5.25)] lg:w-[calc((100%-60px)/6.25)]"
              >
                {/* Product Image (Badges removed as requested) */}
                <div className="relative w-full aspect-square rounded-lg bg-slate-50/90 mb-1.5 flex items-center justify-center overflow-hidden">
                  <Image
                    src={item.image}
                    alt={item.name}
                    fill
                    sizes="(max-width: 640px) 33vw, (max-width: 1024px) 25vw, 180px"
                    className="object-contain p-1 sm:p-1.5 group-hover:scale-105 transition-transform duration-300"
                  />
                </div>

                {/* Product Title (clamped like reference) */}
                <h3 className="text-[#171C24] font-semibold text-[11px] sm:text-xs leading-tight line-clamp-1 mb-1 group-hover:text-[#27AAE1] transition-colors">
                  {item.name}
                </h3>

                {/* Product Price & Action */}
                <div className="flex items-center justify-between gap-1 mt-auto pt-0.5">
                  <div className="flex items-baseline gap-1">
                    <span className="text-[12px] sm:text-sm font-bold text-[#061B2B] tracking-tight">
                      ₹{item.price.toLocaleString("en-IN")}
                    </span>
                    {item.mrp > item.price && (
                      <span className="text-[9px] sm:text-[10px] text-slate-400 line-through hidden xs:inline">
                        ₹{item.mrp.toLocaleString("en-IN")}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] sm:text-[11px] font-semibold text-[#27AAE1] group-hover:text-[#061B2B] flex items-center gap-0.5 shrink-0 group-hover:translate-x-0.5 transition-transform">
                    <span>View</span>
                    <ArrowRight className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      
      {/* ===================================================================== */}
      {/* SECTION 5: TODAY'S FEATURED DEALS (With Vittal Blue Countdown Boxes)  */}
      {/* ===================================================================== */}
      <section className="max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 pt-2.5 sm:pt-3 pb-4 sm:pb-5">
        {/* Section Header: Heading + (Timer & View All Deals beside each other) */}
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 mb-3 sm:mb-3.5 pb-2 border-b border-slate-100">
          <h2 className="text-base sm:text-xl lg:text-2xl font-bold text-slate-900 tracking-tight whitespace-nowrap">
            Today&apos;s Featured Deals
          </h2>

          {/* Countdown Timer & View All Deals positioned right beside each other */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0 flex-nowrap">
            <div className="flex items-center gap-1 text-[10px] sm:text-xs font-bold text-slate-600 bg-[#F4F7FA] px-2 sm:px-2.5 py-1 rounded-lg border border-slate-200 shrink-0">
              <span className="text-slate-500 font-semibold mr-0.5 whitespace-nowrap">Deal Ends In :</span>
              <span className="bg-[#27AAE1] text-white px-1.5 py-0.5 rounded font-bold text-[10px] sm:text-xs min-w-[18px] sm:min-w-[22px] text-center">
                {String(timeLeft.hours).padStart(2, "0")}
              </span>
              <span className="font-bold text-slate-400">:</span>
              <span className="bg-[#27AAE1] text-white px-1.5 py-0.5 rounded font-bold text-[10px] sm:text-xs min-w-[18px] sm:min-w-[22px] text-center">
                {String(timeLeft.minutes).padStart(2, "0")}
              </span>
              <span className="font-bold text-slate-400">:</span>
              <span className="bg-[#27AAE1] text-white px-1.5 py-0.5 rounded font-bold text-[10px] sm:text-xs min-w-[18px] sm:min-w-[22px] text-center">
                {String(timeLeft.seconds).padStart(2, "0")}
              </span>
            </div>

            <Link
              href="/products"
              className="text-[11px] sm:text-xs lg:text-sm font-bold text-[#061B2B] hover:text-[#27AAE1] hover:underline flex items-center gap-1 shrink-0 whitespace-nowrap"
            >
              <span>View All Deals</span>
              <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            </Link>
          </div>
        </div>

        {/* 6 Product Cards Grid: 3 columns on mobile (2 rows of 3 like Flipkart reference), 6 on desktop */}
        <div className="grid grid-cols-3 sm:grid-cols-3 md:grid-cols-6 lg:grid-cols-6 gap-2 sm:gap-3.5 lg:gap-4">
          {featuredDealCards.map((deal) => {
            const dealSlug = "slug" in deal ? deal.slug : deal.id;
            return (
              <Link
                key={deal.id}
                href={`/products/${dealSlug}`}
                onClick={() => {
                  try {
                    addRecentlyViewed({
                      id: deal.id,
                      name: deal.name,
                      price: deal.price,
                      mrp: deal.mrp,
                      poster_image: deal.image,
                      category: "Electronics",
                    });
                  } catch {}
                }}
                className="group flex flex-col cursor-pointer"
              >
                {/* Product Image Container with Rating Pill */}
                <div className="relative w-full aspect-square rounded-xl sm:rounded-2xl bg-[#F6F7F9] p-2 sm:p-3 flex items-center justify-center overflow-hidden border border-slate-100 transition-all duration-200 group-hover:border-slate-300 group-hover:shadow-sm">
                  <Image
                    src={deal.image}
                    alt={deal.name}
                    fill
                    sizes="(max-width: 640px) 33vw, (max-width: 1024px) 25vw, 200px"
                    className="object-contain p-1.5 sm:p-2 group-hover:scale-105 transition-transform duration-300"
                  />

                  {/* Rating Tag in Bottom-Left of Image (matching Flipkart reference) */}
                  <div className="absolute bottom-1.5 left-1.5 bg-white/95 backdrop-blur-xs text-slate-800 text-[10px] sm:text-[11px] font-bold px-1.5 py-0.5 rounded shadow-xs flex items-center gap-0.5 border border-slate-100/80 leading-none">
                    <span>{typeof deal.rating === "number" ? deal.rating.toFixed(1) : deal.rating}</span>
                    <Star className="w-2.5 h-2.5 sm:w-3 sm:h-3 fill-emerald-600 text-emerald-600 inline" />
                  </div>
                </div>

                {/* Product Title (1-line truncate like reference) */}
                  <h3 className="text-slate-800 text-xs sm:text-[13px] font-medium leading-tight truncate mt-1.5 group-hover:text-[#27AAE1] transition-colors">
                  {deal.name}
                </h3>

                {/* Price Row: strikethrough MRP first, then bold Price (matching Flipkart reference) */}
                <div className="flex items-baseline gap-1 sm:gap-1.5 mt-0.5">
                  <span className="text-[10px] sm:text-xs text-slate-400 line-through font-normal">
                    ₹{deal.mrp.toLocaleString("en-IN")}
                  </span>
                  <span className="text-xs sm:text-sm font-bold text-slate-900">
                    ₹{deal.price.toLocaleString("en-IN")}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

            {/* ===================================================================== */}
      {/* SECTION 6: MIDDLE 3 PROMO FEATURE CARDS (Marshall, PowerBank, Console)*/}
      {/* ===================================================================== */}
      <section className="max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 pt-2 pb-2 sm:pt-3 sm:pb-3">
        {/* Desktop View: All 3 cards in responsive 3-column grid */}
        <div className="hidden md:grid md:grid-cols-3 gap-6">
          {midPromoCards.map((card, idx) => {
            const hasCustomBg = card.bgGradient?.includes("gradient") || card.bgGradient?.startsWith("#") || card.bgColor;
            return (
              <div
                key={card.id || idx}
                style={{
                  background: hasCustomBg ? (card.bgGradient || card.bgColor) : undefined,
                }}
                className={`relative rounded-2xl overflow-hidden border border-slate-200/70 ${!hasCustomBg ? (card.cardBg || "bg-gradient-to-br from-[#FFFFFF] via-[#F4F7FA] to-[#E3F3FC] text-[#061B2B]") : ""} ${
                  card.theme === 'dark' ? 'text-white' : 'text-[#061B2B]'
                } p-6 sm:p-7 flex items-center justify-between gap-4 min-h-[175px] shadow-sm hover:shadow-md transition-all group`}
              >
                <div className="z-10 flex-1 max-w-[210px]">
                  <h3
                    style={{ color: card.textColor }}
                    className={`text-lg sm:text-xl font-bold leading-tight ${!card.textColor ? (card.theme === 'dark' ? 'text-white' : 'text-slate-900') : ''}`}
                  >
                    {card.titleLine1} {card.titleLine2}
                  </h3>
                  <p
                    style={{ color: card.subtitleColor }}
                    className={`text-xs mt-1 font-medium ${!card.subtitleColor ? (card.theme === 'dark' ? 'text-[#CFEAF9]' : 'text-slate-500') : ''}`}
                  >
                    {card.subtitle}
                  </p>

                  {card.ctaType === "button" && (
                    <Link
                      href={card.ctaLink}
                      style={{
                        backgroundColor: card.btnBgColor || "#27AAE1",
                        color: card.btnTextColor || "#FFFFFF",
                      }}
                      className="inline-flex items-center gap-1.5 mt-4 font-bold text-xs px-4 py-2 rounded-md transition-colors shadow-xs w-fit hover:opacity-90 active:scale-95"
                    >
                      <span>{card.ctaText || "Shop Now"}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  )}

                  {card.ctaType === "price" && (
                    <Link href={card.ctaLink} className="block mt-3">
                      <p
                        style={{
                          color: card.priceColor || (card.theme === 'dark' ? '#FFFFFF' : '#061B2B'),
                        }}
                        className="text-2xl font-bold hover:text-[#27AAE1] transition-colors"
                      >
                        {card.priceText || "₹799"}
                      </p>
                    </Link>
                  )}

                  {card.ctaType === "badge" && (
                    <Link href={card.ctaLink} className="inline-block mt-3.5">
                      <span
                        style={{
                          backgroundColor: card.badgeBgColor || "#27AAE1",
                          color: card.badgeTextColor || "#FFFFFF",
                        }}
                        className="font-bold text-xs px-3.5 py-1.5 rounded-md inline-block shadow-xs hover:opacity-90 transition-colors"
                      >
                        {card.badgeText || "Up to 30% Off"}
                      </span>
                    </Link>
                  )}
                </div>

                {/* Round-edged white frame containing background-removed product image on plain background */}
                <Link
                  href={card.ctaLink}
                  style={{ backgroundColor: card.imageBg || "#FFFFFF" }}
                  className="relative w-28 h-28 sm:w-32 sm:h-32 rounded-2xl shadow-md border border-slate-100 flex items-center justify-center p-2.5 overflow-hidden shrink-0 group-hover:scale-105 transition-transform"
                >
                  <Image
                    src={card.image}
                    alt={card.imageAlt || card.titleLine1}
                    fill
                    sizes="(max-width: 640px) 112px, 128px"
                    style={{ transform: card.imageScale ? `scale(${card.imageScale / 100})` : undefined }}
                    className="object-contain p-2 drop-shadow-sm transition-transform duration-300 group-hover:scale-105"
                  />
                </Link>
              </div>
            );
          })}
        </div>

        {/* Mobile View: Animated 3-second Auto-Slide Carousel from Right */}
        <div className="md:hidden">
          <div className="relative overflow-hidden rounded-2xl">
            <div
              key={midPromoSlide}
              className="animate-in fade-in slide-in-from-right duration-500"
            >
              {(() => {
                const currentCard = midPromoCards[midPromoSlide] || midPromoCards[0];
                const hasCustomBg = currentCard.bgGradient?.includes("gradient") || currentCard.bgGradient?.startsWith("#") || currentCard.bgColor;
                return (
                  <div
                    style={{
                      background: hasCustomBg ? (currentCard.bgGradient || currentCard.bgColor) : undefined,
                    }}
                    className={`relative rounded-2xl overflow-hidden border border-slate-200/70 ${!hasCustomBg ? (currentCard.cardBg || "bg-gradient-to-br from-[#FFFFFF] via-[#F4F7FA] to-[#E3F3FC] text-[#061B2B]") : ""} ${
                      currentCard.theme === 'dark' ? 'text-white' : 'text-[#061B2B]'
                    } p-5 sm:p-6 flex items-center justify-between gap-3 min-h-[160px] shadow-sm`}
                  >
                    <div className="z-10 flex-1 max-w-[190px]">
                      <h3
                        style={{ color: currentCard.textColor }}
                        className={`text-base font-bold leading-tight ${!currentCard.textColor ? (currentCard.theme === 'dark' ? 'text-white' : 'text-slate-900') : ''}`}
                      >
                        {currentCard.titleLine1} {currentCard.titleLine2}
                      </h3>
                      <p
                        style={{ color: currentCard.subtitleColor }}
                        className={`text-[11px] mt-1 font-medium ${!currentCard.subtitleColor ? (currentCard.theme === 'dark' ? 'text-[#CFEAF9]' : 'text-slate-500') : ''}`}
                      >
                        {currentCard.subtitle}
                      </p>

                      {currentCard.ctaType === "button" && (
                        <Link
                          href={currentCard.ctaLink}
                          style={{
                            backgroundColor: currentCard.btnBgColor || "#27AAE1",
                            color: currentCard.btnTextColor || "#FFFFFF",
                          }}
                          className="inline-flex items-center gap-1.5 mt-3.5 font-bold text-xs px-3.5 py-1.5 rounded-md transition-colors shadow-xs w-fit"
                        >
                          <span>{currentCard.ctaText || "Shop Now"}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      )}

                      {currentCard.ctaType === "price" && (
                        <Link href={currentCard.ctaLink} className="block mt-2.5">
                          <p
                            style={{
                              color: currentCard.priceColor || (currentCard.theme === 'dark' ? '#FFFFFF' : '#061B2B'),
                            }}
                            className="text-xl font-bold"
                          >
                            {currentCard.priceText || "₹799"}
                          </p>
                        </Link>
                      )}

                      {currentCard.ctaType === "badge" && (
                        <Link href={currentCard.ctaLink} className="inline-block mt-3">
                          <span
                            style={{
                              backgroundColor: currentCard.badgeBgColor || "#27AAE1",
                              color: currentCard.badgeTextColor || "#FFFFFF",
                            }}
                            className="font-bold text-xs px-3 py-1 rounded-md inline-block shadow-xs"
                          >
                            {currentCard.badgeText || "Up to 30% Off"}
                          </span>
                        </Link>
                      )}
                    </div>

                    {/* Round-edged white frame in mobile view */}
                    <Link
                      href={currentCard.ctaLink}
                      style={{ backgroundColor: currentCard.imageBg || "#FFFFFF" }}
                      className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-2xl shadow-md border border-slate-100 flex items-center justify-center p-2 overflow-hidden shrink-0"
                    >
                      <Image
                        src={currentCard.image}
                        alt={currentCard.imageAlt || currentCard.titleLine1}
                        fill
                        sizes="96px"
                        style={{ transform: currentCard.imageScale ? `scale(${currentCard.imageScale / 100})` : undefined }}
                        className="object-contain p-1.5 drop-shadow-sm"
                      />
                    </Link>
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Mobile Dots Indicator */}
          <div className="flex items-center justify-center gap-2 mt-2">
            {midPromoCards.map((_, idx) => (
              <button
                key={idx}
                onClick={() => setMidPromoSlide(idx)}
                className={`transition-all duration-300 rounded-full ${
                  idx === midPromoSlide
                    ? "w-6 h-2 bg-[#27AAE1]"
                    : "w-2 h-2 bg-slate-300 hover:bg-slate-400"
                }`}
                aria-label={`Go to promo card ${idx + 1}`}
              />
            ))}
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* SECTION 7: TRENDING THIS WEEK (Asymmetric 3-Column Layout)             */}
      {/* ===================================================================== */}
      <section className="max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 pt-2.5 sm:pt-3 pb-6 sm:pb-8">
        {/* Section Header with Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3.5 sm:mb-4 pb-2 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Zap className="w-5 h-5 text-[#27AAE1] fill-[#27AAE1]" />
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Trending This Week
            </h2>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {TREND_TABS.map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTrendTab(tab)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  activeTrendTab === tab
                    ? "bg-[#061B2B] text-white shadow-sm"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {tab}
              </button>
            ))}
            <Link
              href="/products"
              className="text-xs font-bold text-[#061B2B] hover:text-[#27AAE1] hover:underline flex items-center gap-0.5 ml-2"
            >
              <span>View All</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </div>

        {/* 3 Columns Layout: Left (2x2) | Center (Spotlight) | Right (2x2) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* COLUMN 1: LEFT 2x2 GRID (4 cols in 12-grid) */}
          <div className="lg:col-span-4 grid grid-cols-2 gap-4">
            {trendingLeftCards.map((prod) => (
              <TrendingSmallCard
                key={prod.id}
                prod={prod}
                isFav={localWishlist.has(prod.id) || isInWishlist(prod.id)}
                onToggleWishlist={handleToggleWishlist}
                onAddToCart={handleAddToCart}
              />
            ))}
          </div>

          {/* COLUMN 2: CENTER BIG SPOTLIGHT PRODUCT CARD (4 cols in 12-grid) */}
          {customSpotlightProduct ? (() => {
            const sp = customSpotlightProduct;
            const spMrp = sp.mrp && sp.mrp > sp.price ? sp.mrp : Math.round(sp.price * 1.25);
            const spDiscount = spMrp > sp.price ? Math.round(((spMrp - sp.price) / spMrp) * 100) : 0;
            const spSlug = sp.slug || sp.id;
            return (
              <div className="lg:col-span-4 bg-white border border-slate-200/90 rounded-2xl overflow-hidden hover:shadow-xl transition-shadow flex flex-col justify-between">
                <div className="relative w-full aspect-square overflow-hidden bg-gradient-to-br from-slate-50 via-white to-sky-50/70 p-6 flex items-center justify-center">
                  <Link href={`/products/${spSlug}`} className="block w-full h-full relative">
                    <Image
                      src={sp.poster_image || "/vittal-digital-logo.png"}
                      alt={sp.name}
                      fill
                      priority
                      className="object-contain p-4 hover:scale-105 transition-transform duration-300 drop-shadow-md"
                      sizes="(max-width: 1024px) 100vw, 500px"
                    />
                  </Link>
                  {spDiscount > 0 && (
                    <div className="absolute top-3 left-3 z-10">
                      <span className="bg-[#EF4444] text-white text-[11px] font-bold px-2.5 py-1 rounded-md shadow-sm tracking-wide">
                        -{spDiscount}% OFF
                      </span>
                    </div>
                  )}
                </div>

                <div className="p-5 sm:p-6 flex flex-col flex-1 justify-between bg-white">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <Link href={`/products/${spSlug}`}>
                        <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-snug hover:text-blue-600 transition-colors line-clamp-2">
                          {sp.name}
                        </h3>
                      </Link>
                      {sp.category && (
                        <span className="text-[11px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full shrink-0">
                          {sp.category}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 font-medium mb-2 line-clamp-1">
                      {sp.tagline || "Featured Spotlight Product"}
                    </p>
                    <div className="flex items-center gap-1 mb-3">
                      <Star className="w-3.5 h-3.5 fill-[#FFBE00] text-[#FFBE00]" />
                      <span className="text-xs font-bold text-slate-800">
                        {(sp.review_count ?? 0) > 0 ? Number(sp.rating || 0).toFixed(1) : "0.0"}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        ({(sp.review_count ?? 0).toLocaleString("en-IN")})
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-3.5 border-t border-slate-100">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-lg font-bold text-slate-900">
                        ₹{sp.price.toLocaleString("en-IN")}
                      </span>
                      {spMrp > sp.price && (
                        <span className="text-xs text-slate-400 line-through">
                          ₹{spMrp.toLocaleString("en-IN")}
                        </span>
                      )}
                    </div>
                    <button
                      onClick={() =>
                        handleAddToCart({
                          id: sp.id,
                          name: sp.name,
                          price: sp.price,
                          mrp: spMrp,
                          image: sp.poster_image || "/vittal-digital-logo.png",
                        })
                      }
                      className="bg-[#27AAE1] hover:bg-[#1D96CA] active:bg-[#167EAD] text-white font-bold text-xs px-5 py-2.5 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm cursor-pointer"
                    >
                      <ShoppingCart className="w-3.5 h-3.5 stroke-[2.5]" />
                      <span>Add to Cart</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })() : (
            <div
              className="lg:col-span-4 bg-white border border-slate-200/90 rounded-2xl overflow-hidden hover:shadow-xl transition-shadow flex flex-col justify-between"
              onMouseEnter={() => setIsSpotlightPaused(true)}
              onMouseLeave={() => setIsSpotlightPaused(false)}
            >
              {/* Top Pedestal Graphic Container - Stays fixed in background */}
              <div className="relative w-full aspect-square overflow-hidden bg-[#FFF0F2]">
                {/* STATIONARY STUDIO BACKGROUND & PEDESTAL (Does NOT slide) */}
                <Image
                  src="/vittal/products/airpods-max-pedestal-bg.jpg"
                  alt="Studio Pedestal Display"
                  fill
                  priority
                  className="object-cover pointer-events-none select-none"
                  sizes="(max-width: 1024px) 100vw, 500px"
                />

                {/* MOVING CUTOUT LAYER: automatically switches every 3 seconds from right */}
                <div className="absolute inset-0 overflow-hidden">
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.div
                      key={currentSpotlight.id}
                      initial={{ x: "100%", opacity: 0 }}
                      animate={{ x: 0, opacity: 1 }}
                      exit={{ x: "-100%", opacity: 0 }}
                      transition={{ duration: 0.5, ease: [0.25, 1, 0.5, 1] }}
                      className="absolute inset-0 w-full h-full"
                    >
                      <Link
                        href={`/product/${currentSpotlight.slug}`}
                        className="block w-full h-full relative"
                      >
                        <Image
                          src={currentSpotlight.image}
                          alt={`${currentSpotlight.name} in ${currentSpotlight.colorName}`}
                          fill
                          priority
                          className="object-cover hover:scale-105 transition-transform duration-300 drop-shadow-md"
                          sizes="(max-width: 1024px) 100vw, 500px"
                        />
                      </Link>
                    </motion.div>
                  </AnimatePresence>
                </div>

                {/* Color dots selection pill */}
                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2.5 bg-white/80 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/70 shadow-sm">
                  {SPOTLIGHT_VARIANTS.map((v, idx) => {
                    const isActive = idx === spotlightIndex;
                    return (
                      <button
                        key={v.id}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setSpotlightIndex(idx);
                        }}
                        title={`Switch to ${v.colorName}`}
                        className={`relative flex items-center justify-center transition-all duration-200 rounded-full ${
                          isActive
                            ? "ring-2 ring-offset-1 ring-slate-900 scale-110"
                            : "opacity-70 hover:opacity-100 hover:scale-105"
                        }`}
                        style={{ width: "16px", height: "16px" }}
                      >
                        <span
                          className="w-full h-full rounded-full border border-black/15 shadow-inner block"
                          style={{ backgroundColor: v.swatchColor }}
                        />
                      </button>
                    );
                  })}
                </div>

                {/* Discount Badge */}
                <div className="absolute top-3 left-3 z-10">
                  <span className="bg-[#EF4444] text-white text-[11px] font-bold px-2.5 py-1 rounded-md shadow-sm tracking-wide">
                    -14% OFF
                  </span>
                </div>
              </div>

              {/* Bottom Details & Buy Action */}
              <div className="p-5 sm:p-6 flex flex-col flex-1 justify-between bg-white">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <Link href={`/product/${currentSpotlight.slug}`}>
                      <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-snug hover:text-blue-600 transition-colors">
                        {currentSpotlight.name}
                      </h3>
                    </Link>
                    <span className="text-[11px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full">
                      {currentSpotlight.colorName}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 font-medium mb-2">
                    {currentSpotlight.sub}
                  </p>
                  <div className="flex items-center gap-1 mb-3">
                    <Star className="w-3.5 h-3.5 fill-[#FFBE00] text-[#FFBE00]" />
                    <span className="text-xs font-bold text-slate-800">
                      {currentSpotlight.rating}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      ({currentSpotlight.reviews})
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-3.5 border-t border-slate-100">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-lg font-bold text-slate-900">
                      ₹{currentSpotlight.price.toLocaleString("en-IN")}
                    </span>
                    <span className="text-xs text-slate-400 line-through">
                      ₹{currentSpotlight.mrp.toLocaleString("en-IN")}
                    </span>
                  </div>
                  <button
                    onClick={() =>
                      handleAddToCart({
                        id: currentSpotlight.id,
                        name: `${currentSpotlight.name} (${currentSpotlight.colorName})`,
                        price: currentSpotlight.price,
                        mrp: currentSpotlight.mrp,
                        image: currentSpotlight.image,
                      })
                    }
                    className="bg-[#27AAE1] hover:bg-[#1D96CA] active:bg-[#167EAD] text-white font-bold text-xs px-5 py-2.5 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <ShoppingCart className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>Add to Cart</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* COLUMN 3: RIGHT 2x2 GRID (4 cols in 12-grid) */}
          <div className="lg:col-span-4 grid grid-cols-2 gap-4">
            {trendingRightCards.map((prod) => (
              <TrendingSmallCard
                key={prod.id}
                prod={prod}
                isFav={localWishlist.has(prod.id) || isInWishlist(prod.id)}
                onToggleWishlist={handleToggleWishlist}
                onAddToCart={handleAddToCart}
              />
            ))}
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* SECTION 8: NEW COLLECTION FULL-WIDTH BANNER                           */}
      {/* ===================================================================== */}
      {collectionBanner.active !== false && (
        <section className="max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 pt-3 pb-5 sm:pt-4 sm:pb-6">
          <div
            style={{
              background:
                collectionBanner.bgGradient ||
                "linear-gradient(90deg, #061B2B 0%, #0B2A43 50%, #171C24 100%)",
            }}
            className="group w-full rounded-2xl overflow-hidden p-6 sm:p-8 lg:px-10 relative flex flex-col md:flex-row items-center justify-between shadow-xl"
          >
            {/* Left Text Content */}
            <div className="max-w-xl z-10 text-center md:text-left mb-5 md:mb-0">
              {collectionBanner.showBadge !== false && collectionBanner.badgeText && (
                <span
                  style={{
                    backgroundColor:
                      collectionBanner.badgeBgColor || "rgba(39, 170, 225, 0.2)",
                    color: collectionBanner.badgeTextColor || "#CFEAF9",
                    borderColor:
                      collectionBanner.badgeBorderColor || "rgba(39, 170, 225, 0.4)",
                  }}
                  className="text-[11px] font-bold tracking-widest uppercase px-3 py-0.5 rounded-full border inline-block mb-2"
                >
                  {collectionBanner.badgeText}
                </span>
              )}
              <h2
                style={{ color: collectionBanner.textColor || "#FFFFFF" }}
                className="text-2xl sm:text-3xl lg:text-4xl font-bold leading-tight mb-1.5"
              >
                {collectionBanner.titleLine1}
                {collectionBanner.titleLine2 && (
                  <>
                    <br />
                    {collectionBanner.titleLine2}
                  </>
                )}
              </h2>
              {collectionBanner.subtitle && (
                <p
                  style={{
                    color:
                      collectionBanner.subtitleColor || "rgba(207, 234, 249, 0.85)",
                  }}
                  className="text-xs sm:text-sm mb-4"
                >
                  {collectionBanner.subtitle}
                </p>
              )}
              <Link
                href={collectionBanner.ctaLink || "/products"}
                style={{
                  backgroundColor: collectionBanner.btnBgColor || "#27AAE1",
                  color: collectionBanner.btnTextColor || "#FFFFFF",
                }}
                className="inline-flex items-center gap-2 font-bold text-xs sm:text-sm px-6 py-2.5 rounded-lg transition-opacity hover:opacity-90 shadow-lg"
              >
                <span>{collectionBanner.ctaText || "Shop the Collection"}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            {/* Right Product Devices Graphic */}
            {collectionBanner.image && (
              <div className="relative w-full md:w-1/2 h-48 sm:h-56 lg:h-64 z-10 flex items-center justify-center transition-transform duration-300 ease-out group-hover:-translate-y-2.5 group-hover:scale-105">
                <Image
                  src={collectionBanner.image}
                  alt={collectionBanner.imageAlt || "Electronics Collection"}
                  fill
                  style={{
                    transform:
                      typeof collectionBanner.imageScale === "number" &&
                      collectionBanner.imageScale !== 100
                        ? `scale(${collectionBanner.imageScale / 100})`
                        : undefined,
                  }}
                  className="object-contain drop-shadow-[0_15px_30px_rgba(0,0,0,0.5)] group-hover:drop-shadow-[0_22px_38px_rgba(0,0,0,0.65)] transition-all duration-300"
                />
              </div>
            )}
          </div>
        </section>
      )}

      {/* ===================================================================== */}
      {/* SECTION 9: ALL STORE PRODUCTS (Live Database / Catalog)               */}
      {/* ===================================================================== */}
      {products && products.length > 0 && (
        <section id="shop" className="max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 border-t border-slate-200 scroll-mt-24">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 sm:mb-6">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="w-2 h-2 rounded-full bg-[#27AAE1]" />
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  100% Genuine • 1-Year Warranty
                </span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
                Explore All Products
              </h2>
            </div>
            <Link
              href="/products"
              className="text-xs sm:text-sm font-bold text-slate-900 hover:text-blue-600 flex items-center gap-1.5 self-start sm:self-auto bg-slate-100 hover:bg-slate-200 px-4 py-2 rounded-xl transition-colors"
            >
              <span>View Full Catalog ({products.length})</span>
              <ArrowRight className="w-3.5 h-3.5 stroke-[2.5]" />
            </Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 sm:gap-5">
            {exploreDisplayProducts.map((prod) => (
              <div
                key={prod.id}
                className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden hover:shadow-xl transition-all duration-300 flex flex-col group relative"
              >
                <div className="relative aspect-square bg-slate-50/80 p-3 flex items-center justify-center">
                  {prod.badge && (
                    <span className="absolute top-2.5 left-2.5 z-10 px-2 py-0.5 rounded-md bg-[#EF4444] text-white text-[10px] font-bold uppercase shadow-xs">
                      {prod.badge}
                    </span>
                  )}
                  <Link onClick={() => addRecentlyViewed(prod)} href={`/products/${prod.id}`} className="block w-full h-full relative">
                    <Image
                      src={prod.poster_image}
                      alt={prod.name}
                      fill
                      className="object-contain p-3 group-hover:scale-105 transition-transform duration-300"
                      sizes="(max-width: 768px) 50vw, (max-width: 1024px) 33vw, 220px"
                    />
                  </Link>
                </div>
                <div className="p-4 flex flex-col flex-1 justify-between">
                  <div>
                    <div className="flex items-center gap-1 mb-1.5">
                      <Star className="w-3.5 h-3.5 fill-[#FFBE00] text-[#FFBE00]" />
                      <span className="text-xs font-bold text-slate-800">
                        {(prod.review_count ?? 0) > 0 ? Number(prod.rating || 0).toFixed(1) : "0.0"}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        ({(prod.review_count ?? 0).toLocaleString()})
                      </span>
                    </div>
                    <Link href={`/products/${prod.id}`}>
                      <h3 className="text-xs sm:text-sm font-bold text-slate-900 hover:text-blue-600 transition-colors line-clamp-2 leading-snug mb-2 min-h-[34px]">
                        {prod.name}
                      </h3>
                    </Link>
                  </div>
                  <div>
                    <div className="flex items-baseline gap-1.5 mb-3 pt-1 border-t border-slate-100">
                      <span className="text-base font-bold text-slate-900">
                        ₹{prod.price.toLocaleString("en-IN")}
                      </span>
                      {prod.mrp && prod.mrp > prod.price && (
                        <span className="text-xs text-slate-400 line-through">
                          ₹{prod.mrp.toLocaleString("en-IN")}
                        </span>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => addItem(prod, 1)}
                        className="flex-1 py-2 rounded-xl bg-[#27AAE1] hover:bg-[#1D96CA] active:bg-[#167EAD] text-white text-xs font-bold flex items-center justify-center gap-1 transition-colors shadow-xs cursor-pointer"
                      >
                        <ShoppingCart className="w-3.5 h-3.5 stroke-[2.5]" />
                        <span>Add</span>
                      </button>
                      <button
                        onClick={() => handleBuyNow(prod)}
                        className="flex-1 py-2 rounded-xl bg-[#061B2B] hover:bg-[#171C24] text-white text-xs font-bold transition-colors shadow-xs cursor-pointer"
                      >
                        Buy Now
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}


    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-component: Small Trending Card (For 2x2 grids)
// ---------------------------------------------------------------------------
function TrendingSmallCard({
  prod,
  isFav,
  onToggleWishlist,
  onAddToCart,
}: {
  prod: {
    id: string;
    name: string;
    price: number;
    mrp: number;
    discount: number;
    rating: number;
    reviews: string;
    image: string;
  };
  isFav: boolean;
  onToggleWishlist: (id: string, name: string, price: number, image: string) => void;
  onAddToCart: (p: { id: string; name: string; price: number; mrp: number; image: string }) => void;
}) {
  return (
    <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden hover:shadow-lg hover:border-blue-200 transition-all flex flex-col relative group">
      {/* Discount badge */}
      <div className="absolute top-2.5 left-2.5 z-10 bg-red-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-md shadow-xs">
        -{prod.discount}%
      </div>

      {/* Wishlist button */}
      <button
        onClick={() => onToggleWishlist(prod.id, prod.name, prod.price, prod.image)}
        className="absolute top-2.5 right-2.5 z-10 w-7 h-7 rounded-full bg-white/90 border border-slate-200 shadow-xs flex items-center justify-center hover:bg-red-50 transition-colors"
        aria-label="Wishlist"
      >
        <Heart
          className={`w-3.5 h-3.5 transition-colors ${
            isFav ? "fill-red-500 text-red-500" : "text-slate-400"
          }`}
        />
      </button>

      {/* Clean Image */}
      <Link
        href={`/products/${prod.id}`}
        className="relative w-full aspect-square bg-slate-50/40 p-3 flex items-center justify-center overflow-hidden"
      >
        <Image
          src={prod.image}
          alt={prod.name}
          fill
          className="object-contain p-2.5 group-hover:scale-105 transition-transform duration-300"
          sizes="200px"
        />
      </Link>

      {/* Text Info */}
      <div className="p-3 flex flex-col flex-1 justify-between">
        <div>
          <Link href={`/products/${prod.id}`}>
            <h4 className="text-xs font-bold text-slate-900 line-clamp-2 leading-snug hover:text-[#27AAE1] transition-colors mb-1 min-h-[32px]">
              {prod.name}
            </h4>
          </Link>
          <div className="flex items-center gap-1 mb-1.5">
            <Star className="w-3 h-3 fill-[#FFBE00] text-[#FFBE00]" />
            <span className="text-[11px] font-bold text-slate-800">
              {typeof prod.rating === "number" ? prod.rating.toFixed(1) : prod.rating}
            </span>
            <span className="text-[10px] text-slate-400">({prod.reviews})</span>
          </div>
        </div>

        <div>
          <div className="flex items-baseline gap-1.5 mb-2.5">
            <span className="text-xs sm:text-sm font-bold text-slate-900">
              ₹{prod.price.toLocaleString("en-IN")}
            </span>
            <span className="text-[10px] text-slate-400 line-through">
              ₹{prod.mrp.toLocaleString("en-IN")}
            </span>
          </div>
          <button
            onClick={() => onAddToCart(prod)}
            className="w-full py-2 rounded-lg bg-[#27AAE1] hover:bg-[#1D96CA] text-white text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors shadow-xs cursor-pointer"
          >
            <ShoppingCart className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>Add to Cart</span>
          </button>
        </div>
      </div>
    </div>
  );
}

// Backward-compatible alias
export const TurkiyeJamStorefront = VittalDigitalStorefront;
