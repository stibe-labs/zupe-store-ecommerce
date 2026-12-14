import {
  BatteryCharging,
  Camera,
  Check,
  Cpu,
  CreditCard,
  Droplets,
  Gamepad2,
  HardDrive,
  Heart,
  Laptop,
  Radio,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Truck,
  Tv,
  Volume2,
  Watch,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { ProductFaqItem, ProductHighlightItem, ProductSpotlightData } from "@/types/product";

export const HIGHLIGHT_ICON_OPTIONS: { key: string; label: string; icon: LucideIcon }[] = [
  { key: "zap", label: "Speed / Power", icon: Zap },
  { key: "cpu", label: "Processor / Chip", icon: Cpu },
  { key: "tv", label: "Display / Screen", icon: Tv },
  { key: "battery", label: "Battery / Charging", icon: BatteryCharging },
  { key: "radio", label: "Wireless / 5G / Audio", icon: Radio },
  { key: "volume", label: "Sound / Bass", icon: Volume2 },
  { key: "camera", label: "Camera / Optics", icon: Camera },
  { key: "gamepad", label: "Gaming / Controller", icon: Gamepad2 },
  { key: "watch", label: "Smartwatch / Fit", icon: Watch },
  { key: "hard-drive", label: "Storage / SSD", icon: HardDrive },
  { key: "droplets", label: "Water Resistant", icon: Droplets },
  { key: "shield", label: "Warranty / Security", icon: ShieldCheck },
  { key: "credit-card", label: "USB-C / Fast Charge", icon: CreditCard },
  { key: "heart", label: "Health / Sensors", icon: Heart },
  { key: "laptop", label: "Laptop / Workstation", icon: Laptop },
  { key: "smartphone", label: "Mobile / Device", icon: Smartphone },
  { key: "truck", label: "Express Delivery", icon: Truck },
  { key: "sparkles", label: "Premium Feature", icon: Sparkles },
  { key: "check", label: "Verified Check", icon: Check },
];

export function getHighlightIconComponent(key?: string): LucideIcon {
  const matched = HIGHLIGHT_ICON_OPTIONS.find((opt) => opt.key === key);
  return matched ? matched.icon : Check;
}

export function getDefaultHighlightsForCategory(
  category?: string,
  productName?: string
): ProductHighlightItem[] {
  const cat = (category || "").toLowerCase();
  const name = (productName || "").toLowerCase();

  if (cat.includes("laptop") || cat.includes("computer") || cat.includes("monitor")) {
    return [
      { icon: "cpu", label: "High-Performance Multi-Core Processor" },
      { icon: "zap", label: "Dedicated Ultra-Fast Graphics" },
      { icon: "hard-drive", label: "PCIe Gen4 NVMe High-Speed SSD" },
      { icon: "tv", label: "144Hz IPS / OLED Vivid Display" },
      { icon: "battery", label: "Rapid Charge Long-Life Battery" },
    ];
  }
  if (cat.includes("smartwatch") || name.includes("watch")) {
    return [
      { icon: "watch", label: "Super AMOLED Always-On Display" },
      { icon: "heart", label: "Advanced ECG & Heart Rate Sensor" },
      { icon: "battery", label: "Multi-Day Fast Wireless Charging" },
      { icon: "droplets", label: "5ATM + IP68 Water Resistance" },
      { icon: "radio", label: "Bluetooth Calling & Dual-Band GPS" },
    ];
  }
  if (cat.includes("smartphone") || cat.includes("tablet") || name.includes("phone") || name.includes("tab")) {
    return [
      { icon: "camera", label: "Pro-Grade High-Resolution Camera" },
      { icon: "zap", label: "Next-Gen Flagship Processor" },
      { icon: "tv", label: "120Hz ProXDR / Dynamic AMOLED" },
      { icon: "radio", label: "5G Cellular with Dual SIM" },
      { icon: "battery", label: "All-Day Battery with Fast Charge" },
    ];
  }
  if (cat.includes("gaming") || name.includes("dualsense") || name.includes("controller")) {
    return [
      { icon: "gamepad", label: "Immersive Haptic Feedback" },
      { icon: "zap", label: "Dynamic Adaptive Force Triggers" },
      { icon: "radio", label: "Ultra-Low Latency Wireless Connectivity" },
      { icon: "check", label: "Ergonomic Textured Pro Grip" },
      { icon: "battery", label: "Rechargeable USB-C Fast Battery" },
    ];
  }
  if (cat.includes("speaker")) {
    return [
      { icon: "volume", label: "High-Output Punchy 360° Stereo Bass" },
      { icon: "battery", label: "Up to 20h Playback with Powerbank" },
      { icon: "droplets", label: "IP67 Waterproof & Dustproof" },
      { icon: "radio", label: "Wireless Multi-Speaker Pairing" },
      { icon: "credit-card", label: "USB-C Fast Charging Interface" },
    ];
  }
  if (
    name.includes("power bank") ||
    name.includes("powerbank") ||
    name.includes("charger") ||
    name.includes("charging") ||
    name.includes("adapter") ||
    name.includes("cable") ||
    cat.includes("gadget") ||
    cat.includes("accessor")
  ) {
    return [
      { icon: "battery", label: "High-Density Lithium Polymer Cell" },
      { icon: "zap", label: "22.5W Super-Fast PD & QC Output" },
      { icon: "tv", label: "Smart Digital LED Percentage Display" },
      { icon: "credit-card", label: "Dual USB-A + Bidirectional USB-C Ports" },
      { icon: "shield", label: "Multi-Layer Surge & Thermal Protection" },
    ];
  }
  return [
    { icon: "volume", label: "Active Noise Cancellation" },
    { icon: "radio", label: "Personalized Spatial Audio" },
    { icon: "battery", label: "Up to 6 hrs Listening Time (30 hrs with case)" },
    { icon: "credit-card", label: "USB-C Fast Charging" },
    { icon: "droplets", label: "IP54 Water & Sweat Resistant" },
  ];
}

export function getDefaultSpotlightForCategory(
  category?: string,
  productName?: string
): {
  title: string;
  highlight: string;
  desc: string;
  pills: ProductHighlightItem[];
} {
  const cat = (category || "").toLowerCase();
  const name = (productName || "").toLowerCase();
  const displayName = productName?.trim() || "This device";

  if (cat.includes("laptop") || cat.includes("computer") || cat.includes("monitor")) {
    return {
      title: "Experience",
      highlight: "Next-Level Performance",
      desc: `${displayName} delivers breakthrough processing speed, thermal precision, and smooth visuals for intense multitasking, creation, and gaming.`,
      pills: [
        { icon: "cpu", label: "Next-Gen Processor" },
        { icon: "zap", label: "Dedicated GPU Speed" },
        { icon: "battery", label: "Rapid Fast Charge" },
        { icon: "tv", label: "High-Refresh Screen" },
      ],
    };
  }
  if (cat.includes("smartwatch") || name.includes("watch")) {
    return {
      title: "Beauty & Power",
      highlight: "On Your Wrist",
      desc: `${displayName} pairs aerospace-grade materials with 24/7 health tracking, sleep coaching, and seamless smartphone notifications.`,
      pills: [
        { icon: "watch", label: "AMOLED Always-On" },
        { icon: "heart", label: "ECG & Heart Rate" },
        { icon: "battery", label: "Multi-Day Battery" },
        { icon: "droplets", label: "Water & Dust Resistant" },
      ],
    };
  }
  if (cat.includes("smartphone") || cat.includes("tablet") || name.includes("phone") || name.includes("tab")) {
    return {
      title: "Experience",
      highlight: "Flagship Innovation",
      desc: `${displayName} sets the standard with pro-level optics, all-day power efficiency, and fluid 120Hz display clarity.`,
      pills: [
        { icon: "camera", label: "High-Res Optics" },
        { icon: "zap", label: "Blazing Processor" },
        { icon: "battery", label: "All-Day Power" },
        { icon: "radio", label: "5G High Speed" },
      ],
    };
  }
  if (cat.includes("gaming") || name.includes("controller")) {
    return {
      title: "Bring Gaming",
      highlight: "Worlds To Life",
      desc: `${displayName} heightens your gaming senses with adaptive trigger resistance, haptic vibrations, and seamless wireless response.`,
      pills: [
        { icon: "gamepad", label: "Haptic Feedback" },
        { icon: "zap", label: "Adaptive Triggers" },
        { icon: "battery", label: "Rechargeable Battery" },
        { icon: "radio", label: "Ultra-Low Latency" },
      ],
    };
  }
  if (
    name.includes("power bank") ||
    name.includes("powerbank") ||
    name.includes("charger") ||
    name.includes("charging") ||
    name.includes("adapter") ||
    name.includes("cable") ||
    cat.includes("gadget") ||
    cat.includes("accessor")
  ) {
    return {
      title: "Engineered For",
      highlight: "Rapid Portable Power",
      desc: `${displayName} delivers multi-device fast charging, intelligent thermal regulation, and compact pocket portability for travel and daily backup.`,
      pills: [
        { icon: "battery", label: "High-Density Cell" },
        { icon: "zap", label: "22.5W Fast PD Output" },
        { icon: "shield", label: "Surge Protection" },
        { icon: "credit-card", label: "USB-C Bidirectional" },
      ],
    };
  }
  return {
    title: "Experience",
    highlight: "Next-Level Sound",
    desc: `${displayName} delivers deep acoustic clarity, active noise cancellation, adaptive transparency, personalized spatial audio, and all-day comfort.`,
    pills: [
      { icon: "volume", label: "Active Noise Cancellation" },
      { icon: "radio", label: "Personalized Spatial Audio" },
      { icon: "battery", label: "Up to 30h with Case" },
      { icon: "droplets", label: "IP54 Water Resistant" },
    ],
  };
}

export const DEFAULT_PRODUCT_FAQS: ProductFaqItem[] = [
  {
    q: "Is this 100% genuine sealed retail stock?",
    a: "Yes, absolutely. All our items come directly from authorized brand distribution channels and arrive 100% brand new, sealed in original manufacturer packaging with valid serial numbers.",
  },
  {
    q: "How does warranty service work across India?",
    a: "You receive 1-year comprehensive international coverage honored across India. Additionally, Vittal Digital provides direct customer concierge support via WhatsApp for any technical or service assistance.",
  },
  {
    q: "What is the delivery timeline to my address?",
    a: "Orders are dispatched within 24 hours via express insured air courier. Most major cities across India receive doorstep delivery within 5 to 7 business days with real-time tracking updates.",
  },
  {
    q: "What payment methods are supported?",
    a: "We support all major payment options: UPI (Instant 5% discount via Google Pay, PhonePe, Paytm), Credit & Debit cards, Net Banking, and Fastrr 1-click secure checkout.",
  },
];
