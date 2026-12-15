"use client";

import React, { useState, useEffect, useMemo } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { siteConfig } from "@/config/siteConfig";
import { motion, AnimatePresence } from "framer-motion";
import {
  ShieldCheck,
  CreditCard,
  QrCode,
  Building2,
  Truck,
  CheckCircle2,
  Lock,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Loader2,
  AlertCircle,
  Sparkles,
  MapPin,
  LocateFixed,
  Phone,
  Plus,
  Trash2,
  Star,
  Tag,
  Check,
  ShoppingBag,
  Search,
  Smartphone,
  User,
  Mail,
  MessageCircle,
} from "lucide-react";
import { useCart } from "@/context/CartContext";
import { useAuth } from "@/context/AuthContext";
import { trackMetaPixelEvent } from "@/components/MetaPixelTracker";
import { launchFastrrCheckout } from "@/lib/fastrrClient";
import { loadRazorpayScript, RAZORPAY_KEY_ID } from "@/lib/razorpay";
import { CheckoutHeader } from "@/components/CheckoutHeader";
import { BRAND_80_THEMES, Logo80AnimatedMark } from "@/components/Logo80AnimatedMark";
import { VittalBrandLoader } from "@/components/VittalBrandLoader";
import { deduplicateAddresses, normalizeAddressKey } from "@/lib/addressUtils";
import { DEFAULT_PRODUCTS } from "@/data/zupeProducts";

// Recommended Bump / Upsell Products
const BUMP_PRODUCTS = [
  {
    id: "golden-jar-glossy-dates",
    slug: "golden-jar-glossy-dates",
    name: "Royal Saudi Medjool Glossy Dates (500g Jar)",
    price: 899,
    mrp: 1299,
    poster_image: "/vittal/catalog/golden-jar-glossy-dates.png",
    category: "Dates & Nuts",
  },
  {
    id: "glass-jar-cashews",
    slug: "glass-jar-cashews",
    name: "Premium Jumbo Roasted Cashews (400g Jar)",
    price: 799,
    mrp: 1099,
    poster_image: "/vittal/catalog/glass-jar-cashews.png",
    category: "Dates & Nuts",
  },
  {
    id: "golden-ferrero-rocher-box",
    slug: "golden-ferrero-rocher-box",
    name: "Ferrero Rocher Golden Luxury Truffle Box (24 Pcs)",
    price: 1199,
    mrp: 1599,
    poster_image: "/vittal/catalog/golden-ferrero-rocher-box.png",
    category: "Candy & Chocolates",
  },
];

function cleanPhoneDigits(raw: string): string {
  if (!raw) return "";
  let trimmed = raw.trim();
  if (trimmed.startsWith("+91")) {
    trimmed = trimmed.slice(3);
  } else if (trimmed.startsWith("+")) {
    trimmed = trimmed.replace(/^\+\d{1,3}/, "");
  }
  let digits = trimmed.replace(/\D/g, "");
  if (digits.startsWith("91") && digits.length > 10) {
    digits = digits.slice(2);
  } else if (digits.startsWith("0") && digits.length > 10) {
    digits = digits.slice(1);
  }
  return digits.slice(0, 10);
}

function CheckoutContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    cart,
    addToCart,
    subtotal,
    savings,
    clearCart,
    removeFromCart,
    freeShippingThreshold,
    outOfStockItemIds,
    hasOutOfStockItems,
    checkCartStock,
  } = useCart();
  const { user, isLoading: authLoading, updateUserProfile } = useAuth();

  // Contact & Delivery state
  const [phone, setPhone] = useState(() => cleanPhoneDigits(user?.phone || ""));
  const [name, setName] = useState(() => (user?.name && !user.name.startsWith("Customer ") ? user.name : ""));
  // Customer must type their real email address manually
  const [email, setEmail] = useState("");
  const [marketingConsent, setMarketingConsent] = useState(true);
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [pincodeLoading, setPincodeLoading] = useState(false);
  const [pincodeDetected, setPincodeDetected] = useState(false);
  const [locationLoading, setLocationLoading] = useState(false);
  const [locationSuccessMsg, setLocationSuccessMsg] = useState<string | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [detectedPostOffices, setDetectedPostOffices] = useState<string[]>([]);
  const [locationAccuracyNotice, setLocationAccuracyNotice] = useState<string | null>(null);

  // Payment method state ("prepaid" | "cod")
  const [paymentMethod, setPaymentMethod] = useState<"prepaid" | "cod">("prepaid");

  // Step progression state ("details" = contact & delivery, "payment" = choose how to pay)
  const [checkoutStep, setCheckoutStep] = useState<"details" | "payment">("details");
  const [isMobileSummaryOpen, setIsMobileSummaryOpen] = useState(false);


  // Saved Addresses
  const [savedAddresses, setSavedAddresses] = useState<any[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [isUsingNewAddress, setIsUsingNewAddress] = useState(false);

  // Submission state
  const [loading, setLoading] = useState(false);
  const [orderComplete, setOrderComplete] = useState(false);
  const [confirmedOrderId, setConfirmedOrderId] = useState<string>("");
  const [confirmedPaymentId, setConfirmedPaymentId] = useState<string>("");
  const [confirmedTotal, setConfirmedTotal] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState("");
  const [recoveredBanner, setRecoveredBanner] = useState<string | null>(null);
  const hasRecoveryParam = Boolean(
    searchParams.get("recover") ||
      searchParams.get("recovery") ||
      searchParams.get("rec_token") ||
      searchParams.get("token")
  );
  const [isRestoringCart, setIsRestoringCart] = useState<boolean>(hasRecoveryParam);
  const [recoveryExpiredNotice, setRecoveryExpiredNotice] = useState<boolean>(false);

  // Promo Code State
  const [promoCode, setPromoCode] = useState("");
  const [promoDiscount, setPromoDiscount] = useState(0);
  const [appliedPromo, setAppliedPromo] = useState<string | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [promoSuccess, setPromoSuccess] = useState<string | null>(null);
  const [promoLoading, setPromoLoading] = useState(false);
  const [checkoutOffers, setCheckoutOffers] = useState<any[]>([]);

  const handleApplyPromo = async (codeOverride?: any, notifyOnError: boolean = true) => {
    if (notifyOnError) {
      setPromoError(null);
      setPromoSuccess(null);
    }
    const cleanRaw = typeof codeOverride === "string" ? codeOverride : promoCode;
    const code = (cleanRaw || "").trim().toUpperCase();
    if (!code) {
      if (notifyOnError) setPromoError("Please enter a valid promo code");
      return;
    }

    setPromoLoading(true);

    try {
      const res = await fetch("/api/promo-codes/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          subtotal,
          items: cart.map((c) => ({
            id: c.id,
            name: c.name,
            price: (c.bundle_tier && c.bundle_tier > 1 && c.bundle_total)
              ? Math.round(c.bundle_total / c.quantity)
              : c.price,
            quantity: c.quantity,
          })),
        }),
      });

      const data = await res.json();
      if (data.valid && data.discount > 0) {
        setPromoDiscount(data.discount);
        setAppliedPromo(data.code || code);
        setPromoCode(data.code || code);
        setPromoSuccess(data.message || `🎉 Code ${data.code || code} applied! ₹${data.discount} discount added.`);
        setPromoError(null);
        if (typeof window !== "undefined") {
          localStorage.setItem("vittal_applied_promo", data.code || code);
        }
      } else {
        setPromoDiscount(0);
        setAppliedPromo(null);
        if (notifyOnError) {
          setPromoError(data.error || "Invalid promo code.");
        }
        setPromoSuccess(null);
        if (typeof window !== "undefined") {
          localStorage.removeItem("vittal_applied_promo");
        }
      }
    } catch {
      // Fallback
      if (code === "VITTAL10" || code === "WELCOME10") {
        const disc = Math.min(250, Math.round(subtotal * 0.1));
        setPromoDiscount(disc);
        setAppliedPromo(code);
        setPromoCode(code);
        setPromoSuccess(`🎉 Code ${code} applied! ₹${disc} discount added.`);
        if (typeof window !== "undefined") {
          localStorage.setItem("vittal_applied_promo", code);
        }
      } else if (code === "META100" && subtotal >= 800) {
        setPromoDiscount(100);
        setAppliedPromo(code);
        setPromoCode(code);
        setPromoSuccess(`🎉 Code ${code} applied! ₹100 discount added.`);
        if (typeof window !== "undefined") {
          localStorage.setItem("vittal_applied_promo", code);
        }
      } else if (code === "SAVE100" && subtotal >= 999) {
        setPromoDiscount(100);
        setAppliedPromo(code);
        setPromoCode(code);
        setPromoSuccess(`🎉 Code ${code} applied! ₹100 discount added.`);
        if (typeof window !== "undefined") {
          localStorage.setItem("vittal_applied_promo", code);
        }
      } else if (code === "FITNESS200" && subtotal >= 1999) {
        setPromoDiscount(200);
        setAppliedPromo(code);
        setPromoCode(code);
        setPromoSuccess(`🎉 Code ${code} applied! ₹200 discount added.`);
        if (typeof window !== "undefined") {
          localStorage.setItem("vittal_applied_promo", code);
        }
      } else {
        if (notifyOnError) {
          setPromoError("Unable to validate promo code. Please check your connection and try again.");
        }
      }
    } finally {
      setPromoLoading(false);
    }
  };

  const handleRemovePromo = () => {
    setPromoDiscount(0);
    setAppliedPromo(null);
    setPromoCode("");
    setPromoSuccess(null);
    setPromoError(null);
    if (typeof window !== "undefined") {
      localStorage.removeItem("vittal_applied_promo");
    }
  };

  // Fetch available offers for checkout
  useEffect(() => {
    if (subtotal > 0) {
      fetch(`/api/promo-codes?subtotal=${subtotal}`)
        .then((r) => r.json())
        .then((d) => {
          if (d.success && Array.isArray(d.offers)) {
            setCheckoutOffers(d.offers);
          }
        })
        .catch(() => {});
    }
  }, [subtotal]);

  // Sync applied promo from Cart via localStorage
  useEffect(() => {
    if (typeof window !== "undefined") {
      const savedPromo = localStorage.getItem("vittal_applied_promo");
      if (savedPromo && !appliedPromo && subtotal > 0) {
        handleApplyPromo(savedPromo, false);
      }
    }
  }, [subtotal]);

  const isCodSwitchMode =
    searchParams.get("mode") === "switch" ||
    searchParams.get("switch") === "1" ||
    Boolean(searchParams.get("switch_order"));

  const [switchQuery, setSwitchQuery] = useState(() => {
    return (
      searchParams.get("orderId") ||
      searchParams.get("order_id") ||
      searchParams.get("query") ||
      searchParams.get("switch_order") ||
      ""
    );
  });
  const [switchOrder, setSwitchOrder] = useState<any | null>(null);
  const [switchLoading, setSwitchLoading] = useState(false);
  const [switchPaying, setSwitchPaying] = useState(false);
  const [switchError, setSwitchError] = useState("");
  const [switchSuccess, setSwitchSuccess] = useState(false);
  const [switchSuccessOrderId, setSwitchSuccessOrderId] = useState("");
  const [switchSuccessAmount, setSwitchSuccessAmount] = useState(0);
  const [switchSuccessAdvance, setSwitchSuccessAdvance] = useState(0);

  const lookupCodOrder = async (term: string) => {
    const trimmed = term.trim();
    if (!trimmed) {
      setSwitchError("Please enter your Order ID or phone number.");
      return;
    }
    setSwitchLoading(true);
    setSwitchError("");
    try {
      const res = await fetch(`/api/orders/switch-to-prepaid?query=${encodeURIComponent(trimmed)}`);
      const data = await res.json();
      if (data.success && data.order) {
        setSwitchOrder(data.order);
      } else {
        setSwitchError(data.error || "No pending Cash on Delivery order found. Please check your Order ID.");
      }
    } catch (err: any) {
      setSwitchError("Network error. Unable to fetch order details.");
    } finally {
      setSwitchLoading(false);
    }
  };

  useEffect(() => {
    if (!isCodSwitchMode) return;
    let initialTerm = switchQuery;
    if (!initialTerm && typeof window !== "undefined") {
      initialTerm =
        localStorage.getItem("zupe_last_cod_order_id") ||
        localStorage.getItem("zupe_last_cod_phone") ||
        "";
      if (initialTerm) {
        setSwitchQuery(initialTerm);
      }
    }
    if (initialTerm) {
      lookupCodOrder(initialTerm);
    }
  }, [isCodSwitchMode]);

  // 1-Click Cart Restoration via WhatsApp Recovery Link (?recover=token or ?token=token)
  useEffect(() => {
    const recoverToken =
      searchParams.get("recover") ||
      searchParams.get("recovery") ||
      searchParams.get("rec_token") ||
      searchParams.get("token");

    if (!recoverToken) {
      setIsRestoringCart(false);
      return;
    }

    let isMounted = true;
    setIsRestoringCart(true);
    setRecoveryExpiredNotice(false);
    async function restoreCheckoutSession() {
      try {
        const res = await fetch(`/api/checkout/abandoned?token=${encodeURIComponent(recoverToken as string)}`);
        const data = await res.json();
        if (isMounted && data.success && data.checkout) {
          const chk = data.checkout;
          if (chk.customer_name) setName(chk.customer_name);
          if (chk.customer_phone) setPhone(cleanPhoneDigits(chk.customer_phone));
          if (
            chk.customer_email &&
            !chk.customer_email.includes("example.com") &&
            !siteConfig.isSyntheticEmail(chk.customer_email) &&
            !chk.customer_email.toLowerCase().startsWith("test@")
          ) {
            setEmail(chk.customer_email);
          }
          if (chk.shipping_address) setAddress(chk.shipping_address);
          if (chk.city) setCity(chk.city);
          if (chk.postal_code) setPostalCode(chk.postal_code);

          // Restore items into cart (bypass login wall so recovery links work on any device/session)
          if (Array.isArray(chk.items) && chk.items.length > 0) {
            chk.items.forEach((it: any) => {
              addToCart(
                {
                  id: it.id || it.product_id,
                  name: it.name || it.product_name,
                  price: Number(it.price || it.unit_price || 0),
                  original_price: Number(it.original_price || it.mrp || 0),
                  poster_image: it.poster_image || it.image || "/vl-logo-nobg.png",
                  category: it.category || "General",
                },
                Number(it.quantity || 1),
                { overrideQuantity: true, skipAutoOpen: true, allowGuest: true }
              );
            });
          }

          setRecoveredBanner(
            `🎉 Welcome back${chk.customer_name ? `, ${chk.customer_name.split(" ")[0]}` : ""}! Your cart and shipping details have been restored.`
          );
        } else if (isMounted) {
          setRecoveryExpiredNotice(true);
        }
      } catch (err) {
        console.warn("Failed to restore abandoned checkout:", err);
        if (isMounted) setRecoveryExpiredNotice(true);
      } finally {
        if (isMounted) setIsRestoringCart(false);
      }
    }

    restoreCheckoutSession();
    return () => {
      isMounted = false;
    };
  }, [searchParams, addToCart]);

  const handlePayForCodOrder = async () => {
    if (!switchOrder) return;
    setSwitchPaying(true);
    setSwitchError("");

    try {
      const isScriptLoaded = await loadRazorpayScript();
      if (!isScriptLoaded) {
        setSwitchPaying(false);
        setSwitchError("Could not load secure payment gateway. Please check your internet connection.");
        return;
      }

      const res = await fetch("/api/orders/switch-to-prepaid", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: switchOrder.id }),
      });
      const data = await res.json();

      if (!data.success || !data.razorpay_order_id) {
        setSwitchPaying(false);
        setSwitchError(data.error || "Failed to initialize payment. Please try again.");
        return;
      }

      const payableAmount = data.amount;

      const options = {
        key: data.key_id || RAZORPAY_KEY_ID,
        amount: Math.round(payableAmount * 100),
        currency: "INR",
        name: siteConfig.name,
        description: `Order ${switchOrder.display_id || switchOrder.id} - Switch to Prepaid (Save ₹49)`,
        image: siteConfig.getAbsoluteUrl(siteConfig.logoPng),
        order_id: data.razorpay_order_id,
        prefill: {
          name: switchOrder.customer_name || "",
          email: switchOrder.customer_email || "",
          contact: (switchOrder.customer_phone || "").replace(/\D/g, "").slice(-10),
          method: "upi",
        },
        theme: {
          color: "#10B981",
          backdrop_color: "rgba(17, 17, 17, 0.7)",
        },
        modal: {
          ondismiss: function () {
            setSwitchPaying(false);
          },
        },
        handler: async function (response: any) {
          try {
            setSwitchPaying(true);
            const verifyRes = await fetch("/api/razorpay/verify-payment", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                order_payload: {
                  is_cod_switch: true,
                  existing_order_id: switchOrder.id,
                  discounted_amount: payableAmount,
                  advance_paid: Number((switchOrder as any).advance_paid ?? 0),
                  customer_name: switchOrder.customer_name,
                  customer_phone: switchOrder.customer_phone,
                  items: switchOrder.items,
                },
              }),
            });
            const verifyData = await verifyRes.json();
            setSwitchPaying(false);
            if (verifyData.success) {
              setSwitchSuccess(true);
              setSwitchSuccessOrderId(switchOrder.id);
              setSwitchSuccessAmount(payableAmount);
              setSwitchSuccessAdvance(Number((switchOrder as any).advance_paid ?? 0));
            } else {
              setSwitchError(verifyData.error || "Payment verification failed. Please contact support.");
            }
          } catch (vErr: any) {
            setSwitchPaying(false);
            setSwitchError("Network error while verifying payment.");
          }
        },
      };

      const rzp = new (window as any).Razorpay(options);
      rzp.on("payment.failed", function (failResp: any) {
        setSwitchPaying(false);
        setSwitchError(failResp?.error?.description || "Payment failed. Please try again.");
      });
      rzp.open();
    } catch (err: any) {
      setSwitchPaying(false);
      setSwitchError(err.message || "An unexpected error occurred.");
    }
  };

  // Pre-load product from URL if cart is empty (e.g. ?productId=... or ?slug=...)
  useEffect(() => {
    const paramId = searchParams.get("productId") || searchParams.get("id");
    const paramSlug = searchParams.get("funnel") || searchParams.get("slug");
    if (cart.length === 0 && (paramId || paramSlug)) {
      const match = DEFAULT_PRODUCTS.find(
        (p) => p.id === paramId || p.slug === paramSlug || p.id === paramSlug
      );
      if (match) {
        addToCart(match, 1);
      }
    }
  }, [searchParams, cart.length, addToCart]);


  // Populate user data if logged in (phone and real name only - no default email)
  useEffect(() => {
    if (user) {
      if (!name && user.name && !user.name.startsWith("Customer ")) {
        setName(user.name);
      }
      if (!phone && user.phone) {
        setPhone(cleanPhoneDigits(user.phone));
      }
    }
  }, [user, name, phone]);

  // Hydrate saved addresses
  useEffect(() => {
    if (!user?.email) return;

    const cacheKey = `zp_user_addresses_${user.email.toLowerCase().trim()}`;
    try {
      const cached = localStorage.getItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const deduplicated = deduplicateAddresses(parsed);
          setSavedAddresses(deduplicated);
          const defaultAddr = deduplicated.find((a: any) => a.is_default) || deduplicated[0];
          if (defaultAddr && !address) {
            setSelectedAddressId(defaultAddr.id);
            if (
              defaultAddr.recipient_name &&
              !defaultAddr.recipient_name.startsWith("Customer ") &&
              !defaultAddr.recipient_name.startsWith("User") &&
              defaultAddr.recipient_name !== "Customer" &&
              defaultAddr.recipient_name !== "Valued Customer"
            ) {
              setName(defaultAddr.recipient_name);
            }
            if (defaultAddr.phone) setPhone(cleanPhoneDigits(defaultAddr.phone));
            setAddress(defaultAddr.street || "");
            setCity(defaultAddr.city || "");
            setState(defaultAddr.state || "");
            setPostalCode(defaultAddr.postal_code || "");
          }
        }
      }
    } catch (e) {}

    fetch(`/api/user/addresses?email=${encodeURIComponent(user.email)}&userId=${encodeURIComponent(user.id || "")}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.addresses)) {
          const deduplicated = deduplicateAddresses(data.addresses);
          setSavedAddresses(deduplicated);
          try {
            localStorage.setItem(cacheKey, JSON.stringify(deduplicated));
          } catch (e) {}

          const defaultAddr = deduplicated.find((a: any) => a.is_default) || deduplicated[0];
          if (defaultAddr && (!address || !selectedAddressId)) {
            setSelectedAddressId(defaultAddr.id);
            if (
              defaultAddr.recipient_name &&
              !defaultAddr.recipient_name.startsWith("Customer ") &&
              !defaultAddr.recipient_name.startsWith("User") &&
              defaultAddr.recipient_name !== "Customer" &&
              defaultAddr.recipient_name !== "Valued Customer"
            ) {
              setName(defaultAddr.recipient_name);
            }
            if (defaultAddr.phone) setPhone(cleanPhoneDigits(defaultAddr.phone));
            setAddress(defaultAddr.street || "");
            setCity(defaultAddr.city || "");
            setState(defaultAddr.state || "");
            setPostalCode(defaultAddr.postal_code || "");
          }
        }
      })
      .catch((err) => console.warn("Failed to load saved addresses in checkout:", err));
  }, [user?.email, user?.id]);

  // Auto-detect city & state when pincode is 6 digits
  useEffect(() => {
    const cleanPin = postalCode.replace(/\D/g, "");
    if (cleanPin.length === 6) {
      setPincodeLoading(true);
      fetch(`https://api.postalpincode.in/pincode/${cleanPin}`)
        .then((res) => res.json())
        .then((data) => {
          setPincodeLoading(false);
          if (Array.isArray(data) && data[0]?.Status === "Success" && data[0]?.PostOffice?.length > 0) {
            const po = data[0].PostOffice[0];
            if (po.District) setCity(po.District);
            if (po.State) setState(po.State);
            setPincodeDetected(true);
            const offices = Array.from(new Set(data[0].PostOffice.map((p: any) => p.Name).filter(Boolean))) as string[];
            if (offices.length > 0) {
              setDetectedPostOffices(offices);
            }
          } else {
            setPincodeDetected(false);
          }
        })
        .catch(() => {
          setPincodeLoading(false);
          setPincodeDetected(false);
        });
    } else {
      setPincodeDetected(false);
    }
  }, [postalCode]);

  const handleSelectSavedAddress = (addr: any) => {
    setSelectedAddressId(addr.id);
    setIsUsingNewAddress(false);
    if (
      addr.recipient_name &&
      !addr.recipient_name.startsWith("Customer ") &&
      !addr.recipient_name.startsWith("User") &&
      addr.recipient_name !== "Customer" &&
      addr.recipient_name !== "Valued Customer"
    ) {
      setName(addr.recipient_name);
    }
    if (addr.phone) setPhone(cleanPhoneDigits(addr.phone));
    setAddress(addr.street || "");
    setCity(addr.city || "");
    setState(addr.state || "");
    setPostalCode(addr.postal_code || "");
  };

  const handleUseNewAddress = () => {
    setSelectedAddressId(null);
    setIsUsingNewAddress(true);
    setAddress("");
    setCity("");
    setState("");
    setPostalCode("");
  };

  const handleFetchCurrentLocation = () => {
    setLocationError(null);
    setLocationSuccessMsg(null);
    setLocationAccuracyNotice(null);
    setDetectedPostOffices([]);

    if (typeof window === "undefined" || !navigator.geolocation) {
      setLocationError("Geolocation is not supported by your browser. Please enter your 6-digit Pincode to auto-fill your area.");
      return;
    }

    setLocationLoading(true);

    const isMobileDevice = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
      navigator.userAgent
    );

    // Process coordinates returned by browser
    const processCoordinates = async (pos: GeolocationPosition) => {
      try {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const accuracy = pos.coords.accuracy || 0;

        const res = await fetch(`/api/location/reverse-geocode?lat=${lat}&lng=${lng}&accuracy=${accuracy}`);
        const data = await res.json();

        if (res.ok && data.success) {
          setIsUsingNewAddress(true);
          setSelectedAddressId(null);

          // Cleanly overwrite address with GPS-detected street/area (never concatenate with previous location)
          const cleanStreet = (data.street || data.area || "").trim();
          setAddress(cleanStreet || data.area || data.city || "");

          if (data.city) setCity(data.city);
          if (data.state) setState(data.state);

          if (data.pincode && data.pincode.length === 6) {
            setPostalCode(data.pincode);
            setPincodeDetected(true);
          }

          if (Array.isArray(data.post_offices) && data.post_offices.length > 0) {
            setDetectedPostOffices(data.post_offices);
          }

          // Accuracy Feedback
          if (accuracy > 0 && accuracy <= 150) {
            setLocationSuccessMsg(`🎯 High-Precision GPS (~${Math.round(accuracy)}m): ${data.area || data.city || "Location detected"}`);
          } else if (accuracy > 0 && accuracy <= 500) {
            setLocationSuccessMsg(`📍 Area Location (~${Math.round(accuracy)}m): ${data.area || data.city || "Location detected"}`);
          } else if (accuracy > 500) {
            setLocationAccuracyNotice(
              `📶 Approximate Network Location (~${(accuracy / 1000).toFixed(1)} km) detected via Wi-Fi/ISP routing. Please verify your House No and Pincode.`
            );
          } else {
            setLocationSuccessMsg(`Location detected: ${data.area || data.city || "Address filled"}`);
          }

          setTimeout(() => setLocationSuccessMsg(null), 8000);
        } else {
          setLocationError(data.error || "Unable to determine address from GPS coordinates. Please enter manually.");
        }
      } catch (err: any) {
        setLocationError("Network error while looking up location details.");
      } finally {
        setLocationLoading(false);
      }
    };

    // Multi-pass Geolocation Execution:
    // Try high accuracy with 14s timeout first. If indoor satellite lock times out, seamlessly fallback to network location.
    const geoOptionsHigh = {
      enableHighAccuracy: true,
      timeout: 14000,
      maximumAge: 0,
    };

    const geoOptionsFast = {
      enableHighAccuracy: false,
      timeout: 7000,
      maximumAge: 0,
    };

    navigator.geolocation.getCurrentPosition(
      processCoordinates,
      (err) => {
        // If high accuracy times out (e.g. indoors on mobile or laptop), fallback to standard network location
        if (err.code === err.TIMEOUT && isMobileDevice) {
          navigator.geolocation.getCurrentPosition(
            processCoordinates,
            () => {
              setLocationLoading(false);
              setLocationError("GPS signal weak indoors. Please enter your 6-digit Pincode to auto-fill your area.");
            },
            geoOptionsFast
          );
        } else {
          setLocationLoading(false);
          if (err.code === err.PERMISSION_DENIED) {
            setLocationError("Location permission denied. Please allow location access in your browser or type your 6-digit Pincode below.");
          } else if (err.code === err.POSITION_UNAVAILABLE) {
            setLocationError("Location signal unavailable. Please enter your 6-digit Pincode to auto-fill your area.");
          } else if (err.code === err.TIMEOUT) {
            setLocationError("Location request timed out. Please enter your 6-digit Pincode to auto-fill your area.");
          } else {
            setLocationError("Unable to fetch current location.");
          }
        }
      },
      geoOptionsHigh
    );
  };

  const handleDeleteSavedAddress = async (e: React.MouseEvent, addrId: string) => {
    e.stopPropagation();
    if (!user?.email) return;
    if (!confirm("Are you sure you want to delete this saved delivery address?")) return;

    const remaining = savedAddresses.filter((a) => a.id !== addrId);
    const cleaned = deduplicateAddresses(remaining);
    setSavedAddresses(cleaned);

    const cacheKey = `zp_user_addresses_${user.email.toLowerCase().trim()}`;
    try {
      localStorage.setItem(cacheKey, JSON.stringify(cleaned));
    } catch (err) {}

    if (selectedAddressId === addrId) {
      if (cleaned.length > 0) {
        handleSelectSavedAddress(cleaned[0]);
      } else {
        handleUseNewAddress();
      }
    }

    try {
      await fetch(
        `/api/user/addresses?id=${encodeURIComponent(addrId)}&email=${encodeURIComponent(user.email)}`,
        { method: "DELETE" }
      );
    } catch (err) {
      console.warn("Failed to delete saved address:", err);
    }
  };

  // Shipping & Payment Calculations:
  // - Prepaid Express Delivery: FREE (₹0) on all orders
  // - Cash on Delivery (COD): +₹49 Shipping & Handling Fee (₹1 paid online advance, balance at doorstep)
  const isCod = paymentMethod === "cod";
  const expressShippingFee = 0;
  const codHandlingFee = isCod ? 49 : 0;
  const shippingFee = expressShippingFee + codHandlingFee;
  const codAdvance = 0;
  const totalItemCount = cart.reduce((sum, it) => sum + it.quantity, 0);

  // Buy More Save More calculations
  const regularSubtotal = cart.reduce((sum, it) => {
    const basePrice = it.original_price || it.price;
    return sum + basePrice * it.quantity;
  }, 0);

  const bundleSavings = cart.reduce((sum, it) => {
    if (it.bundle_tier && it.bundle_tier > 1) {
      if (it.bundle_savings) return sum + it.bundle_savings;
      const baseTotal = (it.original_price || it.price) * it.quantity;
      const actualTotal = it.bundle_total || (it.price * it.quantity);
      return sum + Math.max(0, baseTotal - actualTotal);
    }
    return sum;
  }, 0);

  // Total calculations
  const totalDiscount = savings + bundleSavings + promoDiscount;
  const grandTotal = Math.max(0, subtotal + shippingFee - promoDiscount);
  const payableNow = grandTotal;
  const doorstepBalance = isCod ? grandTotal : 0;

  // Total MRP for comparison pill
  const totalMrp = cart.reduce((sum, it) => {
    const itemMrp = it.mrp || it.original_price || Math.round(it.price * 1.35);
    return sum + itemMrp * it.quantity;
  }, 0);
  const totalMrpSavings = Math.max(0, totalMrp - grandTotal);

  // Upsell bump offer candidates (excluding what is already in cart)
  const availableUpsells = useMemo(() => {
    const cartIds = new Set(cart.map((c) => c.id));
    return BUMP_PRODUCTS.filter((b) => !cartIds.has(b.id));
  }, [cart]);

  // Auto-track Abandoned Checkout when Phone is 10 digits
  useEffect(() => {
    if (orderComplete || isCodSwitchMode || isRestoringCart) return;
    const clean = cleanPhoneDigits(phone);
    if (clean.length !== 10) return;

    try {
      localStorage.setItem("zupe_checkout_phone", clean);
      if (name.trim()) localStorage.setItem("zupe_checkout_name", name.trim());
    } catch (e) {}

    if (cart.length === 0) {
      // If customer removed all items from cart, clear their abandoned session
      fetch("/api/checkout/abandoned", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_phone: clean,
          action: "clear_empty",
        }),
      }).catch(() => {});
      return;
    }

    const timer = setTimeout(() => {
      fetch("/api/checkout/abandoned", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_name: name.trim() || undefined,
          customer_phone: clean,
          customer_email: email.trim() || undefined,
          shipping_address: address.trim() || undefined,
          city: state ? `${city.trim()}, ${state.trim()}` : city.trim() || undefined,
          postal_code: postalCode.trim() || undefined,
          total_amount: grandTotal,
          source: "checkout",
          items: cart.map((c) => ({
            id: c.id,
            name: c.name,
            price: c.price,
            quantity: c.quantity,
            poster_image: c.poster_image,
          })),
        }),
      }).catch(() => {});
    }, 1500);

    return () => clearTimeout(timer);
  }, [phone, name, email, address, city, state, postalCode, cart, grandTotal, orderComplete, isCodSwitchMode]);

  // Checkout Page Back-Out Capture (Detects tab-switch, back-button, navigation, or page close)
  useEffect(() => {
    if (orderComplete || isCodSwitchMode) return;

    const captureBackOut = () => {
      const clean = cleanPhoneDigits(phone);
      if (clean.length !== 10 || cart.length === 0 || orderComplete) return;

      const payload = JSON.stringify({
        customer_name: name.trim() || undefined,
        customer_phone: clean,
        customer_email: email.trim() || undefined,
        shipping_address: address.trim() || undefined,
        city: state ? `${city.trim()}, ${state.trim()}` : city.trim() || undefined,
        postal_code: postalCode.trim() || undefined,
        total_amount: grandTotal,
        items: cart.map((c) => ({
          id: c.id,
          name: c.name,
          price: c.price,
          quantity: c.quantity,
          poster_image: c.poster_image,
        })),
        is_backout: true,
        source: "checkout",
      });

      if (typeof navigator !== "undefined" && navigator.sendBeacon) {
        const blob = new Blob([payload], { type: "application/json" });
        navigator.sendBeacon("/api/checkout/abandoned", blob);
      } else {
        fetch("/api/checkout/abandoned", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: payload,
          keepalive: true,
        }).catch(() => {});
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === "hidden") {
        captureBackOut();
      }
    };

    window.addEventListener("beforeunload", captureBackOut);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.removeEventListener("beforeunload", captureBackOut);
      document.removeEventListener("visibilitychange", handleVisibility);
      if (!orderComplete) {
        captureBackOut();
      }
    };
  }, [phone, name, email, address, city, state, postalCode, cart, grandTotal, orderComplete, isCodSwitchMode]);

  const syncAddressAfterOrder = async () => {
    try {
      const targetEmail = (email.trim() || user?.email || "").toLowerCase().trim();
      if (targetEmail && address.trim()) {
        const userEmailNorm = targetEmail;
        const cacheKey = `zp_user_addresses_${userEmailNorm}`;

        const targetNormKey = normalizeAddressKey(address, postalCode);
        const existingMatch = savedAddresses.find(
          (a: any) =>
            a.id === selectedAddressId ||
            normalizeAddressKey(a.street, a.postal_code || a.postalCode) === targetNormKey
        );

        if (existingMatch && !isUsingNewAddress) {
          return;
        }

        const newAddr = {
          id: existingMatch ? existingMatch.id : `addr_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          user_email: userEmailNorm,
          user_id: user?.id,
          recipient_name: name.trim(),
          phone: phone.trim(),
          street: address.trim(),
          city: city.trim(),
          state: state.trim(),
          postal_code: postalCode.trim(),
          country: "India",
          is_default: savedAddresses.length === 0,
          tag: "Home",
          created_at: new Date().toISOString(),
        };

        const otherAddresses = savedAddresses.filter((a: any) => a.id !== newAddr.id);
        const updated = deduplicateAddresses([newAddr, ...otherAddresses]);
        setSavedAddresses(updated);
        try {
          localStorage.setItem(cacheKey, JSON.stringify(updated));
        } catch (e) {}

        await fetch("/api/user/addresses", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(newAddr),
        });
      }
      if (user && phone.trim() && (!user?.phone || user.phone !== phone.trim())) {
        await updateUserProfile({ phone: phone.trim() });
      }
    } catch (e) {
      console.warn("Failed to sync address on frontend:", e);
    }
  };

  const handleContinueToPayment = (e?: React.FormEvent | React.MouseEvent) => {
    if (e) e.preventDefault();
    const cleanDigits = phone.replace(/\D/g, "");
    if (!cleanDigits || cleanDigits.length < 10) {
      setErrorMessage("Please enter a valid 10-digit mobile number.");
      const el = document.getElementById("phone-input");
      if (el) {
        el.focus();
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return;
    }
    if (!name.trim()) {
      setErrorMessage("Please enter your full name.");
      const el = document.getElementById("name-input");
      if (el) {
        el.focus();
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return;
    }
    if (email.trim() && !email.includes("@")) {
      setErrorMessage("Please enter a valid email address.");
      const el = document.getElementById("email-input");
      if (el) {
        el.focus();
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return;
    }
    if (!address.trim()) {
      setErrorMessage("Please enter your complete delivery address.");
      const el = document.getElementById("address-input");
      if (el) {
        el.focus();
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return;
    }
    const cleanPin = postalCode.replace(/\D/g, "");
    if (!cleanPin || cleanPin.length < 6) {
      setErrorMessage("Please enter a valid 6-digit PIN code.");
      const el = document.getElementById("pincode-input");
      if (el) {
        el.focus();
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return;
    }
    if (!city.trim()) {
      setErrorMessage("Please enter your city.");
      const el = document.getElementById("city-input");
      if (el) {
        el.focus();
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return;
    }
    if (!state.trim()) {
      setErrorMessage("Please enter your state.");
      const el = document.getElementById("state-input");
      if (el) {
        el.focus();
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return;
    }

    setErrorMessage("");
    setCheckoutStep("payment");

    // Track Meta Pixel & CAPI InitiateCheckout
    try {
      trackMetaPixelEvent(
        "InitiateCheckout",
        {
          value: grandTotal,
          currency: "INR",
          numItems: cart.reduce((sum, it) => sum + it.quantity, 0),
          contentIds: cart.map((it) => it.id),
        },
        {
          phone: phone.trim(),
          firstName: name.trim().split(" ")[0] || "",
          lastName: name.trim().split(" ").slice(1).join(" ") || "",
          city: city.trim(),
          postalCode: postalCode.trim(),
        }
      );
    } catch {}

    setTimeout(() => {
      const el = document.getElementById("payment-method-section");
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 120);
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();

    if (checkoutStep !== "payment") {
      handleContinueToPayment(e);
      return;
    }

    if (!phone.trim() || phone.replace(/\D/g, "").length < 10) {
      setErrorMessage("Please enter a valid 10-digit mobile number.");
      return;
    }
    if (!name.trim()) {
      setErrorMessage("Please enter your full name.");
      return;
    }
    if (email.trim() && !email.includes("@")) {
      setErrorMessage("Please enter a valid email address.");
      return;
    }
    if (!address.trim()) {
      setErrorMessage("Please enter your complete delivery address.");
      return;
    }
    if (!postalCode.trim() || postalCode.replace(/\D/g, "").length < 6) {
      setErrorMessage("Please enter a valid 6-digit PIN code.");
      return;
    }
    if (!city.trim()) {
      setErrorMessage("Please enter your city.");
      return;
    }
    if (!state.trim()) {
      setErrorMessage("Please enter your state.");
      return;
    }

    setErrorMessage("");
    setLoading(true);

    // Pre-flight live stock check
    const freshOos = await checkCartStock();
    if (freshOos.length > 0 || hasOutOfStockItems) {
      setLoading(false);
      setErrorMessage("One or more items in your cart are currently out of stock. Please remove them to proceed.");
      return;
    }

    // Online Payment via Razorpay (Full Prepaid or ₹1 COD Advance Verification)
    const isCodOrder = paymentMethod === "cod";
    const payableAmount = isCodOrder ? 1 : grandTotal;
    const advanceAmount = isCodOrder ? 1 : grandTotal;
    const doorstepDue = isCodOrder ? Math.max(0, grandTotal - 1) : 0;

    try {
      const isScriptLoaded = await loadRazorpayScript();
      if (!isScriptLoaded || !(window as any).Razorpay) {
        setLoading(false);
        setErrorMessage("Could not load secure payment gateway. Please check your internet connection.");
        return;
      }

      const res = await fetch("/api/razorpay/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: payableAmount,
          receipt: `rcpt_${Date.now()}`,
          notes: {
            customer_name: name.trim(),
            customer_phone: phone.trim(),
            payment_type: isCodOrder ? "cod_partial" : "prepaid",
          },
          items: cart.map((c) => ({
            product_id: c.id,
            quantity: c.quantity,
          })),
        }),
      });

      const data = await res.json();
      if (!data.success || !data.orderId) {
        setLoading(false);
        setErrorMessage(
          data.error ||
            (isCodOrder
              ? "Failed to initialize ₹1 COD verification payment. Please try again."
              : "Failed to initialize payment with Razorpay. Please try again.")
        );
        return;
      }

      const options = {
        key: data.keyId || RAZORPAY_KEY_ID,
        amount: data.amount || Math.round(payableAmount * 100),
        currency: data.currency || "INR",
        name: siteConfig.name,
        description: isCodOrder
          ? `COD Verification Advance - ₹1 (Balance ₹${doorstepDue.toLocaleString()} at Doorstep)`
          : `Order Checkout - ₹${grandTotal.toLocaleString()}`,
        image: siteConfig.getAbsoluteUrl(siteConfig.logoPng),
        order_id: data.orderId,
        prefill: {
          name: name.trim(),
          email: email.trim() || "",
          contact: phone.trim().replace(/\D/g, "").slice(-10),
          method: "upi",
        },
        theme: {
          color: "#0B5D44",
          backdrop_color: "rgba(17, 17, 17, 0.7)",
        },
        modal: {
          ondismiss: function () {
            setLoading(false);
          },
        },
        handler: async function (response: any) {
          try {
            setLoading(true);
            const verifyRes = await fetch("/api/razorpay/verify-payment", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                order_payload: {
                  customer_name: name.trim(),
                  customer_email: email.trim() || undefined,
                  customer_phone: phone.trim().startsWith("+91")
                    ? phone.trim()
                    : `+91 ${phone.trim()}`,
                  shipping_address: address.trim(),
                  city: state ? `${city.trim()}, ${state.trim()}` : city.trim(),
                  postal_code: postalCode.trim(),
                  total_amount: grandTotal,
                  advance_paid: advanceAmount,
                  advance_amount: advanceAmount,
                  balance_due: doorstepDue,
                  discount_amount: totalDiscount,
                  promo_code: appliedPromo || undefined,
                  promo_discount: promoDiscount || undefined,
                  payment_method: isCodOrder ? "Cash on Delivery" : "Prepaid (Razorpay)",
                  payment_status: isCodOrder ? "partial" : "paid",
                  is_cod_partial: isCodOrder,
                  user_id: user?.id,
                  items: cart.map((c) => ({
                    product_id: c.id,
                    name: c.name,
                    price:
                      c.bundle_tier && c.bundle_tier > 1 && c.bundle_total
                        ? Math.round(c.bundle_total / c.quantity)
                        : c.price,
                    unit_price:
                      c.bundle_tier && c.bundle_tier > 1 && c.bundle_total
                        ? Math.round(c.bundle_total / c.quantity)
                        : c.price,
                    quantity: c.quantity,
                    image: c.poster_image,
                    original_price: c.original_price || c.price,
                    bundle_tier: c.bundle_tier,
                    bundle_savings: c.bundle_savings,
                    bundle_total: c.bundle_total,
                    offer_label: c.offer_label,
                  })),
                },
              }),
            });

            const verifyData = await verifyRes.json();
            if (verifyData.success) {
              syncAddressAfterOrder();
              const createdId =
                verifyData.order?.shopify_order_id ||
                verifyData.order?.id ||
                response.razorpay_order_id;
              setConfirmedTotal(grandTotal);
              setConfirmedOrderId(createdId);
              setConfirmedPaymentId(
                isCodOrder
                  ? "Cash on Delivery (₹1 Advance Paid)"
                  : (response.razorpay_payment_id || "Razorpay Prepaid")
              );
              setOrderComplete(true);

              // Track Meta Pixel & CAPI Purchase
              try {
                trackMetaPixelEvent(
                  "Purchase",
                  {
                    orderId: createdId,
                    value: grandTotal,
                    currency: "INR",
                    numItems: cart.reduce((sum, it) => sum + it.quantity, 0),
                    contentIds: cart.map((it) => it.id),
                  },
                  {
                    phone: phone.trim(),
                    email: email.trim() || undefined,
                    firstName: name.trim().split(" ")[0] || "",
                    lastName: name.trim().split(" ").slice(1).join(" ") || "",
                    city: city.trim(),
                    postalCode: postalCode.trim(),
                  }
                );
              } catch {}

              clearCart();
            } else {
              setErrorMessage(
                verifyData.error || "Payment verification failed. Please contact support."
              );
            }
          } catch (vErr: any) {
            console.error("Razorpay verification error:", vErr);
            setErrorMessage(
              "Network error while verifying payment. Please contact support."
            );
          } finally {
            setLoading(false);
          }
        },
      };

      const rzp = new (window as any).Razorpay(options);
      rzp.on("payment.failed", function (failResp: any) {
        setLoading(false);
        setErrorMessage(
          failResp?.error?.description ||
            (isCodOrder
              ? "₹1 COD verification payment failed. Please try again."
              : "Payment failed. Please try again or select Cash on Delivery.")
        );
      });
      rzp.open();
    } catch (err: any) {
      console.error("Razorpay payment error:", err);
      setErrorMessage(
        isCodOrder
          ? "Failed to initiate secure ₹1 advance payment. Please try again."
          : "Failed to initiate secure online payment. Please try again."
      );
      setLoading(false);
    }
  };

  // ========================================================
  // COD TO PREPAID SWITCH VIEW (TRIGGERED FROM WHATSAPP / TRACKING)
  // ========================================================
  if (isCodSwitchMode) {
    if (switchSuccess) {
      return (
        <div className="min-h-screen bg-[#FAFBF9] font-mograph flex flex-col justify-between">
          <CheckoutHeader step={3} backHref="/" backLabel="Back to Store" />

          <main className="max-w-lg mx-auto py-12 px-4 text-center">
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", damping: 15 }}
              className="w-20 h-20 mx-auto mb-6 rounded-full bg-[#FAFAFA] flex items-center justify-center text-[#0B5D44] shadow-lg shadow-[#10B981]/15 border border-[#10B981]/30"
            >
              <CheckCircle2 className="w-10 h-10" />
            </motion.div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#FAFAFA] text-[#0A2E22] mb-2 border border-[#10B981]/40 font-mograph">
              ✓ Switched to Prepaid &amp; Saved ₹49
            </span>
            <h1 className="text-3xl font-bold text-neutral-950 mb-2 font-mograph tracking-tight">
              Payment Successful!
            </h1>
            <p className="text-sm text-neutral-600 mb-6 leading-relaxed font-normal">
              Your order is now <strong>Prepaid &amp; Confirmed</strong>. You saved ₹49 and your package has been moved to <strong>Priority Express Dispatch</strong>.
            </p>

            <div className="p-6 rounded-2xl bg-white border border-neutral-200 shadow-xs mb-8 text-left space-y-3 text-xs text-neutral-600">
              <div className="flex justify-between items-center py-1.5 border-b border-neutral-100">
                <span className="text-neutral-500">Order ID:</span>
                <span className="font-mono font-bold text-neutral-900 text-sm">{switchSuccessOrderId}</span>
              </div>
              <div className="flex justify-between items-center py-1.5 border-b border-neutral-100">
                <span className="text-neutral-500">Payment Mode:</span>
                <span className="font-semibold text-[#0A2E22] bg-[#FAFAFA] px-2 py-0.5 rounded border border-[#10B981]/30">
                  Prepaid (Paid Online)
                </span>
              </div>
              <div className="flex justify-between items-center py-1.5 border-b border-neutral-100">
                <span className="text-neutral-500">Prepaid Discount:</span>
                <span className="font-bold text-[#0B5D44]">-₹49 Applied</span>
              </div>
              <div className="flex justify-between items-center py-1.5 border-b border-neutral-100">
                <span className="text-neutral-500">Shipping:</span>
                <span className="font-bold text-[#0B5D44]">FREE (Saved ₹49)</span>
              </div>
              {switchSuccessAdvance > 0 && (
                <div className="flex justify-between items-center py-1.5 border-b border-neutral-100">
                  <span className="text-neutral-500">Earlier COD Advance Paid:</span>
                  <span className="font-bold text-neutral-800">₹{switchSuccessAdvance.toLocaleString()}</span>
                </div>
              )}
              <div className="flex justify-between items-center py-1.5 border-b border-neutral-100">
                <span className="text-neutral-500">Paid Online Now:</span>
                <span className="font-bold text-neutral-900">₹{switchSuccessAmount.toLocaleString()}</span>
              </div>
              <div className="flex justify-between items-center pt-2 text-sm">
                <span className="font-bold text-neutral-900">Total Order Value (Prepaid):</span>
                <span className="font-extrabold text-[#0B5D44] text-lg">
                  ₹{(switchSuccessAmount + switchSuccessAdvance).toLocaleString()}
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <Link
                href={`/order-tracking?query=${encodeURIComponent(switchSuccessOrderId)}`}
                className="flex-1 py-3.5 px-6 rounded-full bg-[#0B5D44] hover:bg-[#0A2E22] text-white font-bold text-sm transition-colors flex items-center justify-center gap-2 shadow-sm font-mograph"
              >
                <Truck className="w-4 h-4" />
                <span>Track Order</span>
              </Link>
              <Link
                href="/orders"
                className="flex-1 py-3.5 px-6 rounded-full bg-neutral-100 text-neutral-800 font-bold text-sm hover:bg-neutral-200 transition-colors flex items-center justify-center"
              >
                View My Orders
              </Link>
            </div>
          </main>

          <footer className="py-6 text-center text-xs text-neutral-500 border-t border-neutral-200 bg-white font-medium">
            © {new Date().getFullYear()} {siteConfig.name}
          </footer>
        </div>
      );
    }

    return (
      <div className="min-h-screen bg-[#FAFBF9] font-mograph flex flex-col justify-between">
        <CheckoutHeader step={2} backHref="/order-tracking" backLabel="Track Order" />

        <main className="max-w-xl mx-auto py-8 px-4 w-full">
          {/* Header Banner */}
          <div className="bg-gradient-to-r from-[#0A2E22] via-[#0B221A] to-[#0A2E22] rounded-3xl p-6 text-white text-center shadow-lg border border-[#0B5D44]/30 mb-6 relative overflow-hidden">
            <div className="absolute top-0 right-0 translate-x-4 -translate-y-4 w-28 h-28 bg-[#0B5D44]/30 rounded-full blur-xl pointer-events-none" />
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-bold bg-[#0B5D44] text-white border border-[#34D399]/30 mb-3 shadow-xs font-mograph">
              ⚡ Instant ₹49 Prepaid Benefit
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight font-mograph">
              Switch to Prepaid &amp; Save ₹49!
            </h1>
            <p className="text-xs sm:text-sm text-neutral-300 mt-2 max-w-md mx-auto leading-relaxed font-normal">
              Pay online now via UPI, Google Pay, PhonePe, Cards, or Net Banking. Waive cash charges and get priority express dispatch.
            </p>
          </div>

          {switchError && (
            <div className="mb-6 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs sm:text-sm flex items-start gap-3">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">{switchError}</p>
                <p className="text-xs text-rose-600 mt-0.5">Please check your Order ID or phone number below.</p>
              </div>
            </div>
          )}

          {switchLoading && (
            <VittalBrandLoader
              label="Looking up your order details…"
              sublabel="100% Original Checkout"
              size={56}
              className="bg-white rounded-3xl border border-neutral-200 shadow-sm"
            />
          )}

          {!switchLoading && switchOrder ? (
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-neutral-200 shadow-sm space-y-6">
              {/* Order Info */}
              <div className="flex items-center justify-between pb-4 border-b border-neutral-100">
                <div>
                  <span className="text-[10px] font-bold text-neutral-400 block tracking-wider font-mograph">Order Reference</span>
                  <span className="font-mono font-bold text-base text-neutral-900">
                    {switchOrder.display_id || switchOrder.id}
                  </span>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-semibold bg-[#FAFAFA] text-[#0A2E22] border border-[#10B981]/40 font-mograph">
                  Current: Cash on Delivery
                </span>
              </div>

              {/* Customer summary */}
              <div className="p-3.5 rounded-2xl bg-gray-50 border border-gray-100 text-xs text-gray-600 space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-gray-400">Customer:</span>
                  <span className="font-semibold text-gray-900">{switchOrder.customer_name}</span>
                </div>
                {switchOrder.customer_phone && (
                  <div className="flex justify-between">
                    <span className="text-gray-400">Phone:</span>
                    <span className="font-mono text-gray-900">{switchOrder.customer_phone}</span>
                  </div>
                )}
                {switchOrder.shipping_address && (
                  <div className="flex justify-between items-start pt-1">
                    <span className="text-gray-400">Delivery To:</span>
                    <span className="text-right max-w-[240px] text-gray-800">{switchOrder.shipping_address}</span>
                  </div>
                )}
              </div>

              {/* Price Breakdown with Rs 49 discount */}
              {(() => {
                const codTotal = Number(switchOrder.total_amount) || 0;
                const advancePaid = Number((switchOrder as any).advance_paid ?? 0);
                const doorstepDue = (switchOrder as any).doorstep_balance !== undefined
                  ? Number((switchOrder as any).doorstep_balance)
                  : Math.max(0, codTotal - advancePaid);
                const finalPayable = (switchOrder as any).discounted_amount !== undefined
                  ? Number((switchOrder as any).discounted_amount)
                  : Math.max(1, doorstepDue - 49);

                return (
                  <>
                    <div className="space-y-2.5 pt-2 text-xs sm:text-sm">
                      <div className="flex justify-between text-gray-600">
                        <span>COD Total Order Value:</span>
                        <span className="font-semibold text-gray-800">₹{codTotal.toLocaleString()}</span>
                      </div>
                      {advancePaid > 0 && (
                        <div className="flex justify-between text-emerald-600 font-medium">
                          <span>Advance Paid Online:</span>
                          <span className="font-bold">₹{advancePaid} (Paid)</span>
                        </div>
                      )}
                      <div className="flex justify-between text-gray-600">
                        <span>Doorstep Balance Due (COD):</span>
                        <span className="line-through text-neutral-400 font-semibold">₹{doorstepDue.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between text-[#0A2E22] font-bold">
                        <span className="flex items-center gap-1.5">
                          <Sparkles className="w-4 h-4 text-[#0B5D44]" />
                          <span>Prepaid Switch Discount (Free Shipping):</span>
                        </span>
                        <span>-₹49</span>
                      </div>
                      <div className="pt-3 border-t border-neutral-200 flex justify-between items-center text-base sm:text-lg">
                        <span className="font-bold text-neutral-900">Final Amount to Pay Online:</span>
                        <div className="text-right">
                          <span className="font-extrabold text-[#0A2E22] text-xl">
                            ₹{finalPayable.toLocaleString()}
                          </span>
                          <span className="block text-[10px] text-[#0B5D44] font-bold">You Save ₹49 • ₹0 at Delivery</span>
                        </div>
                      </div>
                    </div>

                    {/* Pay Now Button */}
                    <button
                      type="button"
                      onClick={handlePayForCodOrder}
                      disabled={switchPaying}
                      className="w-full py-4 px-6 rounded-full bg-[#0B5D44] hover:bg-[#0A2E22] text-white font-bold text-base shadow-lg shadow-[#0B5D44]/25 transition-all active:scale-[0.99] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-75 mt-4 font-mograph"
                    >
                      {switchPaying ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin text-white" />
                          <span>Launching Secure Payment...</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-5 h-5 stroke-[2.5]" />
                          <span>Pay ₹{finalPayable.toLocaleString()} Online Now →</span>
                        </>
                      )}
                    </button>
                  </>
                );
              })()}

              {/* Security info */}
              <div className="pt-2 text-center text-[11px] text-gray-400 space-y-1">
                <p>🔒 256-bit Bank Grade SSL Encrypted • Powered by Razorpay</p>
                <p>Supports UPI (GPay, PhonePe, Paytm), All Major Debit &amp; Credit Cards, Net Banking</p>
              </div>

              {/* Option to look up another order */}
              <div className="pt-3 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setSwitchOrder(null);
                    setSwitchQuery("");
                  }}
                  className="text-xs text-gray-500 hover:text-gray-800 underline"
                >
                  Switch a different order
                </button>
              </div>
            </div>
          ) : !switchLoading ? (
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200/90 shadow-sm space-y-5">
              <div className="text-center">
                <div className="w-12 h-12 rounded-xl bg-[#FAFAFA] text-[#0A2E22] border border-[#10B981]/30 flex items-center justify-center mx-auto mb-2">
                  <ShoppingBag className="w-6 h-6" />
                </div>
                <h3 className="font-bold text-neutral-900 text-base">Find Your Cash on Delivery Order</h3>
                <p className="text-xs text-neutral-500 mt-1 font-normal">
                  Enter your Order ID (e.g. ord_...) or 10-digit mobile number to claim your ₹49 instant discount.
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  lookupCodOrder(switchQuery);
                }}
                className="space-y-3"
              >
                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-1 font-mograph">
                    Order ID or Mobile Number
                  </label>
                  <input
                    type="text"
                    value={switchQuery}
                    onChange={(e) => setSwitchQuery(e.target.value)}
                    placeholder="e.g. ord_177374... or 9876543210"
                    className="w-full px-4 py-3 bg-neutral-50 border border-neutral-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#10B981]/30 focus:border-[#10B981] font-mograph"
                  />
                </div>

                <button
                  type="submit"
                  disabled={switchLoading || !switchQuery.trim()}
                  className="w-full py-3.5 px-6 rounded-full bg-[#0B5D44] hover:bg-[#0A2E22] text-white font-bold text-sm transition-all shadow-md shadow-[#0B5D44]/20 disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2 font-mograph"
                >
                  <Search className="w-4 h-4 stroke-[2.5]" />
                  <span>Find Order &amp; Claim ₹49 Discount</span>
                </button>
              </form>

              <div className="text-center pt-2">
                <Link href="/" className="text-xs text-neutral-500 hover:text-neutral-800">
                  ← Back to Store
                </Link>
              </div>
            </div>
          ) : null}
        </main>

        <footer className="py-6 text-center text-xs text-neutral-500 border-t border-neutral-200 bg-white font-medium">
          © {new Date().getFullYear()} {siteConfig.name}
        </footer>
      </div>
    );
  }

  // Order Confirmed View
  if (orderComplete) {
    return (
      <div className="min-h-screen bg-[#FAFBF9] font-mograph flex flex-col justify-between">
        <CheckoutHeader step={3} backHref="/" backLabel="Continue Shopping" />

        <main className="max-w-lg mx-auto py-12 px-4 text-center">
          {/* Logo #80 Order Placed Celebration (8-particle Emerald & Gold burst + verified check lock) */}
          <div className="w-28 h-28 mx-auto mb-5 rounded-3xl flex items-center justify-center bg-white border border-[#D9D9D9] shadow-lg shadow-[#0B5D44]/10">
            <Logo80AnimatedMark
              theme={BRAND_80_THEMES[0]}
              surface="light"
              mode="order-success"
              size={84}
            />
          </div>

          {/* Status Badge */}
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-semibold bg-[#FAFAFA] text-[#0A2E22] mb-2 border border-[#10B981]/40 font-mograph">
            {confirmedPaymentId.includes("Cash on Delivery") ? "✓ COD Order Confirmed (₹1 Advance Paid)" : "✓ Paid Online & Confirmed"}
          </span>

          <h1 className="text-3xl font-bold text-neutral-950 mb-2 font-mograph tracking-tight">
            Order Confirmed, {name || "Shopper"}!
          </h1>

          <p className="text-sm text-neutral-600 mb-6 leading-relaxed max-w-md mx-auto font-normal">
            {confirmedPaymentId.includes("Cash on Delivery") ? (
              <>Your Cash on Delivery order has been successfully placed! ₹1 advance verification payment was received. Our team is packaging your order. Please keep <strong>₹{Math.max(0, (confirmedTotal || grandTotal) - 1).toLocaleString()}</strong> in cash or UPI ready for the delivery courier at your doorstep.</>
            ) : (
              <>Your online payment was successful and your order has been placed! You saved ₹49 on shipping and your package is being prioritized for <strong>Fast Express Dispatch</strong>.</>
            )}
            {email.trim() && (
              <span className="block mt-2 font-medium text-[#0A2E22] bg-[#FAFAFA] py-1.5 px-3 rounded-lg border border-[#10B981]/40 text-xs">
                📧 Order receipt &amp; live tracking link sent to <strong>{email.trim()}</strong>
              </span>
            )}
          </p>

          {/* Order Summary Details Card */}
          <div className="p-6 rounded-2xl bg-white border border-neutral-200 shadow-xs mb-8 text-left space-y-3 text-xs text-neutral-600">
            <div className="flex justify-between items-center py-1.5 border-b border-neutral-100">
              <span className="text-neutral-500">Order ID:</span>
              <span className="font-mono font-bold text-neutral-900 text-sm">{confirmedOrderId}</span>
            </div>
            {email.trim() && (
              <div className="flex justify-between items-center py-1.5 border-b border-neutral-100">
                <span className="text-neutral-500">Order Updates Email:</span>
                <span className="font-semibold text-[#0A2E22]">{email.trim()}</span>
              </div>
            )}
            <div className="flex justify-between items-center py-1.5 border-b border-neutral-100">
              <span className="text-neutral-500">Payment Mode:</span>
              <span className="font-semibold text-neutral-900">
                {confirmedPaymentId.includes("Cash on Delivery")
                  ? "Cash on Delivery (₹1 Advance Paid)"
                  : "Prepaid (Paid Online via Razorpay)"}
              </span>
            </div>
            <div className="flex justify-between items-center py-1.5 border-b border-neutral-100">
              <span className="text-neutral-500">Total Order Value:</span>
              <span className="font-semibold text-neutral-900">
                ₹{(confirmedTotal || grandTotal).toLocaleString()}
              </span>
            </div>
            {confirmedPaymentId.includes("Cash on Delivery") && (
              <div className="flex justify-between items-center py-1.5 border-b border-neutral-100">
                <span className="text-neutral-500">Advance Paid Online:</span>
                <span className="font-bold text-[#0B5D44]">
                  ₹1 (Verified via Razorpay)
                </span>
              </div>
            )}
            <div className="flex justify-between items-center py-1.5 border-b border-neutral-100">
              <span className="text-neutral-500">Estimated Delivery:</span>
              <span className="font-semibold text-neutral-900">
                {confirmedPaymentId.includes("Cash on Delivery") ? "5 - 7 Business Days" : "3 - 5 Business Days (Express)"}
              </span>
            </div>
            <div className="flex justify-between items-start py-1.5 border-b border-neutral-100">
              <span className="text-neutral-500">Delivery Address:</span>
              <span className="font-semibold text-neutral-900 text-right max-w-[240px]">
                {address}, {city} - {postalCode}
              </span>
            </div>
            <div className="flex justify-between items-center py-1.5 border-b border-neutral-100">
              <span className="text-neutral-500">Delivery Charge:</span>
              <span className={`font-semibold ${confirmedPaymentId.includes("Cash on Delivery") ? "text-neutral-900" : "text-[#0B5D44]"}`}>
                {confirmedPaymentId.includes("Cash on Delivery") ? "₹49" : "FREE (Saved ₹49)"}
              </span>
            </div>
            <div className="flex justify-between items-center pt-2 text-sm">
              <span className="font-bold text-neutral-900">
                {confirmedPaymentId.includes("Cash on Delivery") ? "Payable at Doorstep:" : "Total Paid:"}
              </span>
              <div className="text-right">
                <span className="font-extrabold text-[#0A2E22] text-lg block">
                  ₹{confirmedPaymentId.includes("Cash on Delivery")
                    ? Math.max(0, (confirmedTotal || grandTotal) - 1).toLocaleString()
                    : (confirmedTotal || grandTotal).toLocaleString()}
                </span>
                <span className="text-[10px] font-bold block text-neutral-500">
                  {confirmedPaymentId.includes("Cash on Delivery")
                    ? "Pay cash or UPI to courier at delivery"
                    : "Paid securely via Razorpay"}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 font-mograph">
            <Link
              href={`/order-tracking?query=${encodeURIComponent(confirmedOrderId)}`}
              className="flex-1 py-3.5 px-6 rounded-full bg-[#0B5D44] text-white font-bold text-sm hover:bg-[#0A2E22] transition-colors flex items-center justify-center gap-2 shadow-sm font-mograph"
            >
              <Truck className="w-4 h-4 stroke-[2.5]" />
              <span>Track Order</span>
            </Link>
            <Link
              href="/"
              className="flex-1 py-3.5 px-6 rounded-full bg-neutral-100 text-neutral-800 font-bold text-sm hover:bg-neutral-200 transition-colors flex items-center justify-center font-mograph"
            >
              Continue Shopping
            </Link>
          </div>
        </main>

        <footer className="py-6 text-center text-xs text-neutral-500 border-t border-neutral-200 bg-white font-medium">
          © {new Date().getFullYear()} {siteConfig.name}
        </footer>
      </div>
    );
  }

  // Restoring Abandoned Cart State (prevents flashing "Your Shopping Bag is Empty" while fetching)
  if (cart.length === 0 && isRestoringCart) {
    return (
      <VittalBrandLoader
        fullScreen
        label="Restoring your shopping bag…"
      />
    );
  }

  // Cart Empty State
  if (cart.length === 0) {
    return (
      <div className="min-h-screen bg-[#FAFBF9] font-mograph flex flex-col justify-between">
        <CheckoutHeader step={1} backHref="/products" backLabel="Back to Store" />

        <main className="max-w-md mx-auto py-20 px-4 text-center font-mograph">
          <div className="bg-white rounded-[28px] p-8 sm:p-10 border border-neutral-200/80 shadow-[0_8px_30px_rgba(7,20,16,0.04)]">
            <div className="w-16 h-16 mx-auto mb-5 rounded-2xl bg-[#FAFAFA] border border-[#D9D9D9] flex items-center justify-center text-[#0B5D44]">
              <ShoppingBag className="w-8 h-8" />
            </div>
            <h2 className="text-2xl font-bold text-[#1D1D1F] mb-2 font-mograph tracking-tight">
              {recoveryExpiredNotice ? "This Cart Session Expired" : "Your Shopping Bag is Empty"}
            </h2>
            <p className="text-sm text-neutral-600 mb-7 font-normal leading-relaxed">
              {recoveryExpiredNotice
                ? "This recovery link has already been completed or cleared. Browse our collection to add items back to your bag."
                : "Add 100% original nutrition, activewear, dates, or chocolates to your bag before proceeding to checkout."}
            </p>
            <div className="flex flex-col sm:flex-row gap-2.5 justify-center">
              <Link
                href="/products"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full bg-[#0B5D44] hover:bg-[#0A2E22] text-white font-bold text-sm shadow-md shadow-[#0B5D44]/20 transition-colors font-mograph"
              >
                <span>Explore Collection</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/cart"
                className="inline-flex items-center justify-center px-6 py-3.5 rounded-full bg-white hover:bg-[#F5F8F6] text-[#1D1D1F] border border-neutral-300 font-semibold text-sm transition-colors font-mograph"
              >
                View Bag
              </Link>
            </div>
          </div>
        </main>

        <footer className="py-6 text-center text-xs text-neutral-500 border-t border-neutral-200 bg-white font-medium">
          © {new Date().getFullYear()} {siteConfig.name}
        </footer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAFBF9] font-mograph text-neutral-900 antialiased selection:bg-[#E8F3EC] selection:text-[#1D1D1F]">
      {/* 1. FLAGSHIP SINGLE-BAR CHECKOUT HEADER */}
      <CheckoutHeader step={2} backHref="/cart" backLabel="Back to Bag" />

      {/* 2. MAIN CHECKOUT GRID */}
      <main className="max-w-[1200px] mx-auto px-4 sm:px-6 py-6 sm:py-9">
        {recoveredBanner && (
          <div className="mb-6 p-4 rounded-2xl bg-[#FAFAFA] border border-[#D9D9D9] text-[#0A2E22] text-xs sm:text-sm flex items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-[#0B5D44] shrink-0" />
              <div>
                <p className="font-bold text-[#1D1D1F]">{recoveredBanner}</p>
                <p className="text-[11px] text-[#0A2E22]/80 mt-0.5">
                  Your cart items and saved delivery information are ready. Complete your order below.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setRecoveredBanner(null)}
              className="text-[#0A2E22] hover:text-black font-bold text-xs p-1 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="mb-6 p-4 sm:p-5 rounded-2xl bg-rose-50/90 border border-rose-200 text-rose-900 text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
              <p className="font-semibold leading-snug">{errorMessage}</p>
            </div>
            <a
              href={`https://wa.me/${siteConfig.whatsappNumber}?text=${encodeURIComponent(
                `Hi Vittal Lifestyle, I'd like help completing my order (${totalItemCount} items, ₹${grandTotal.toLocaleString("en-IN")}). Phone: ${phone || "Not entered"}`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-[#0B5D44] hover:bg-[#0A2E22] text-white font-bold text-xs transition-colors shrink-0"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Order via WhatsApp Concierge</span>
            </a>
          </div>
        )}

        <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
          {/* LEFT COLUMN: STEP 1 + STEP 2 + STEP 3 */}
          <div className="lg:col-span-7 space-y-6 sm:space-y-7">
            {/* Collapsible Mobile Order Summary Bar */}
            <div className="block lg:hidden rounded-2xl border border-neutral-200 bg-white overflow-hidden shadow-2xs">
              <button
                type="button"
                onClick={() => setIsMobileSummaryOpen(!isMobileSummaryOpen)}
                className="w-full p-3.5 flex items-center justify-between gap-3 text-left bg-neutral-50/70 hover:bg-neutral-50 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-[#FAFAFA] border border-[#10B981]/30 flex items-center justify-center text-[#0A2E22] shrink-0">
                    <ShoppingBag className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 font-bold text-xs sm:text-sm text-neutral-900">
                      <span>Order summary</span>
                      {isMobileSummaryOpen ? (
                        <ChevronUp className="w-3.5 h-3.5 text-neutral-500" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 text-neutral-500" />
                      )}
                    </div>
                    <p className="text-[11px] text-neutral-500 font-normal">
                      {totalItemCount} {totalItemCount === 1 ? "item" : "items"} in your order
                    </p>
                  </div>
                </div>

                <div className="text-right">
                  {totalMrp > grandTotal && (
                    <span className="line-through text-xs text-gray-400 block">
                      ₹{totalMrp.toLocaleString()}
                    </span>
                  )}
                  <span className="text-sm font-extrabold text-gray-950">
                    ₹{grandTotal.toLocaleString()}
                  </span>
                </div>
              </button>

              <AnimatePresence>
                {isMobileSummaryOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="border-t border-gray-100 p-4 space-y-3.5 bg-white"
                  >
                    {cart.map((item) => {
                      const itemTotal = (item.bundle_tier && item.bundle_tier > 1 && item.bundle_total)
                        ? item.bundle_total
                        : item.price * item.quantity;
                      const itemBaseUnit = item.original_price || item.price;
                      const itemRegularTotal = itemBaseUnit * item.quantity;
                      const isBundle = Boolean(item.bundle_tier && item.bundle_tier > 1);
                      const itemMrp = item.mrp || Math.round(itemBaseUnit * 1.25);
                      const itemSaving = isBundle
                        ? Math.max(0, itemRegularTotal - itemTotal)
                        : Math.max(0, (itemMrp - item.price) * item.quantity);

                      return (
                        <div key={item.id} className="flex items-center gap-3">
                          <div className="relative w-14 h-14 rounded-xl bg-gray-50 border border-gray-200 shrink-0 overflow-hidden">
                            <Image src={item.poster_image} alt={item.name} fill className="object-cover" />
                            <div className="absolute top-0 right-0 w-4 h-4 rounded-bl-lg bg-gray-900 text-white text-[9px] font-bold flex items-center justify-center">
                              {item.quantity}
                            </div>
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-bold text-gray-900 truncate">{item.name}</p>
                            <div className="flex items-center gap-2 mt-1 flex-wrap">
                              <span className="text-[11px] text-gray-500">Qty: {item.quantity} × ₹{item.price.toLocaleString()}</span>
                              {isBundle ? (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-[#FF5722] text-[10px] font-bold">
                                  <span>✨</span>
                                  <span>{item.offer_label || `Saved ₹${itemSaving.toLocaleString()}`}</span>
                                </span>
                              ) : itemSaving > 0 ? (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[#FAFAFA] border border-[#10B981]/40 text-[#0A2E22] text-[10px] font-bold">
                                  <Tag className="w-2.5 h-2.5 text-[#0B5D44]" />
                                  <span>You&apos;re saving ₹{itemSaving.toLocaleString()}</span>
                                </span>
                              ) : null}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            {isBundle && itemRegularTotal > itemTotal && (
                              <span className="text-[10px] text-neutral-400 line-through block">
                                ₹{itemRegularTotal.toLocaleString()}
                              </span>
                            )}
                            <span className="text-xs font-extrabold text-neutral-900 block">
                              ₹{itemTotal.toLocaleString()}
                            </span>
                          </div>
                        </div>
                      );
                    })}

                    {/* Promo Code Input Row */}
                    <div className="pt-2 border-t border-neutral-100 space-y-2">
                      <div className="flex items-center gap-2">
                        <div className="relative flex-1">
                          <Tag className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={promoCode}
                            onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                            placeholder="Promo code"
                            className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-neutral-300 text-xs font-semibold uppercase tracking-wider text-neutral-900 placeholder:normal-case placeholder:font-normal placeholder:tracking-normal focus:outline-none focus:border-[#10B981] bg-white"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleApplyPromo}
                          disabled={promoLoading}
                          className="px-4 py-2.5 rounded-xl bg-[#0B5D44] hover:bg-[#0A2E22] text-white font-bold text-xs shadow-xs transition-colors flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-60 font-mograph"
                        >
                          {promoLoading ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
                          ) : (
                            <>
                              <span>Apply</span>
                              <ArrowRight className="w-3.5 h-3.5 stroke-[2.5]" />
                            </>
                          )}
                        </button>
                      </div>

                      {promoSuccess && (
                        <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center justify-between">
                          <span>{promoSuccess}</span>
                          <button
                            type="button"
                            onClick={handleRemovePromo}
                            className="text-emerald-700 hover:text-emerald-900 font-bold ml-2 cursor-pointer"
                          >
                            ✕
                          </button>
                        </div>
                      )}

                      {promoError && (
                        <p className="text-xs text-red-600 font-medium pl-1">
                          {promoError}
                        </p>
                      )}

                      {/* Available Offers Pills (Mobile) */}
                      {checkoutOffers.length > 0 && !appliedPromo && (
                        <div className="pt-1.5 flex flex-wrap gap-1.5 items-center">
                          <span className="text-[10px] font-semibold text-neutral-500 uppercase tracking-wider flex items-center gap-1">
                            <Sparkles className="w-3 h-3 text-amber-500" /> Offers:
                          </span>
                          {checkoutOffers.slice(0, 4).map((offer) => (
                            <button
                              key={offer.id || offer.code}
                              type="button"
                              onClick={() => handleApplyPromo(offer.code, true)}
                              disabled={promoLoading || !offer.eligible}
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors cursor-pointer flex items-center gap-1 ${
                                offer.eligible
                                  ? "bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100"
                                  : "bg-neutral-50 border-neutral-200 text-neutral-400 cursor-not-allowed"
                              }`}
                              title={offer.description || offer.code}
                            >
                              <span className="font-mono">{offer.code}</span>
                              <span className="text-emerald-700 font-extrabold">
                                {offer.discount_type === "PERCENTAGE" ? `(${offer.discount_value}%)` : `(₹${offer.discount_value})`}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* STEP 1: CONTACT DETAILS (Matches Reference Photo 3) */}
            <div className="space-y-3.5">
              <div className="flex items-center gap-2.5">
                <span className="w-6 h-6 rounded-full bg-[#111111] text-white text-xs font-bold flex items-center justify-center shrink-0">
                  1
                </span>
                <h2 className="text-lg sm:text-xl font-bold font-display text-gray-900">
                  Contact details
                </h2>
              </div>

              <p className="text-xs text-gray-500 flex items-center gap-1.5 pl-8.5 -mt-1.5 font-medium">
                <Lock className="w-3 h-3 text-gray-400" />
                <span>Secure checkout · Track your order anytime</span>
              </p>

              <div className="space-y-2.5 pt-1">
                <label className="block text-[11px] font-bold text-gray-700 tracking-wider uppercase">
                  MOBILE NUMBER *
                </label>
                <div className="flex rounded-xl border border-neutral-300 overflow-hidden focus-within:border-[#10B981] focus-within:ring-1 focus-within:ring-[#10B981] transition-all bg-white shadow-2xs">
                  {/* Flag & Country Code Selector Pill */}
                  <div className="px-3 bg-neutral-50 border-r border-neutral-200 text-neutral-800 font-semibold text-xs flex items-center gap-1.5 select-none shrink-0">
                    <svg className="w-4 h-3 rounded-xs shrink-0 shadow-2xs border border-neutral-200/50" viewBox="0 0 640 480">
                      <path fill="#FF9933" d="M0 0h640v160H0z"/>
                      <path fill="#FFFFFF" d="M0 160h640v160H0z"/>
                      <path fill="#128807" d="M0 320h640v160H0z"/>
                      <circle cx="320" cy="240" r="38" fill="none" stroke="#000088" strokeWidth="6"/>
                      <circle cx="320" cy="240" r="8" fill="#000088"/>
                    </svg>
                    <span>+91</span>
                    <ChevronDown className="w-3 h-3 text-neutral-400" />
                  </div>
                  <input
                    id="phone-input"
                    type="tel"
                    required
                    maxLength={10}
                    value={phone}
                    onChange={(e) => setPhone(cleanPhoneDigits(e.target.value))}
                    placeholder="97412 28540"
                    className="w-full px-4 py-3 text-sm font-semibold text-neutral-900 placeholder:text-neutral-400 placeholder:font-normal focus:outline-none tracking-wide"
                  />
                </div>

                {/* WhatsApp Notification Card */}
                <div className="p-3 rounded-xl bg-[#FAFAFA] border border-[#10B981]/30 flex items-start gap-2.5 shadow-2xs">
                  <div className="w-5 h-5 rounded-full bg-[#25D366]/20 text-[#25D366] flex items-center justify-center shrink-0 mt-0.5">
                    <svg className="w-3.5 h-3.5 fill-[#25D366]" viewBox="0 0 24 24">
                      <path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.582 2.128 2.182-.573c.978.58 1.911.928 3.145.929 3.178 0 5.767-2.587 5.768-5.766.001-3.187-2.575-5.77-5.764-5.771zm3.392 8.244c-.144.405-.837.774-1.17.824-.299.045-.677.063-1.092-.069-.252-.08-.575-.187-.988-.365-1.739-.751-2.874-2.502-2.961-2.617-.087-.116-.708-.94-.708-1.793s.448-1.273.607-1.446c.159-.173.346-.217.462-.217l.332.007c.106.005.249-.04.39.299.144.347.491 1.2.534 1.287.043.087.072.188.014.303-.058.116-.087.188-.173.289l-.26.302c-.087.087-.179.18-.077.355.101.174.449.741.964 1.201.662.591 1.221.774 1.394.861.174.086.275.072.376-.044.101-.116.433-.506.549-.68.116-.173.231-.144.39-.086s1.011.477 1.184.564.289.13.332.202c.044.073.044.419-.1.824z" />
                    </svg>
                  </div>
                  <p className="text-xs text-neutral-700 leading-relaxed font-normal">
                    We&apos;ll send your <span className="font-bold text-[#0A2E22]">order confirmation</span> and <span className="font-bold text-[#0A2E22]">delivery updates</span> to this number.
                  </p>
                </div>

                <p className="text-[11px] text-neutral-400 flex items-center gap-1.5 pl-1 font-normal">
                  <Lock className="w-3 h-3 text-neutral-400 shrink-0" />
                  <span>Your number is used only for your order updates.</span>
                </p>
              </div>
            </div>

            <hr className="border-neutral-100" />

            {/* STEP 2: DELIVERY DETAILS */}
            <div className="space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2.5">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-[#111111] text-white text-xs font-bold flex items-center justify-center shrink-0">
                    2
                  </span>
                  <div>
                    <h2 className="text-lg sm:text-xl font-bold font-mograph text-neutral-950 leading-tight tracking-tight">
                      Delivery details
                    </h2>
                    <p className="text-[11px] text-neutral-400 font-normal">
                      Enter your delivery address
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {/* Auto-Fetch Current Location Button (Pill Design) */}
                  <button
                    type="button"
                    onClick={handleFetchCurrentLocation}
                    disabled={locationLoading}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold text-[#0A2E22] bg-[#FAFAFA] hover:bg-[#E8F3EC] border border-[#10B981]/40 transition-all cursor-pointer shadow-2xs disabled:opacity-50"
                    title="Auto-fetch address using GPS current location"
                  >
                    {locationLoading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0B5D44]" />
                        <span>Detecting Location...</span>
                      </>
                    ) : (
                      <>
                        <LocateFixed className="w-3.5 h-3.5 text-[#0B5D44]" />
                        <span>Use current location</span>
                      </>
                    )}
                  </button>

                  {savedAddresses.length > 0 && (
                    <button
                      type="button"
                      onClick={handleUseNewAddress}
                      className="text-xs font-bold text-[#0A2E22] hover:text-[#0B5D44] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{isUsingNewAddress ? "Entering New Address" : "Use New Address"}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Location Status Feedback Banner */}
              {locationSuccessMsg && (
                <div className="flex items-center justify-between gap-2 p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-semibold animate-in fade-in duration-200">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{locationSuccessMsg}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLocationSuccessMsg(null)}
                    className="text-xs text-emerald-700 hover:text-emerald-900 font-bold p-0.5 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              )}

              {/* Approximate Location Notice (Laptop / Wi-Fi Alert) */}
              {locationAccuracyNotice && (
                <div className="flex items-start justify-between gap-2.5 p-3.5 bg-amber-50 border border-amber-200/80 rounded-xl text-amber-900 text-xs leading-relaxed animate-in fade-in duration-200">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold text-amber-900">Approximate Network Location</p>
                      <p className="text-amber-800 text-[11px] mt-0.5">{locationAccuracyNotice}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLocationAccuracyNotice(null)}
                    className="text-amber-700 hover:text-amber-900 text-xs font-bold p-0.5 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              )}

              {locationError && (
                <div className="flex items-center justify-between gap-2 p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-medium animate-in fade-in duration-200">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                    <span>{locationError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLocationError(null)}
                    className="text-xs text-rose-700 hover:text-rose-900 font-bold p-0.5 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              )}

              {/* India Post Detected Localities Chips */}
              {detectedPostOffices.length > 0 && (
                <div className="p-3 bg-[#FAFAFA] border border-[#10B981]/30 rounded-xl space-y-1.5 animate-in fade-in duration-200">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-gray-800 flex items-center gap-1 font-mograph tracking-tight">
                      <MapPin className="w-3.5 h-3.5 text-[#0B5D44]" />
                      Select your locality / post office in {postalCode || city}:
                    </span>
                    <button
                      type="button"
                      onClick={() => setDetectedPostOffices([])}
                      className="text-[10px] text-gray-400 hover:text-gray-600 font-semibold cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {detectedPostOffices.slice(0, 6).map((poName) => (
                      <button
                        key={poName}
                        type="button"
                        onClick={() => {
                          if (!address.toLowerCase().includes(poName.toLowerCase())) {
                            setAddress((prev) => (prev ? `${prev}, ${poName}` : poName));
                          }
                        }}
                        className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-white border border-[#10B981]/40 text-gray-800 hover:border-[#10B981] hover:text-[#0A2E22] transition-colors shadow-2xs cursor-pointer flex items-center gap-1"
                      >
                        <span>+ {poName}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Saved Delivery Addresses Selection Cards */}
              {savedAddresses.length > 0 && !isUsingNewAddress && (
                <div className="bg-[#FAFAFA] p-3.5 rounded-xl border border-neutral-200 space-y-2.5">
                  <p className="text-xs font-bold text-neutral-800 tracking-tight flex items-center gap-1.5 font-mograph">
                    <MapPin className="w-3.5 h-3.5 text-[#0B5D44]" />
                    Saved Addresses ({savedAddresses.length})
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {savedAddresses.map((addr) => {
                      const isSelected = selectedAddressId === addr.id;
                      return (
                        <div
                          key={addr.id}
                          onClick={() => handleSelectSavedAddress(addr)}
                          className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                            isSelected
                              ? "border-[#10B981] bg-[#FAFAFA] ring-1 ring-[#10B981]"
                              : "border-neutral-200 bg-white hover:border-neutral-300"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-1 mb-1">
                            <span className="font-bold text-xs text-neutral-900">
                              {(() => {
                                const rec = addr.recipient_name;
                                if (
                                  !rec ||
                                  rec.trim() === "" ||
                                  rec.trim().toLowerCase() === "customer" ||
                                  rec.trim().toLowerCase() === "valued customer" ||
                                  /^Customer\s*\d*$/i.test(rec.trim())
                                ) {
                                  const last4 = (addr.phone || user?.phone || "").replace(/\D/g, "").slice(-4);
                                  return last4 ? `User${last4}` : "User";
                                }
                                return rec;
                              })()}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => handleDeleteSavedAddress(e, addr.id)}
                              className="text-neutral-400 hover:text-red-500 p-0.5 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                          <p className="text-[11px] text-neutral-600 line-clamp-2 font-normal">
                            {addr.street}, {addr.city} - {addr.postal_code}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Full Name */}
              <div className="space-y-1">
                <label className="block text-xs font-bold text-neutral-800 tracking-tight font-mograph">
                  Full Name *
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="name-input"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Rahul Sharma"
                    className="w-full pl-10 pr-4 py-3 rounded-xl border border-neutral-300 text-sm font-semibold text-neutral-900 placeholder:text-neutral-400 placeholder:font-normal focus:outline-none focus:border-[#10B981] focus:ring-1 focus:ring-[#10B981] transition-all bg-white shadow-2xs"
                  />
                </div>
                {name.trim().length >= 2 && (
                  <p className="text-[11px] font-semibold text-[#0A2E22] flex items-center gap-1 pl-1 pt-0.5">
                    <CheckCircle2 className="w-3 h-3 text-[#0B5D44] shrink-0" />
                    <span>Looks good!</span>
                  </p>
                )}
              </div>

              {/* Email Address */}
              <div className="space-y-1">
                <label className="block text-xs font-bold text-neutral-800 tracking-tight font-mograph">
                  Email Address <span className="text-neutral-400 font-normal lowercase">(optional)</span>
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="email-input"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email address"
                    className="w-full pl-10 pr-4 py-3 rounded-xl border border-neutral-300 text-sm font-medium text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-[#10B981] focus:ring-1 focus:ring-[#10B981] transition-all bg-white shadow-2xs"
                  />
                </div>
                <p className="text-[11px] text-neutral-500 pl-1 font-medium">
                  Order receipt, item details &amp; live delivery updates will be sent here upon confirmation.
                </p>
              </div>

              {/* WhatsApp & Email Marketing Consent Checkbox */}
              <label className="flex items-start gap-2.5 cursor-pointer text-xs text-neutral-600 leading-snug select-none pt-0.5">
                <input
                  type="checkbox"
                  checked={marketingConsent}
                  onChange={(e) => setMarketingConsent(e.target.checked)}
                  className="mt-0.5 rounded border-neutral-300 text-[#10B981] focus:ring-[#10B981] accent-[#10B981] w-4 h-4 cursor-pointer"
                />
                <span>
                  Keep me in the loop — shipping updates on WhatsApp and the occasional deal by email. You can opt out anytime.
                </span>
              </label>

              {/* Complete Address */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-neutral-800 tracking-tight font-mograph">
                    Complete Address *
                  </label>
                  <span className="text-[11px] text-neutral-400">
                    {address.length} / 200
                  </span>
                </div>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-neutral-400 absolute left-3.5 top-3.5" />
                  <textarea
                    id="address-input"
                    required
                    maxLength={200}
                    rows={3}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="House number, street, area, landmark (e.g. Near bus stand)"
                    className="w-full pl-10 pr-4 py-3 rounded-xl border border-neutral-300 text-sm font-medium text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-[#10B981] focus:ring-1 focus:ring-[#10B981] transition-all bg-white resize-none shadow-2xs leading-relaxed"
                  />
                </div>
              </div>

              {/* 2-Column: Pincode (Auto-detects area) & City */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-neutral-800 tracking-tight font-mograph">
                      Pincode *
                    </label>
                    {pincodeLoading && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0B5D44]" />
                    )}
                    {pincodeDetected && (
                      <span className="px-2 py-0.5 rounded-full bg-[#FAFAFA] text-[#0A2E22] border border-[#10B981]/40 text-[10px] font-bold flex items-center gap-1 shrink-0">
                        <Check className="w-3 h-3 text-[#0B5D44]" /> Serviceable
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="pincode-input"
                      type="text"
                      required
                      maxLength={6}
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="682001"
                      className="w-full pl-10 pr-4 py-3 rounded-xl border border-neutral-300 text-sm font-semibold text-neutral-900 placeholder:text-neutral-400 placeholder:font-normal focus:outline-none focus:border-[#10B981] focus:ring-1 focus:ring-[#10B981] transition-all bg-white shadow-2xs"
                    />
                  </div>
                  <p className="text-[11px] text-neutral-400 pl-1 font-normal">
                    We&apos;ll check delivery availability for this area.
                  </p>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-neutral-800 tracking-tight font-mograph">
                    City *
                  </label>
                  <div className="relative">
                    <Building2 className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="city-input"
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Kochi"
                      className="w-full pl-10 pr-4 py-3 rounded-xl border border-neutral-300 text-sm font-semibold text-neutral-900 placeholder:text-neutral-400 placeholder:font-normal focus:outline-none focus:border-[#10B981] focus:ring-1 focus:ring-[#10B981] transition-all bg-white shadow-2xs"
                    />
                  </div>
                </div>
              </div>

              {/* State */}
              <div className="space-y-1">
                <label className="block text-xs font-bold text-neutral-800 tracking-tight font-mograph">
                  State *
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="state-input"
                    type="text"
                    required
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    placeholder="State (e.g. Maharashtra)"
                    className="w-full pl-10 pr-4 py-3 rounded-xl border border-neutral-300 text-sm font-semibold text-neutral-900 placeholder:text-neutral-400 placeholder:font-normal focus:outline-none focus:border-[#10B981] focus:ring-1 focus:ring-[#10B981] transition-all bg-white shadow-2xs"
                  />
                </div>
              </div>

              {/* 3 Mini Trust Badges */}
              <div className="grid grid-cols-3 gap-1.5 pt-1 text-center text-xs text-neutral-500 font-medium">
                <div className="flex flex-col items-center gap-0.5 px-1.5 py-1.5 rounded-lg bg-white border border-neutral-200">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#0B5D44]" />
                  <span className="text-[10px] font-bold text-neutral-800 leading-tight">Easy Return</span>
                  <span className="text-[9px] text-neutral-400 font-normal leading-tight">Hassle-free</span>
                </div>
                <div className="flex flex-col items-center gap-0.5 px-1.5 py-1.5 rounded-lg bg-white border border-neutral-200">
                  <Truck className="w-3.5 h-3.5 text-[#0B5D44]" />
                  <span className="text-[10px] font-bold text-neutral-800 leading-tight">Fast Delivery</span>
                  <span className="text-[9px] text-neutral-400 font-normal leading-tight">Across India</span>
                </div>
                <div className="flex flex-col items-center gap-0.5 px-1.5 py-1.5 rounded-lg bg-white border border-neutral-200">
                  <Phone className="w-3.5 h-3.5 text-blue-600" />
                  <span className="text-[10px] font-bold text-gray-800 leading-tight">24/7 Support</span>
                  <span className="text-[9px] text-gray-400 leading-tight">We&apos;re here</span>
                </div>
              </div>

              {/* STEP 2 BOTTOM: CONTINUE TO PAYMENT BUTTON (Visible before payment step) */}
              {checkoutStep === "details" && (
                <div className="pt-2 space-y-3">
                  <button
                    type="button"
                    onClick={handleContinueToPayment}
                    className="w-full py-4 px-6 rounded-2xl bg-[#097939] hover:bg-[#076630] text-white font-bold text-base shadow-lg shadow-emerald-700/20 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
                  >
                    <span>Continue to Payment</span>
                    <ArrowRight className="w-5 h-5" />
                  </button>
                  <p className="text-center text-xs text-gray-500 font-medium">
                    Pick how you want to pay on the next step
                  </p>

                  {/* Trust Badges below Continue button (Matches Reference Photo 3) */}
                  <div className="pt-2 grid grid-cols-4 gap-1 sm:gap-1.5 text-center">
                    <div className="px-1 py-1.5 rounded-lg bg-gray-50 border border-gray-100 flex flex-col items-center justify-center gap-0.5">
                      <ShieldCheck className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-gray-600 shrink-0" />
                      <span className="text-[8px] sm:text-[9.5px] font-bold text-gray-700 leading-tight">PCI DSS Certified</span>
                    </div>
                    <div className="px-1 py-1.5 rounded-lg bg-gray-50 border border-gray-100 flex flex-col items-center justify-center gap-0.5">
                      <Lock className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-gray-600 shrink-0" />
                      <span className="text-[8px] sm:text-[9.5px] font-bold text-gray-700 leading-tight">Secure Payments</span>
                    </div>
                    <div className="px-1 py-1.5 rounded-lg bg-gray-50 border border-gray-100 flex flex-col items-center justify-center gap-0.5">
                      <Truck className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-gray-600 shrink-0" />
                      <span className="text-[8px] sm:text-[9.5px] font-bold text-gray-700 leading-tight">Assured Delivery</span>
                    </div>
                    <div className="px-1 py-1.5 rounded-lg bg-gray-50 border border-gray-100 flex flex-col items-center justify-center gap-0.5">
                      <CheckCircle2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-gray-600 shrink-0" />
                      <span className="text-[8px] sm:text-[9.5px] font-bold text-gray-700 leading-tight">Verified Seller</span>
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 3: PAYMENT METHOD (Revealed when Continue to Payment is clicked) */}
              {checkoutStep === "payment" && (
                <div id="payment-method-section" className="pt-3 space-y-4 animate-in fade-in duration-300">
                  {/* Confirmed Delivery Details Summary Strip with Edit Button */}
                  <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200/80 flex items-center justify-between text-xs">
                    <div className="min-w-0 pr-2">
                      <p className="font-bold text-gray-900 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span className="truncate">Deliver to: {name} ({phone})</span>
                      </p>
                      <p className="text-gray-500 text-[11px] mt-0.5 truncate">
                        {address}, {city}, {state} - {postalCode}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setCheckoutStep("details");
                        const el = document.getElementById("name-input");
                        if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
                      }}
                      className="text-[#0A2E22] hover:text-[#0B5D44] font-bold text-xs hover:underline cursor-pointer shrink-0 ml-2 font-mograph tracking-tight"
                    >
                      Edit Address
                    </button>
                  </div>

                  {/* Section 3 Header */}
                  <div className="flex items-center justify-between pb-1">
                    <div className="flex items-center gap-2.5">
                      <span className="w-6 h-6 rounded-full bg-[#111111] text-white text-xs font-bold flex items-center justify-center shrink-0">
                        3
                      </span>
                      <div>
                        <h3 className="text-base sm:text-lg font-bold text-gray-900 tracking-tight font-mograph">
                          Payment Option
                        </h3>
                        <p className="text-xs text-gray-500 mt-0.5">
                          Choose Online Payment (Free Delivery) or Cash on Delivery
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 text-right text-gray-500">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                      <div>
                        <p className="text-[11px] font-bold text-gray-800 leading-tight">100% Safe &amp; Secure</p>
                        <p className="text-[10px] text-gray-400 leading-tight">Razorpay SSL Encrypted</p>
                      </div>
                    </div>
                  </div>

                  {/* Payment Method Cards */}
                  <div className="space-y-3.5">
                    {/* CARD 1: PAY ONLINE (PREPAID - UPI / CARDS / NETBANKING) */}
                    <div
                      id="payment-prepaid-card"
                      onClick={() => setPaymentMethod("prepaid")}
                      className={`relative p-4 sm:p-5 pt-6 rounded-2xl cursor-pointer transition-all ${
                        paymentMethod === "prepaid"
                          ? "border-2 border-[#10B981] bg-[#FAFAFA] shadow-sm ring-1 ring-[#10B981]/30"
                          : "border border-neutral-200 bg-white hover:border-neutral-300"
                      }`}
                    >
                      {/* RECOMMENDED BADGE */}
                      <span className="absolute -top-3 left-4 px-3 py-0.5 rounded-full bg-[#0B5D44] text-white text-[10px] font-bold tracking-tight shadow-xs flex items-center gap-1 font-mograph">
                        ★ RECOMMENDED • ZERO COD HANDLING FEE (SAVE ₹49)
                      </span>

                      {/* Top Row: Radio + Icon + Title */}
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 bg-white transition-colors ${
                              paymentMethod === "prepaid" ? "border-[#10B981]" : "border-neutral-300"
                            }`}
                          >
                            {paymentMethod === "prepaid" && (
                              <div className="w-2.5 h-2.5 rounded-full bg-[#10B981]" />
                            )}
                          </div>

                          <div className="w-10 h-10 rounded-xl bg-[#FAFAFA] border border-[#10B981]/30 flex items-center justify-center text-[#0A2E22] shrink-0">
                            <Smartphone className="w-5 h-5" />
                          </div>

                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className="text-sm sm:text-base font-bold text-neutral-950 leading-tight font-mograph tracking-tight">
                                Pay Online (UPI, Cards, Netbanking)
                              </h4>
                              <span className="px-2 py-0.5 rounded-full bg-[#EBF7D4] text-[#2E4F10] text-[10px] font-bold font-mograph">
                                FREE Shipping
                              </span>
                            </div>
                            <p className="text-xs text-neutral-500 mt-0.5 font-normal">
                              Instant confirmation • GPay, PhonePe, Paytm, Cards &amp; NetBanking
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Delivery Details Strip */}
                      <div className="mt-3.5 p-2.5 rounded-xl bg-[#FAFAFA] border border-[#10B981]/30 flex items-center justify-between text-xs">
                        <div className="flex items-center gap-1.5 text-[#0A2E22] font-bold font-mograph">
                          <Truck className="w-3.5 h-3.5 text-[#0B5D44]" />
                          <span className="tracking-tight text-xs">Priority Express Courier</span>
                        </div>
                        <span className="text-[11px] font-semibold text-[#0A2E22]">3–5 Days • FREE Delivery (Saved ₹49)</span>
                      </div>

                      {/* Payable Now Row */}
                      <div className="flex items-center justify-between pt-3.5 mt-3.5 border-t border-neutral-200/80">
                        <div>
                          <p className="text-[11px] text-neutral-500 font-medium">Payable Now</p>
                          <p className="text-lg sm:text-xl font-black text-neutral-950">
                            ₹{Math.max(0, subtotal - promoDiscount).toLocaleString()}
                          </p>
                        </div>
                        <div className="px-3 py-1.5 rounded-full bg-[#FAFAFA] border border-[#10B981]/40 text-[#0A2E22] text-xs font-bold flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5 text-[#0B5D44]" />
                          <span>100% Secure via Razorpay &amp; UPI</span>
                        </div>
                      </div>
                    </div>

                    {/* CARD 2: CASH ON DELIVERY */}
                    <div
                      id="payment-cod-card"
                      onClick={() => setPaymentMethod("cod")}
                      className={`relative p-4 sm:p-5 pt-6 rounded-2xl cursor-pointer transition-all ${
                        paymentMethod === "cod"
                          ? "border-2 border-[#10B981] bg-[#FAFAFA] shadow-sm ring-1 ring-[#10B981]/30"
                          : "border border-neutral-200 bg-white hover:border-neutral-300"
                      }`}
                    >
                      {/* Badge */}
                      <span className="absolute -top-3 left-4 px-3 py-0.5 rounded-full bg-neutral-200 text-neutral-800 text-[10px] font-bold tracking-tight shadow-xs flex items-center gap-1 font-mograph">
                        Standard Delivery • +₹49 Fee
                      </span>

                      {/* Top Row: Radio + Icon + Title */}
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 bg-white transition-colors ${
                              paymentMethod === "cod" ? "border-[#10B981]" : "border-neutral-300"
                            }`}
                          >
                            {paymentMethod === "cod" && (
                              <div className="w-2.5 h-2.5 rounded-full bg-[#10B981]" />
                            )}
                          </div>

                          <div className="w-10 h-10 rounded-xl bg-neutral-100 border border-neutral-200 flex items-center justify-center text-neutral-700 shrink-0">
                            <ShoppingBag className="w-5 h-5" />
                          </div>

                          <div>
                            <h4 className="text-sm sm:text-base font-bold text-neutral-950 leading-tight font-mograph tracking-tight">
                              Cash on Delivery (Doorstep Delivery)
                            </h4>
                            <p className="text-xs text-neutral-500 mt-0.5 font-normal">
                              Pay ₹1 advance online to confirm • Pay balance at your doorstep
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Delivery Details Strip */}
                      <div className="mt-3.5 p-2.5 rounded-xl bg-neutral-50 border border-neutral-200 flex items-center justify-between text-xs">
                        <div className="flex items-center gap-1.5 text-neutral-700 font-bold font-mograph">
                          <Truck className="w-3.5 h-3.5 text-neutral-500" />
                          <span className="tracking-tight text-xs">Standard Courier</span>
                        </div>
                        <span className="text-[11px] font-semibold text-neutral-600">5–7 Business Days • +₹49 Delivery Fee</span>
                      </div>

                      {/* Payment Split Row (Pay ₹1 Now + Balance at Doorstep) */}
                      <div className="grid grid-cols-2 gap-3 pt-3.5 mt-3.5 border-t border-neutral-200/80">
                        <div className="p-2.5 rounded-xl bg-white border border-[#10B981]/50 shadow-2xs">
                          <p className="text-[10px] text-[#0A2E22] font-bold uppercase tracking-wider">Pay Now (Advance)</p>
                          <p className="text-lg sm:text-xl font-black text-neutral-950 mt-0.5">₹1</p>
                          <span className="text-[10px] text-neutral-500 block mt-0.5">Instant online via UPI</span>
                        </div>
                        <div className="p-2.5 rounded-xl bg-white border border-neutral-200 shadow-2xs">
                          <p className="text-[10px] text-neutral-500 font-bold uppercase tracking-wider">At Doorstep</p>
                          <p className="text-lg sm:text-xl font-black text-neutral-950 mt-0.5">
                            ₹{Math.max(0, subtotal - promoDiscount + 49 - 1).toLocaleString()}
                          </p>
                          <span className="text-[10px] text-neutral-500 block mt-0.5">Pay Cash or UPI to Courier</span>
                        </div>
                      </div>

                      {/* Explanation Note */}
                      <div className="p-2.5 rounded-xl bg-white border border-neutral-200 flex items-start gap-2 mt-3 font-normal">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#0B5D44] shrink-0 mt-0.5" />
                        <p className="text-[11px] text-neutral-600 leading-snug">
                          Pay ₹1 online now to confirm your COD order. Remaining ₹{Math.max(0, subtotal - promoDiscount + 49 - 1).toLocaleString()} is payable in cash or UPI on delivery. Shipped in tamper-sealed insured packaging.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* MOBILE ORDER SUMMARY (Placed right before Pay Button) */}
                  <div className="block lg:hidden rounded-2xl border border-gray-200 bg-white p-4 space-y-4 shadow-xs mt-4">
                    {/* Header */}
                    <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                      <h3 className="text-base font-bold text-gray-900">Order Summary</h3>
                      <span className="text-xs text-gray-500 font-medium">
                        {totalItemCount} {totalItemCount === 1 ? "item" : "items"} in your cart
                      </span>
                    </div>

                    {/* Cart Products List */}
                    <div className="space-y-3">
                      {cart.map((item) => {
                        const itemTotal = (item.bundle_tier && item.bundle_tier > 1 && item.bundle_total)
                          ? item.bundle_total
                          : item.price * item.quantity;
                        const itemBaseUnit = item.original_price || item.price;
                        const itemRegularTotal = itemBaseUnit * item.quantity;
                        const isBundle = Boolean(item.bundle_tier && item.bundle_tier > 1);

                        return (
                          <div key={item.id} className="flex items-center gap-3">
                            <div className="relative w-14 h-14 rounded-xl bg-gray-50 border border-gray-200 shrink-0 overflow-hidden">
                              <Image src={item.poster_image} alt={item.name} fill className="object-cover" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-semibold text-gray-900 truncate">{item.name}</p>
                              <p className="text-xs text-gray-500 mt-0.5">
                                Qty: {item.quantity} × ₹{item.price.toLocaleString()}
                              </p>
                              {isBundle && (
                                <span className="inline-flex items-center gap-1 mt-0.5 px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-rose-50 text-[#FF5722] border border-rose-200">
                                  <span>✨</span>
                                  <span>{item.offer_label || `Buy ${item.quantity} Save More`}</span>
                                </span>
                              )}
                            </div>
                            <div className="text-right shrink-0">
                              {isBundle && itemRegularTotal > itemTotal && (
                                <span className="text-[10px] text-gray-400 line-through block">
                                  ₹{itemRegularTotal.toLocaleString()}
                                </span>
                              )}
                              <span className="text-sm font-bold text-gray-900 block">
                                ₹{itemTotal.toLocaleString()}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Breakdown Rows */}
                    <div className="pt-2 border-t border-gray-100 space-y-2 text-xs">
                      <div className="flex justify-between text-gray-600">
                        <span>Item Total</span>
                        <span className="font-semibold text-gray-900">
                          ₹{(bundleSavings > 0 ? regularSubtotal : subtotal).toLocaleString()}
                        </span>
                      </div>
                      {bundleSavings > 0 && (
                        <div className="flex justify-between text-emerald-700 font-semibold bg-emerald-50/80 p-2 rounded-xl border border-emerald-200">
                          <span className="flex items-center gap-1 font-bold">
                            <span>✨</span>
                            <span>Buy More Save More Savings</span>
                          </span>
                          <span className="font-extrabold">-₹{bundleSavings.toLocaleString()}</span>
                        </div>
                      )}
                      {promoDiscount > 0 && (
                        <div className="flex justify-between text-emerald-700 font-semibold bg-emerald-50/80 p-2 rounded-xl border border-emerald-200">
                          <span className="flex items-center gap-1 font-bold">
                            <Tag className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Promo Discount ({appliedPromo})</span>
                          </span>
                          <span className="font-extrabold">-₹{promoDiscount.toLocaleString()}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-gray-600">
                        <span className="flex items-center gap-1.5">
                          Insured Express Shipping <Truck className="w-3.5 h-3.5 text-gray-400" />
                        </span>
                        {expressShippingFee === 0 ? (
                          <span className="font-bold text-[#0B5D44]">FREE</span>
                        ) : (
                          <span className="font-semibold text-gray-900 tabular-nums">₹{expressShippingFee}</span>
                        )}
                      </div>
                      {isCod && (
                        <div className="flex justify-between text-gray-600">
                          <span>COD Verification &amp; Handling Fee</span>
                          <span className="font-semibold text-gray-900 tabular-nums">+₹{codHandlingFee}</span>
                        </div>
                      )}
                    </div>

                    {/* Total Payable Box */}
                    <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-100/90 flex items-center justify-between">
                      <div>
                        <p className="text-sm font-bold text-gray-900">
                          {isCod ? "Total Order Value (COD)" : "Total Payable (Pay Online)"}
                        </p>
                        <p className="text-[11px] text-[#0A2E22] font-medium">
                          {isCod ? "₹1 Online Advance + Balance at Doorstep" : "Pay via UPI, Cards, Netbanking"}
                        </p>
                      </div>
                      <span className="text-xl font-black text-gray-950 tabular-nums">
                        ₹{grandTotal.toLocaleString()}
                      </span>
                    </div>

                    {/* Payment Pill */}
                    {isCod ? (
                      <div className="p-2.5 rounded-xl bg-amber-50/90 text-amber-900 text-xs font-semibold flex items-center gap-2 border border-amber-200/70">
                        <div className="w-5 h-5 rounded-full bg-amber-600 text-white flex items-center justify-center shrink-0 text-xs font-bold">
                          ✓
                        </div>
                        <span>₹1 Online Verification • Remaining ₹{Math.max(0, grandTotal - 1).toLocaleString()} at Doorstep</span>
                      </div>
                    ) : (
                      <div className="p-2.5 rounded-xl bg-[#FAFAFA] text-[#0A2E22] text-xs font-semibold flex items-center gap-2 border border-[#D9D9D9]">
                        <div className="w-5 h-5 rounded-full bg-[#0B5D44] text-white flex items-center justify-center shrink-0 text-xs font-bold">
                          ✓
                        </div>
                        <span>
                          {expressShippingFee === 0
                            ? "Free Insured Express Delivery • Zero COD Fee (Saved ₹49)"
                            : "Zero COD Handling Fee • Priority Express Dispatch"}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* ACTION BUTTON */}
                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={loading || hasOutOfStockItems}
                      className={`w-full py-4 px-6 rounded-full font-bold text-base shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer font-mograph tracking-tight ${
                        loading || hasOutOfStockItems
                          ? "bg-neutral-300 text-neutral-500 cursor-not-allowed opacity-80"
                          : "btn-shimmer-light bg-[#0B5D44] hover:bg-[#0A2E22] active:bg-[#063628] text-white shadow-[#0B5D44]/25 hover:shadow-xl active:scale-[0.99]"
                      }`}
                    >
                      {loading ? (
                        <div className="flex items-center gap-2">
                          <Loader2 className="w-5 h-5 animate-spin text-white" />
                          <span>{isCod ? "Opening Secure ₹1 Payment..." : "Opening Secure Payment..."}</span>
                        </div>
                      ) : hasOutOfStockItems ? (
                        <span>⚠️ Remove Out of Stock Items to Continue</span>
                      ) : isCod ? (
                        <>
                          <ShoppingBag className="w-5 h-5" />
                          <span>Pay ₹1 &amp; Confirm COD Order • ₹{Math.max(0, grandTotal - 1).toLocaleString()} at Doorstep</span>
                          <ArrowRight className="w-5 h-5 stroke-[2.5]" />
                        </>
                      ) : (
                        <>
                          <Lock className="w-5 h-5" />
                          <span>Pay Online with UPI / Cards • ₹{grandTotal.toLocaleString()}</span>
                          <ArrowRight className="w-5 h-5 stroke-[2.5]" />
                        </>
                      )}
                    </button>
                    <p className="text-center text-[11px] text-neutral-500 mt-2 font-normal">
                      {isCod
                        ? `Pay ₹1 online advance now to confirm • Remaining ₹${Math.max(0, grandTotal - 1).toLocaleString()} payable in cash or UPI upon delivery`
                        : "🔒 256-bit Bank Grade SSL Encrypted • Powered by Razorpay"}
                    </p>
                  </div>

                  {/* Trust Badges below Submit Button */}
                  <div className="pt-2 grid grid-cols-3 gap-1.5 sm:gap-2 text-center">
                    <div className="flex flex-col items-center px-1.5 py-1.5 rounded-lg bg-gray-50/70 border border-gray-100 shadow-2xs">
                      <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-white shadow-2xs border border-gray-100 flex items-center justify-center text-[#0B5D44] shrink-0 mb-0.5 mx-auto">
                        <ShieldCheck className="w-3 h-3" />
                      </div>
                      <p className="text-[9.5px] sm:text-[11px] font-bold text-gray-900 leading-tight">
                        {isCod ? "100% COD" : "Secure Pay"}
                      </p>
                      <p className="text-[8px] sm:text-[9px] text-gray-400 leading-tight mt-0.5">
                        {isCod ? "Pay on Delivery" : "Razorpay 256-Bit"}
                      </p>
                    </div>

                    <div className="flex flex-col items-center px-1.5 py-1.5 rounded-lg bg-gray-50/70 border border-gray-100 shadow-2xs">
                      <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-white shadow-2xs border border-gray-100 flex items-center justify-center text-[#0B5D44] shrink-0 mb-0.5 mx-auto">
                        <ShieldCheck className="w-3 h-3" />
                      </div>
                      <p className="text-[9.5px] sm:text-[11px] font-bold text-gray-900 leading-tight">Tamper-Sealed</p>
                      <p className="text-[8px] sm:text-[9px] text-gray-500 leading-tight mt-0.5">100% Original Stock</p>
                    </div>

                    <div className="flex flex-col items-center px-1.5 py-1.5 rounded-lg bg-gray-50/70 border border-gray-100 shadow-2xs">
                      <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-white shadow-2xs border border-gray-100 flex items-center justify-center text-blue-600 shrink-0 mb-0.5 mx-auto">
                        <Truck className="w-3 h-3" />
                      </div>
                      <p className="text-[9.5px] sm:text-[11px] font-bold text-gray-900 leading-tight">Express Courier</p>
                      <p className="text-[8px] sm:text-[9px] text-gray-400 leading-tight mt-0.5">3–5 Days</p>
                    </div>
                  </div>
                </div>
              )}

              {/* Policy Redirection Links & Copyright (Matches Reference) */}
              <div className="pt-4 border-t border-gray-100 mt-2 space-y-2 text-center">
                <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs text-gray-500 font-medium">
                  <Link
                    href="/return"
                    target="_blank"
                    className="hover:text-gray-900 transition-colors underline-offset-2 hover:underline"
                  >
                    Return &amp; Refund Policy
                  </Link>
                  <span className="text-gray-300">|</span>
                  <Link
                    href="/shipping-and-delivery"
                    target="_blank"
                    className="hover:text-gray-900 transition-colors underline-offset-2 hover:underline"
                  >
                    Shipping &amp; Delivery
                  </Link>
                  <span className="text-gray-300">|</span>
                  <Link
                    href="/privacy"
                    target="_blank"
                    className="hover:text-gray-900 transition-colors underline-offset-2 hover:underline"
                  >
                    Privacy Policy
                  </Link>
                  <span className="text-gray-300">|</span>
                  <Link
                    href="/terms-and-conditions"
                    target="_blank"
                    className="hover:text-gray-900 transition-colors underline-offset-2 hover:underline"
                  >
                    Terms &amp; Conditions
                  </Link>
                </div>
                <p className="text-xs text-neutral-500">© {new Date().getFullYear()} {siteConfig.name}</p>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: DESKTOP ORDER SUMMARY */}
          <div className="hidden lg:block lg:col-span-5">
            <div className="sticky top-6 p-6 rounded-2xl bg-white border border-gray-100 shadow-xs space-y-5">
              <h3 className="font-bold font-display text-lg text-gray-900">
                Order Summary
              </h3>

              {/* Cart Items List */}
              <div className="space-y-3.5">
                {cart.map((item) => {
                  const itemTotal = (item.bundle_tier && item.bundle_tier > 1 && item.bundle_total)
                    ? item.bundle_total
                    : item.price * item.quantity;
                  const itemBaseUnit = item.original_price || item.price;
                  const itemRegularTotal = itemBaseUnit * item.quantity;
                  const isBundle = Boolean(item.bundle_tier && item.bundle_tier > 1);
                  const itemMrp = item.mrp || Math.round(itemBaseUnit * 1.25);

                  return (
                    <div key={item.id} className="flex items-center gap-3">
                      <div className="relative w-16 h-16 rounded-xl bg-gray-50 border border-gray-200 shrink-0">
                        <Image
                          src={item.poster_image}
                          alt={item.name}
                          fill
                          className="object-cover rounded-xl"
                        />
                        {/* Black circle quantity badge on top-right */}
                        <div className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#111111] text-white text-[10px] font-bold flex items-center justify-center">
                          {item.quantity}
                        </div>
                      </div>

                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-xs text-gray-900 truncate">
                          {item.name}
                        </p>
                        <div className="flex items-center gap-1.5 text-xs text-gray-500 mt-0.5 flex-wrap">
                          {isBundle ? (
                            <>
                              <span className="line-through text-gray-400">
                                ₹{itemBaseUnit.toLocaleString()}
                              </span>
                              <span className="font-bold text-gray-900">
                                ₹{item.price.toLocaleString()} × {item.quantity}
                              </span>
                            </>
                          ) : (
                            <>
                              {itemMrp > item.price && (
                                <span className="line-through text-gray-400">
                                  ₹{itemMrp.toLocaleString()}
                                </span>
                              )}
                              <span>₹{item.price.toLocaleString()} × {item.quantity}</span>
                            </>
                          )}
                        </div>

                        {/* Buy More Save More Badge */}
                        {isBundle && (
                          <div className="mt-1">
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-extrabold bg-gradient-to-r from-orange-50 to-amber-50 text-[#FF5722] border border-rose-200 shadow-2xs">
                              <span>✨</span>
                              <span>{item.offer_label || `Buy ${item.quantity} Save More`}</span>
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <div className="text-right">
                          {isBundle && itemRegularTotal > itemTotal && (
                            <span className="text-[11px] text-gray-400 line-through block">
                              ₹{itemRegularTotal.toLocaleString()}
                            </span>
                          )}
                          <span className="font-bold text-sm text-gray-900 block">
                            ₹{itemTotal.toLocaleString()}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.id)}
                          title="Remove item"
                          className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors cursor-pointer"
                          aria-label={`Remove ${item.name} from cart`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Promo Code Input Row (Desktop Sidebar) */}
              <div className="pt-2 border-t border-neutral-100 space-y-2">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Tag className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={promoCode}
                      onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                      placeholder="Promo code"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-neutral-300 text-xs font-semibold uppercase tracking-wider text-neutral-900 placeholder:normal-case placeholder:font-normal placeholder:tracking-normal focus:outline-none focus:border-[#10B981] bg-white"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyPromo}
                    disabled={promoLoading}
                    className="px-5 py-2.5 rounded-xl bg-[#0B5D44] hover:bg-[#0A2E22] text-white font-bold text-xs shadow-xs transition-colors flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-60 font-mograph tracking-tight"
                  >
                    {promoLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
                    ) : (
                      <>
                        <span>Apply</span>
                        <ArrowRight className="w-3.5 h-3.5 stroke-[2.5]" />
                      </>
                    )}
                  </button>
                </div>

                {promoSuccess && (
                  <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center justify-between">
                    <span>{promoSuccess}</span>
                    <button
                      type="button"
                      onClick={handleRemovePromo}
                      className="text-emerald-700 hover:text-emerald-900 font-bold ml-2 cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                )}

                {promoError && (
                  <p className="text-xs text-red-600 font-medium pl-1">
                    {promoError}
                  </p>
                )}

                {/* Available Offers Pills (Desktop) */}
                {checkoutOffers.length > 0 && !appliedPromo && (
                  <div className="pt-1.5 flex flex-wrap gap-1.5 items-center">
                    <span className="text-[10px] font-semibold text-neutral-500 uppercase tracking-wider flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-amber-500" /> Offers:
                    </span>
                    {checkoutOffers.slice(0, 4).map((offer) => (
                      <button
                        key={offer.id || offer.code}
                        type="button"
                        onClick={() => handleApplyPromo(offer.code, true)}
                        disabled={promoLoading || !offer.eligible}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors cursor-pointer flex items-center gap-1 ${
                          offer.eligible
                            ? "bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100"
                            : "bg-neutral-50 border-neutral-200 text-neutral-400 cursor-not-allowed"
                        }`}
                        title={offer.description || offer.code}
                      >
                        <span className="font-mono">{offer.code}</span>
                        <span className="text-emerald-700 font-extrabold">
                          {offer.discount_type === "PERCENTAGE" ? `(${offer.discount_value}%)` : `(₹${offer.discount_value})`}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <hr className="border-gray-100" />

              {/* Breakdown: Subtotal, Shipping, Promo, COD Fee */}
              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between text-gray-600">
                  <span>Item Total ({totalItemCount} {totalItemCount === 1 ? "item" : "items"})</span>
                  <span className="font-semibold text-gray-900">
                    ₹{(bundleSavings > 0 ? regularSubtotal : subtotal).toLocaleString()}
                  </span>
                </div>
                {bundleSavings > 0 && (
                  <div className="flex justify-between text-emerald-700 font-semibold bg-emerald-50/80 p-2 rounded-xl border border-emerald-200">
                    <span className="flex items-center gap-1 font-bold">
                      <span>✨</span>
                      <span>Buy More Save More Savings</span>
                    </span>
                    <span className="font-extrabold">-₹{bundleSavings.toLocaleString()}</span>
                  </div>
                )}
                {promoDiscount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span className="flex items-center gap-1">
                      <Tag className="w-3 h-3 text-emerald-600" />
                      Promo Discount ({appliedPromo})
                    </span>
                    <span>-₹{promoDiscount.toLocaleString()}</span>
                  </div>
                )}
                <div className="flex justify-between text-gray-600">
                  <span className="flex items-center gap-1.5">
                    Insured Express Shipping <Truck className="w-3.5 h-3.5 text-gray-400" />
                  </span>
                  {expressShippingFee === 0 ? (
                    <span className="font-bold text-[#0B5D44]">FREE</span>
                  ) : (
                    <span className="font-semibold text-gray-900 tabular-nums">₹{expressShippingFee}</span>
                  )}
                </div>
                {isCod && (
                  <div className="flex justify-between text-gray-600">
                    <span>COD Verification &amp; Handling Fee</span>
                    <span className="font-semibold text-gray-900 tabular-nums">+₹{codHandlingFee}</span>
                  </div>
                )}
              </div>

              {/* Total Payable Box */}
              <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-100/90 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-bold text-gray-900">
                      {isCod ? "Total Order Value (COD)" : "Total Payable (Pay Online)"}
                    </p>
                    <p className="text-[11px] text-amber-800 font-medium">
                      {isCod ? "₹1 Online Advance + Balance at Doorstep" : "Pay via UPI, Cards, Netbanking"}
                    </p>
                  </div>
                  <span className="text-xl font-black text-gray-950">
                    ₹{grandTotal.toLocaleString()}
                  </span>
                </div>

                {isCod && (
                  <div className="pt-2 border-t border-emerald-200/60 flex items-center justify-between text-xs font-semibold">
                    <span className="text-[#0A2E22]">
                      Pay Now (Advance): <strong className="text-neutral-950 font-bold">₹1</strong>
                    </span>
                    <span className="text-neutral-700">
                      At Doorstep: <strong className="text-neutral-950 font-bold">₹{Math.max(0, grandTotal - 1).toLocaleString()}</strong>
                    </span>
                  </div>
                )}
              </div>

              {/* Payment Pill */}
              {isCod ? (
                <div className="p-2.5 rounded-xl bg-amber-50/90 text-amber-900 text-xs font-semibold flex items-center gap-2 border border-amber-200/60">
                  <div className="w-5 h-5 rounded-full bg-amber-600 text-white flex items-center justify-center shrink-0 text-xs font-bold">
                    ✓
                  </div>
                  <span>Pay ₹1 online advance now • Balance ₹{Math.max(0, grandTotal - 1).toLocaleString()} upon delivery</span>
                </div>
              ) : (
                <div className="p-2.5 rounded-xl bg-[#FAFAFA] text-[#0A2E22] text-xs font-semibold flex items-center gap-2 border border-[#10B981]/40">
                  <div className="w-5 h-5 rounded-full bg-[#0B5D44] text-white flex items-center justify-center shrink-0 text-xs font-bold">
                    ✓
                  </div>
                  <span>Free Express Delivery • Saved ₹49 with Prepaid</span>
                </div>
              )}

              {/* YOU MIGHT ALSO LIKE (Bump Offers) */}
              {availableUpsells.length > 0 && (
                <div className="pt-4 border-t border-neutral-100 space-y-3">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-neutral-800 tracking-tight font-mograph">
                    <Sparkles className="w-3.5 h-3.5 text-[#0B5D44]" />
                    <span>You Might Also Like</span>
                  </div>

                  <div className="space-y-2.5">
                    {availableUpsells.slice(0, 2).map((item) => (
                      <div
                        key={item.id}
                        className="p-2.5 rounded-xl border border-neutral-200 bg-[#FAFAFA] flex items-center justify-between gap-2.5 hover:border-[#10B981]/50 transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="relative w-12 h-12 rounded-lg bg-white border border-neutral-200 shrink-0 overflow-hidden">
                            <Image
                              src={item.poster_image}
                              alt={item.name}
                              fill
                              className="object-cover"
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-neutral-900 truncate max-w-[150px]">
                              {item.name}
                            </p>
                            <div className="flex items-center gap-1 text-[11px] mt-0.5">
                              <span className="font-bold text-neutral-900">₹{item.price}</span>
                              <span className="line-through text-neutral-400 text-[10px]">
                                ₹{item.mrp}
                              </span>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => addToCart(item, 1)}
                          className="px-3.5 py-1.5 rounded-full bg-[#0B5D44] hover:bg-[#0A2E22] text-white text-xs font-bold font-mograph tracking-tight transition-colors shrink-0 flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                          <span>Add</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </form>
      </main>

      {/* Clean Bottom Footer */}
      <footer className="py-8 text-center text-xs text-neutral-500 border-t border-neutral-200 bg-white mt-12 font-medium">
        © {new Date().getFullYear()} {siteConfig.name} • All Rights Reserved
      </footer>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <React.Suspense
      fallback={
        <VittalBrandLoader
          fullScreen
          label="Securing 100% Original Checkout…"
          sublabel="Encrypted Express Checkout"
        />
      }
    >
      <CheckoutContent />
    </React.Suspense>
  );
}
