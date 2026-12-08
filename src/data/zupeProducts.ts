import { Product, HowToUseConfig } from "@/types/product";

export interface VittalDigitalProduct {
  id: string;
  name: string;
  packageDescription: string;
  price: number;
  mrp: number;
  savings: number;
  badge?: string;
  freeBonus?: string;
  image: string;
  popular?: boolean;
}

// Backward-compatible alias for any legacy imports
export type TurkiyeJamVariant = VittalDigitalProduct;

export const VITTAL_DIGITAL_DEALS: VittalDigitalProduct[] = [
  {
    id: "wireless-earbuds",
    name: "Wireless Earbuds ANC",
    packageDescription: "Hybrid ANC + 36h Playback + 1-Year Pan-India Warranty",
    price: 2999,
    mrp: 3999,
    savings: 1000,
    badge: "Deal",
    freeBonus: "Fast Charging Cable Included",
    image: "/vittal/wireless-earbuds.png",
    popular: true,
  },
  {
    id: "portable-bluetooth-speaker",
    name: "Portable Bluetooth Speaker",
    packageDescription: "24W 360° Stereo Bass + IP67 Waterproof",
    price: 3999,
    mrp: 4999,
    savings: 1000,
    badge: "Deal",
    freeBonus: "Free Protective Carrying Strap",
    image: "/vittal/portable-bluetooth-speaker.png",
    popular: false,
  },
  {
    id: "smart-watch-pro",
    name: "Smart Watch Pro",
    packageDescription: "1.43\" AMOLED Display + BT Calling + Titanium Bezel",
    price: 5999,
    mrp: 7999,
    savings: 2000,
    badge: "Deal",
    freeBonus: "Free Extra Silicone Strap",
    image: "/vittal/smart-watch-pro.png",
    popular: true,
  },
  {
    id: "compact-power-bank",
    name: "Compact Power Bank 10000mAh",
    packageDescription: "22.5W Fast Charging + Digital LED Display",
    price: 1499,
    mrp: 1999,
    savings: 500,
    badge: "Deal",
    freeBonus: "Braided USB-C Cable",
    image: "/vittal/compact-power-bank.png",
    popular: false,
  },
];

export const TURKIYE_JAM_VARIANTS = VITTAL_DIGITAL_DEALS;

const COMMON_FEATURES = [
  "100% Brand-New & Factory-Sealed Device with Authenticity Guarantee",
  "100% Compatible with Indian Telecommunications, 5G & 230V Standards",
  "1-Year Comprehensive International Warranty with Doorstep Service in India",
  "Insured Express Logistics: 5–7 Business Days Doorstep Delivery",
  "Tamper-Evident Safety Packaging with Holographic Verification Seal",
  "Hassle-Free 7-Day Replacement Guarantee for Hardware Defects",
];

const COMMON_SPECS = {
  "Product Authenticity": "100% Brand-New & Factory-Sealed Retail Unit",
  "India Compatibility": "100% Fully Compatible with Indian Cellular Networks & 230V Mains",
  "Warranty": "1-Year International Warranty with Doorstep Service Support in India",
  "Packaging": "Insured Heavy-Duty Shockproof Transit Box with Serial Trackability",
  "Express Shipping": "Fast Dispatch within 24h from Central Warehouse Hub",
  "Payment Modes": "Prepaid UPI, Credit/Debit Cards, NetBanking, EMI & Fastrr Checkout",
};

const COMMON_WHATS_IN_BOX = [
  "1 × Authentic Retail Device (Sealed in Original Manufacturer Packaging)",
  "Universal Indian Standard Fast Charging Cable & Adapter",
  "Vittal Digital Warranty Certificate & Quick Start Documentation",
];

const COMMON_SHIPPING = [
  "Air Express Logistics: Dispatched within 24 hours of confirmation.",
  "Tracked Every Mile: Real-time tracking via SMS and WhatsApp updates.",
  "100% Insured Delivery: Full protection against transit damage or loss.",
];

const COMMON_RETURNS = [
  "7-Day Hardware Replacement Guarantee on all electronics.",
  "Dedicated Tech Concierge on WhatsApp 7 days a week.",
  "Transparent Doorstep Pickup & Rapid Resolution.",
];

const COMMON_HOW_TO_USE: HowToUseConfig = {
  enabled: true,
  section_bg: "white",
  card_radius: "rounded-2xl",
  card_border: "subtle",
  card_shadow: "sm",
  steps: [
    {
      id: "step-1",
      media_type: "image",
      media_url: "/vittal/ultraslim-laptop-14.png",
      media_fit: "contain",
      title: "1. Unbox & Inspect Tamper Seal",
      description: "Break the tamper-evident holographic seal and inspect the device and accessories.",
    },
    {
      id: "step-2",
      media_type: "image",
      media_url: "/vittal/compact-power-bank.png",
      media_fit: "contain",
      title: "2. Initial Charge",
      description: "Connect using the provided certified high-speed charger to bring battery to 100%.",
    },
    {
      id: "step-3",
      media_type: "image",
      media_url: "/vittal/smart-watch-pro.png",
      media_fit: "contain",
      title: "3. Power On & Instant Setup",
      description: "Follow the on-screen instructions for instant pairing with your smartphone or network.",
    },
    {
      id: "step-4",
      media_type: "image",
      media_url: "/vittal/wireless-earbuds.png",
      media_fit: "contain",
      title: "4. Register Warranty",
      description: "Scan the Vittal Digital QR card inside the box to activate your 1-year India warranty.",
    },
  ],
};

const COMMON_REVIEWS = {
  average: 4.8,
  total: 820,
  breakdown: [
    { star: 5, percentage: 88 },
    { star: 4, percentage: 9 },
    { star: 3, percentage: 2 },
    { star: 2, percentage: 1 },
    { star: 1, percentage: 0 },
  ],
  user_photos: [
    { image: "/vittal/ultraslim-laptop-14.png" },
    { image: "/vittal/smart-watch-pro.png" },
    { image: "/vittal/everyday-tablet-11.png" },
    { image: "/vittal/wireless-earbuds.png" },
  ],
  list: [
    {
      id: "rev-1",
      author: "Customer A",
      avatar: "/avatars/avatar-1.jpg",
      date: "2 days ago",
      rating: 5,
      verified: true,
      comment: "A simple shopping experience from start to finish. Delivery was fast, and the device was 100% brand new and sealed.",
      images: ["/vittal/ultraslim-laptop-14.png"],
    },
    {
      id: "rev-2",
      author: "Customer B",
      avatar: "/avatars/avatar-2.jpg",
      date: "4 days ago",
      rating: 5,
      verified: true,
      comment: "Easy to browse and choose the right gadget. The UltraSlim Laptop 14 is blazing fast with incredible battery life. Highly recommended!",
    },
    {
      id: "rev-3",
      author: "Customer C",
      avatar: "/avatars/avatar-3.jpg",
      date: "1 week ago",
      rating: 5,
      verified: true,
      comment: "Helpful product information and clear updates. Received the Wireless Earbuds in pristine condition with 36hr battery life. Exceptional value.",
      images: ["/vittal/wireless-earbuds.png"],
    },
  ],
};

const BASE_DESC = "Vittal Digital brings world-class consumer electronics to doorsteps across India. Enjoy premier hardware, international manufacturer quality, 1-year warranty coverage, and insured express delivery.";

export const DEFAULT_PRODUCTS: Product[] = [
  {
    id: "airpods-pro-2",
    slug: "airpods-pro-2",
    name: "Apple AirPods Pro (2nd Generation)",
    subtitle: "Active Noise Cancellation | Adaptive Transparency | Personalized Spatial Audio | USB-C Charging",
    category: "Audio & Headphones",
    subcategory: "Wireless Earbuds",
    tagline: "Experience Next-Level Sound. Up to 2x more Active Noise Cancellation.",
    description: "Apple AirPods Pro (2nd generation) with USB-C deliver up to 2x more Active Noise Cancellation, Adaptive Audio, Personalized Spatial Audio, and extended battery life with MagSafe Charging Case.",
    price: 19990,
    mrp: 28990,
    offer_price: 19990,
    cost_price: 16500,
    stock_count: 24,
    volume: "MagSafe USB-C Case / White",
    poster_image: "/vittal/products/airpods-pro-gallery-1.jpg",
    images: ["/vittal/products/airpods-pro-gallery-1.jpg","/vittal/products/airpods-pro-gallery-2.jpg","/vittal/products/airpods-pro-gallery-3.jpg","/vittal/products/airpods-pro-gallery-5.jpg","/vittal/products/airpods-pro.jpg"],
    color: "White",
    material: "Gloss White Polycarbonate",
    in_stock: 1,
    rating: 4.6,
    review_count: 2417,
    sold_count: "8,200+ Sold",
    badge: "Bestseller",
    has_colors: true,
    colors: [{"name":"White","image":"/vittal/products/airpods-pro-gallery-1.jpg","colorHex":"#FFFFFF"},{"name":"Black","image":"/vittal/products/airpods-pro-gallery-1.jpg","colorHex":"#0F172A"}],
    features: ["Up to 2x more Active Noise Cancellation compared to previous generation","Adaptive Audio dynamically blends Transparency mode and Active Noise Cancellation","Personalized Spatial Audio with dynamic head tracking places sound all around you","MagSafe Charging Case (USB-C) with speaker, lanyard loop, and Precision Finding","Up to 6 hours of listening time with ANC enabled (up to 30 hours total with case)","IP54 dust, sweat, and water resistance for both AirPods and charging case"],
    specifications: {"Brand":"Apple","Model":"AirPods Pro (2nd Generation)","Audio Technology":"Apple H2 headphone chip, Custom high-excursion Apple driver","Noise Control":"Active Noise Cancellation, Adaptive Transparency, Conversation Awareness","Sensors":"Dual beamforming microphones, inward-facing microphone, skin-detect sensor","Battery Life":"Up to 6 hours listening time on a single charge (up to 30 hours with case)","Charging":"MagSafe charger, Apple Watch charger, Qi-certified chargers, or USB-C connector","Connectivity":"Bluetooth 5.3 wireless technology","Water Resistance":"IP54 dust, sweat, and water resistant (AirPods and Case)"},
    whats_in_box: ["AirPods Pro (2nd Generation)","MagSafe Charging Case (USB-C) with speaker and lanyard loop","Silicone ear tips (four sizes: XS, S, M, L)","USB-C Charge Cable","Documentation & 1-Year India Warranty Certificate"],
    shipping_info: COMMON_SHIPPING,
    return_info: COMMON_RETURNS,
    how_to_use: COMMON_HOW_TO_USE,
    reviews_data: {
      average: 4.6,
      total: 2417,
      breakdown: [
        { star: 5, percentage: 80 },
        { star: 4, percentage: 14 },
        { star: 3, percentage: 4 },
        { star: 2, percentage: 1 },
        { star: 1, percentage: 1 },
      ],
      user_photos: [
        { image: "/vittal/products/airpods-pro-gallery-1.jpg" }
      ],
      list: [
        {
          id: "rev-1",
          author: "Customer Review",
          avatar: "/avatars/avatar-1.jpg",
          date: "Yesterday",
          rating: 5,
          verified: true,
          comment: "Authentic sealed device received quickly with verified manufacturer serial number. Pristine packaging from Vittal Digital.",
        }
      ]
    }
  },
  {
    id: "hp-victus-15",
    slug: "hp-victus-15",
    name: "HP Victus 15 Gaming Laptop (i5, 16GB, 512GB)",
    subtitle: "13th Gen Intel Core i5 | 16GB DDR4 | 512GB NVMe SSD | RTX 4050 6GB",
    category: "Laptops",
    subcategory: "Gaming Laptops",
    tagline: "Power Your Work & Gaming. High-performance gaming notebook.",
    description: "HP Victus 15 Gaming Laptop featuring 13th Gen Intel Core i5-13420H, NVIDIA GeForce RTX 4050 (6GB GDDR6), 15.6-inch FHD 144Hz IPS display, and advanced dual-fan cooling system.",
    price: 74990,
    mrp: 99990,
    offer_price: 74990,
    cost_price: 64000,
    stock_count: 18,
    volume: "15.6\" FHD 144Hz / i5 / 16GB / 512GB / RTX 4050",
    poster_image: "/vittal/products/hp-victus.jpg",
    images: ["/vittal/products/hp-victus.jpg","/vittal/ultraslim-laptop-14.png","/vittal/ultraslim-laptop-14-1.png"],
    color: "Mica Silver",
    material: "Polycarbonate Alloy Chassis",
    in_stock: 1,
    rating: 4.6,
    review_count: 1234,
    sold_count: "2,400+ Sold",
    badge: "Trending",
    has_colors: true,
    colors: [{"name":"Mica Silver","image":"/vittal/products/hp-victus.jpg","colorHex":"#4B4E54"},{"name":"Performance Blue","image":"/vittal/products/hp-victus.jpg","colorHex":"#1E293B"}],
    features: ["13th Generation Intel Core i5-13420H (Up to 4.6 GHz with Intel Turbo Boost)","NVIDIA GeForce RTX 4050 Laptop GPU (6GB GDDR6 dedicated)","15.6-inch diagonal FHD (1920 x 1080) 144Hz 9ms response time IPS micro-edge display","16GB DDR4-3200 MHz RAM (2 x 8GB) + 512GB PCIe Gen4 NVMe M.2 SSD","HP Fast Charge: 0 to 50% in approximately 30 minutes","Dual speakers tuned by B&O with HP Audio Boost"],
    specifications: {"Brand":"HP","Processor":"Intel Core i5-13420H (8 Cores, 12 Threads, Up to 4.6 GHz)","Graphics":"NVIDIA GeForce RTX 4050 (6GB GDDR6)","Memory":"16GB DDR4-3200MHz RAM","Storage":"512GB PCIe Gen4 NVMe SSD","Display":"15.6-inch FHD (1920x1080) 144Hz IPS Anti-Glare","Operating System":"Windows 11 Home","Battery":"70Wh 4-cell Li-ion polymer (Up to 7.5 Hours)"},
    whats_in_box: ["HP Victus 15 Laptop","200W Smart AC Power Adapter","User Manual & Warranty Certificate"],
    shipping_info: COMMON_SHIPPING,
    return_info: COMMON_RETURNS,
    how_to_use: COMMON_HOW_TO_USE,
    reviews_data: {
      average: 4.6,
      total: 1234,
      breakdown: [
        { star: 5, percentage: 80 },
        { star: 4, percentage: 14 },
        { star: 3, percentage: 4 },
        { star: 2, percentage: 1 },
        { star: 1, percentage: 1 },
      ],
      user_photos: [
        { image: "/vittal/products/hp-victus.jpg" }
      ],
      list: [
        {
          id: "rev-1",
          author: "Customer Review",
          avatar: "/avatars/avatar-1.jpg",
          date: "Yesterday",
          rating: 5,
          verified: true,
          comment: "Authentic sealed device received quickly with verified manufacturer serial number. Pristine packaging from Vittal Digital.",
        }
      ]
    }
  },
  {
    id: "galaxy-watch6",
    slug: "galaxy-watch6",
    name: "Samsung Galaxy Watch6 (44mm)",
    subtitle: "Super AMOLED Display | Advanced Sleep Coaching | ECG & Blood Pressure | Sapphire Crystal",
    category: "Smartwatches",
    subcategory: "Fitness & Lifestyle",
    tagline: "Beauty on Your Wrist. Smarter fitness and health tracking.",
    description: "Samsung Galaxy Watch6 44mm with 20% larger display, ultra-durable Sapphire Crystal glass, advanced Sleep Coaching, BioActive Sensor with ECG and Heart Rate tracking, and Wear OS powered by Samsung.",
    price: 27999,
    mrp: 34999,
    offer_price: 27999,
    cost_price: 22000,
    stock_count: 32,
    volume: "44mm Bluetooth / Graphite",
    poster_image: "/vittal/smart-watch-pro-2.png",
    images: ["/vittal/smart-watch-pro-2.png","/vittal/smart-watch-pro.png","/vittal/smart-watch-pro-1.png"],
    color: "Graphite",
    material: "Armor Aluminum Frame & Sapphire Glass",
    in_stock: 1,
    rating: 4.5,
    review_count: 997,
    sold_count: "3,100+ Sold",
    badge: "Top Seller",
    has_colors: true,
    colors: [{"name":"Graphite","image":"/vittal/smart-watch-pro-2.png","colorHex":"#22252A"},{"name":"Silver","image":"/vittal/smart-watch-pro.png","colorHex":"#E2E8F0"}],
    features: ["1.5-inch Super AMOLED Always-On Display with Sapphire Crystal","Comprehensive Sleep Coaching & Sleep Score insights","Samsung BioActive Sensor: Optical Heart Rate, Electrical Heart (ECG), Bioelectrical Impedance","Custom Heart Rate Zones for optimized cardio workouts","Fast Wireless Magnetic Charging (Up to 40 hours typical usage)","5ATM + IP68 Water and Dust Resistance + MIL-STD-810H durability"],
    specifications: {"Brand":"Samsung","Display":"1.5-inch Super AMOLED (480x480) Sapphire Crystal","Processor":"Exynos W930 Dual-Core 1.4GHz","Memory & Storage":"2GB RAM + 16GB Internal Storage","Sensors":"ECG, Heart Rate, Blood Oxygen (SpO2), Temperature, BIA","Battery":"425mAh (Up to 40 Hours)","Water Resistance":"5ATM + IP68 Rating"},
    whats_in_box: ["Samsung Galaxy Watch6 (44mm)","Fast Wireless Magnetic Charging Puck to USB-C","Quick Start Guide & Warranty Documentation"],
    shipping_info: COMMON_SHIPPING,
    return_info: COMMON_RETURNS,
    how_to_use: COMMON_HOW_TO_USE,
    reviews_data: {
      average: 4.5,
      total: 997,
      breakdown: [
        { star: 5, percentage: 80 },
        { star: 4, percentage: 14 },
        { star: 3, percentage: 4 },
        { star: 2, percentage: 1 },
        { star: 1, percentage: 1 },
      ],
      user_photos: [
        { image: "/vittal/smart-watch-pro-2.png" }
      ],
      list: [
        {
          id: "rev-1",
          author: "Customer Review",
          avatar: "/avatars/avatar-1.jpg",
          date: "Yesterday",
          rating: 5,
          verified: true,
          comment: "Authentic sealed device received quickly with verified manufacturer serial number. Pristine packaging from Vittal Digital.",
        }
      ]
    }
  },
  {
    id: "dualsense-ps5",
    slug: "dualsense-ps5",
    name: "PS5 DualSense Wireless Controller",
    subtitle: "Haptic Feedback | Adaptive Triggers | Built-In Microphone & Headset Jack",
    category: "Gaming & Accessories",
    subcategory: "Controllers",
    tagline: "Bring Gaming Worlds to Life. Feel every action.",
    description: "Sony PlayStation 5 DualSense Wireless Controller featuring revolutionary immersive haptic feedback, dynamic adaptive triggers, built-in motion sensor, integrated microphone, and signature comfortable grip.",
    price: 4799,
    mrp: 7490,
    offer_price: 4799,
    cost_price: 3600,
    stock_count: 50,
    volume: "Wireless Controller / White",
    poster_image: "/vittal/products/ps5-controller.jpg",
    images: ["/vittal/products/ps5-controller.jpg","/vittal/products/hero-dualsense.jpg"],
    color: "White",
    material: "Textured Matte Ergonomic Grip",
    in_stock: 1,
    rating: 4.7,
    review_count: 3102,
    sold_count: "9,500+ Sold",
    badge: "Bestseller",
    has_colors: true,
    colors: [{"name":"White","image":"/vittal/products/ps5-controller.jpg","colorHex":"#FFFFFF"},{"name":"Midnight Black","image":"/vittal/products/hero-dualsense.jpg","colorHex":"#0F172A"}],
    features: ["Immersive Haptic Feedback replaces traditional rumble motors","Dynamic Adaptive Triggers with variable force resistance","Built-in microphone and 3.5mm headset jack with instant mute button","Create button to capture and broadcast epic gaming moments","Built-in rechargeable battery via USB Type-C fast charging","Intuitive motion sensors with integrated accelerometer and gyroscope"],
    specifications: {"Brand":"Sony PlayStation","Compatibility":"PlayStation 5, PC, Mac, iOS, Android","Connectivity":"Bluetooth 5.1 & USB Type-C","Battery":"1,560mAh Built-in Rechargeable Li-Ion","Weight":"Approx. 280g"},
    whats_in_box: ["PS5 DualSense Wireless Controller","Instruction Manual & Warranty Certificate"],
    shipping_info: COMMON_SHIPPING,
    return_info: COMMON_RETURNS,
    how_to_use: COMMON_HOW_TO_USE,
    reviews_data: {
      average: 4.7,
      total: 3102,
      breakdown: [
        { star: 5, percentage: 80 },
        { star: 4, percentage: 14 },
        { star: 3, percentage: 4 },
        { star: 2, percentage: 1 },
        { star: 1, percentage: 1 },
      ],
      user_photos: [
        { image: "/vittal/products/ps5-controller.jpg" }
      ],
      list: [
        {
          id: "rev-1",
          author: "Customer Review",
          avatar: "/avatars/avatar-1.jpg",
          date: "Yesterday",
          rating: 5,
          verified: true,
          comment: "Authentic sealed device received quickly with verified manufacturer serial number. Pristine packaging from Vittal Digital.",
        }
      ]
    }
  },
  {
    id: "jbl-charge-5",
    slug: "jbl-charge-5",
    name: "JBL Charge 5 Portable Speaker",
    subtitle: "JBL Pro Sound | 20h Playback | IP67 Waterproof & Dustproof | Built-in Powerbank",
    category: "Speakers",
    subcategory: "Bluetooth Speakers",
    tagline: "Bold JBL Original Pro Sound with Long-Lasting Powerbank.",
    description: "JBL Charge 5 portable Bluetooth speaker delivers bold JBL Original Pro Sound with an optimized long excursion driver, separate tweeter, and dual pumping JBL bass radiators. Up to 20 hours of playtime and built-in powerbank.",
    price: 9999,
    mrp: 13999,
    offer_price: 9999,
    cost_price: 7800,
    stock_count: 45,
    volume: "30W RMS / IP67 Waterproof",
    poster_image: "/vittal/products/jbl-charge5.jpg",
    images: ["/vittal/products/jbl-charge5.jpg"],
    color: "Black",
    material: "Rugged Fabric & Rubberized Housing",
    in_stock: 1,
    rating: 4.6,
    review_count: 1876,
    sold_count: "4,800+ Sold",
    badge: "Popular",
    has_colors: true,
    colors: [{"name":"Black","image":"/vittal/products/jbl-charge5.jpg","colorHex":"#18181B"},{"name":"Squad Blue","image":"/vittal/products/jbl-charge5.jpg","colorHex":"#1E3A8A"}],
    features: ["Bold JBL Original Pro Sound with racetrack-shaped driver & separate tweeter","Up to 20 Hours of battery life on a single charge","IP67 Waterproof and Dustproof for all-weather outdoor adventures","PartyBoost allows pairing multiple JBL PartyBoost-compatible speakers","Built-in 7,500mAh Powerbank charges smartphones and tablets on the go"],
    specifications: {"Brand":"JBL by HARMAN","Output Power":"30W RMS (Woofer) + 10W RMS (Tweeter)","Frequency Response":"60Hz – 20kHz","Battery Type":"Li-ion polymer 27Wh (7,500mAh)","Charging Time":"4 hours (5V/3A USB-C)","Bluetooth":"Version 5.1"},
    whats_in_box: ["JBL Charge 5 Portable Speaker","Type-C USB Cable","Quick Start Guide & Safety Sheet"],
    shipping_info: COMMON_SHIPPING,
    return_info: COMMON_RETURNS,
    how_to_use: COMMON_HOW_TO_USE,
    reviews_data: {
      average: 4.6,
      total: 1876,
      breakdown: [
        { star: 5, percentage: 80 },
        { star: 4, percentage: 14 },
        { star: 3, percentage: 4 },
        { star: 2, percentage: 1 },
        { star: 1, percentage: 1 },
      ],
      user_photos: [
        { image: "/vittal/products/jbl-charge5.jpg" }
      ],
      list: [
        {
          id: "rev-1",
          author: "Customer Review",
          avatar: "/avatars/avatar-1.jpg",
          date: "Yesterday",
          rating: 5,
          verified: true,
          comment: "Authentic sealed device received quickly with verified manufacturer serial number. Pristine packaging from Vittal Digital.",
        }
      ]
    }
  },
  {
    id: "iphone-15-128",
    slug: "iphone-15-128",
    name: "iPhone 15 (128GB) Imported",
    subtitle: "Dynamic Island | 48MP Main Camera | A16 Bionic Chip | USB-C",
    category: "Smartphones",
    subcategory: "iOS Phones",
    tagline: "New Camera. New Design. Dynamic Island for Everything.",
    description: "Apple iPhone 15 with Dynamic Island, 48MP high-resolution camera, color-infused glass and aluminum design, A16 Bionic powerhouse chip, and USB-C connectivity. 100% unlocked for Indian telecom networks.",
    price: 62990,
    mrp: 92990,
    offer_price: 62990,
    cost_price: 54000,
    stock_count: 20,
    volume: "128GB / Black",
    poster_image: "/vittal/products/iphone-15.jpg",
    images: ["/vittal/products/iphone-15.jpg"],
    color: "Black",
    material: "Color-Infused Glass & Aerospace Aluminum",
    in_stock: 1,
    rating: 4.8,
    review_count: 4205,
    sold_count: "7,800+ Sold",
    badge: "Bestseller",
    has_colors: true,
    colors: [{"name":"Black","image":"/vittal/products/iphone-15.jpg","colorHex":"#1C1D1F"},{"name":"Blue","image":"/vittal/products/iphone-15.jpg","colorHex":"#D4E5F0"}],
    features: ["Dynamic Island bubbles up alerts and Live Activities seamlessly","48MP Main camera with 2x Telephoto optical quality zoom","Next-generation portraits with focus and depth control","A16 Bionic chip powers advanced photography and gaming with exceptional efficiency","All-day battery life with up to 20 hours video playback","USB-C connector with universal charging convenience"],
    specifications: {"Brand":"Apple","Display":"6.1-inch Super Retina XDR OLED (2556x1179)","Processor":"A16 Bionic Chip (6-Core CPU, 5-Core GPU)","Camera":"48MP Main + 12MP Ultra Wide with 2x Telephoto","Connectivity":"5G, Wi-Fi 6, Bluetooth 5.3, USB-C","Operating System":"iOS 18"},
    whats_in_box: ["iPhone 15 (128GB)","USB-C Charge Cable (1m)","SIM Ejector Pin & Documentation"],
    shipping_info: COMMON_SHIPPING,
    return_info: COMMON_RETURNS,
    how_to_use: COMMON_HOW_TO_USE,
    reviews_data: {
      average: 4.8,
      total: 4205,
      breakdown: [
        { star: 5, percentage: 80 },
        { star: 4, percentage: 14 },
        { star: 3, percentage: 4 },
        { star: 2, percentage: 1 },
        { star: 1, percentage: 1 },
      ],
      user_photos: [
        { image: "/vittal/products/iphone-15.jpg" }
      ],
      list: [
        {
          id: "rev-1",
          author: "Customer Review",
          avatar: "/avatars/avatar-1.jpg",
          date: "Yesterday",
          rating: 5,
          verified: true,
          comment: "Authentic sealed device received quickly with verified manufacturer serial number. Pristine packaging from Vittal Digital.",
        }
      ]
    }
  },
  {
    id: "galaxy-s24-256",
    slug: "galaxy-s24-256",
    name: "Samsung Galaxy S24 (256GB)",
    subtitle: "Galaxy AI | 50MP ProVisual Engine | 120Hz Dynamic AMOLED 2X | Armor Aluminum",
    category: "Smartphones",
    subcategory: "Android Flagships",
    tagline: "Galaxy AI Is Here. The standard for flagship mobile tech.",
    description: "Samsung Galaxy S24 with built-in Galaxy AI features including Live Translate, Circle to Search, and Note Assist. Equipped with brilliant 6.2\" Dynamic AMOLED 2X 120Hz display, 50MP triple-camera setup, and Snapdragon 8 Gen 3 for Galaxy.",
    price: 74999,
    mrp: 91999,
    offer_price: 74999,
    cost_price: 64000,
    stock_count: 28,
    volume: "256GB / Onyx Black",
    poster_image: "/vittal/products/galaxy-s24.jpg",
    images: ["/vittal/products/galaxy-s24.jpg"],
    color: "Onyx Black",
    material: "Armor Aluminum 2.0 & Gorilla Glass Victus 2",
    in_stock: 1,
    rating: 4.6,
    review_count: 2135,
    sold_count: "4,100+ Sold",
    badge: "Trending",
    has_colors: true,
    colors: [{"name":"Onyx Black","image":"/vittal/products/galaxy-s24.jpg","colorHex":"#1E2024"},{"name":"Marble Gray","image":"/vittal/products/galaxy-s24.jpg","colorHex":"#D1D5DB"}],
    features: ["Galaxy AI: Circle to Search with Google, Live Translate, and Generative Photo Edit","50MP High-Resolution Camera with 3x Optical Zoom and AI Nightography","6.2-inch FHD+ Dynamic AMOLED 2X 1-120Hz Adaptive Refresh Display (2600 nits peak)","Enhanced Armor Aluminum frame with IP68 water & dust resistance","Snapdragon 8 Gen 3 with larger vapor chamber cooling system"],
    specifications: {"Brand":"Samsung","Display":"6.2\" Dynamic AMOLED 2X FHD+ 120Hz","Processor":"Snapdragon 8 Gen 3 Mobile Platform","Memory & Storage":"8GB RAM + 256GB UFS 4.0 Storage","Battery":"4,000mAh with 25W Fast Charging","Cameras":"50MP Main + 12MP Ultra-Wide + 10MP 3x Telephoto"},
    whats_in_box: ["Samsung Galaxy S24","USB-C to USB-C Cable","SIM Tray Ejector & Warranty Card"],
    shipping_info: COMMON_SHIPPING,
    return_info: COMMON_RETURNS,
    how_to_use: COMMON_HOW_TO_USE,
    reviews_data: {
      average: 4.6,
      total: 2135,
      breakdown: [
        { star: 5, percentage: 80 },
        { star: 4, percentage: 14 },
        { star: 3, percentage: 4 },
        { star: 2, percentage: 1 },
        { star: 1, percentage: 1 },
      ],
      user_photos: [
        { image: "/vittal/products/galaxy-s24.jpg" }
      ],
      list: [
        {
          id: "rev-1",
          author: "Customer Review",
          avatar: "/avatars/avatar-1.jpg",
          date: "Yesterday",
          rating: 5,
          verified: true,
          comment: "Authentic sealed device received quickly with verified manufacturer serial number. Pristine packaging from Vittal Digital.",
        }
      ]
    }
  },
  {
    id: "lenovo-ideapad-slim5",
    slug: "lenovo-ideapad-slim5",
    name: "Lenovo IdeaPad Slim 5 (i5, 16GB, 512GB)",
    subtitle: "Intel Core i5 13th Gen | 16GB LPDDR5 | 512GB SSD | 14\" WUXGA OLED Display",
    category: "Laptops",
    subcategory: "Thin & Light",
    tagline: "Effortless Portability & Performance.",
    description: "Lenovo IdeaPad Slim 5 thin and light laptop featuring 14-inch WUXGA OLED 400-nit 100% DCI-P3 display, 13th Gen Intel Core i5-13500H, 16GB LPDDR5 RAM, 512GB SSD, and premium all-metal aluminum body.",
    price: 59990,
    mrp: 76990,
    offer_price: 59990,
    cost_price: 51000,
    stock_count: 22,
    volume: "14\" OLED / i5 / 16GB / 512GB",
    poster_image: "/vittal/products/lenovo-ideapad.jpg",
    images: ["/vittal/products/lenovo-ideapad.jpg"],
    color: "Cloud Grey",
    material: "All-Metal Anodized Aluminum",
    in_stock: 1,
    rating: 4.5,
    review_count: 843,
    sold_count: "1,600+ Sold",
    badge: "Deal",
    has_colors: true,
    colors: [{"name":"Cloud Grey","image":"/vittal/products/lenovo-ideapad.jpg","colorHex":"#9CA3AF"}],
    features: ["14\" WUXGA (1920x1200) OLED display with 100% DCI-P3 & DisplayHDR 500 True Black","Intel Core i5-13500H Processor (12 Cores, 16 Threads, up to 4.7 GHz)","Military-grade MIL-STD-810H durability standard certified","56.6Wh battery with Rapid Charge Boost (2 hours of use in 15 minutes)","FHD infrared webcam with privacy shutter and Windows Hello facial recognition"],
    specifications: {"Brand":"Lenovo","Processor":"Intel Core i5-13500H (12 Cores, up to 4.7 GHz)","Memory":"16GB LPDDR5-5200MHz","Storage":"512GB PCIe 4.0 NVMe M.2 SSD","Display":"14\" WUXGA OLED 400 nits 100% DCI-P3","Weight":"1.46 kg"},
    whats_in_box: ["Lenovo IdeaPad Slim 5 Laptop","65W USB-C AC Adapter","User Manual & Warranty Certificate"],
    shipping_info: COMMON_SHIPPING,
    return_info: COMMON_RETURNS,
    how_to_use: COMMON_HOW_TO_USE,
    reviews_data: {
      average: 4.5,
      total: 843,
      breakdown: [
        { star: 5, percentage: 80 },
        { star: 4, percentage: 14 },
        { star: 3, percentage: 4 },
        { star: 2, percentage: 1 },
        { star: 1, percentage: 1 },
      ],
      user_photos: [
        { image: "/vittal/products/lenovo-ideapad.jpg" }
      ],
      list: [
        {
          id: "rev-1",
          author: "Customer Review",
          avatar: "/avatars/avatar-1.jpg",
          date: "Yesterday",
          rating: 5,
          verified: true,
          comment: "Authentic sealed device received quickly with verified manufacturer serial number. Pristine packaging from Vittal Digital.",
        }
      ]
    }
  },
  {
    id: "galaxy-tab-s9-124",
    slug: "galaxy-tab-s9-124",
    name: "Samsung Galaxy Tab S9 (12.4\", 256GB)",
    subtitle: "Dynamic AMOLED 2X 120Hz | S Pen Included | Snapdragon 8 Gen 2 | IP68 Water Resistant",
    category: "Tablets",
    subcategory: "Pro Tablets",
    tagline: "Pro Productivity & Cinematic Viewing with S Pen.",
    description: "Samsung Galaxy Tab S9+ with 12.4\" Dynamic AMOLED 2X 120Hz display, bundled IP68 water-resistant S Pen, quad AKG speakers with Dolby Atmos, and Snapdragon 8 Gen 2 for Galaxy flagship chipset.",
    price: 64999,
    mrp: 81999,
    offer_price: 64999,
    cost_price: 54000,
    stock_count: 15,
    volume: "12.4\" AMOLED / 12GB / 256GB / Wi-Fi",
    poster_image: "/vittal/products/galaxy-tabs9.jpg",
    images: ["/vittal/products/galaxy-tabs9.jpg"],
    color: "Beige",
    material: "Armor Aluminum Unibody",
    in_stock: 1,
    rating: 4.5,
    review_count: 679,
    sold_count: "1,100+ Sold",
    badge: "Featured",
    has_colors: true,
    colors: [{"name":"Beige","image":"/vittal/products/galaxy-tabs9.jpg","colorHex":"#E5E0D8"},{"name":"Graphite","image":"/vittal/products/galaxy-tabs9.jpg","colorHex":"#374151"}],
    features: ["12.4\" Dynamic AMOLED 2X 120Hz display with HDR10+ and Vision Booster","Bundled bi-directional charging IP68 S Pen with ultra-low latency","First water and dust-resistant Galaxy Tab S series with IP68 certification","Quad AKG stereo speakers with immersive Dolby Atmos surround sound","10,090mAh long-lasting battery with 45W Super Fast Charging support"],
    specifications: {"Brand":"Samsung","Display":"12.4-inch Dynamic AMOLED 2X (2800x1752) 120Hz","Processor":"Snapdragon 8 Gen 2 for Galaxy","Memory & Storage":"12GB RAM + 256GB Storage (microSD expandable up to 1TB)","Battery":"10,090mAh with 45W Fast Charging"},
    whats_in_box: ["Samsung Galaxy Tab S9+ Tablet","S Pen with magnetic charging","USB-C to USB-C Cable","Quick Start Guide"],
    shipping_info: COMMON_SHIPPING,
    return_info: COMMON_RETURNS,
    how_to_use: COMMON_HOW_TO_USE,
    reviews_data: {
      average: 4.5,
      total: 679,
      breakdown: [
        { star: 5, percentage: 80 },
        { star: 4, percentage: 14 },
        { star: 3, percentage: 4 },
        { star: 2, percentage: 1 },
        { star: 1, percentage: 1 },
      ],
      user_photos: [
        { image: "/vittal/products/galaxy-tabs9.jpg" }
      ],
      list: [
        {
          id: "rev-1",
          author: "Customer Review",
          avatar: "/avatars/avatar-1.jpg",
          date: "Yesterday",
          rating: 5,
          verified: true,
          comment: "Authentic sealed device received quickly with verified manufacturer serial number. Pristine packaging from Vittal Digital.",
        }
      ]
    }
  },
  {
    id: "airpods-max-pink",
    slug: "airpods-max-pink",
    name: "Apple AirPods Max",
    subtitle: "Active Noise Cancellation | Transparency Mode | Personalized Spatial Audio | USB-C",
    category: "Audio & Headphones",
    subcategory: "Over-Ear Headphones",
    tagline: "Pure Acoustic Clarity. The ultimate personal listening experience.",
    description: "Apple AirPods Max over-ear headphones with high-fidelity audio, industry-leading Active Noise Cancellation, Transparency mode, Personalized Spatial Audio with dynamic head tracking, and luxurious acoustically engineered memory foam ear cushions.",
    price: 59990,
    mrp: 69990,
    offer_price: 59990,
    cost_price: 51000,
    stock_count: 14,
    volume: "Over-Ear / Pink",
    poster_image: "/vittal/products/airpods-max-spotlight.jpg",
    images: [
      "/vittal/products/airpods-max-spotlight.jpg",
      "/vittal/products/airpods-max-silver-transparent.png",
      "/vittal/products/airpods-max-black-transparent.png",
    ],
    color: "Pink",
    material: "Anodized Aluminum Cups & Breathable Knit Mesh Canopy",
    in_stock: 1,
    rating: 4.7,
    review_count: 1029,
    sold_count: "2,100+ Sold",
    badge: "Spotlight",
    has_colors: true,
    colors: [
      { name: "Pink", image: "/vittal/products/airpods-max-spotlight.jpg", colorHex: "#F472B6" },
      { name: "Silver", image: "/vittal/products/airpods-max-silver-transparent.png", colorHex: "#E2E8F0" },
      { name: "Space Black", image: "/vittal/products/airpods-max-black-transparent.png", colorHex: "#1E2024" }
    ],
    features: ["Apple-designed 40mm dynamic driver for wide frequency range and rich bass","Pro-level Active Noise Cancellation removes external sound completely","Transparency mode lets outside sound in so you can hear your environment","Personalized Spatial Audio with dynamic head tracking for theater-like sound","Up to 20 hours of listening with ANC and Spatial Audio enabled on a single charge"],
    specifications: {"Brand":"Apple","Driver":"Apple-designed 40mm dynamic driver","Chips":"Apple H1 headphone chip (one in each ear cup)","Battery Life":"Up to 20 hours with ANC / Transparency enabled","Charging":"USB-C Fast Charging (5 mins charge gives 1.5 hours playback)"},
    whats_in_box: ["AirPods Max","Smart Case","USB-C Charge Cable","Documentation"],
    shipping_info: COMMON_SHIPPING,
    return_info: COMMON_RETURNS,
    how_to_use: COMMON_HOW_TO_USE,
    reviews_data: {
      average: 4.7,
      total: 1029,
      breakdown: [
        { star: 5, percentage: 80 },
        { star: 4, percentage: 14 },
        { star: 3, percentage: 4 },
        { star: 2, percentage: 1 },
        { star: 1, percentage: 1 },
      ],
      user_photos: [
        { image: "/vittal/products/airpods-max-spotlight.jpg" }
      ],
      list: [
        {
          id: "rev-1",
          author: "Customer Review",
          avatar: "/avatars/avatar-1.jpg",
          date: "Yesterday",
          rating: 5,
          verified: true,
          comment: "Authentic sealed device received quickly with verified manufacturer serial number. Pristine packaging from Vittal Digital.",
        }
      ]
    }
  },
  {
    id: "lg-ultragear-27",
    slug: "lg-ultragear-27",
    name: "LG UltraGear 27\" Monitor (144Hz, IPS)",
    subtitle: "27\" QHD (2560x1440) Nano IPS | 1ms (GtG) | 144Hz | NVIDIA G-SYNC & AMD FreeSync",
    category: "Monitors",
    subcategory: "Gaming Displays",
    tagline: "Ultra-Fast Gaming Excellence. 1ms IPS Speed.",
    description: "LG UltraGear 27-inch QHD gaming monitor with 144Hz refresh rate, 1ms GtG response time on IPS panel, NVIDIA G-SYNC compatible, AMD FreeSync Premium, and HDR10 color accuracy.",
    price: 18990,
    mrp: 23990,
    offer_price: 18990,
    cost_price: 15000,
    stock_count: 26,
    volume: "27\" QHD 144Hz 1ms IPS",
    poster_image: "/vittal/products/lg-ultragear.jpg",
    images: ["/vittal/products/lg-ultragear.jpg"],
    color: "Matte Black",
    material: "Ergonomic Tilt/Height Adjustable Stand",
    in_stock: 1,
    rating: 4.6,
    review_count: 744,
    sold_count: "1,500+ Sold",
    badge: "Deal",
    has_colors: true,
    colors: [{"name":"Matte Black","image":"/vittal/products/lg-ultragear.jpg","colorHex":"#18181B"}],
    features: ["27-inch QHD (2560 x 1440) IPS display with 99% sRGB color gamut","144Hz ultra-smooth gaming refresh rate with 1ms (GtG) response time","NVIDIA G-SYNC Compatible and AMD FreeSync Premium certified","HDR10 high dynamic range support with vibrant visual contrast","Ergonomic stand with height, tilt, and pivot adjustments"],
    specifications: {"Brand":"LG","Screen Size":"27 Inch (68.5 cm) QHD IPS","Resolution":"2560 x 1440 Pixels","Refresh Rate":"144Hz","Response Time":"1ms (GtG)","Ports":"2x HDMI, 1x DisplayPort 1.4, Headphone Out"},
    whats_in_box: ["LG UltraGear 27\" Monitor","DisplayPort Cable","Power Adapter & Cable","Stand Base & Stem"],
    shipping_info: COMMON_SHIPPING,
    return_info: COMMON_RETURNS,
    how_to_use: COMMON_HOW_TO_USE,
    reviews_data: {
      average: 4.6,
      total: 744,
      breakdown: [
        { star: 5, percentage: 80 },
        { star: 4, percentage: 14 },
        { star: 3, percentage: 4 },
        { star: 2, percentage: 1 },
        { star: 1, percentage: 1 },
      ],
      user_photos: [
        { image: "/vittal/products/lg-ultragear.jpg" }
      ],
      list: [
        {
          id: "rev-1",
          author: "Customer Review",
          avatar: "/avatars/avatar-1.jpg",
          date: "Yesterday",
          rating: 5,
          verified: true,
          comment: "Authentic sealed device received quickly with verified manufacturer serial number. Pristine packaging from Vittal Digital.",
        }
      ]
    }
  },
  {
    id: "oneplus-12r-16gb",
    slug: "oneplus-12r-16gb",
    name: "OnePlus 12R (16GB, 256GB)",
    subtitle: "Snapdragon 8 Gen 2 | 1.5K 120Hz ProXDR Display | 5,500mAh | 100W SUPERVOOC",
    category: "Smartphones",
    subcategory: "Android Flagships",
    tagline: "Smooth Beyond Belief. Flagship performance powerhouse.",
    description: "OnePlus 12R flagship smartphone powered by Snapdragon 8 Gen 2, 16GB LPDDR5X RAM, 4th Gen 120Hz ProXDR LTPO4.0 AMOLED display, enormous 5,500mAh battery with 100W SUPERVOOC flash charging.",
    price: 42999,
    mrp: 52999,
    offer_price: 42999,
    cost_price: 36500,
    stock_count: 35,
    volume: "16GB RAM + 256GB / Cool Blue",
    poster_image: "/vittal/products/oneplus-12r.jpg",
    images: ["/vittal/products/oneplus-12r.jpg"],
    color: "Cool Blue",
    material: "Matte Glass Back & Aluminum Frame",
    in_stock: 1,
    rating: 4.5,
    review_count: 1349,
    sold_count: "3,700+ Sold",
    badge: "Trending",
    has_colors: true,
    colors: [{"name":"Cool Blue","image":"/vittal/products/oneplus-12r.jpg","colorHex":"#60A5FA"},{"name":"Iron Gray","image":"/vittal/products/oneplus-12r.jpg","colorHex":"#374151"}],
    features: ["Qualcomm Snapdragon 8 Gen 2 chipset with Dual Cryo-velocity VC cooling","6.78\" 1.5K 120Hz ProXDR LTPO4.0 AMOLED display with 4,500 nits peak brightness","Massive 5,500mAh dual-cell battery: longest-lasting battery in any OnePlus phone","100W SUPERVOOC charging: 1% to 100% in just 26 minutes","50MP Sony IMX890 camera with Optical Image Stabilization (OIS)"],
    specifications: {"Brand":"OnePlus","Processor":"Qualcomm Snapdragon 8 Gen 2 (4nm)","Memory":"16GB LPDDR5X RAM","Storage":"256GB UFS 3.1","Display":"6.78\" 1.5K AMOLED 1-120Hz LTPO4.0","Battery":"5,500mAh with 100W SUPERVOOC"},
    whats_in_box: ["OnePlus 12R","100W SUPERVOOC Power Adapter","Type-A to Type-C Cable","Quick Start Guide & SIM Ejector"],
    shipping_info: COMMON_SHIPPING,
    return_info: COMMON_RETURNS,
    how_to_use: COMMON_HOW_TO_USE,
    reviews_data: {
      average: 4.5,
      total: 1349,
      breakdown: [
        { star: 5, percentage: 80 },
        { star: 4, percentage: 14 },
        { star: 3, percentage: 4 },
        { star: 2, percentage: 1 },
        { star: 1, percentage: 1 },
      ],
      user_photos: [
        { image: "/vittal/products/oneplus-12r.jpg" }
      ],
      list: [
        {
          id: "rev-1",
          author: "Customer Review",
          avatar: "/avatars/avatar-1.jpg",
          date: "Yesterday",
          rating: 5,
          verified: true,
          comment: "Authentic sealed device received quickly with verified manufacturer serial number. Pristine packaging from Vittal Digital.",
        }
      ]
    }
  },
  {
    id: "airpods-pro-2",
    slug: "airpods-pro-2",
    name: "Apple AirPods Pro (2nd Generation)",
    subtitle: "Active Noise Cancellation | Adaptive Transparency | Personalized Spatial Audio | USB-C Charging",
    category: "Audio & Headphones",
    subcategory: "Wireless Earbuds",
    tagline: "Experience Next-Level Sound. Up to 2x more Active Noise Cancellation.",
    description: "Apple AirPods Pro (2nd generation) with USB-C deliver up to 2x more Active Noise Cancellation, Adaptive Audio, Personalized Spatial Audio, and extended battery life with MagSafe Charging Case.",
    price: 19990,
    mrp: 28990,
    offer_price: 19990,
    cost_price: 16500,
    stock_count: 24,
    volume: "MagSafe USB-C Case / White",
    poster_image: "/vittal/products/airpods-pro-gallery-1.jpg",
    images: [
      "/vittal/products/airpods-pro-gallery-1.jpg",
      "/vittal/products/airpods-pro-gallery-2.jpg",
      "/vittal/products/airpods-pro-gallery-3.jpg",
      "/vittal/products/airpods-pro-gallery-5.jpg",
      "/vittal/products/airpods-pro.jpg"
    ],
    color: "White",
    material: "Gloss White Polycarbonate",
    in_stock: 1,
    rating: 4.6,
    review_count: 2417,
    sold_count: "8,200+ Sold",
    badge: "Bestseller",
    has_colors: true,
    colors: [
      { name: "White", image: "/vittal/products/airpods-pro-gallery-1.jpg", colorHex: "#FFFFFF" },
      { name: "Black", image: "/vittal/products/airpods-pro-gallery-1.jpg", colorHex: "#0F172A" }
    ],
    features: [
      "Up to 2x more Active Noise Cancellation compared to previous generation",
      "Adaptive Audio dynamically blends Transparency mode and Active Noise Cancellation",
      "Personalized Spatial Audio with dynamic head tracking places sound all around you",
      "MagSafe Charging Case (USB-C) with speaker, lanyard loop, and Precision Finding",
      "Up to 6 hours of listening time with ANC enabled (up to 30 hours total with case)",
      "IP54 dust, sweat, and water resistance for both AirPods and charging case"
    ],
    specifications: {
      "Brand": "Apple",
      "Model": "AirPods Pro (2nd Generation) with MagSafe Case (USB-C)",
      "Audio Technology": "Apple H2 headphone chip, Custom high-excursion Apple driver",
      "Noise Control": "Active Noise Cancellation, Adaptive Transparency, Conversation Awareness",
      "Sensors": "Dual beamforming microphones, inward-facing microphone, skin-detect sensor",
      "Battery Life": "Up to 6 hours listening time on a single charge (up to 30 hours with case)",
      "Charging": "MagSafe charger, Apple Watch charger, Qi-certified chargers, or USB-C connector",
      "Connectivity": "Bluetooth 5.3 wireless technology",
      "Water Resistance": "IP54 dust, sweat, and water resistant (AirPods and Case)"
    },
    whats_in_box: [
      "AirPods Pro (2nd Generation)",
      "MagSafe Charging Case (USB-C) with speaker and lanyard loop",
      "Silicone ear tips (four sizes: XS, S, M, L)",
      "USB-C Charge Cable",
      "Documentation & 1-Year India Warranty Certificate"
    ],
    shipping_info: COMMON_SHIPPING,
    return_info: COMMON_RETURNS,
    how_to_use: COMMON_HOW_TO_USE,
    reviews_data: {
      average: 4.6,
      total: 2417,
      breakdown: [
        { star: 5, percentage: 82 },
        { star: 4, percentage: 12 },
        { star: 3, percentage: 4 },
        { star: 2, percentage: 1 },
        { star: 1, percentage: 1 },
      ],
      user_photos: [
        { image: "/vittal/products/airpods-pro-gallery-1.jpg" },
        { image: "/vittal/products/airpods-pro-gallery-2.jpg" },
        { image: "/vittal/products/airpods-pro-gallery-3.jpg" },
      ],
      list: [
        {
          id: "rev-airpods-1",
          author: "Rahul S.",
          avatar: "/avatars/avatar-1.jpg",
          date: "Yesterday",
          rating: 5,
          verified: true,
          comment: "Authentic sealed Apple AirPods Pro 2 received in Thrissur in just 2 days. The noise cancellation is breathtaking on flights and commutes. Serial verified on Apple Coverage!",
        },
        {
          id: "rev-airpods-2",
          author: "Ananya M.",
          avatar: "/avatars/avatar-2.jpg",
          date: "3 days ago",
          rating: 5,
          verified: true,
          comment: "The USB-C case with lanyard loop is so convenient. Spatial audio with Dolby Atmos sounds like you are right inside a concert hall. Incredible pricing from Vittal Digital.",
        },
        {
          id: "rev-airpods-3",
          author: "Karthik V.",
          avatar: "/avatars/avatar-3.jpg",
          date: "1 week ago",
          rating: 5,
          verified: true,
          comment: "Best purchase this year. The 5% UPI discount worked instantly, and customer care responded on WhatsApp within 2 minutes. 100% genuine factory sealed stock.",
        }
      ],
    },
  },
  {
    id: "ultraslim-laptop-14",
    slug: "ultraslim-laptop-14",
    name: "UltraSlim Laptop 14",
    subtitle: "High-Performance Lightweight Workstation",
    category: "Laptops",
    subcategory: "Ultraportables",
    tagline: "Power Your Work. Built for your next big idea.",
    description: "Sleek, powerful ultra-portable laptop with vibrant 2.8K OLED display, 16GB LPDDR5 RAM, 512GB NVMe SSD, and up to 16 hours of battery life.",
    price: 54990,
    mrp: 69990,
    offer_price: 54990,
    cost_price: 46000,
    stock_count: 35,
    volume: "14-inch OLED / 16GB / 512GB",
    poster_image: "/vittal/ultraslim-laptop-14.png",
    images: ["/vittal/ultraslim-laptop-14.png", "/vittal/ultraslim-laptop-14-1.png", "/vittal/ultraslim-laptop-14-2.png"],
    color: "Space Gray",
    material: "CNC Aluminum Unibody",
    in_stock: 1,
    rating: 4.8,
    review_count: 324,
    sold_count: "1,200+ delivered across India",
    badge: "New",
    has_colors: false,
    colors: [],
    features: COMMON_FEATURES,
    specifications: {
      ...COMMON_SPECS,
      "Display": "14-inch 2.8K OLED 120Hz 500-nit Screen",
      "Memory & Storage": "16GB LPDDR5 RAM + 512GB NVMe SSD",
      "Battery": "70Wh (Up to 16 Hours)",
    },
    whats_in_box: COMMON_WHATS_IN_BOX,
    shipping_info: COMMON_SHIPPING,
    return_info: COMMON_RETURNS,
    how_to_use: COMMON_HOW_TO_USE,
    reviews_data: COMMON_REVIEWS,
  },
  {
    id: "smart-watch-pro",
    slug: "smart-watch-pro",
    name: "Smart Watch Pro",
    subtitle: "Aerospace-Grade Titanium Lifestyle Watch",
    category: "Smartwatches",
    subcategory: "Fitness & Lifestyle",
    tagline: "Smarter Every Day. Stay connected. Keep moving.",
    description: "Advanced 1.43\" AMOLED fitness & lifestyle smartwatch with crystal-clear Bluetooth calling, 24/7 health tracking, 14-day battery life, and durable titanium bezel.",
    price: 6990,
    mrp: 9990,
    offer_price: 6990,
    cost_price: 4900,
    stock_count: 65,
    volume: "1.43-inch AMOLED / Titanium Bezel",
    poster_image: "/vittal/smart-watch-pro.png",
    images: ["/vittal/smart-watch-pro.png", "/vittal/smart-watch-pro-1.png", "/vittal/smart-watch-pro-2.png"],
    color: "Titanium Silver",
    material: "Aerospace Titanium & Sapphire Glass",
    in_stock: 1,
    rating: 4.7,
    review_count: 540,
    sold_count: "2,800+ delivered across India",
    badge: "Trending",
    has_colors: false,
    colors: [],
    features: COMMON_FEATURES,
    specifications: {
      ...COMMON_SPECS,
      "Display": "1.43-inch Ultra AMOLED Always-On 466x466",
      "Connectivity": "Bluetooth 5.3 Calling + Dual-Band GPS",
      "Battery": "14 Days Typical Use",
    },
    whats_in_box: COMMON_WHATS_IN_BOX,
    shipping_info: COMMON_SHIPPING,
    return_info: COMMON_RETURNS,
    how_to_use: COMMON_HOW_TO_USE,
    reviews_data: COMMON_REVIEWS,
  },
  {
    id: "everyday-tablet-11",
    slug: "everyday-tablet-11",
    name: "Everyday Tablet 11",
    subtitle: "Immersive 2K Entertainment & Productivity Tablet",
    category: "Tablets",
    subcategory: "Pro Tablets",
    tagline: "Crisp 2K Display with Dolby Atmos Audio",
    description: "11-inch crisp 2K display tablet perfect for productivity, streaming, and creative work with quad stereo speakers and 8,000mAh battery.",
    price: 24990,
    mrp: 32990,
    offer_price: 24990,
    cost_price: 19500,
    stock_count: 40,
    volume: "11-inch 2K / 8GB / 128GB",
    poster_image: "/vittal/everyday-tablet-11.png",
    images: ["/vittal/everyday-tablet-11.png", "/vittal/everyday-tablet-11-1.png", "/vittal/everyday-tablet-11-2.png"],
    color: "Nordic Blue",
    material: "Anodized Aluminum",
    in_stock: 1,
    rating: 4.8,
    review_count: 218,
    sold_count: "850+ delivered across India",
    badge: "Best Seller",
    has_colors: false,
    colors: [],
    features: COMMON_FEATURES,
    specifications: {
      ...COMMON_SPECS,
      "Display": "11-inch 2K IPS 90Hz Display",
      "Audio": "Quad Speakers with Dolby Atmos Sound",
      "Battery": "8,000mAh with 33W Fast Charge",
    },
    whats_in_box: COMMON_WHATS_IN_BOX,
    shipping_info: COMMON_SHIPPING,
    return_info: COMMON_RETURNS,
    how_to_use: COMMON_HOW_TO_USE,
    reviews_data: COMMON_REVIEWS,
  },
  {
    id: "wireless-earbuds",
    slug: "wireless-earbuds",
    name: "Wireless Earbuds",
    subtitle: "Active Noise Cancellation (ANC) True Wireless",
    category: "Headphones & Earbuds",
    subcategory: "True Wireless",
    tagline: "Feel Every Beat. Your world. Better sound.",
    description: "Hybrid 42dB Active Noise Cancellation (ANC), 36-hour total playback, high-definition 11mm dynamic drivers, and IPX5 sweat resistance.",
    price: 2999,
    mrp: 3999,
    offer_price: 2999,
    cost_price: 1900,
    stock_count: 120,
    volume: "36h Playback / Hybrid ANC",
    poster_image: "/vittal/wireless-earbuds.png",
    images: ["/vittal/wireless-earbuds.png", "/vittal/wireless-earbuds-1.png", "/vittal/wireless-earbuds-2.png"],
    color: "Gloss White",
    material: "Polycarbonate with Matte Case",
    in_stock: 1,
    rating: 4.6,
    review_count: 890,
    sold_count: "4,600+ delivered across India",
    badge: "Deal",
    has_colors: false,
    colors: [],
    features: COMMON_FEATURES,
    specifications: {
      ...COMMON_SPECS,
      "Noise Cancellation": "Up to 42dB Hybrid Active Noise Cancellation",
      "Battery Life": "36 Hours Total with USB-C Fast Charge Case",
      "Drivers": "11mm Dynamic Acoustic Drivers",
    },
    whats_in_box: COMMON_WHATS_IN_BOX,
    shipping_info: COMMON_SHIPPING,
    return_info: COMMON_RETURNS,
    how_to_use: COMMON_HOW_TO_USE,
    reviews_data: COMMON_REVIEWS,
  },
  {
    id: "portable-bluetooth-speaker",
    slug: "portable-bluetooth-speaker",
    name: "Portable Bluetooth Speaker",
    subtitle: "360° Heavy Bass Waterproof Speaker",
    category: "Speakers",
    subcategory: "Bluetooth Audio",
    tagline: "Immersive 360° Sound with 20h Playback",
    description: "Rugged IP67 waterproof outdoor speaker delivering 24W 360-degree punchy bass, 20 hours battery life, and dual TWS wireless pairing.",
    price: 3999,
    mrp: 4999,
    offer_price: 3999,
    cost_price: 2600,
    stock_count: 80,
    volume: "24W Output / IP67 Waterproof",
    poster_image: "/vittal/portable-bluetooth-speaker.png",
    images: ["/vittal/portable-bluetooth-speaker.png", "/vittal/portable-bluetooth-speaker-1.png"],
    color: "Midnight Black",
    material: "Silicon & Fabric Mesh",
    in_stock: 1,
    rating: 4.7,
    review_count: 412,
    sold_count: "1,900+ delivered across India",
    badge: "Popular",
    has_colors: false,
    colors: [],
    features: COMMON_FEATURES,
    specifications: {
      ...COMMON_SPECS,
      "Output": "24W 360-Degree Stereo Sound",
      "Playtime": "Up to 20 Hours Playback",
      "Protection": "IP67 Waterproof & Dustproof",
    },
    whats_in_box: COMMON_WHATS_IN_BOX,
    shipping_info: COMMON_SHIPPING,
    return_info: COMMON_RETURNS,
    how_to_use: COMMON_HOW_TO_USE,
    reviews_data: COMMON_REVIEWS,
  },
  {
    id: "compact-power-bank",
    slug: "compact-power-bank",
    name: "Compact Power Bank 10000mAh",
    subtitle: "22.5W Fast Charging Ultra-Slim Power Bank",
    category: "Smart Gadgets",
    subcategory: "Power & Charging",
    tagline: "High-Density Fast Power On The Go",
    description: "Pocket-sized 10,000mAh power bank featuring 22.5W USB-C Power Delivery, QuickCharge 3.0, and high-contrast digital LED percentage display.",
    price: 1499,
    mrp: 1999,
    offer_price: 1499,
    cost_price: 850,
    stock_count: 150,
    volume: "10,000mAh / 22.5W PD",
    poster_image: "/vittal/compact-power-bank.png",
    images: ["/vittal/compact-power-bank.png"],
    color: "Deep Navy",
    material: "Fireproof ABS Shell",
    in_stock: 1,
    rating: 4.7,
    review_count: 630,
    sold_count: "3,100+ delivered across India",
    badge: "Deal",
    has_colors: false,
    colors: [],
    features: COMMON_FEATURES,
    specifications: {
      ...COMMON_SPECS,
      "Capacity": "10,000mAh Lithium-Polymer",
      "Max Output": "22.5W USB-C PD / QC 3.0",
      "Display": "Digital LED Percentage Indicator",
    },
    whats_in_box: COMMON_WHATS_IN_BOX,
    shipping_info: COMMON_SHIPPING,
    return_info: COMMON_RETURNS,
    how_to_use: COMMON_HOW_TO_USE,
    reviews_data: COMMON_REVIEWS,
  },
];

export const PRODUCT_CATEGORIES = [
  "All Categories",
  "Computers & Laptops",
  "Cameras & Video",
  "Tablets",
  "Smartphones",
  "Smartwatches",
  "Gaming",
  "Audio & Headphones",
  "Accessories",
];

export interface SubcategoryGroup {
  mainCategory: string;
  subcategories: string[];
}

export const CATEGORY_SUBCATEGORIES_CONFIG: SubcategoryGroup[] = [
  {
    mainCategory: "Computers & Laptops",
    subcategories: ["Ultraportables", "Gaming Laptops", "MacBooks", "2-in-1 Convertibles"],
  },
  {
    mainCategory: "Cameras & Video",
    subcategories: ["Mirrorless Cameras", "DSLR Cameras", "Action Cameras", "Drones & Gimbals"],
  },
  {
    mainCategory: "Tablets",
    subcategories: ["Pro Tablets", "iPads", "Android Tablets", "Stylus Accessories"],
  },
  {
    mainCategory: "Smartphones",
    subcategories: ["Flagships", "Special Editions", "Foldables", "Budget Kings"],
  },
  {
    mainCategory: "Smartwatches",
    subcategories: ["Fitness & Lifestyle", "Luxury Smartwatches", "GPS Running Watches", "Kids Watches"],
  },
  {
    mainCategory: "Gaming",
    subcategories: ["Consoles", "Controllers", "Mechanical Keyboards", "Gaming Mice"],
  },
  {
    mainCategory: "Audio & Headphones",
    subcategories: ["True Wireless", "Over-Ear ANC", "Bluetooth Speakers", "Gaming Headsets"],
  },
  {
    mainCategory: "Accessories",
    subcategories: ["Power & Charging", "Smart Drones", "Smart Plugs", "Car Tech"],
  },
];

export const CATEGORY_SUBCATEGORIES_MAP: Record<string, string[]> = {
  "Computers & Laptops": ["Ultraportables", "Gaming Laptops", "MacBooks", "2-in-1 Convertibles"],
  "Laptops": ["Ultraportables", "Gaming Laptops", "MacBooks", "2-in-1 Convertibles"],
  "Cameras & Video": ["Mirrorless Cameras", "DSLR Cameras", "Action Cameras", "Drones & Gimbals"],
  "Cameras": ["Mirrorless Cameras", "DSLR Cameras", "Action Cameras", "Drones & Gimbals"],
  "Tablets": ["Pro Tablets", "iPads", "Android Tablets", "Stylus Accessories"],
  "Headphones & Earbuds": ["True Wireless", "Over-Ear ANC", "Bluetooth Speakers", "Gaming Headsets"],
  "Audio & Headphones": ["True Wireless", "Over-Ear ANC", "Bluetooth Speakers", "Gaming Headsets"],
  "Smartphones": ["Flagships", "Special Editions", "Foldables", "Budget Kings"],
  "Smartwatches": ["Fitness & Lifestyle", "Luxury Smartwatches", "GPS Running Watches", "Kids Watches"],
  "Gaming": ["Consoles", "Controllers", "Mechanical Keyboards", "Gaming Mice"],
  "Gaming & Accessories": ["Consoles", "Controllers", "Mechanical Keyboards", "Gaming Mice"],
  "Speakers": ["Bluetooth Audio", "Soundbars", "Smart Home Speakers", "Party Speakers"],
  "Accessories": ["Power & Charging", "Smart Drones", "Smart Plugs", "Car Tech"],
  "Smart Gadgets": ["Power & Charging", "Smart Drones", "Smart Plugs", "Car Tech"],
};

export function getSubcategoriesForCategory(categoryName: string, dynamicCategories?: any[]): string[] {
  if (Array.isArray(dynamicCategories)) {
    const match = dynamicCategories.find(
      (c) =>
        c?.name?.toLowerCase() === categoryName.toLowerCase() ||
        c?.slug?.toLowerCase() === categoryName.toLowerCase()
    );
    if (Array.isArray(match?.subcategories) && match.subcategories.length > 0) {
      return match.subcategories;
    }
  }
  if (CATEGORY_SUBCATEGORIES_MAP[categoryName]) {
    return CATEGORY_SUBCATEGORIES_MAP[categoryName];
  }
  return ["All Tech", "Best Sellers", "Top Deals", "Seasonal Offers"];
}

export function doesCategoryMatch(productCategory: string, selectedCategory: string, dynamicCategories?: any[]): boolean {
  if (!selectedCategory || selectedCategory === "All Categories" || selectedCategory === "all" || selectedCategory === "All Products" || selectedCategory === "All") return true;
  const p = productCategory.toLowerCase().trim();
  const s = selectedCategory.toLowerCase().trim();
  if (p === s) return true;

  // Match against dynamic store categories (name <-> slug aliases)
  const candidates = [s];
  if (Array.isArray(dynamicCategories)) {
    const matchedCat = dynamicCategories.find(
      (c) => c?.name?.toLowerCase().trim() === s || c?.slug?.toLowerCase().trim() === s
    );
    if (matchedCat) {
      if (matchedCat.name) candidates.push(matchedCat.name.toLowerCase().trim());
      if (matchedCat.slug) candidates.push(matchedCat.slug.toLowerCase().trim());
    }
  }
  if (candidates.some((c) => p === c)) return true;

  // Computers / Laptops aliases
  if ((p.includes("laptop") || p.includes("computer") || p.includes("pc") || p.includes("macbook")) &&
      candidates.some((c) => c.includes("laptop") || c.includes("computer") || c.includes("pc"))) {
    return true;
  }
  // Cameras & Video aliases
  if ((p.includes("camera") || p.includes("video")) &&
      candidates.some((c) => c.includes("camera") || c.includes("video"))) {
    return true;
  }
  // Tablets aliases
  if (p.includes("tablet") && candidates.some((c) => c.includes("tablet"))) {
    return true;
  }
  // Smartphones aliases (excluding headphones/earphones)
  if ((p.includes("smartphone") || (p.includes("phone") && !p.includes("headphone") && !p.includes("earphone"))) &&
      candidates.some((c) => c.includes("smartphone") || (c.includes("phone") && !c.includes("headphone") && !c.includes("earphone")))) {
    return true;
  }
  // Smartwatches aliases
  if (p.includes("watch") && candidates.some((c) => c.includes("watch"))) {
    return true;
  }
  // Gaming gear aliases
  if (p.includes("gaming") && candidates.some((c) => c.includes("gaming"))) {
    return true;
  }
  // Audio & Sound aliases
  if ((p.includes("audio") || p.includes("headphone") || p.includes("earbud") || p.includes("speaker")) &&
      candidates.some((c) => c.includes("audio") || c.includes("headphone") || c.includes("earbud") || c.includes("speaker"))) {
    return true;
  }
  // Accessories / Smart gadgets aliases (do NOT confuse "Gaming & Accessories" with general "Accessories")
  const pIsAccessory = !p.includes("gaming") && (p.includes("gadget") || p.includes("accessori"));
  const sIsAccessory = candidates.some((c) => !c.includes("gaming") && (c.includes("gadget") || c.includes("accessori")));
  if (pIsAccessory && sIsAccessory) {
    return true;
  }
  return false;
}

export function doesSubcategoryMatch(product: Product, selectedSubcategory: string): boolean {
  if (!selectedSubcategory || selectedSubcategory === "All") return true;
  return product.subcategory?.toLowerCase() === selectedSubcategory.toLowerCase();
}
