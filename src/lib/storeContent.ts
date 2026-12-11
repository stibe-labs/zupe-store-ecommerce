// Store Content & Customizer Storage Layer (D1 + In-Memory Fallback)
import { executeD1Query } from "@/lib/d1";

export interface HeroBannerSlide {
  id: string;
  badge?: string;
  titleLine1?: string;
  titleLine2?: string;
  headlineHighlight?: string; // Optional gold highlight phrase (e.g. "To Life")
  subLabel?: string;          // Optional sub-label before price (e.g. "Starting at")
  price?: string;             // Optional price / discount (e.g. "₹44,990")
  description?: string;
  ctaText?: string;
  ctaLink?: string; // Optional: destination URL when tapping banner
  showTextOverlay?: boolean; // When false, renders banner image clean without text overlay
  image: string; // Desktop view photo (1 direct background image 16:9 / landscape)
  mobileImage?: string; // Mobile view photo (4:5 / 1:1 portrait)
  imageScale?: number; // Desktop zoom level in % (50 to 200, default 100)
  imagePosition?: string; // CSS object-position (e.g. "center", "top", "bottom")
  imageFit?: "cover" | "contain"; // "cover" to fill frame or "contain" to show full image
  mobileImageScale?: number; // Mobile zoom level in % (50 to 200, default 100)
  mobileImagePosition?: string; // CSS object-position for mobile
  mobileImageFit?: "cover" | "contain"; // "cover" to fill frame or "contain"
  taglineRight?: string;
  active: boolean;
  order?: number;
}

export type CategoryIconShape = "round" | "square";

export interface StoreCategory {
  id: string;
  name: string;
  slug: string;
  icon?: string; // Preset icon name (e.g. Armchair, Headphones, LayoutGrid)
  customIcon?: string; // Custom uploaded icon URL / Data URL
  iconSize?: number; // Custom icon scale percentage (50 to 100, default 85)
  iconShape?: CategoryIconShape; // "round" (default circle) or "square" (edge curved square)
  bgColor?: string;
  iconColor?: string;
  showInNavbar?: boolean;
  showInPills?: boolean;
  showInCollections?: boolean;
  order?: number;
  active: boolean;
  subcategories?: string[]; // Subcategories under this main category
  subcategoryIcons?: Record<string, string>; // Subcategory name -> icon name or custom image URL
}

export const DEFAULT_HERO_BANNERS: HeroBannerSlide[] = [
  {
    id: "vittal-dualsense",
    badge: "DUALSENSE WIRELESS CONTROLLER",
    titleLine1: "Bring Gaming",
    titleLine2: "Worlds To Life",
    headlineHighlight: "To Life",
    subLabel: "Starting at",
    price: "₹44,990",
    description: "Haptic feedback, adaptive triggers, and built-in microphone in midnight black and classic white.",
    ctaText: "Shop Now",
    ctaLink: "/products?category=Gaming+%26+Accessories",
    showTextOverlay: true,
    image: "/vittal/products/hero-dualsense.jpg",
    mobileImage: "/vittal/products/hero-dualsense.jpg",
    taglineRight: "100% Genuine",
    active: true,
    order: 1,
  },
  {
    id: "vittal-season-sale",
    badge: "VITTAL DIGITAL SEASON SALE",
    titleLine1: "Big Tech.",
    titleLine2: "Bigger Possibilities.",
    headlineHighlight: "Bigger Possibilities.",
    subLabel: "Limited Stock",
    price: "UP TO 40% OFF",
    description: "Explore seasonal offers on your favourite electronics delivered across India.",
    ctaText: "Shop the Sale",
    ctaLink: "/#deals",
    showTextOverlay: true,
    image: "/vittal/hero-season-sale.png",
    mobileImage: "/vittal/hero-season-sale-mobile.png",
    taglineRight: "UP TO 40% OFF",
    active: true,
    order: 2,
  },
  {
    id: "vittal-laptops",
    badge: "WORK & CREATIVITY",
    titleLine1: "Power Your Work",
    titleLine2: "Built for Your Next Big Idea",
    headlineHighlight: "Big Idea",
    subLabel: "Starting at",
    price: "₹59,990",
    description: "High-performance ultraportables with 2.8K OLED screens and all-day battery life.",
    ctaText: "Explore Laptops",
    ctaLink: "/products?category=Laptops",
    showTextOverlay: true,
    image: "/vittal/products/hp-victus.jpg",
    mobileImage: "/vittal/products/hp-victus.jpg",
    taglineRight: "1-Year Warranty",
    active: true,
    order: 3,
  },
  {
    id: "vittal-audio",
    badge: "IMMERSIVE SOUND",
    titleLine1: "Feel Every Beat",
    titleLine2: "Your World. Better Sound.",
    headlineHighlight: "Better Sound.",
    subLabel: "Starting at",
    price: "₹19,990",
    description: "Active Noise Cancellation earbuds and heavy bass speakers with up to 36-hour playback.",
    ctaText: "Explore Audio",
    ctaLink: "/products?category=Headphones+%26+Earbuds",
    showTextOverlay: true,
    image: "/vittal/products/airpods-max-spotlight.jpg",
    mobileImage: "/vittal/products/airpods-max-spotlight.jpg",
    taglineRight: "1-Year Warranty",
    active: true,
    order: 4,
  },
];

export const DEFAULT_STORE_CATEGORIES: StoreCategory[] = [
  {
    id: "all",
    name: "All Categories",
    slug: "all",
    icon: "LayoutGrid",
    bgColor: "bg-slate-100",
    iconColor: "text-[#061B2B]",
    showInNavbar: false,
    showInPills: false,
    showInCollections: false,
    order: 0,
    active: true,
    iconShape: "round",
    iconSize: 85,
    subcategories: [],
    subcategoryIcons: {},
  },
  {
    id: "laptops",
    name: "Computers & Laptops",
    slug: "Laptops",
    icon: "Laptop",
    bgColor: "bg-[#F4F7FA]",
    iconColor: "text-[#061B2B]",
    showInNavbar: true,
    showInPills: true,
    showInCollections: true,
    order: 1,
    active: true,
    iconShape: "round",
    iconSize: 85,
    subcategories: ["Ultraportables", "Gaming Laptops", "MacBooks", "2-in-1 Convertibles"],
    subcategoryIcons: {
      "Ultraportables": "Laptop",
      "Gaming Laptops": "Gamepad2",
      "MacBooks": "Laptop",
      "2-in-1 Convertibles": "Tablet",
    },
  },
  {
    id: "cameras",
    name: "Cameras & Video",
    slug: "Cameras",
    icon: "Camera",
    bgColor: "bg-[#F4F7FA]",
    iconColor: "text-[#061B2B]",
    showInNavbar: true,
    showInPills: true,
    showInCollections: true,
    order: 2,
    active: true,
    iconShape: "round",
    iconSize: 85,
    subcategories: ["Mirrorless Cameras", "DSLR Cameras", "Action Cameras", "Drones & Gimbals"],
    subcategoryIcons: {
      "Mirrorless Cameras": "Camera",
      "DSLR Cameras": "Camera",
      "Action Cameras": "Camera",
      "Drones & Gimbals": "Sparkles",
    },
  },
  {
    id: "tablets",
    name: "Tablets",
    slug: "Tablets",
    icon: "Tablet",
    bgColor: "bg-[#F4F7FA]",
    iconColor: "text-[#061B2B]",
    showInNavbar: true,
    showInPills: true,
    showInCollections: true,
    order: 3,
    active: true,
    iconShape: "round",
    iconSize: 85,
    subcategories: ["Pro Tablets", "iPads", "Android Tablets", "Stylus Accessories"],
    subcategoryIcons: {
      "Pro Tablets": "Tablet",
      "iPads": "Tablet",
      "Android Tablets": "Tablet",
      "Stylus Accessories": "PenTool",
    },
  },
  {
    id: "smartphones",
    name: "Smartphones",
    slug: "Smartphones",
    icon: "Smartphone",
    bgColor: "bg-[#F4F7FA]",
    iconColor: "text-[#061B2B]",
    showInNavbar: true,
    showInPills: true,
    showInCollections: true,
    order: 4,
    active: true,
    iconShape: "round",
    iconSize: 85,
    subcategories: ["Flagships", "Special Editions", "Foldables", "Budget Kings"],
    subcategoryIcons: {
      "Flagships": "Smartphone",
      "Special Editions": "Sparkles",
      "Foldables": "Smartphone",
      "Budget Kings": "Tag",
    },
  },
  {
    id: "smartwatches",
    name: "Smartwatches",
    slug: "Smartwatches",
    icon: "Watch",
    bgColor: "bg-[#F4F7FA]",
    iconColor: "text-[#061B2B]",
    showInNavbar: true,
    showInPills: true,
    showInCollections: true,
    order: 5,
    active: true,
    iconShape: "round",
    iconSize: 85,
    subcategories: ["Fitness & Lifestyle", "Luxury Smartwatches", "GPS Running Watches", "Kids Watches"],
    subcategoryIcons: {
      "Fitness & Lifestyle": "Watch",
      "Luxury Smartwatches": "Sparkles",
      "GPS Running Watches": "Footprints",
      "Kids Watches": "Watch",
    },
  },
  {
    id: "gaming",
    name: "Gaming",
    slug: "Gaming & Accessories",
    icon: "Gamepad2",
    bgColor: "bg-[#F4F7FA]",
    iconColor: "text-[#061B2B]",
    showInNavbar: true,
    showInPills: true,
    showInCollections: true,
    order: 6,
    active: true,
    iconShape: "round",
    iconSize: 85,
    subcategories: ["Consoles", "Controllers", "Mechanical Keyboards", "Gaming Mice"],
    subcategoryIcons: {
      "Consoles": "Gamepad2",
      "Controllers": "Gamepad2",
      "Mechanical Keyboards": "Gamepad2",
      "Gaming Mice": "Gamepad2",
    },
  },
  {
    id: "headphones",
    name: "Audio & Headphones",
    slug: "Headphones & Earbuds",
    icon: "Headphones",
    bgColor: "bg-[#F4F7FA]",
    iconColor: "text-[#061B2B]",
    showInNavbar: true,
    showInPills: true,
    showInCollections: true,
    order: 7,
    active: true,
    iconShape: "round",
    iconSize: 85,
    subcategories: ["True Wireless", "Over-Ear ANC", "Bluetooth Speakers", "Gaming Headsets"],
    subcategoryIcons: {
      "True Wireless": "Headphones",
      "Over-Ear ANC": "Headphones",
      "Bluetooth Speakers": "Headphones",
      "Gaming Headsets": "Gamepad2",
    },
  },
  {
    id: "gadgets",
    name: "Accessories",
    slug: "Smart Gadgets",
    icon: "Plug",
    bgColor: "bg-[#F4F7FA]",
    iconColor: "text-[#061B2B]",
    showInNavbar: true,
    showInPills: true,
    showInCollections: true,
    order: 8,
    active: true,
    iconShape: "round",
    iconSize: 85,
    subcategories: ["Power & Charging", "Smart Drones", "Smart Plugs", "Car Tech"],
    subcategoryIcons: {
      "Power & Charging": "Zap",
      "Smart Drones": "Sparkles",
      "Smart Plugs": "Plug",
      "Car Tech": "Car",
    },
  },
];

// In-Memory state caches
let inMemoryBanners: HeroBannerSlide[] = [...DEFAULT_HERO_BANNERS];
let inMemoryCategories: StoreCategory[] = [...DEFAULT_STORE_CATEGORIES];

// Short-lived TTL caches (30s) to avoid hitting D1 on every SSR request.
// Cloudflare Workers are stateless across requests but within one warm instance
// these prevent duplicate queries that burn CPU time and trigger Error 1102.
const TTL_MS = 30_000; // 30 seconds
let bannersCachedAt = 0;
let categoriesCachedAt = 0;
let promoBannersCachedAt = 0;
let showcaseCachedAt = 0;

export async function getBanners(includeInactive = false): Promise<HeroBannerSlide[]> {
  const now = Date.now();
  if (now - bannersCachedAt > TTL_MS) {
    try {
      const rows = await executeD1Query<{ provider: string; config_data: string; is_active: number }>(
        "SELECT config_data FROM integrations_config WHERE provider = ?",
        ["hero_banners"]
      );
      if (rows && rows.length > 0 && rows[0].config_data) {
        const parsed = JSON.parse(rows[0].config_data);
        if (Array.isArray(parsed) && parsed.length > 0) {
          inMemoryBanners = parsed;
        }
      }
      bannersCachedAt = Date.now();
    } catch (err) {
      console.warn("Failed to fetch hero_banners from D1:", err);
    }
  }

  if (includeInactive) {
    return inMemoryBanners;
  }
  return inMemoryBanners.filter((b) => b.active !== false);
}

export async function saveBanners(banners: HeroBannerSlide[]): Promise<HeroBannerSlide[]> {
  inMemoryBanners = banners;
  bannersCachedAt = Date.now(); // mark cache fresh after save

  try {
    const jsonStr = JSON.stringify(banners);
    await executeD1Query(
      `INSERT INTO integrations_config (provider, config_data, is_active, last_synced_at, updated_at)
       VALUES (?, ?, 1, datetime('now'), datetime('now'))
       ON CONFLICT(provider) DO UPDATE SET 
         config_data = excluded.config_data,
         is_active = excluded.is_active,
         updated_at = excluded.updated_at`,
      ["hero_banners", jsonStr]
    );
  } catch (err) {
    console.warn("Failed to persist hero_banners to D1:", err);
  }

  return inMemoryBanners;
}

export async function getCategories(includeInactive = false): Promise<StoreCategory[]> {
  const now = Date.now();
  if (now - categoriesCachedAt > TTL_MS) {
    try {
      const rows = await executeD1Query<{ provider: string; config_data: string; is_active: number }>(
        "SELECT config_data FROM integrations_config WHERE provider = ?",
        ["store_categories"]
      );
      if (rows && rows.length > 0 && rows[0].config_data) {
        const parsed = JSON.parse(rows[0].config_data);
        if (Array.isArray(parsed) && parsed.length > 0) {
          // Ensure "All Categories" category exists so it is customizable in admin
          const hasAll = parsed.some(
            (c: any) => c.id === "all" || (c.name && c.name.toLowerCase() === "all categories")
          );
          if (!hasAll) {
            const allCat: StoreCategory = {
              id: "all",
              name: "All Categories",
              slug: "all",
              icon: "LayoutGrid",
              bgColor: "bg-[#EEF2FF]",
              iconColor: "text-[#3B82F6]",
              showInNavbar: false,
              showInPills: true,
              showInCollections: false,
              order: 0,
              active: true,
              iconShape: "round",
              iconSize: 85,
              subcategories: [],
              subcategoryIcons: {},
            };
            parsed.unshift(allCat);
          }
          // Strip giant base64 data URLs to prevent burning Worker CPU time (Cloudflare 10ms limit)
          const sanitized = parsed.map((c: any) => {
            const defaultCat = DEFAULT_STORE_CATEGORIES.find(
              (dc) => dc.id === c.id || (dc.name && c.name && dc.name.toLowerCase() === c.name.toLowerCase())
            );
            return {
              ...c,
              subcategoryIcons: {
                ...(defaultCat?.subcategoryIcons || {}),
                ...(c.subcategoryIcons || {}),
              },
              customIcon: typeof c.customIcon === "string" && c.customIcon.startsWith("data:")
                ? undefined
                : c.customIcon,
            };
          });
          inMemoryCategories = sanitized;
        }
      }
      categoriesCachedAt = Date.now();
    } catch (err) {
      console.warn("Failed to fetch store_categories from D1:", err);
    }
  }

  if (includeInactive) {
    return inMemoryCategories;
  }
  return inMemoryCategories.filter((c) => c.active !== false);
}

export async function saveCategories(categories: StoreCategory[]): Promise<StoreCategory[]> {
  inMemoryCategories = categories;
  categoriesCachedAt = Date.now(); // mark cache fresh after save

  try {
    const jsonStr = JSON.stringify(categories);
    await executeD1Query(
      `INSERT INTO integrations_config (provider, config_data, is_active, last_synced_at, updated_at)
       VALUES (?, ?, 1, datetime('now'), datetime('now'))
       ON CONFLICT(provider) DO UPDATE SET 
         config_data = excluded.config_data,
         is_active = excluded.is_active,
         updated_at = excluded.updated_at`,
      ["store_categories", jsonStr]
    );
  } catch (err) {
    console.warn("Failed to persist store_categories to D1:", err);
  }

  return inMemoryCategories;
}

// ========================================================
// THREE-COLUMN PROMO BANNERS (Homepage 3-Card Section)
// ========================================================
export interface PromoBannerCard {
  id: string; // "card-1" | "card-2" | "card-3" (or "smartphones" | "earbuds" | "smartwatches")
  badge: string; // e.g. "BEST DEALS", "NEW ARRIVAL", "TOP SELLER"
  badgeBg?: string; // e.g. "#061B2B"
  badgeText?: string; // e.g. "#FFFFFF"
  titleLine1: string; // e.g. "Save Up To"
  titleLine2: string; // e.g. "50% Off"
  title?: string; // optional fallback title
  subtitle: string; // e.g. "On Smartphones"
  bgColor?: string; // e.g. "#F4F7FA"
  bgGradient?: string; // CSS gradient string or tailwind gradient classes
  textColor: string; // Heading text color, e.g. "#061B2B"
  subtitleColor: string; // Subtitle text color, e.g. "#475569"
  ctaText: string; // Button text, e.g. "Shop Now"
  ctaLink: string; // Destination URL e.g. "/products?category=Smartphones"
  btnBgColor: string; // Button background e.g. "#27AAE1"
  btnTextColor: string; // Button text e.g. "#FFFFFF"
  image: string; // Product photo e.g. "/vittal/products/iphone-15-transparent.png"
  imageAlt?: string; // Alt text
  imageClass?: string; // CSS classes for sizing
  imageScale?: number; // Zoom level in % (50 - 150)
  // For backwards compatibility:
  image1?: string;
  image2?: string;
}

export const DEFAULT_PROMO_BANNERS: PromoBannerCard[] = [
  {
    id: "card-1",
    badge: "BEST DEALS",
    badgeBg: "#061B2B",
    badgeText: "#FFFFFF",
    titleLine1: "Save Up To",
    titleLine2: "50% Off",
    title: "Save Up To 50% Off",
    subtitle: "On Smartphones",
    bgColor: "#EAEBFF",
    bgGradient: "linear-gradient(135deg, #EAEBFF 0%, #E2E6FF 50%, #D5DCFF 100%)",
    textColor: "#061B2B",
    subtitleColor: "#475569",
    ctaText: "Shop Now",
    ctaLink: "/products?category=Smartphones",
    btnBgColor: "#27AAE1",
    btnTextColor: "#FFFFFF",
    image: "/vittal/products/iphone-15-transparent.png",
    imageAlt: "Smartphone Sale",
    imageClass: "w-40 sm:w-44 h-44 sm:h-48",
    imageScale: 100,
  },
  {
    id: "card-2",
    badge: "NEW ARRIVAL",
    badgeBg: "#061B2B",
    badgeText: "#FFFFFF",
    titleLine1: "B&O Beoplay E8",
    titleLine2: "3.0 Wireless",
    title: "B&O Beoplay E8 3.0 Wireless",
    subtitle: "True Wireless Earbuds with Rich Sound",
    bgColor: "#FFF4EB",
    bgGradient: "linear-gradient(135deg, #FFF4EB 0%, #FCEAE0 50%, #F5D8CA 100%)",
    textColor: "#061B2B",
    subtitleColor: "#475569",
    ctaText: "Shop Now",
    ctaLink: "/products?category=Headphones+%26+Earbuds",
    btnBgColor: "#27AAE1",
    btnTextColor: "#FFFFFF",
    image: "/vittal/products/airpods-pro-transparent.png",
    imageAlt: "B&O Beoplay E8 3.0",
    imageClass: "w-40 sm:w-44 h-40 sm:h-44",
    imageScale: 100,
  },
  {
    id: "card-3",
    badge: "TOP SELLER",
    badgeBg: "#061B2B",
    badgeText: "#FFFFFF",
    titleLine1: "Beauty on",
    titleLine2: "Your Wrist",
    title: "Beauty on Your Wrist",
    subtitle: "Shop Smartwatches for Every Lifestyle",
    bgColor: "#E6F3FA",
    bgGradient: "linear-gradient(135deg, #E6F3FA 0%, #D8ECF7 50%, #C9E4F4 100%)",
    textColor: "#061B2B",
    subtitleColor: "#475569",
    ctaText: "Shop Now",
    ctaLink: "/products?category=Smartwatches",
    btnBgColor: "#27AAE1",
    btnTextColor: "#FFFFFF",
    image: "/vittal/products/smart-watch-1-transparent.png",
    imageAlt: "Smartwatches",
    imageClass: "w-36 sm:w-40 h-44 sm:h-48",
    imageScale: 100,
  },
];

let inMemoryPromoBanners: PromoBannerCard[] = [...DEFAULT_PROMO_BANNERS];

export async function getPromoBanners(): Promise<PromoBannerCard[]> {
  const now = Date.now();
  if (now - promoBannersCachedAt > TTL_MS) {
    try {
      const rows = await executeD1Query<{ provider: string; config_data: string; is_active: number }>(
        "SELECT config_data FROM integrations_config WHERE provider = ?",
        ["promo_banners"]
      );
      if (rows && rows.length > 0 && rows[0].config_data) {
        const parsed = JSON.parse(rows[0].config_data);
        if (Array.isArray(parsed) && parsed.length === 3) {
          // Normalize and validate 3 cards
          inMemoryPromoBanners = parsed.map((card: any, idx: number) => {
            const fallback = DEFAULT_PROMO_BANNERS[idx] || DEFAULT_PROMO_BANNERS[0];
            return {
              id: card.id || fallback.id,
              badge: card.badge || fallback.badge,
              badgeBg: card.badgeBg || fallback.badgeBg || "#061B2B",
              badgeText: card.badgeText || fallback.badgeText || "#FFFFFF",
              titleLine1: card.titleLine1 || card.title || fallback.titleLine1,
              titleLine2: card.titleLine2 || fallback.titleLine2,
              title: card.title || `${card.titleLine1 || ''} ${card.titleLine2 || ''}`.trim(),
              subtitle: card.subtitle || fallback.subtitle,
              bgColor: card.bgColor || fallback.bgColor,
              bgGradient: card.bgGradient || fallback.bgGradient,
              textColor: card.textColor || fallback.textColor,
              subtitleColor: card.subtitleColor || fallback.subtitleColor,
              ctaText: card.ctaText || fallback.ctaText,
              ctaLink: card.ctaLink || fallback.ctaLink,
              btnBgColor: card.btnBgColor || fallback.btnBgColor,
              btnTextColor: card.btnTextColor || fallback.btnTextColor,
              image: card.image || card.image1 || fallback.image,
              imageAlt: card.imageAlt || fallback.imageAlt,
              imageClass: card.imageClass || fallback.imageClass,
              imageScale: typeof card.imageScale === "number" ? card.imageScale : 100,
            };
          });
        }
      }
      promoBannersCachedAt = Date.now();
    } catch (err) {
      console.warn("Failed to fetch promo_banners from D1:", err);
    }
  }

  return inMemoryPromoBanners;
}

export async function savePromoBanners(banners: PromoBannerCard[]): Promise<PromoBannerCard[]> {
  inMemoryPromoBanners = banners;
  promoBannersCachedAt = Date.now(); // mark cache fresh after save

  try {
    const jsonStr = JSON.stringify(banners);
    await executeD1Query(
      `INSERT INTO integrations_config (provider, config_data, is_active, last_synced_at, updated_at)
       VALUES (?, ?, 1, datetime('now'), datetime('now'))
       ON CONFLICT(provider) DO UPDATE SET 
         config_data = excluded.config_data,
         is_active = excluded.is_active,
         updated_at = excluded.updated_at`,
      ["promo_banners", jsonStr]
    );
  } catch (err) {
    console.warn("Failed to persist promo_banners to D1:", err);
  }

  return inMemoryPromoBanners;
}

// ========================================================
// MIDDLE 3 FEATURE PROMO CARDS (Homepage Section 6)
// ========================================================
export interface MidPromoCard {
  id: string; // "speaker" | "powerbank" | "console"
  badge?: string; // e.g. "AUDIO DEAL", "COMPACT CHARGER", "GAMING GEAR"
  titleLine1: string; // e.g. "Super Cheap"
  titleLine2: string; // e.g. "Price"
  title?: string;
  subtitle: string; // e.g. "Earn 20% Back in Rewards"
  theme?: "dark" | "light";
  cardBg?: string; // Tailwind class fallback or hex
  bgColor?: string; // Hex color
  bgGradient?: string; // CSS linear-gradient string
  textColor?: string; // Heading text color
  subtitleColor?: string; // Subtitle text color
  ctaType: "button" | "price" | "badge"; // Action style
  ctaText?: string; // Button text e.g. "Shop Now"
  ctaLink: string; // Target URL e.g. "/products?category=Speakers"
  btnBgColor?: string; // Button background color e.g. "#FFBE00"
  btnTextColor?: string; // Button text color e.g. "#020617"
  priceText?: string; // Price display e.g. "₹799"
  priceColor?: string; // Price text color
  badgeText?: string; // Badge text e.g. "Up to 30% Off"
  badgeBgColor?: string; // Badge background color e.g. "#FFBE00"
  badgeTextColor?: string; // Badge text color e.g. "#020617"
  image: string; // Product photo URL e.g. "/vittal/promo-speaker-nobg.png"
  imageAlt?: string; // Alt text
  imageBg?: string; // Squircle background color e.g. "#FFFFFF"
  imageScale?: number; // Zoom level in % (50 - 150)
}

export const DEFAULT_MID_PROMO_CARDS: MidPromoCard[] = [
  {
    id: "speaker",
    badge: "AUDIO DEAL",
    titleLine1: "Super",
    titleLine2: "Cheap Price",
    title: "Super Cheap Price",
    subtitle: "Earn 20% Back in Rewards",
    theme: "light",
    bgColor: "#F4F7FA",
    bgGradient: "linear-gradient(135deg, #FFFFFF 0%, #F4F7FA 55%, #E3F3FC 100%)",
    textColor: "#061B2B",
    subtitleColor: "#475569",
    ctaType: "button",
    ctaText: "Shop Now",
    ctaLink: "/products?category=Speakers",
    btnBgColor: "#27AAE1",
    btnTextColor: "#FFFFFF",
    image: "/vittal/promo-speaker-nobg.png",
    imageAlt: "Wireless Bluetooth Speaker",
    imageBg: "#FFFFFF",
    imageScale: 100,
  },
  {
    id: "powerbank",
    badge: "COMPACT CHARGER",
    titleLine1: "Power Bank",
    titleLine2: "10000mAh",
    title: "Power Bank 10000mAh",
    subtitle: "Compact, Fast & Reliable",
    theme: "light",
    bgColor: "#F4F7FA",
    bgGradient: "linear-gradient(135deg, #FFFFFF 0%, #F4F7FA 55%, #E3F3FC 100%)",
    textColor: "#061B2B",
    subtitleColor: "#475569",
    ctaType: "price",
    priceText: "₹799",
    priceColor: "#061B2B",
    ctaLink: "/products?category=Accessories",
    btnBgColor: "#27AAE1",
    btnTextColor: "#FFFFFF",
    image: "/vittal/promo-powerbank-nobg.png",
    imageAlt: "Power Bank 10000mAh",
    imageBg: "#FFFFFF",
    imageScale: 100,
  },
  {
    id: "console",
    badge: "GAMING GEAR",
    titleLine1: "Console",
    titleLine2: "Accessories",
    title: "Console Accessories",
    subtitle: "for PS5 & Xbox",
    theme: "light",
    bgColor: "#F4F7FA",
    bgGradient: "linear-gradient(135deg, #FFFFFF 0%, #F4F7FA 55%, #E3F3FC 100%)",
    textColor: "#061B2B",
    subtitleColor: "#475569",
    ctaType: "badge",
    badgeText: "Up to 30% Off",
    badgeBgColor: "#27AAE1",
    badgeTextColor: "#FFFFFF",
    ctaLink: "/products?category=Gaming+%26+Accessories",
    btnBgColor: "#27AAE1",
    btnTextColor: "#FFFFFF",
    image: "/vittal/promo-console-nobg.png",
    imageAlt: "DualSense Wireless Controller",
    imageBg: "#FFFFFF",
    imageScale: 100,
  },
];

let midPromoCachedAt = 0;
let inMemoryMidPromoCards: MidPromoCard[] = [...DEFAULT_MID_PROMO_CARDS];

export async function getMidPromoCards(): Promise<MidPromoCard[]> {
  const now = Date.now();
  if (now - midPromoCachedAt > TTL_MS) {
    try {
      const rows = await executeD1Query<{ provider: string; config_data: string; is_active: number }>(
        "SELECT config_data FROM integrations_config WHERE provider = ?",
        ["mid_promo_banners"]
      );
      if (rows && rows.length > 0 && rows[0].config_data) {
        const parsed = JSON.parse(rows[0].config_data);
        if (Array.isArray(parsed) && parsed.length === 3) {
          inMemoryMidPromoCards = parsed.map((card: any, idx: number) => {
            const fallback = DEFAULT_MID_PROMO_CARDS[idx] || DEFAULT_MID_PROMO_CARDS[0];
            return {
              id: card.id || fallback.id,
              badge: card.badge || fallback.badge,
              titleLine1: card.titleLine1 || fallback.titleLine1,
              titleLine2: card.titleLine2 || fallback.titleLine2,
              title: card.title || `${card.titleLine1 || ''} ${card.titleLine2 || ''}`.trim(),
              subtitle: card.subtitle || fallback.subtitle,
              theme: card.theme || fallback.theme,
              bgColor: card.bgColor || fallback.bgColor,
              bgGradient: card.bgGradient || fallback.bgGradient,
              textColor: card.textColor || fallback.textColor,
              subtitleColor: card.subtitleColor || fallback.subtitleColor,
              ctaType: card.ctaType || fallback.ctaType || "button",
              ctaText: card.ctaText || fallback.ctaText,
              ctaLink: card.ctaLink || fallback.ctaLink,
              btnBgColor: card.btnBgColor || fallback.btnBgColor,
              btnTextColor: card.btnTextColor || fallback.btnTextColor,
              priceText: card.priceText || fallback.priceText,
              priceColor: card.priceColor || fallback.priceColor,
              badgeText: card.badgeText || fallback.badgeText,
              badgeBgColor: card.badgeBgColor || fallback.badgeBgColor,
              badgeTextColor: card.badgeTextColor || fallback.badgeTextColor,
              image: card.image || fallback.image,
              imageAlt: card.imageAlt || fallback.imageAlt,
              imageBg: card.imageBg || fallback.imageBg || "#FFFFFF",
              imageScale: typeof card.imageScale === "number" ? card.imageScale : 100,
            };
          });
        }
      }
      midPromoCachedAt = Date.now();
    } catch (err) {
      console.warn("Failed to fetch mid_promo_banners from D1:", err);
    }
  }

  return inMemoryMidPromoCards;
}

export async function saveMidPromoCards(cards: MidPromoCard[]): Promise<MidPromoCard[]> {
  inMemoryMidPromoCards = cards;
  midPromoCachedAt = Date.now();

  try {
    const jsonStr = JSON.stringify(cards);
    await executeD1Query(
      `INSERT INTO integrations_config (provider, config_data, is_active, last_synced_at, updated_at)
       VALUES (?, ?, 1, datetime('now'), datetime('now'))
       ON CONFLICT(provider) DO UPDATE SET 
         config_data = excluded.config_data,
         is_active = excluded.is_active,
         updated_at = excluded.updated_at`,
      ["mid_promo_banners", jsonStr]
    );
  } catch (err) {
    console.warn("Failed to persist mid_promo_banners to D1:", err);
  }

  return inMemoryMidPromoCards;
}

// ========================================================
// SHOWCASE COLLECTIONS (Top Pickz, New Arrivals, Best Sellers, Today's Deals)
// ========================================================
export interface ShowcaseCollectionsConfig {
  featuredDealsProductIds: string[];
  trendingProductIds: string[];
  trendingSpotlightProductId: string;
  exploreAllProductIds: string[];
  exploreSelectAll: boolean;
  // Optional legacy fields retained for backward compatibility
  topPickzProductIds?: string[];
  newArrivalsProductIds?: string[];
  bestSellersProductIds?: string[];
  todayDealsProductIds?: string[];
}

export const DEFAULT_SHOWCASE_COLLECTIONS: ShowcaseCollectionsConfig = {
  featuredDealsProductIds: [
    "hp-victus-15",
    "airpods-pro-2",
    "galaxy-watch6",
    "dualsense-ps5",
    "jbl-charge-5",
    "iphone-15-128",
  ],
  trendingProductIds: [
    "galaxy-s24-256",
    "lenovo-ideapad-slim5",
    "galaxy-tab-s9-124",
    "wireless-earbuds",
    "smart-watch-pro",
    "compact-power-bank",
    "lg-ultragear-27",
    "oneplus-12r-16gb",
  ],
  trendingSpotlightProductId: "airpods-max-pink",
  exploreAllProductIds: [],
  exploreSelectAll: true,
  topPickzProductIds: [
    "hp-victus-15",
    "airpods-pro-2",
    "galaxy-watch6",
    "dualsense-ps5",
    "jbl-charge-5",
    "iphone-15-128",
  ],
  newArrivalsProductIds: [
    "galaxy-s24-256",
    "lenovo-ideapad-slim5",
    "galaxy-tab-s9-124",
    "wireless-earbuds",
    "smart-watch-pro",
  ],
  bestSellersProductIds: [
    "airpods-max-pink",
    "lg-ultragear-27",
    "oneplus-12r-16gb",
    "compact-power-bank",
    "iphone-15-128",
  ],
  todayDealsProductIds: [
    "hp-victus-15",
    "airpods-pro-2",
    "galaxy-watch6",
    "dualsense-ps5",
    "jbl-charge-5",
    "iphone-15-128",
  ],
};

let inMemoryShowcase: ShowcaseCollectionsConfig = { ...DEFAULT_SHOWCASE_COLLECTIONS };

export async function getShowcaseCollections(): Promise<ShowcaseCollectionsConfig> {
  const now = Date.now();
  if (now - showcaseCachedAt > TTL_MS) {
    try {
      const rows = await executeD1Query<{ provider: string; config_data: string; is_active: number }>(
        "SELECT config_data FROM integrations_config WHERE provider = ?",
        ["showcase_collections"]
      );
      if (rows && rows.length > 0 && rows[0].config_data) {
        const parsed = JSON.parse(rows[0].config_data);
        if (parsed && typeof parsed === "object") {
          inMemoryShowcase = {
            featuredDealsProductIds: Array.isArray(parsed.featuredDealsProductIds)
              ? parsed.featuredDealsProductIds
              : DEFAULT_SHOWCASE_COLLECTIONS.featuredDealsProductIds,
            trendingProductIds: Array.isArray(parsed.trendingProductIds)
              ? parsed.trendingProductIds
              : DEFAULT_SHOWCASE_COLLECTIONS.trendingProductIds,
            trendingSpotlightProductId:
              typeof parsed.trendingSpotlightProductId === "string"
                ? parsed.trendingSpotlightProductId
                : DEFAULT_SHOWCASE_COLLECTIONS.trendingSpotlightProductId,
            exploreAllProductIds: Array.isArray(parsed.exploreAllProductIds)
              ? parsed.exploreAllProductIds
              : DEFAULT_SHOWCASE_COLLECTIONS.exploreAllProductIds,
            exploreSelectAll:
              typeof parsed.exploreSelectAll === "boolean"
                ? parsed.exploreSelectAll
                : DEFAULT_SHOWCASE_COLLECTIONS.exploreSelectAll,
            topPickzProductIds: Array.isArray(parsed.topPickzProductIds)
              ? parsed.topPickzProductIds
              : DEFAULT_SHOWCASE_COLLECTIONS.topPickzProductIds,
            newArrivalsProductIds: Array.isArray(parsed.newArrivalsProductIds)
              ? parsed.newArrivalsProductIds
              : DEFAULT_SHOWCASE_COLLECTIONS.newArrivalsProductIds,
            bestSellersProductIds: Array.isArray(parsed.bestSellersProductIds)
              ? parsed.bestSellersProductIds
              : DEFAULT_SHOWCASE_COLLECTIONS.bestSellersProductIds,
            todayDealsProductIds: Array.isArray(parsed.todayDealsProductIds)
              ? parsed.todayDealsProductIds
              : DEFAULT_SHOWCASE_COLLECTIONS.todayDealsProductIds,
          };
        }
      }
      showcaseCachedAt = Date.now();
    } catch (err) {
      console.warn("Failed to fetch showcase_collections from D1:", err);
    }
  }

  return inMemoryShowcase;
}

export async function saveShowcaseCollections(
  config: ShowcaseCollectionsConfig
): Promise<ShowcaseCollectionsConfig> {
  showcaseCachedAt = Date.now(); // mark cache fresh after save
  const featuredDeals = Array.isArray(config.featuredDealsProductIds)
    ? config.featuredDealsProductIds
    : [];
  const trendingIds = Array.isArray(config.trendingProductIds)
    ? config.trendingProductIds
    : [];
  const spotlightId =
    typeof config.trendingSpotlightProductId === "string"
      ? config.trendingSpotlightProductId
      : DEFAULT_SHOWCASE_COLLECTIONS.trendingSpotlightProductId;
  const exploreIds = Array.isArray(config.exploreAllProductIds)
    ? config.exploreAllProductIds
    : [];
  const exploreSelectAll =
    typeof config.exploreSelectAll === "boolean" ? config.exploreSelectAll : true;

  inMemoryShowcase = {
    featuredDealsProductIds: featuredDeals,
    trendingProductIds: trendingIds,
    trendingSpotlightProductId: spotlightId,
    exploreAllProductIds: exploreIds,
    exploreSelectAll,
    topPickzProductIds: Array.isArray(config.topPickzProductIds)
      ? config.topPickzProductIds
      : featuredDeals,
    newArrivalsProductIds: Array.isArray(config.newArrivalsProductIds)
      ? config.newArrivalsProductIds
      : trendingIds,
    bestSellersProductIds: Array.isArray(config.bestSellersProductIds)
      ? config.bestSellersProductIds
      : trendingIds,
    todayDealsProductIds: Array.isArray(config.todayDealsProductIds)
      ? config.todayDealsProductIds
      : featuredDeals,
  };

  try {
    const jsonStr = JSON.stringify(inMemoryShowcase);
    await executeD1Query(
      `INSERT INTO integrations_config (provider, config_data, is_active, last_synced_at, updated_at)
       VALUES (?, ?, 1, datetime('now'), datetime('now'))
       ON CONFLICT(provider) DO UPDATE SET 
         config_data = excluded.config_data,
         is_active = excluded.is_active,
         updated_at = excluded.updated_at`,
      ["showcase_collections", jsonStr]
    );
  } catch (err) {
    console.warn("Failed to persist showcase_collections to D1:", err);
  }

  return inMemoryShowcase;
}

// ========================================================
// COLLECTION BANNER (Homepage Section 8 Full-Width Banner)
// ========================================================
export interface CollectionBannerConfig {
  active: boolean;
  showBadge: boolean;
  badgeText: string;
  badgeBgColor: string;
  badgeTextColor: string;
  badgeBorderColor: string;
  titleLine1: string;
  titleLine2: string;
  subtitle: string;
  ctaText: string;
  ctaLink: string;
  bgGradient: string;
  textColor: string;
  subtitleColor: string;
  btnBgColor: string;
  btnTextColor: string;
  image: string;
  imageAlt: string;
  imageScale: number;
}

export const DEFAULT_COLLECTION_BANNER: CollectionBannerConfig = {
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
};

let collectionBannerCachedAt = 0;
let inMemoryCollectionBanner: CollectionBannerConfig = { ...DEFAULT_COLLECTION_BANNER };

export async function getCollectionBanner(): Promise<CollectionBannerConfig> {
  const now = Date.now();
  if (now - collectionBannerCachedAt > TTL_MS) {
    try {
      const rows = await executeD1Query<{ config_data: string }>(
        "SELECT config_data FROM integrations_config WHERE provider = ?",
        ["collection_banner"]
      );
      if (rows && rows.length > 0 && rows[0].config_data) {
        const parsed = JSON.parse(rows[0].config_data);
        if (parsed && typeof parsed === "object") {
          inMemoryCollectionBanner = {
            ...DEFAULT_COLLECTION_BANNER,
            ...parsed,
            active: typeof parsed.active === "boolean" ? parsed.active : true,
            showBadge: typeof parsed.showBadge === "boolean" ? parsed.showBadge : true,
            imageScale:
              typeof parsed.imageScale === "number" ? parsed.imageScale : 100,
          };
        }
      }
      collectionBannerCachedAt = Date.now();
    } catch (err) {
      console.warn("Failed to fetch collection_banner from D1:", err);
    }
  }

  return inMemoryCollectionBanner;
}

export async function saveCollectionBanner(
  banner: Partial<CollectionBannerConfig>
): Promise<CollectionBannerConfig> {
  collectionBannerCachedAt = Date.now();
  inMemoryCollectionBanner = {
    ...DEFAULT_COLLECTION_BANNER,
    ...banner,
    active: typeof banner.active === "boolean" ? banner.active : true,
    showBadge: typeof banner.showBadge === "boolean" ? banner.showBadge : true,
    imageScale:
      typeof banner.imageScale === "number" ? banner.imageScale : 100,
  };

  try {
    const jsonStr = JSON.stringify(inMemoryCollectionBanner);
    await executeD1Query(
      `INSERT INTO integrations_config (provider, config_data, is_active, last_synced_at, updated_at)
       VALUES (?, ?, 1, datetime('now'), datetime('now'))
       ON CONFLICT(provider) DO UPDATE SET 
         config_data = excluded.config_data,
         is_active = excluded.is_active,
         updated_at = excluded.updated_at`,
      ["collection_banner", jsonStr]
    );
  } catch (err) {
    console.warn("Failed to persist collection_banner to D1:", err);
  }

  return inMemoryCollectionBanner;
}

