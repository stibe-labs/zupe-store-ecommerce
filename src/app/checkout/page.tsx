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
} from "lucide-react";
import { useCart } from "@/context/CartContext";
import { useAuth } from "@/context/AuthContext";
import { trackMetaPixelEvent } from "@/components/MetaPixelTracker";
import { launchFastrrCheckout } from "@/lib/fastrrClient";
import { loadRazorpayScript, RAZORPAY_KEY_ID } from "@/lib/razorpay";
import { deduplicateAddresses, normalizeAddressKey } from "@/lib/addressUtils";
import { DEFAULT_PRODUCTS } from "@/data/zupeProducts";

// Recommended Bump / Upsell Products
const BUMP_PRODUCTS = [
  {
    id: "compact-power-bank",
    slug: "compact-power-bank",
    name: "Compact Power Bank 10000mAh (22.5W)",
    price: 1499,
    mrp: 2499,
    poster_image: "/vittal/compact-power-bank.png",
    category: "Smart Gadgets",
  },
  {
    id: "wireless-earbuds",
    slug: "wireless-earbuds",
    name: "Wireless Earbuds ANC (36h Playback)",
    price: 2999,
    mrp: 3999,
    poster_image: "/vittal/wireless-earbuds.png",
    category: "Headphones & Earbuds",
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
    cart: rawCart,
    addToCart,
    subtotal: rawSubtotal,
    savings: rawSavings,
    clearCart,
    removeFromCart,
    freeShippingThreshold,
    outOfStockItemIds,
    hasOutOfStockItems,
    checkCartStock,
  } = useCart();

  // Buy Now isolation: keep existing cart items untouched when mode=buy_now
  const [buyNowItem, setBuyNowItem] = useState<any | null>(null);
  useEffect(() => {
    const isBuyNowParam = searchParams.get("mode") === "buy_now";
    const isFastrrBounce = searchParams.get("attributes[fastrr_redirect]") === "1";
    if (isBuyNowParam || (isFastrrBounce && rawCart.length === 0)) {
      try {
        const stored = sessionStorage.getItem("vittal_buy_now_item");
        if (stored) {
          setBuyNowItem(JSON.parse(stored));
        }
      } catch {}
    } else {
      setBuyNowItem(null);
    }
  }, [searchParams, rawCart.length]);

  const isBuyNowMode = Boolean(buyNowItem);
  const cart = isBuyNowMode ? [buyNowItem] : rawCart;
  const subtotal = isBuyNowMode
    ? Number(buyNowItem.bundle_total || Number(buyNowItem.price || 0) * Number(buyNowItem.quantity || 1))
    : rawSubtotal;
  const savings = isBuyNowMode
    ? Math.max(
        0,
        (Number(buyNowItem.mrp || buyNowItem.price || 0) - Number(buyNowItem.price || 0)) *
          Number(buyNowItem.quantity || 1)
      )
    : rawSavings;
  const { user, isLoading: authLoading, updateUserProfile } = useAuth();

  // Contact & Delivery state
  const [phone, setPhone] = useState(() => cleanPhoneDigits(user?.phone || ""));
  const [name, setName] = useState(() => {
    if (user?.name && !user.name.startsWith("Customer ")) return user.name;
    if (typeof window !== "undefined") {
      const savedName = localStorage.getItem("zupe_checkout_name");
      if (savedName && !savedName.startsWith("Customer ")) return savedName;
    }
    return "";
  });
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
  const [confirmedPaymentMethod, setConfirmedPaymentMethod] = useState<"prepaid" | "cod">("prepaid");
  const [confirmedTotal, setConfirmedTotal] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState("");
  const [recoveredBanner, setRecoveredBanner] = useState<string | null>(null);

  // Urgency Timer (Digital Countdown: Hours, Mins, Secs)
  const [timeLeft, setTimeLeft] = useState(6 * 3600 + 7 * 60 + 24); // 06:07:24

  useEffect(() => {
    const timer = setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 6 * 3600 + 7 * 60 + 24));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  // Promo Code State
  const [promoCode, setPromoCode] = useState("");
  const [promoDiscount, setPromoDiscount] = useState(0);
  const [appliedPromo, setAppliedPromo] = useState<string | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [promoSuccess, setPromoSuccess] = useState<string | null>(null);
  const [promoLoading, setPromoLoading] = useState(false);

  const handleApplyPromo = async () => {
    setPromoError(null);
    setPromoSuccess(null);
    const code = promoCode.trim().toUpperCase();
    if (!code) {
      setPromoError("Please enter a valid promo code");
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
          paymentMethod,
          customerPhone: phone.trim(),
          customerEmail: email.trim(),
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
        setPromoSuccess(data.message || `🎉 Code ${data.code || code} applied! ₹${data.discount} discount added.`);
        setPromoError(null);
      } else {
        setPromoDiscount(0);
        setAppliedPromo(null);
        setPromoError(data.error || "Invalid promo code.");
        setPromoSuccess(null);
      }
    } catch {
      // Fallback
      if (code === "ZUPE10" || code === "WELCOME10" || code === "OFFER10") {
        const disc = Math.min(100, Math.round(subtotal * 0.1));
        setPromoDiscount(disc);
        setAppliedPromo(code);
        setPromoSuccess(`🎉 Code ${code} applied! ₹${disc} discount added.`);
      } else if (code === "SAVE50") {
        const disc = subtotal >= 399 ? 50 : 25;
        setPromoDiscount(disc);
        setAppliedPromo(code);
        setPromoSuccess(`🎉 Code ${code} applied! ₹${disc} discount added.`);
      } else {
        setPromoError("Unable to validate promo code. Please check your connection and try again.");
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
  };

  // COD to Prepaid Switch Mode disabled (COD Only store)
  const isCodSwitchMode = false;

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

    if (!recoverToken) return;

    let isMounted = true;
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
          if (chk.shipping_address) setAddress(cleanRepeatedAddress(chk.shipping_address));
          if (chk.city) setCity(chk.city);
          if (chk.postal_code) setPostalCode(chk.postal_code);

          // Restore items into cart
          if (Array.isArray(chk.items) && chk.items.length > 0) {
            chk.items.forEach((it: any) => {
              addToCart(
                {
                  id: it.id || it.product_id,
                  name: it.name || it.product_name,
                  price: Number(it.price || it.unit_price || 0),
                  original_price: Number(it.original_price || it.mrp || 0),
                  poster_image: it.poster_image || it.image || "/products/ripple-lamp.jpg",
                  category: it.category || "General",
                },
                Number(it.quantity || 1),
                { overrideQuantity: true }
              );
            });
          }

          setRecoveredBanner(
            `🎉 Welcome back${chk.customer_name ? `, ${chk.customer_name.split(" ")[0]}` : ""}! Your cart and shipping details have been restored.`
          );
        }
      } catch (err) {
        console.warn("Failed to restore abandoned checkout:", err);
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
        image: siteConfig.logoUrl,
        order_id: data.razorpay_order_id,
        prefill: {
          name: switchOrder.customer_name || "",
          email: switchOrder.customer_email || "",
          contact: (switchOrder.customer_phone || "").replace(/\D/g, "").slice(-10),
          method: "upi",
        },
        theme: {
          color: "#061B2B",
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

  // Default payment method is Prepaid (Razorpay) as initialized in useState("prepaid")

  // Populate user data if logged in (phone and real name only - no default email)
  useEffect(() => {
    if (user) {
      if (!name) {
        if (user.name && !user.name.startsWith("Customer ")) {
          setName(user.name);
        } else {
          try {
            const cachedName = localStorage.getItem("zupe_checkout_name");
            if (cachedName && !cachedName.startsWith("Customer ")) {
              setName(cachedName);
            }
          } catch {}
        }
      }
      if (!phone && user.phone) {
        setPhone(cleanPhoneDigits(user.phone));
      }
    }
  }, [user, name, phone]);

  const cleanRepeatedAddress = (raw: string): string => {
    if (!raw) return "";
    const parts = raw.split(",").map((p) => p.trim()).filter(Boolean);
    const seen = new Set<string>();
    const out: string[] = [];
    for (const part of parts) {
      const norm = part.toLowerCase().replace(/\s+/g, " ");
      if (!seen.has(norm)) {
        seen.add(norm);
        out.push(part);
      }
    }
    return out.join(", ");
  };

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
            if (defaultAddr.recipient_name && !defaultAddr.recipient_name.startsWith("Customer ")) {
              setName(defaultAddr.recipient_name);
            }
            if (defaultAddr.phone) setPhone(cleanPhoneDigits(defaultAddr.phone));
            setAddress(cleanRepeatedAddress(defaultAddr.street || ""));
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
            if (defaultAddr.recipient_name && !defaultAddr.recipient_name.startsWith("Customer ")) {
              setName(defaultAddr.recipient_name);
            }
            if (defaultAddr.phone) setPhone(cleanPhoneDigits(defaultAddr.phone));
            setAddress(cleanRepeatedAddress(defaultAddr.street || ""));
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
    if (addr.recipient_name && !addr.recipient_name.startsWith("Customer ")) {
      setName(addr.recipient_name);
    }
    if (addr.phone) setPhone(cleanPhoneDigits(addr.phone));
    setAddress(cleanRepeatedAddress(addr.street || ""));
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

  // Shipping & COD Calculations:
  // Cash on delivery: ₹190 Extra (3-7 Days Delivery Time)
  // Prepaid: ₹60 Extra (1-2 Days Fast Delivery Time)
  const isCod = paymentMethod === "cod";
  useEffect(() => {
    if (isCod && appliedPromo === "VITTAL5") {
      setPromoDiscount(0);
      setAppliedPromo(null);
      setPromoSuccess(null);
      setPromoError('Promo code "VITTAL5" is valid on UPI payments only.');
    }
  }, [isCod, appliedPromo]);

  // Automatically recalculate active promo discount when cart items/subtotal change (TC-050)
  useEffect(() => {
    if (!appliedPromo || subtotal <= 0) return;
    let active = true;
    fetch("/api/promo-codes/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: appliedPromo,
        subtotal,
        paymentMethod,
        customerPhone: phone.trim(),
        customerEmail: email.trim(),
        items: cart.map((c) => ({
          id: c.id,
          name: c.name,
          price:
            c.bundle_tier && c.bundle_tier > 1 && c.bundle_total
              ? Math.round(c.bundle_total / c.quantity)
              : c.price,
          quantity: c.quantity,
        })),
      }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        if (data.valid && data.discount > 0) {
          setPromoDiscount(data.discount);
          setPromoSuccess(
            data.message || `🎉 Code ${appliedPromo} applied! ₹${data.discount} discount added.`
          );
          setPromoError(null);
        } else {
          setPromoDiscount(0);
          setAppliedPromo(null);
          setPromoSuccess(null);
          if (data.error) setPromoError(data.error);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [appliedPromo, subtotal, paymentMethod, cart.length]);
  const shippingFee = subtotal >= 2999 ? 0 : isCod ? 49 : 0;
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
  const doorstepBalance = grandTotal;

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
    if (orderComplete || isCodSwitchMode) return;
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

        const needsNameFix =
          existingMatch &&
          name.trim() &&
          (!existingMatch.recipient_name || existingMatch.recipient_name.startsWith("Customer "));

        if (existingMatch && !isUsingNewAddress && !needsNameFix) {
          return;
        }

        const newAddr = {
          id: existingMatch ? existingMatch.id : `addr_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          user_email: userEmailNorm,
          user_id: user?.id,
          recipient_name: name.trim(),
          phone: phone.trim(),
          street: cleanRepeatedAddress(address.trim()),
          city: city.trim(),
          state: state.trim(),
          postal_code: postalCode.trim(),
          country: "India",
          is_default: existingMatch ? existingMatch.is_default : savedAddresses.length === 0,
          tag: existingMatch?.tag || "Home",
          created_at: existingMatch?.created_at || new Date().toISOString(),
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
      if (name.trim()) {
        try {
          localStorage.setItem("zupe_checkout_name", name.trim());
        } catch {}
      }
      if (user) {
        const profilePatch: Record<string, string> = {};
        if (phone.trim() && (!user.phone || user.phone !== phone.trim())) {
          profilePatch.phone = phone.trim();
        }
        if (name.trim() && (!user.name || user.name.startsWith("Customer "))) {
          profilePatch.name = name.trim();
        }
        if (Object.keys(profilePatch).length > 0) {
          await updateUserProfile(profilePatch);
        }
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
    if (!cleanPin || !/^[1-9]\d{5}$/.test(cleanPin)) {
      setErrorMessage("Please enter a valid 6-digit Indian PIN code.");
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

    const orderPayload = {
      customer_name: name.trim(),
      customer_email: email.trim() || undefined,
      customer_phone: phone.trim().startsWith("+91") ? phone.trim() : `+91 ${phone.trim()}`,
      shipping_address: cleanRepeatedAddress(address.trim()),
      city: state ? `${city.trim()}, ${state.trim()}` : city.trim(),
      postal_code: postalCode.trim(),
      total_amount: grandTotal,
      discount_amount: totalDiscount,
      promo_code: appliedPromo || undefined,
      promo_discount: promoDiscount || undefined,
      payment_method: paymentMethod === "prepaid" ? "Prepaid (Razorpay)" : "Cash on Delivery",
      user_id: user?.id,
      items: cart.map((c) => ({
        product_id: c.id,
        name: c.name,
        price: (c.bundle_tier && c.bundle_tier > 1 && c.bundle_total)
          ? Math.round(c.bundle_total / c.quantity)
          : c.price,
        unit_price: (c.bundle_tier && c.bundle_tier > 1 && c.bundle_total)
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
    };

    const completeCheckoutOrder = (
      createdId: string,
      paidMethod: "prepaid" | "cod",
      paymentRef: string
    ) => {
      syncAddressAfterOrder();
      setConfirmedTotal(grandTotal);
      setConfirmedOrderId(createdId);
      setConfirmedPaymentMethod(paidMethod);
      setConfirmedPaymentId(paymentRef);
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

      if (isBuyNowMode) {
        try {
          sessionStorage.removeItem("vittal_buy_now_item");
        } catch {}
      } else {
        clearCart();
      }
      if (paidMethod === "cod") {
        try {
          localStorage.setItem("zupe_last_cod_order_id", createdId);
          localStorage.setItem("zupe_last_cod_phone", phone.trim());
        } catch {}
      }
    };

    // Prepaid Online Payment via Razorpay
    if (paymentMethod === "prepaid") {
      try {
        const scriptLoaded = await loadRazorpayScript();
        if (!scriptLoaded || typeof (window as any).Razorpay !== "function") {
          setErrorMessage("Could not load Razorpay checkout. Please disable ad blockers or try Cash on Delivery.");
          setLoading(false);
          return;
        }

        const createRes = await fetch("/api/razorpay/create-order", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            amount: grandTotal,
            receipt: `rcpt_${Date.now()}`,
            items: orderPayload.items,
            promo_code: appliedPromo || undefined,
            payment_method: paymentMethod,
            customer_phone: orderPayload.customer_phone,
            customer_email: orderPayload.customer_email,
            order_payload: orderPayload,
            notes: {
              customer_name: orderPayload.customer_name,
              customer_phone: orderPayload.customer_phone,
              promo_code: appliedPromo || "",
            },
          }),
        });

        const createData = await createRes.json();
        if (!createRes.ok || !createData.success || !createData.orderId) {
          setErrorMessage(createData.error || "Failed to initialize Razorpay payment. Please try again.");
          setLoading(false);
          return;
        }

        const clean10Phone = phone.replace(/\D/g, "").slice(-10);
        const rzp = new (window as any).Razorpay({
          key: createData.keyId || RAZORPAY_KEY_ID,
          amount: createData.amount,
          currency: createData.currency || "INR",
          name: siteConfig.name,
          description: `Order Payment (${cart.reduce((sum, it) => sum + it.quantity, 0)} items)`,
          order_id: createData.orderId,
          prefill: {
            name: name.trim(),
            email: email.trim() || undefined,
            contact: clean10Phone ? `+91${clean10Phone}` : orderPayload.customer_phone,
          },
          theme: {
            color: "#061B2B",
          },
          modal: {
            ondismiss: () => {
              setLoading(false);
            },
          },
          handler: async (response: {
            razorpay_order_id: string;
            razorpay_payment_id: string;
            razorpay_signature: string;
          }) => {
            try {
              const verifyRes = await fetch("/api/razorpay/verify-payment", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  ...response,
                  order_payload: orderPayload,
                }),
              });
              const verifyData = await verifyRes.json();
              if (verifyRes.ok && verifyData.success && verifyData.order?.id) {
                completeCheckoutOrder(
                  verifyData.order.id,
                  "prepaid",
                  verifyData.paymentId || response.razorpay_payment_id
                );
              } else {
                setErrorMessage(verifyData.error || "Payment verification failed. Please contact support if amount was debited.");
              }
            } catch (verifyErr) {
              console.error("Razorpay verification error:", verifyErr);
              setErrorMessage("Network error while verifying payment. Please contact support with your payment ID.");
            } finally {
              setLoading(false);
            }
          },
        });

        rzp.on("payment.failed", (failResp: any) => {
          setErrorMessage(failResp?.error?.description || "Payment was declined or failed. Please try again or use Cash on Delivery.");
          setLoading(false);
        });

        rzp.open();
      } catch (err) {
        console.error("Razorpay checkout error:", err);
        setErrorMessage("Network error while opening Razorpay checkout. Please try again.");
        setLoading(false);
      }
      return;
    }

    // Direct Cash on Delivery Order Creation
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(orderPayload),
      });

      const orderData = await res.json();
      if (orderData.success && (orderData.order || orderData.order_id || orderData.id)) {
        const createdId = orderData.order?.id || orderData.order_id || orderData.id;
        completeCheckoutOrder(createdId, "cod", "Cash on Delivery");
      } else {
        setErrorMessage(orderData.error || "Failed to submit Cash on Delivery order. Please try again.");
      }
    } catch (err: any) {
      console.error("Order submission error:", err);
      setErrorMessage("Network error while submitting order. Please check your connection and retry.");
    } finally {
      setLoading(false);
    }
  };

  // ========================================================
  // COD TO PREPAID SWITCH VIEW (TRIGGERED FROM WHATSAPP / TRACKING)
  // ========================================================
  if (isCodSwitchMode) {
    if (switchSuccess) {
      return (
        <div className="min-h-screen bg-[#F8F9FA] flex flex-col justify-between">
          <header className="py-4 border-b border-gray-100 bg-white">
            <div className="max-w-4xl mx-auto px-4 flex items-center justify-center">
              <Link href="/" className="inline-block">
                <Image
                  src="/vittal-digital-logo.png"
                  alt="Vittal Digital"
                  width={140}
                  height={45}
                  className="h-10 w-auto object-contain"
                  priority
                />
              </Link>
            </div>
          </header>

          <main className="max-w-lg mx-auto py-12 px-4 text-center">
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", damping: 15 }}
              className="w-20 h-20 mx-auto mb-6 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-600 shadow-lg shadow-emerald-500/15"
            >
              <CheckCircle2 className="w-10 h-10" />
            </motion.div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 mb-2 border border-emerald-200">
              ✓ Switched to Prepaid &amp; Saved ₹49
            </span>
            <h1 className="text-3xl font-sans font-bold text-slate-900 mb-2">
              Payment Successful!
            </h1>
            <p className="text-sm text-gray-500 mb-6 leading-relaxed">
              Your order is now <strong>Prepaid &amp; Confirmed</strong>. You saved ₹49 and your package has been moved to <strong>Priority Express Dispatch</strong>.
            </p>

            <div className="p-6 rounded-2xl bg-white border border-gray-200 shadow-xs mb-8 text-left space-y-3 text-xs text-gray-600">
              <div className="flex justify-between items-center py-1.5 border-b border-gray-100">
                <span className="text-gray-500">Order ID:</span>
                <span className="font-mono font-semibold text-gray-900 text-sm">{switchSuccessOrderId}</span>
              </div>
              <div className="flex justify-between items-center py-1.5 border-b border-gray-100">
                <span className="text-gray-500">Payment Mode:</span>
                <span className="font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                  Prepaid (Paid Online)
                </span>
              </div>
              <div className="flex justify-between items-center py-1.5 border-b border-gray-100">
                <span className="text-gray-500">Prepaid Discount:</span>
                <span className="font-semibold text-emerald-600">-₹49 Applied</span>
              </div>
              <div className="flex justify-between items-center py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Shipping:</span>
                <span className="font-semibold text-emerald-600">FREE (Saved ₹49)</span>
              </div>
              <div className="flex justify-between items-center pt-2 text-sm">
                <span className="font-semibold text-slate-900">Total Paid:</span>
                <span className="font-semibold text-[#061B2B] text-lg">₹{switchSuccessAmount.toLocaleString()}</span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <Link
                href={`/order-tracking?query=${encodeURIComponent(switchSuccessOrderId)}`}
                className="flex-1 py-3.5 px-6 rounded-xl bg-[#27AAE1] hover:bg-[#1D96CA] text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2 shadow-xs"
              >
                <Truck className="w-4 h-4" />
                <span>Track Order</span>
              </Link>
              <Link
                href="/orders"
                className="flex-1 py-3.5 px-6 rounded-xl bg-slate-100 text-slate-800 font-semibold text-sm hover:bg-slate-200 transition-colors flex items-center justify-center"
              >
                View My Orders
              </Link>
            </div>
          </main>

          <footer className="py-6 text-center text-xs text-slate-400 border-t border-slate-100 bg-white">
            © 2026 Vittal Digital
          </footer>
        </div>
      );
    }

    return (
      <div className="min-h-screen bg-[#F8F9FA] flex flex-col justify-between">
        <header className="py-4 border-b border-gray-100 bg-white">
          <div className="max-w-4xl mx-auto px-4 flex items-center justify-between">
            <Link href="/" className="inline-block">
              <Image
                src="/vittal-digital-logo.png"
                alt="Vittal Digital"
                width={140}
                height={45}
                className="h-10 w-auto object-contain"
                priority
              />
            </Link>
            <div className="flex items-center gap-1.5 text-xs text-emerald-700 font-semibold bg-emerald-50 px-3 py-1.5 rounded-full border border-emerald-200">
              <ShieldCheck className="w-4 h-4" />
              <span>100% Secure Checkout</span>
            </div>
          </div>
        </header>

        <main className="max-w-xl mx-auto py-8 px-4 w-full">
          {/* Header Banner */}
          <div className="bg-gradient-to-r from-[#061B2B] via-[#0B2942] to-[#171C24] rounded-3xl p-6 text-white text-center shadow-lg shadow-[#061B2B]/20 mb-6 relative overflow-hidden">
            <div className="absolute top-0 right-0 translate-x-4 -translate-y-4 w-28 h-28 bg-white/10 rounded-full blur-xl pointer-events-none" />
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#27AAE1] text-white uppercase tracking-wide mb-3 shadow-xs">
              ⚡ Instant ₹49 Discount Offer
            </span>
            <h1 className="text-2xl sm:text-3xl font-sans font-bold tracking-tight">
              Switch to Prepaid &amp; Save ₹49!
            </h1>
            <p className="text-xs sm:text-sm text-blue-100 mt-2 max-w-md mx-auto leading-relaxed">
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
            <div className="bg-white rounded-3xl p-8 border border-slate-100 shadow-sm text-center">
              <Loader2 className="w-8 h-8 text-[#061B2B] animate-spin mx-auto mb-3" />
              <p className="text-sm font-semibold text-slate-700">Looking up your order details...</p>
            </div>
          )}

          {!switchLoading && switchOrder ? (
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-sm space-y-6">
              {/* Order Info */}
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <div>
                  <span className="text-[10px] uppercase font-semibold text-slate-400 block tracking-wider">Order Reference</span>
                  <span className="font-mono font-semibold text-base text-slate-900">
                    {switchOrder.display_id || switchOrder.id}
                  </span>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                  Current: Cash on Delivery
                </span>
              </div>

              {/* Customer summary */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 text-xs text-slate-600 space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-400">Customer:</span>
                  <span className="font-semibold text-slate-900">{switchOrder.customer_name}</span>
                </div>
                {switchOrder.customer_phone && (
                  <div className="flex justify-between">
                    <span className="text-slate-400">Phone:</span>
                    <span className="font-mono text-slate-900">{switchOrder.customer_phone}</span>
                  </div>
                )}
                {switchOrder.shipping_address && (
                  <div className="flex justify-between items-start pt-1">
                    <span className="text-slate-400">Delivery To:</span>
                    <span className="text-right max-w-[240px] text-slate-800">{switchOrder.shipping_address}</span>
                  </div>
                )}
              </div>

              {/* Price Breakdown with Rs 49 discount */}
              {(() => {
                const codTotal = Number(switchOrder.total_amount) || 0;
                const advancePaid = Number((switchOrder as any).advance_paid) || 10;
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
                      <div className="flex justify-between text-emerald-600 font-medium">
                        <span>Advance Paid Online:</span>
                        <span className="font-semibold">₹{advancePaid} (Paid)</span>
                      </div>
                      <div className="flex justify-between text-gray-600">
                        <span>Doorstep Balance Due (COD):</span>
                        <span className="line-through text-gray-400 font-semibold">₹{doorstepDue.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between text-emerald-600 font-semibold">
                        <span className="flex items-center gap-1.5">
                          <Sparkles className="w-4 h-4" />
                          <span>Prepaid Switch Discount (Free Shipping):</span>
                        </span>
                        <span>-₹49</span>
                      </div>
                      <div className="pt-3 border-t border-slate-200 flex justify-between items-center text-base sm:text-lg">
                        <span className="font-semibold text-slate-900">Final Amount to Pay Online:</span>
                        <div className="text-right">
                          <span className="font-semibold text-[#061B2B] text-xl">
                            ₹{finalPayable.toLocaleString()}
                          </span>
                          <span className="block text-[10px] text-emerald-600 font-semibold">You Save ₹49 • ₹0 at Delivery</span>
                        </div>
                      </div>
                    </div>

                    {/* Pay Now Button */}
                    <button
                      type="button"
                      onClick={handlePayForCodOrder}
                      disabled={switchPaying}
                      className="w-full py-4 px-6 rounded-2xl bg-[#27AAE1] hover:bg-[#1D96CA] text-white font-semibold text-base shadow-lg shadow-[#27AAE1]/25 transition-all active:scale-[0.99] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-75 mt-4"
                    >
                      {switchPaying ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin" />
                          <span>Launching Secure Payment...</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-5 h-5 text-slate-950" />
                          <span>Pay ₹{finalPayable.toLocaleString()} Online Now →</span>
                        </>
                      )}
                    </button>
                  </>
                );
              })()}

              {/* Security info */}
              <div className="pt-2 text-center text-[11px] text-slate-400 space-y-1">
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
                  className="text-xs text-slate-500 hover:text-slate-800 underline"
                >
                  Switch a different order
                </button>
              </div>
            </div>
          ) : !switchLoading ? (
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-sm space-y-5">
              <div className="text-center">
                <ShoppingBag className="w-10 h-10 text-[#061B2B] mx-auto mb-2" />
                <h3 className="font-semibold text-slate-900 text-base">Find Your Cash on Delivery Order</h3>
                <p className="text-xs text-slate-500 mt-1">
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
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Order ID or Mobile Number
                  </label>
                  <input
                    type="text"
                    value={switchQuery}
                    onChange={(e) => setSwitchQuery(e.target.value)}
                    placeholder="e.g. ord_177374... or 9876543210"
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#061B2B]/10 focus:border-[#061B2B]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={switchLoading || !switchQuery.trim()}
                  className="w-full py-3.5 px-6 rounded-xl bg-[#061B2B] hover:bg-[#171C24] text-white font-semibold text-sm transition-all shadow-md shadow-[#061B2B]/20 disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
                >
                  <Search className="w-4 h-4" />
                  <span>Find Order &amp; Claim ₹49 Discount</span>
                </button>
              </form>

              <div className="text-center pt-2">
                <Link href="/" className="text-xs text-gray-500 hover:text-gray-800">
                  ← Back to Store
                </Link>
              </div>
            </div>
          ) : null}
        </main>

        <footer className="py-6 text-center text-xs text-gray-400 border-t border-gray-100 bg-white">
          © 2026 Vittal Digital
        </footer>
      </div>
    );
  }

  // Order Confirmed View
  if (orderComplete) {
    const finalConfirmedTotal = confirmedTotal || grandTotal;
    const isConfirmedShippingFree =
      confirmedPaymentMethod === "prepaid" || finalConfirmedTotal >= 2999;
    const cleanAddrDisplay = address.includes(postalCode)
      ? address
      : `${address}, ${city} - ${postalCode}`;

    return (
      <div className="min-h-screen bg-[#F4F7FA] flex flex-col justify-between">
        {/* Compact Brand Header */}
        <header className="py-2.5 border-b border-slate-200/80 bg-white">
          <div className="max-w-4xl mx-auto px-4 flex items-center justify-center">
            <Link href="/" className="inline-block">
              <Image
                src="/vittal-digital-logo.png"
                alt="Vittal Digital"
                width={130}
                height={40}
                className="h-8 w-auto object-contain"
                priority
              />
            </Link>
          </div>
        </header>

        <main className="w-full max-w-md mx-auto py-6 sm:py-8 px-4 text-center">
          {/* Compact Visual Status Icon (3D Twist) */}
          <motion.div
            initial={{ scale: 0, rotateY: -180 }}
            animate={{ scale: 1, rotateY: 0 }}
            transition={{ type: "spring", damping: 14, stiffness: 180 }}
            className="w-14 h-14 mx-auto mb-3.5 rounded-full flex items-center justify-center shadow-md bg-emerald-50 text-emerald-600 shadow-emerald-500/15 border border-emerald-100 animate-tick-3d-twist"
          >
            <CheckCircle2 className="w-7 h-7" />
          </motion.div>

          {/* Status Badge */}
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[11px] font-semibold mb-2 border ${
              confirmedPaymentMethod === "prepaid"
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-blue-50 text-[#061B2B] border-blue-200"
            }`}
          >
            {confirmedPaymentMethod === "prepaid"
              ? "Prepaid Payment Successful"
              : "Cash on Delivery Confirmed"}
          </span>

          <h1 className="text-xl sm:text-2xl font-sans font-bold text-slate-900 mb-1.5 tracking-tight">
            Order Confirmed, {name || "Shopper"}!
          </h1>

          <p className="text-xs sm:text-[13px] text-slate-500 mb-4 leading-relaxed max-w-sm mx-auto">
            {confirmedPaymentMethod === "prepaid"
              ? `Payment of ₹${finalConfirmedTotal.toLocaleString()} confirmed! Your order is prioritized for express dispatch with official brand warranty seals.`
              : `Your COD order is placed with official brand warranty seals. Keep ₹${finalConfirmedTotal.toLocaleString()} in cash or UPI ready at delivery.`}
          </p>

          {email.trim() && (
            <div className="mb-4 inline-flex items-center justify-center gap-1.5 font-medium text-emerald-800 bg-emerald-50 py-1.5 px-3 rounded-xl border border-emerald-200/80 text-[11px]">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>
                Receipt &amp; tracking sent to <strong>{email.trim()}</strong>
              </span>
            </div>
          )}

          {/* Compact Order Summary Details Card */}
          <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/90 shadow-sm mb-5 text-left space-y-2 text-xs text-slate-600">
            <div className="flex justify-between items-center gap-3 py-1.5 border-b border-slate-100">
              <span className="text-slate-500 shrink-0">Order ID</span>
              <span className="font-mono font-semibold text-slate-900 text-xs sm:text-[13px] truncate">
                {confirmedOrderId}
              </span>
            </div>
            {confirmedPaymentMethod === "prepaid" && confirmedPaymentId && (
              <div className="flex justify-between items-center gap-3 py-1.5 border-b border-slate-100">
                <span className="text-slate-500 shrink-0">Transaction ID</span>
                <span className="font-mono font-semibold text-emerald-700 truncate">
                  {confirmedPaymentId}
                </span>
              </div>
            )}
            {email.trim() && (
              <div className="flex justify-between items-center gap-3 py-1.5 border-b border-slate-100">
                <span className="text-slate-500 shrink-0">Updates Email</span>
                <span className="font-semibold text-emerald-700 truncate">{email.trim()}</span>
              </div>
            )}
            <div className="flex justify-between items-center gap-3 py-1.5 border-b border-slate-100">
              <span className="text-slate-500 shrink-0">Payment Mode</span>
              <span className="font-semibold text-slate-900 text-right">
                {confirmedPaymentMethod === "prepaid"
                  ? "Prepaid Online (Razorpay)"
                  : "Cash on Delivery"}
              </span>
            </div>
            <div className="flex justify-between items-center gap-3 py-1.5 border-b border-slate-100">
              <span className="text-slate-500 shrink-0">Est. Delivery</span>
              <span className="font-semibold text-slate-900 text-right">2 – 4 Business Days</span>
            </div>
            <div className="flex justify-between items-start gap-4 py-1.5 border-b border-slate-100">
              <span className="text-slate-500 shrink-0">Delivery Address</span>
              <span className="font-semibold text-slate-900 text-right leading-snug break-words">
                {cleanAddrDisplay}
              </span>
            </div>
            <div className="flex justify-between items-center gap-3 py-1.5 border-b border-slate-100">
              <span className="text-slate-500 shrink-0">Delivery Charge</span>
              <span
                className={`font-semibold ${
                  isConfirmedShippingFree ? "text-emerald-600" : "text-slate-900"
                }`}
              >
                {isConfirmedShippingFree ? "FREE" : "₹49"}
              </span>
            </div>
            <div className="flex justify-between items-center bg-slate-50/90 rounded-xl p-3 mt-1 border border-slate-200/70">
              <div>
                <span className="font-semibold text-slate-900 text-xs sm:text-sm block">
                  {confirmedPaymentMethod === "prepaid" ? "Total Paid" : "Payable on Delivery"}
                </span>
                <span className="text-[10px] font-medium text-slate-500">
                  {confirmedPaymentMethod === "prepaid"
                    ? "Paid securely via Razorpay"
                    : "Pay cash or UPI to courier"}
                </span>
              </div>
              <span className="font-semibold text-[#061B2B] text-base sm:text-lg">
                ₹{finalConfirmedTotal.toLocaleString()}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Link
              href={`/order-tracking?query=${encodeURIComponent(confirmedOrderId)}`}
              className="py-2.5 px-4 rounded-xl bg-[#27AAE1] hover:bg-[#1D96CA] text-white font-semibold text-xs sm:text-sm transition-colors flex items-center justify-center gap-1.5 shadow-sm"
            >
              <Truck className="w-4 h-4" />
              <span>Track Order</span>
            </Link>
            <Link
              href="/orders"
              className="py-2.5 px-4 rounded-xl bg-[#061B2B] hover:bg-slate-800 text-white font-semibold text-xs sm:text-sm transition-colors flex items-center justify-center gap-1.5 shadow-sm"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>My Orders</span>
            </Link>
          </div>
          <div className="mt-2.5">
            <Link
              href="/"
              className="w-full py-2.5 px-4 rounded-xl bg-white border border-slate-200 text-slate-700 font-semibold text-xs sm:text-sm hover:bg-slate-50 transition-colors flex items-center justify-center"
            >
              Continue Shopping
            </Link>
          </div>
        </main>

        <footer className="py-3.5 text-center text-[11px] text-slate-400 border-t border-slate-200/70 bg-white">
          © 2026 Vittal Digital • All Rights Reserved
        </footer>
      </div>
    );
  }

  // Cart Empty State
  if (cart.length === 0) {
    return (
      <div className="min-h-screen bg-[#F4F7FA] flex flex-col justify-between font-sans">
        <header className="py-4 border-b border-slate-200 bg-white">
          <div className="max-w-5xl mx-auto px-4 flex items-center justify-center">
            <Link href="/" className="inline-block">
              <Image
                src="/vittal-digital-logo.png"
                alt="Vittal Digital"
                width={150}
                height={45}
                className="h-9 w-auto object-contain"
                priority
              />
            </Link>
          </div>
        </header>

        <main className="max-w-md mx-auto py-24 px-4 text-center">
          <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-blue-50 flex items-center justify-center text-[#061B2B]">
            <ShoppingBag className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-bold font-sans text-slate-900 mb-2">Your Bag is Empty</h2>
          <p className="text-sm text-slate-500 mb-6">You don&apos;t have any electronics items ready for checkout yet.</p>
          <Link
            href="/products"
            className="inline-flex items-center justify-center px-6 py-3 rounded-xl bg-[#061B2B] hover:bg-[#171C24] text-white font-semibold text-sm shadow-xs transition-colors"
          >
            Explore Electronics &amp; Gadgets
          </Link>
        </main>

        <footer className="py-6 text-center text-xs text-gray-400 border-t border-gray-100 bg-white">
          © 2026 Vittal Digital
        </footer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F7FA] text-slate-900 font-sans antialiased selection:bg-[#061B2B] selection:text-white">
      {/* 1. TOP TRUST HEADER */}
      <header className="border-b border-slate-200 bg-white sticky top-0 z-30 shadow-2xs">
        <div className="max-w-5xl mx-auto px-4 py-3 sm:py-3.5 flex items-center justify-between gap-4">
          {/* Brand Logo */}
          <Link href="/" className="inline-block transition-transform active:scale-95">
            <Image
              src="/vittal-digital-logo.png"
              alt="Vittal Digital"
              width={160}
              height={45}
              className="h-8 sm:h-9 w-auto object-contain"
              priority
            />
          </Link>

          {/* Secure Checkout Trust Info */}
          <div className="flex items-center gap-2 sm:gap-4">
            <div className="hidden sm:flex flex-col items-end text-right">
              <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#061B2B]" />
                100% Secure Checkout
              </span>
              <span className="text-[10px] text-slate-500 font-medium">
                Official Brand Warranty • Pan-India Delivery
              </span>
            </div>
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-blue-50 border border-blue-200 text-[#061B2B] text-xs font-semibold">
              <Lock className="w-3.5 h-3.5" />
              <span>256-Bit SSL</span>
            </div>
          </div>
        </div>

        {/* Navy Trust Highlights Bar */}
        <div className="bg-[#061B2B] text-white py-1.5 px-4 overflow-x-auto scrollbar-none">
          <div className="max-w-5xl mx-auto flex items-center justify-center sm:justify-between gap-4 sm:gap-6 text-[10px] sm:text-[11px] font-semibold whitespace-nowrap">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#5CC9FF]" />
              <span>100% Genuine Sealed Electronics</span>
            </div>
            <div className="hidden sm:flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5 text-[#5CC9FF]" />
              <span>Express 2–4 Day Dispatch with Live Tracking</span>
            </div>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#5CC9FF]" />
              <span>Cash on Delivery &amp; UPI Available</span>
            </div>
          </div>
        </div>
      </header>

      {/* 3. MAIN CHECKOUT GRID */}
      <main className="max-w-5xl mx-auto px-4 py-6 sm:py-8">
        {recoveredBanner && (
          <div className="mb-6 p-4 rounded-2xl bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm flex items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <div>
                <p className="font-semibold text-emerald-950">{recoveredBanner}</p>
                <p className="text-[11px] text-emerald-700 mt-0.5">
                  Your cart items and saved delivery information are ready. Complete your order below.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setRecoveredBanner(null)}
              className="text-emerald-700 hover:text-emerald-900 font-semibold text-xs p-1"
            >
              ✕
            </button>
          </div>
        )}

        {errorMessage && (
          <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-500" />
            <p className="font-medium">{errorMessage}</p>
          </div>
        )}

        <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
          {/* LEFT COLUMN: URGENCY BANNER + STEP 1 + STEP 2 */}
          <div className="lg:col-span-7 space-y-6 sm:space-y-7">
            {/* Urgency Countdown Banner */}
            <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-slate-200 flex items-center justify-between gap-2 sm:gap-3 shadow-xs">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-amber-50 text-[#061B2B] border border-amber-200/80 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4 text-[#D97706]" />
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-xs sm:text-sm text-slate-900 leading-tight truncate">
                    Limited-Time Special Offer
                  </p>
                  <p className="text-[10px] sm:text-xs text-slate-500 truncate mt-0.5">
                    Your reserved electronics items &amp; deals expire in
                  </p>
                </div>
              </div>

              {/* Digital Countdown Blocks matching Home Page Deal Timer */}
              <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                <div className="flex flex-col items-center">
                  <div className="bg-[#061B2B] text-white font-mono font-semibold text-xs sm:text-sm px-2 py-1 rounded-lg min-w-[28px] sm:min-w-[34px] text-center shadow-xs">
                    {Math.floor(timeLeft / 3600).toString().padStart(2, "0")}
                  </div>
                  <span className="text-[8.5px] sm:text-[9px] text-slate-500 font-semibold mt-0.5">Hours</span>
                </div>
                <span className="font-semibold text-slate-400 pb-2.5 text-xs sm:text-sm">:</span>
                <div className="flex flex-col items-center">
                  <div className="bg-[#061B2B] text-white font-mono font-semibold text-xs sm:text-sm px-2 py-1 rounded-lg min-w-[28px] sm:min-w-[34px] text-center shadow-xs">
                    {Math.floor((timeLeft % 3600) / 60).toString().padStart(2, "0")}
                  </div>
                  <span className="text-[8.5px] sm:text-[9px] text-slate-500 font-semibold mt-0.5">Mins</span>
                </div>
                <span className="font-semibold text-slate-400 pb-2.5 text-xs sm:text-sm">:</span>
                <div className="flex flex-col items-center">
                  <div className="bg-[#27AAE1] text-white font-mono font-semibold text-xs sm:text-sm px-2 py-1 rounded-lg min-w-[28px] sm:min-w-[34px] text-center shadow-xs">
                    {(timeLeft % 60).toString().padStart(2, "0")}
                  </div>
                  <span className="text-[8.5px] sm:text-[9px] text-slate-500 font-semibold mt-0.5">Secs</span>
                </div>
              </div>
            </div>

            {/* Collapsible Mobile Order Summary Bar */}
            <div className="block lg:hidden rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
              <button
                type="button"
                onClick={() => setIsMobileSummaryOpen(!isMobileSummaryOpen)}
                className="w-full p-3.5 flex items-center justify-between gap-3 text-left bg-slate-50/70 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-200/60 flex items-center justify-center text-[#061B2B] shrink-0">
                    <ShoppingBag className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 font-semibold text-xs sm:text-sm text-slate-900">
                      <span>Order summary</span>
                      {isMobileSummaryOpen ? (
                        <ChevronUp className="w-3.5 h-3.5 text-slate-500" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {totalItemCount} {totalItemCount === 1 ? "item" : "items"} in your order
                    </p>
                  </div>
                </div>

                <div className="text-right">
                  {totalMrp > grandTotal && (
                    <span className="line-through text-xs text-slate-400 block">
                      ₹{totalMrp.toLocaleString()}
                    </span>
                  )}
                  <span className="text-sm font-semibold text-slate-950">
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
                            <div className="absolute top-0 right-0 w-4 h-4 rounded-bl-lg bg-gray-900 text-white text-[9px] font-semibold flex items-center justify-center">
                              {item.quantity}
                            </div>
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-semibold text-gray-900 truncate">{item.name}</p>
                            <div className="flex items-center gap-2 mt-1 flex-wrap">
                              <span className="text-[11px] text-slate-500">Qty: {item.quantity} × ₹{item.price.toLocaleString()}</span>
                              {isBundle ? (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-[#061B2B] text-[10px] font-semibold">
                                  <span>✨</span>
                                  <span>{item.offer_label || `Saved ₹${itemSaving.toLocaleString()}`}</span>
                                </span>
                              ) : itemSaving > 0 ? (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-semibold">
                                  <Tag className="w-2.5 h-2.5" />
                                  <span>You&apos;re saving ₹{itemSaving.toLocaleString()}</span>
                                </span>
                              ) : null}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            {isBundle && itemRegularTotal > itemTotal && (
                              <span className="text-[10px] text-slate-400 line-through block">
                                ₹{itemRegularTotal.toLocaleString()}
                              </span>
                            )}
                            <span className="text-xs font-semibold text-slate-900 block">
                              ₹{itemTotal.toLocaleString()}
                            </span>
                          </div>
                        </div>
                      );
                    })}

                    {/* Promo Code Input Row */}
                    <div className="pt-2 border-t border-slate-100 space-y-2">
                      <div className="flex items-center gap-2">
                        <div className="relative flex-1">
                          <Tag className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={promoCode}
                            onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                            placeholder="Promo code"
                            className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-900 placeholder:normal-case placeholder:font-normal placeholder:tracking-normal focus:outline-none focus:border-[#061B2B] focus:ring-1 focus:ring-[#061B2B]/10 bg-white"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleApplyPromo}
                          disabled={promoLoading}
                          className="px-4 py-2.5 rounded-xl bg-[#061B2B] hover:bg-[#171C24] text-white font-semibold text-xs shadow-2xs transition-colors flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-60"
                        >
                          {promoLoading ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <>
                              <span>Apply</span>
                              <ArrowRight className="w-3.5 h-3.5" />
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
                            className="text-emerald-700 hover:text-emerald-900 font-semibold ml-2 cursor-pointer"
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
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* STEP 1: CONTACT DETAILS */}
            <div className="space-y-3.5">
              <div className="flex items-center gap-2.5">
                <span className="w-6 h-6 rounded-full bg-[#061B2B] text-white text-xs font-semibold flex items-center justify-center shrink-0 shadow-xs">
                  1
                </span>
                <h2 className="text-lg sm:text-xl font-semibold font-sans text-slate-900">
                  Contact details
                </h2>
              </div>

              <p className="text-xs text-slate-500 flex items-center gap-1.5 pl-8.5 -mt-1.5 font-medium">
                <Lock className="w-3 h-3 text-slate-400" />
                <span>Secure checkout · Track your order anytime</span>
              </p>

              <div className="space-y-2.5 pt-1">
                <label className="block text-[11px] font-semibold text-slate-700 tracking-wider uppercase">
                  MOBILE NUMBER *
                </label>
                <div className="flex rounded-xl border border-slate-200 overflow-hidden focus-within:border-[#061B2B] focus-within:ring-2 focus-within:ring-[#061B2B]/10 transition-all bg-white shadow-2xs">
                  {/* Flag & Country Code Selector Pill */}
                  <div className="px-3 bg-slate-50 border-r border-slate-200 text-slate-800 font-semibold text-xs flex items-center gap-1.5 select-none shrink-0">
                    <svg className="w-4 h-3 rounded-xs shrink-0 shadow-2xs border border-slate-200/50" viewBox="0 0 640 480">
                      <path fill="#FF9933" d="M0 0h640v160H0z"/>
                      <path fill="#FFFFFF" d="M0 160h640v160H0z"/>
                      <path fill="#128807" d="M0 320h640v160H0z"/>
                      <circle cx="320" cy="240" r="38" fill="none" stroke="#000088" strokeWidth="6"/>
                      <circle cx="320" cy="240" r="8" fill="#000088"/>
                    </svg>
                    <span>+91</span>
                    <ChevronDown className="w-3 h-3 text-slate-400" />
                  </div>
                  <input
                    id="phone-input"
                    type="tel"
                    required
                    maxLength={10}
                    value={phone}
                    onChange={(e) => setPhone(cleanPhoneDigits(e.target.value))}
                    placeholder="97412 28540"
                    className="w-full px-4 py-3 text-sm font-semibold text-slate-900 placeholder:text-slate-400 placeholder:font-normal focus:outline-none tracking-wide"
                  />
                </div>

                {/* WhatsApp Notification Card */}
                <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/80 flex items-start gap-2.5 shadow-2xs">
                  <div className="w-5 h-5 rounded-full bg-[#25D366]/20 text-[#25D366] flex items-center justify-center shrink-0 mt-0.5">
                    <svg className="w-3.5 h-3.5 fill-[#25D366]" viewBox="0 0 24 24">
                      <path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.582 2.128 2.182-.573c.978.58 1.911.928 3.145.929 3.178 0 5.767-2.587 5.768-5.766.001-3.187-2.575-5.77-5.764-5.771zm3.392 8.244c-.144.405-.837.774-1.17.824-.299.045-.677.063-1.092-.069-.252-.08-.575-.187-.988-.365-1.739-.751-2.874-2.502-2.961-2.617-.087-.116-.708-.94-.708-1.793s.448-1.273.607-1.446c.159-.173.346-.217.462-.217l.332.007c.106.005.249-.04.39.299.144.347.491 1.2.534 1.287.043.087.072.188.014.303-.058.116-.087.188-.173.289l-.26.302c-.087.087-.179.18-.077.355.101.174.449.741.964 1.201.662.591 1.221.774 1.394.861.174.086.275.072.376-.044.101-.116.433-.506.549-.68.116-.173.231-.144.39-.086s1.011.477 1.184.564.289.13.332.202c.044.073.044.419-.1.824z" />
                    </svg>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    We&apos;ll send your <span className="font-semibold text-[#061B2B]">order confirmation</span> and <span className="font-semibold text-[#061B2B]">delivery updates</span> to this number.
                  </p>
                </div>

                <p className="text-[11px] text-gray-400 flex items-center gap-1.5 pl-1">
                  <Lock className="w-3 h-3 text-gray-400 shrink-0" />
                  <span>Your number is used only for your order updates.</span>
                </p>
              </div>
            </div>

            <hr className="border-gray-100" />

            {/* STEP 2: DELIVERY DETAILS (Matches Reference Photo 3) */}
            <div className="space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2.5">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-[#061B2B] text-white text-xs font-semibold flex items-center justify-center shrink-0 shadow-xs">
                    2
                  </span>
                  <div>
                    <h2 className="text-lg sm:text-xl font-semibold font-sans text-slate-900 leading-tight">
                      Delivery details
                    </h2>
                    <p className="text-[11px] text-slate-500 font-medium">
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
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold text-[#061B2B] bg-blue-50/90 hover:bg-blue-100 border border-[#061B2B]/30 transition-all cursor-pointer shadow-2xs disabled:opacity-50"
                    title="Auto-fetch address using GPS current location"
                  >
                    {locationLoading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#061B2B]" />
                        <span>Detecting Location...</span>
                      </>
                    ) : (
                      <>
                        <LocateFixed className="w-3.5 h-3.5 text-[#061B2B]" />
                        <span>Use current location</span>
                      </>
                    )}
                  </button>

                  {savedAddresses.length > 0 && (
                    <button
                      type="button"
                      onClick={handleUseNewAddress}
                      className="text-xs font-semibold text-[#061B2B] hover:underline flex items-center gap-1 cursor-pointer"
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
                    className="text-xs text-emerald-700 hover:text-emerald-900 font-semibold p-0.5 cursor-pointer"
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
                      <p className="font-semibold text-amber-900">Approximate Network Location</p>
                      <p className="text-amber-800 text-[11px] mt-0.5">{locationAccuracyNotice}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLocationAccuracyNotice(null)}
                    className="text-amber-700 hover:text-amber-900 text-xs font-semibold p-0.5 cursor-pointer"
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
                    className="text-xs text-rose-700 hover:text-rose-900 font-semibold p-0.5 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              )}

              {detectedPostOffices.length > 0 && (
                <div className="p-3 bg-blue-50/50 border border-blue-200/80 rounded-xl space-y-1.5 animate-in fade-in duration-200">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-800 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#061B2B]" />
                      Select your locality / post office in {postalCode || city}:
                    </span>
                    <button
                      type="button"
                      onClick={() => setDetectedPostOffices([])}
                      className="text-[10px] text-slate-400 hover:text-slate-600 font-semibold cursor-pointer"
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
                        className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-white border border-blue-200 text-slate-800 hover:border-[#061B2B] hover:text-[#061B2B] transition-colors shadow-2xs cursor-pointer flex items-center gap-1"
                      >
                        <span>+ {poName}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Saved Delivery Addresses Selection Cards */}
              {savedAddresses.length > 0 && !isUsingNewAddress && (
                <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 space-y-2.5">
                  <p className="text-[11px] font-semibold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#061B2B]" />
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
                              ? "border-[#061B2B] bg-blue-50/40 ring-1 ring-[#061B2B]"
                              : "border-slate-200 bg-white hover:border-slate-300"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-1 mb-1">
                            <span className="font-semibold text-xs text-slate-900">{addr.recipient_name}</span>
                            <button
                              type="button"
                              onClick={(e) => handleDeleteSavedAddress(e, addr.id)}
                              className="text-slate-400 hover:text-red-500 p-0.5 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                          <p className="text-[11px] text-slate-600 line-clamp-2">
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
                <label className="block text-[11px] font-semibold text-slate-700 tracking-wider uppercase">
                  Full name *
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="name-input"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Rahul Sharma"
                    className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 text-sm font-semibold text-slate-900 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:border-[#061B2B] focus:ring-2 focus:ring-[#061B2B]/10 transition-all bg-white shadow-2xs"
                  />
                </div>
                {name.trim().length >= 2 && (
                  <p className="text-[11px] font-semibold text-emerald-600 flex items-center gap-1 pl-1 pt-0.5">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                    <span>Looks good!</span>
                  </p>
                )}
              </div>

              {/* Email Address */}
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-700 tracking-wider uppercase">
                  Email address <span className="text-slate-400 font-normal lowercase">(optional)</span>
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="email-input"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email address"
                    className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#061B2B] focus:ring-2 focus:ring-[#061B2B]/10 transition-all bg-white shadow-2xs"
                  />
                </div>
                <p className="text-[11px] text-slate-400 pl-1">
                  Get order updates, offers and deals.
                </p>
              </div>

              {/* WhatsApp & Email Marketing Consent Checkbox */}
              <label className="flex items-start gap-2.5 cursor-pointer text-xs text-slate-600 leading-snug select-none pt-0.5">
                <input
                  type="checkbox"
                  checked={marketingConsent}
                  onChange={(e) => setMarketingConsent(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-[#061B2B] focus:ring-[#061B2B] w-4 h-4 cursor-pointer"
                />
                <span>
                  Keep me in the loop — shipping updates on WhatsApp and the occasional deal by email. You can opt out anytime.
                </span>
              </label>

              {/* Complete Address */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="block text-[11px] font-semibold text-slate-700 tracking-wider uppercase">
                    Complete address *
                  </label>
                  <span className="text-[11px] text-slate-400">
                    {address.length} / 200
                  </span>
                </div>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <textarea
                    id="address-input"
                    required
                    maxLength={200}
                    rows={3}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="House number, street, area, landmark (e.g. Near bus stand)"
                    className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#061B2B] focus:ring-2 focus:ring-[#061B2B]/10 transition-all bg-white resize-none shadow-2xs leading-relaxed"
                  />
                </div>
              </div>

              {/* 2-Column: Pincode (Auto-detects area) & City */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="block text-[11px] font-semibold text-slate-700 tracking-wider uppercase">
                      Pincode *
                    </label>
                    {pincodeLoading && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#061B2B]" />
                    )}
                    {pincodeDetected && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold flex items-center gap-1 shrink-0">
                        <Check className="w-3 h-3" /> Serviceable
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="pincode-input"
                      type="text"
                      required
                      maxLength={6}
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="682001"
                      className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 text-sm font-semibold text-slate-900 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:border-[#061B2B] focus:ring-2 focus:ring-[#061B2B]/10 transition-all bg-white shadow-2xs"
                    />
                  </div>
                  <p className="text-[11px] text-slate-400 pl-1">
                    We&apos;ll check delivery availability for this area.
                  </p>
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-slate-700 tracking-wider uppercase">
                    City *
                  </label>
                  <div className="relative">
                    <Building2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="city-input"
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Kochi"
                      className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 text-sm font-semibold text-slate-900 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:border-[#061B2B] focus:ring-2 focus:ring-[#061B2B]/10 transition-all bg-white shadow-2xs"
                    />
                  </div>
                </div>
              </div>

              {/* State */}
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-700 tracking-wider uppercase">
                  State *
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="state-input"
                    type="text"
                    required
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    placeholder="State (e.g. Maharashtra)"
                    className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 text-sm font-semibold text-slate-900 placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:border-[#061B2B] focus:ring-2 focus:ring-[#061B2B]/10 transition-all bg-white shadow-2xs"
                  />
                </div>
              </div>

              {/* 3 Mini Trust Badges */}
              <div className="grid grid-cols-3 gap-1.5 pt-1 text-center text-slate-500 font-medium">
                <div className="flex flex-col items-center gap-0.5 p-1.5 sm:p-2 rounded-lg bg-white border border-slate-100 shadow-2xs">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-[10px] font-semibold text-slate-800 leading-tight">Easy Return</span>
                  <span className="text-[9px] text-slate-400 leading-tight">Hassle-free</span>
                </div>
                <div className="flex flex-col items-center gap-0.5 p-1.5 sm:p-2 rounded-lg bg-white border border-slate-100 shadow-2xs">
                  <Truck className="w-3.5 h-3.5 text-[#061B2B]" />
                  <span className="text-[10px] font-semibold text-slate-800 leading-tight">Fast Delivery</span>
                  <span className="text-[9px] text-slate-400 leading-tight">Across India</span>
                </div>
                <div className="flex flex-col items-center gap-0.5 p-1.5 sm:p-2 rounded-lg bg-white border border-slate-100 shadow-2xs">
                  <Phone className="w-3.5 h-3.5 text-blue-600" />
                  <span className="text-[10px] font-semibold text-slate-800 leading-tight">24/7 Support</span>
                  <span className="text-[9px] text-slate-400 leading-tight">We&apos;re here</span>
                </div>
              </div>

              {/* STEP 2 BOTTOM: CONTINUE TO PAYMENT BUTTON */}
              {checkoutStep === "details" && (
                <div className="pt-2 space-y-2.5">
                  <button
                    type="button"
                    onClick={handleContinueToPayment}
                    className="w-full py-4 px-6 rounded-2xl bg-[#27AAE1] hover:bg-[#1D96CA] text-white font-semibold text-base shadow-lg shadow-[#27AAE1]/25 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
                  >
                    <span>Continue to Payment</span>
                    <ArrowRight className="w-5 h-5" />
                  </button>
                  <p className="text-center text-xs text-slate-500 font-medium">
                    Pick how you want to pay on the next step
                  </p>

                  {/* Trust Badges below Continue button (1 row of 4) */}
                  <div className="pt-2 grid grid-cols-4 gap-1.5 text-center">
                    <div className="p-1.5 sm:p-2 rounded-lg bg-white border border-slate-100 shadow-2xs flex flex-col items-center justify-center gap-0.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-slate-600" />
                      <span className="text-[9px] sm:text-[10px] font-semibold text-slate-700 leading-tight">PCI DSS Certified</span>
                    </div>
                    <div className="p-1.5 sm:p-2 rounded-lg bg-white border border-slate-100 shadow-2xs flex flex-col items-center justify-center gap-0.5">
                      <Lock className="w-3.5 h-3.5 text-slate-600" />
                      <span className="text-[9px] sm:text-[10px] font-semibold text-slate-700 leading-tight">Secure Payments</span>
                    </div>
                    <div className="p-1.5 sm:p-2 rounded-lg bg-white border border-slate-100 shadow-2xs flex flex-col items-center justify-center gap-0.5">
                      <Truck className="w-3.5 h-3.5 text-slate-600" />
                      <span className="text-[9px] sm:text-[10px] font-semibold text-slate-700 leading-tight">Assured Delivery</span>
                    </div>
                    <div className="p-1.5 sm:p-2 rounded-lg bg-white border border-slate-100 shadow-2xs flex flex-col items-center justify-center gap-0.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-slate-600" />
                      <span className="text-[9px] sm:text-[10px] font-semibold text-slate-700 leading-tight">Brand Sealed</span>
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 3: PAYMENT METHOD (Revealed when Continue to Payment is clicked) */}
              {checkoutStep === "payment" && (
                <div id="payment-method-section" className="pt-3 space-y-4 animate-in fade-in duration-300">
                  {/* Confirmed Delivery Details Summary Strip with Edit Button */}
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between text-xs">
                    <div className="min-w-0 pr-2">
                      <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span className="truncate">Deliver to: {name} ({phone})</span>
                      </p>
                      <p className="text-slate-500 text-[11px] mt-0.5 truncate">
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
                      className="text-[#061B2B] hover:text-[#171C24] font-semibold text-xs hover:underline cursor-pointer shrink-0 ml-2"
                    >
                      Edit Address
                    </button>
                  </div>

                  {/* Section 3 Header */}
                  <div className="flex items-center justify-between pb-1">
                    <div className="flex items-center gap-2.5">
                      <span className="w-6 h-6 rounded-full bg-[#061B2B] text-white text-xs font-semibold flex items-center justify-center shrink-0 shadow-xs">
                        3
                      </span>
                      <div>
                        <h3 className="text-base sm:text-lg font-semibold font-sans text-slate-900 tracking-tight">
                          Payment Option
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Choose Prepaid (Free Delivery) or Cash on Delivery
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 text-right text-slate-500">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                      <div>
                        <p className="text-[11px] font-semibold text-slate-800 leading-tight">
                          {isCod ? "Pay on Delivery" : "Razorpay Secured"}
                        </p>
                        <p className="text-[10px] text-slate-400 leading-tight">
                          {isCod ? "Cash or UPI accepted" : "UPI, Cards & NetBanking"}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Payment Method Cards */}
                  <div className="space-y-4">
                    {/* CARD 1: Prepaid Online Payment (Razorpay) */}
                    <div
                      id="payment-prepaid-card"
                      role="button"
                      tabIndex={0}
                      onClick={() => setPaymentMethod("prepaid")}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setPaymentMethod("prepaid");
                        }
                      }}
                      className={`relative p-4 sm:p-5 pt-6 rounded-2xl border-2 cursor-pointer transition-all ${
                        paymentMethod === "prepaid"
                          ? "border-[#061B2B] bg-[#F4F7FA] shadow-sm ring-1 ring-[#061B2B]/15"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      {/* RECOMMENDED BADGE */}
                      <motion.span
                        animate={{ y: [0, -3.5, 0] }}
                        transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
                        className="absolute -top-3 left-4 px-3 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-semibold uppercase tracking-wider shadow-sm flex items-center gap-1"
                      >
                        ★ PREPAID ONLINE • FREE DELIVERY
                      </motion.span>

                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 bg-white ${
                              paymentMethod === "prepaid" ? "border-[#061B2B]" : "border-slate-300"
                            }`}
                          >
                            {paymentMethod === "prepaid" && (
                              <div className="w-2.5 h-2.5 rounded-full bg-[#061B2B]" />
                            )}
                          </div>

                          <div className="w-10 h-10 rounded-xl bg-emerald-100/80 border border-emerald-200/70 flex items-center justify-center text-emerald-700 shrink-0">
                            <CreditCard className="w-5 h-5" />
                          </div>

                          <div>
                            <h4 className="text-sm sm:text-base font-semibold text-slate-900 leading-tight">
                              Prepaid Online Payment (Razorpay)
                            </h4>
                            <p className="text-xs text-slate-500 mt-0.5">
                              Pay instantly via GPay, PhonePe, UPI, Cards, NetBanking or Wallets
                            </p>
                          </div>
                        </div>
                      </div>

                      {paymentMethod === "prepaid" && (
                        <>
                          {/* Supported Methods Strip */}
                          <div className="mt-3.5 p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200/70 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2 text-emerald-800 font-semibold">
                              <Lock className="w-3.5 h-3.5 text-emerald-700" />
                              <span className="tracking-wide uppercase text-[10px]">
                                PRIORITY DISPATCH • SAVE ₹49 SHIPPING
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-700">
                              <span className="inline-flex items-center gap-1">
                                <QrCode className="w-3 h-3" /> UPI
                              </span>
                              <span>•</span>
                              <span className="inline-flex items-center gap-1">
                                <CreditCard className="w-3 h-3" /> Cards
                              </span>
                              <span>•</span>
                              <span className="inline-flex items-center gap-1">
                                <Building2 className="w-3 h-3" /> NetBanking
                              </span>
                            </div>
                          </div>

                          {/* Payable Now Row */}
                          <div className="flex items-center justify-between pt-3.5 mt-3.5 border-t border-slate-200/70">
                            <div>
                              <p className="text-[11px] text-slate-500 font-medium">Payable Now (Free Express Delivery)</p>
                              <p className="text-lg sm:text-xl font-semibold text-slate-950">₹{grandTotal.toLocaleString()}</p>
                            </div>
                            <div className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-1">
                              <Check className="w-3.5 h-3.5 stroke-[3]" />
                              <span>256-bit Secured by Razorpay</span>
                            </div>
                          </div>
                        </>
                      )}
                    </div>

                    {/* CARD 2: Cash on Delivery */}
                    <div
                      id="payment-cod-card"
                      role="button"
                      tabIndex={0}
                      onClick={() => setPaymentMethod("cod")}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setPaymentMethod("cod");
                        }
                      }}
                      className={`relative p-4 sm:p-5 pt-6 rounded-2xl border-2 cursor-pointer transition-all ${
                        paymentMethod === "cod"
                          ? "border-[#061B2B] bg-[#F4F7FA] shadow-sm ring-1 ring-[#061B2B]/15"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      {/* COD BADGE */}
                      <span className="absolute -top-3 left-4 px-3 py-0.5 rounded-full bg-[#061B2B] text-white text-[10px] font-semibold uppercase tracking-wider shadow-xs flex items-center gap-1">
                        ★ CASH ON DELIVERY (+₹49 SHIPPING)
                      </span>

                      {/* Top Row: Radio + Icon + Title */}
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 bg-white ${
                              paymentMethod === "cod" ? "border-[#061B2B]" : "border-slate-300"
                            }`}
                          >
                            {paymentMethod === "cod" && (
                              <div className="w-2.5 h-2.5 rounded-full bg-[#061B2B]" />
                            )}
                          </div>

                          <div className="w-10 h-10 rounded-xl bg-blue-100/70 border border-blue-200/60 flex items-center justify-center text-[#061B2B] shrink-0">
                            <ShoppingBag className="w-5 h-5" />
                          </div>

                          <div>
                            <h4 className="text-sm sm:text-base font-semibold text-slate-900 leading-tight">
                              Cash on Delivery (Doorstep Delivery)
                            </h4>
                            <p className="text-xs text-slate-500 mt-0.5">
                              Zero advance payment required • Pay upon receiving your package
                            </p>
                          </div>
                        </div>
                      </div>

                      {paymentMethod === "cod" && (
                        <>
                          {/* Delivery Details Strip */}
                          <div className="mt-3.5 p-2.5 rounded-xl bg-blue-50/60 border border-blue-200/60 flex items-center justify-between text-xs">
                            <div className="flex items-center gap-1.5 text-[#061B2B] font-semibold">
                              <Truck className="w-3.5 h-3.5 text-[#061B2B]" />
                              <span className="tracking-wide uppercase text-[10px]">COURIER DISPATCH</span>
                            </div>
                            <span className="text-[11px] font-semibold text-slate-800">2–4 Business Days • Brand-Sealed Box</span>
                          </div>

                          {/* Payable on Delivery Row */}
                          <div className="flex items-center justify-between pt-3.5 mt-3.5 border-t border-slate-200/70">
                            <div>
                              <p className="text-[11px] text-slate-500 font-medium">Payable at Doorstep</p>
                              <p className="text-lg sm:text-xl font-semibold text-slate-950">₹{grandTotal.toLocaleString()}</p>
                            </div>
                            <div className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-1">
                              <Check className="w-3.5 h-3.5 stroke-[3]" />
                              <span>Pay Cash or UPI to Courier</span>
                            </div>
                          </div>

                          {/* Explanation Note */}
                          <div className="p-2.5 rounded-xl bg-slate-100/70 border border-slate-200/80 flex items-start gap-2 mt-3">
                            <ShieldCheck className="w-3.5 h-3.5 text-[#061B2B] shrink-0 mt-0.5" />
                            <p className="text-[11px] text-slate-600 leading-snug">
                              Your order is inspected and sealed with our official warranty stickers. Pay securely via Cash or scan any UPI QR code (GPay, PhonePe, Paytm) directly to the delivery courier.
                            </p>
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {/* MOBILE ORDER SUMMARY (Placed right before Pay Button) */}
                  <div className="block lg:hidden rounded-2xl border border-slate-200 bg-white p-4 space-y-4 shadow-xs mt-4">
                    {/* Header */}
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                      <h3 className="text-base font-semibold text-slate-900">Order Summary</h3>
                      <span className="text-xs text-slate-500 font-medium">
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
                            <div className="relative w-14 h-14 rounded-xl bg-slate-50 border border-slate-200 shrink-0 overflow-hidden">
                              <Image src={item.poster_image} alt={item.name} fill className="object-cover" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-semibold text-slate-900 truncate">{item.name}</p>
                              <p className="text-xs text-slate-500 mt-0.5">
                                Qty: {item.quantity} × ₹{item.price.toLocaleString()}
                              </p>
                              {isBundle && (
                                <span className="inline-flex items-center gap-1 mt-0.5 px-1.5 py-0.5 rounded text-[9px] font-semibold bg-blue-50 text-[#061B2B] border border-blue-200">
                                  <span>✨</span>
                                  <span>{item.offer_label || `Buy ${item.quantity} Save More`}</span>
                                </span>
                              )}
                            </div>
                            <div className="text-right shrink-0">
                              {isBundle && itemRegularTotal > itemTotal && (
                                <span className="text-[10px] text-slate-400 line-through block">
                                  ₹{itemRegularTotal.toLocaleString()}
                                </span>
                              )}
                              <span className="text-sm font-semibold text-slate-900 block">
                                ₹{itemTotal.toLocaleString()}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Breakdown Rows */}
                    <div className="pt-2 border-t border-slate-100 space-y-2 text-xs">
                      <div className="flex justify-between text-slate-600">
                        <span>Item Total</span>
                        <span className="font-semibold text-slate-900">
                          ₹{(bundleSavings > 0 ? regularSubtotal : subtotal).toLocaleString()}
                        </span>
                      </div>
                      {bundleSavings > 0 && (
                        <div className="flex justify-between text-emerald-700 font-semibold bg-emerald-50/80 p-2 rounded-xl border border-emerald-200">
                          <span className="flex items-center gap-1 font-semibold">
                            <span>✨</span>
                            <span>Buy More Save More Savings</span>
                          </span>
                          <span className="font-semibold">-₹{bundleSavings.toLocaleString()}</span>
                        </div>
                      )}
                      {promoDiscount > 0 && (
                        <div className="flex justify-between text-emerald-700 font-semibold bg-emerald-50/80 p-2 rounded-xl border border-emerald-200">
                          <span className="flex items-center gap-1 font-semibold">
                            <Tag className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Promo Discount ({appliedPromo})</span>
                          </span>
                          <span className="font-semibold">-₹{promoDiscount.toLocaleString()}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-slate-600">
                        <span className="flex items-center gap-1.5">
                          Delivery Charge <Truck className="w-3.5 h-3.5 text-slate-400" />
                        </span>
                        <span className={`font-semibold ${shippingFee > 0 ? "text-slate-900" : "text-emerald-600"}`}>
                          {shippingFee > 0
                            ? "+₹49 (2–4 Days Express)"
                            : isCod
                            ? "FREE (Order ≥ ₹2,999)"
                            : "FREE (Prepaid Express)"}
                        </span>
                      </div>
                    </div>

                    {/* Total Payable Box */}
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {isCod ? "Total Payable (Cash on Delivery)" : "Total Payable (Prepaid Online)"}
                        </p>
                        <p className="text-[11px] text-slate-500 font-medium">
                          {isCod ? "Pay cash or UPI upon delivery" : "Pay securely via UPI, Card or NetBanking"}
                        </p>
                      </div>
                      <span className="text-xl font-semibold text-slate-950">
                        ₹{grandTotal.toLocaleString()}
                      </span>
                    </div>

                    {/* Method Pill */}
                    <div
                      className={`p-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                        isCod
                          ? "bg-blue-50/70 text-[#061B2B] border-blue-200/60"
                          : "bg-emerald-50/70 text-emerald-800 border-emerald-200/70"
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full text-white flex items-center justify-center shrink-0 text-xs font-semibold ${
                          isCod ? "bg-[#061B2B]" : "bg-emerald-600"
                        }`}
                      >
                        ✓
                      </div>
                      <span>
                        {isCod
                          ? "100% Cash on Delivery • Zero Advance Required"
                          : "Prepaid via Razorpay • Free Delivery & Priority Dispatch"}
                      </span>
                    </div>
                  </div>

                  {/* ACTION BUTTON */}
                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={loading || hasOutOfStockItems}
                      className={`relative overflow-hidden w-full py-4 px-6 rounded-2xl font-semibold text-base shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer ${
                        loading || hasOutOfStockItems
                          ? "bg-slate-300 text-slate-500 cursor-not-allowed opacity-80"
                          : "bg-[#27AAE1] hover:bg-[#1D96CA] text-white shadow-[#27AAE1]/25 active:scale-[0.99]"
                      }`}
                    >
                      {!loading && !hasOutOfStockItems && (
                        <motion.span
                          aria-hidden="true"
                          animate={{ x: ["-130%", "230%"] }}
                          transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut", repeatDelay: 0.7 }}
                          className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/30 to-transparent -skew-x-12"
                        />
                      )}
                      {loading ? (
                        <div className="relative z-10 flex items-center gap-2">
                          <Loader2 className="w-5 h-5 animate-spin" />
                          <span>{isCod ? "Placing COD Order..." : "Opening Razorpay..."}</span>
                        </div>
                      ) : hasOutOfStockItems ? (
                        <span className="relative z-10">⚠️ Remove Out of Stock Items to Continue</span>
                      ) : (
                        <span className="relative z-10 flex items-center justify-center gap-2">
                          {isCod ? <ShoppingBag className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
                          <span>
                            {isCod
                              ? `Confirm Cash on Delivery Order • ₹${grandTotal.toLocaleString()}`
                              : `Pay Securely via Razorpay • ₹${grandTotal.toLocaleString()}`}
                          </span>
                          <ArrowRight className="w-5 h-5" />
                        </span>
                      )}
                    </button>
                    <p className="text-center text-[11px] text-slate-500 mt-2">
                      {isCod
                        ? `Pay ₹${grandTotal.toLocaleString()} in cash or UPI to courier at delivery`
                        : `Secured 256-bit payment via Razorpay • Instant confirmation & Free Express Delivery`}
                    </p>
                  </div>

                  {/* Trust Badges below Submit Button */}
                  <div className="pt-2 grid grid-cols-3 gap-1.5 sm:gap-2 text-center">
                    <div className="flex flex-col items-center p-1.5 sm:p-2 rounded-lg bg-white border border-slate-100 shadow-2xs">
                      <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-blue-50 border border-blue-100 flex items-center justify-center text-[#061B2B] shrink-0 mb-0.5 mx-auto">
                        <ShoppingBag className="w-3 h-3" />
                      </div>
                      <p className="text-[9.5px] sm:text-[11px] font-semibold text-slate-900 leading-tight">100% COD</p>
                      <p className="text-[8.5px] sm:text-[9.5px] text-slate-400 leading-tight mt-0.5">Pay on Delivery</p>
                    </div>

                    <div className="flex flex-col items-center p-1.5 sm:p-2 rounded-lg bg-white border border-slate-100 shadow-2xs">
                      <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shrink-0 mb-0.5 mx-auto">
                        <ShieldCheck className="w-3 h-3" />
                      </div>
                      <p className="text-[9.5px] sm:text-[11px] font-semibold text-slate-900 leading-tight">Brand Sealed</p>
                      <p className="text-[8.5px] sm:text-[9.5px] text-slate-400 leading-tight mt-0.5">Official Warranty</p>
                    </div>

                    <div className="flex flex-col items-center p-1.5 sm:p-2 rounded-lg bg-white border border-slate-100 shadow-2xs">
                      <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-blue-50 border border-blue-100 flex items-center justify-center text-[#061B2B] shrink-0 mb-0.5 mx-auto">
                        <Truck className="w-3 h-3" />
                      </div>
                      <p className="text-[9.5px] sm:text-[11px] font-semibold text-slate-900 leading-tight">Express Courier</p>
                      <p className="text-[8.5px] sm:text-[9.5px] text-slate-400 leading-tight mt-0.5">2–4 Days</p>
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
                <p className="text-xs text-gray-400">© 2026 Vittal Digital</p>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: DESKTOP ORDER SUMMARY */}
          <div className="hidden lg:block lg:col-span-5">
            <div className="sticky top-20 p-6 rounded-2xl bg-white border border-slate-200/90 shadow-xs space-y-5">
              <h3 className="font-semibold font-sans text-lg text-slate-900">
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
                      <div className="relative w-16 h-16 rounded-xl bg-slate-50 border border-slate-200 shrink-0">
                        <Image
                          src={item.poster_image}
                          alt={item.name}
                          fill
                          className="object-cover rounded-xl"
                        />
                        {/* Navy circle quantity badge on top-right */}
                        <div className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#061B2B] text-white text-[10px] font-semibold flex items-center justify-center shadow-xs">
                          {item.quantity}
                        </div>
                      </div>

                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-xs text-slate-900 truncate">
                          {item.name}
                        </p>
                        <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-0.5 flex-wrap">
                          {isBundle ? (
                            <>
                              <span className="line-through text-slate-400">
                                ₹{itemBaseUnit.toLocaleString()}
                              </span>
                              <span className="font-semibold text-slate-900">
                                ₹{item.price.toLocaleString()} × {item.quantity}
                              </span>
                            </>
                          ) : (
                            <>
                              {itemMrp > item.price && (
                                <span className="line-through text-slate-400">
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
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-blue-50 text-[#061B2B] border border-blue-200">
                              <span>✨</span>
                              <span>{item.offer_label || `Buy ${item.quantity} Save More`}</span>
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <div className="text-right">
                          {isBundle && itemRegularTotal > itemTotal && (
                            <span className="text-[11px] text-slate-400 line-through block">
                              ₹{itemRegularTotal.toLocaleString()}
                            </span>
                          )}
                          <span className="font-semibold text-sm text-slate-900 block">
                            ₹{itemTotal.toLocaleString()}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.id)}
                          title="Remove item"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors cursor-pointer"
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
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Tag className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={promoCode}
                      onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                      placeholder="Promo code"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-900 placeholder:normal-case placeholder:font-normal placeholder:tracking-normal focus:outline-none focus:border-[#061B2B] focus:ring-1 focus:ring-[#061B2B]/10 bg-white"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyPromo}
                    disabled={promoLoading}
                    className="px-4 py-2.5 rounded-xl bg-[#061B2B] hover:bg-[#171C24] text-white font-semibold text-xs shadow-2xs transition-colors flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-60"
                  >
                    {promoLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <>
                        <span>Apply</span>
                        <ArrowRight className="w-3.5 h-3.5" />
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
                      className="text-emerald-700 hover:text-emerald-900 font-semibold ml-2 cursor-pointer"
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
              </div>

              <hr className="border-slate-100" />

              {/* Breakdown: Subtotal, Shipping, Promo, COD Fee */}
              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Item Total ({totalItemCount} {totalItemCount === 1 ? "item" : "items"})</span>
                  <span className="font-semibold text-slate-900">
                    ₹{(bundleSavings > 0 ? regularSubtotal : subtotal).toLocaleString()}
                  </span>
                </div>
                {bundleSavings > 0 && (
                  <div className="flex justify-between text-emerald-700 font-semibold bg-emerald-50/80 p-2 rounded-xl border border-emerald-200">
                    <span className="flex items-center gap-1 font-semibold">
                      <span>✨</span>
                      <span>Buy More Save More Savings</span>
                    </span>
                    <span className="font-semibold">-₹{bundleSavings.toLocaleString()}</span>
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
                <div className="flex justify-between text-slate-600">
                  <span className="flex items-center gap-1.5">
                    Delivery Charge <Truck className="w-3.5 h-3.5 text-slate-400" />
                  </span>
                  <span className={`font-semibold ${shippingFee > 0 ? "text-slate-900" : "text-emerald-600"}`}>
                    {shippingFee > 0
                      ? "+₹49 (2–4 Days Express)"
                      : isCod
                      ? "FREE (Order ≥ ₹2,999)"
                      : "FREE (Prepaid Express)"}
                  </span>
                </div>
              </div>

              {/* Total Payable Box */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {isCod ? "Total Payable (Cash on Delivery)" : "Total Payable (Prepaid Online)"}
                  </p>
                  <p className="text-[11px] text-slate-500 font-medium">
                    {isCod ? "Pay cash or UPI upon delivery" : "Pay securely via UPI, Card or NetBanking"}
                  </p>
                </div>
                <span className="text-xl font-semibold text-slate-950">
                  ₹{grandTotal.toLocaleString()}
                </span>
              </div>

              {/* Method Pill */}
              <div
                className={`p-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                  isCod
                    ? "bg-blue-50/70 text-[#061B2B] border-blue-200/60"
                    : "bg-emerald-50/70 text-emerald-800 border-emerald-200/70"
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full text-white flex items-center justify-center shrink-0 text-xs font-semibold ${
                    isCod ? "bg-[#061B2B]" : "bg-emerald-600"
                  }`}
                >
                  ✓
                </div>
                <span>
                  {isCod
                    ? "100% Cash on Delivery • Zero Advance Required"
                    : "Prepaid via Razorpay • Free Delivery & Priority Dispatch"}
                </span>
              </div>

              {/* YOU MIGHT ALSO LIKE (Bump Offers) */}
              {availableUpsells.length > 0 && (
                <div className="pt-4 border-t border-slate-100 space-y-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 uppercase tracking-wider">
                    <Sparkles className="w-3.5 h-3.5 text-[#5CC9FF]" />
                    <span>You Might Also Like</span>
                  </div>

                  <div className="space-y-2.5">
                    {availableUpsells.slice(0, 2).map((item) => (
                      <div
                        key={item.id}
                        className="p-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 flex items-center justify-between gap-2.5 hover:bg-slate-50 transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="relative w-12 h-12 rounded-lg bg-white border border-slate-200 shrink-0 overflow-hidden">
                            <Image
                              src={item.poster_image}
                              alt={item.name}
                              fill
                              className="object-cover"
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 truncate max-w-[150px]">
                              {item.name}
                            </p>
                            <div className="flex items-center gap-1 text-[11px] mt-0.5">
                              <span className="font-semibold text-slate-900">₹{item.price}</span>
                              <span className="line-through text-slate-400 text-[10px]">
                                ₹{item.mrp}
                              </span>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => addToCart(item, 1)}
                          className="px-3 py-1.5 rounded-lg bg-[#061B2B] text-white text-xs font-semibold hover:bg-[#171C24] transition-colors shrink-0 flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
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
      <footer className="py-8 text-center text-xs text-slate-400 border-t border-slate-200 bg-white mt-12">
        © 2026 Vittal Digital
      </footer>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <React.Suspense
      fallback={
        <div className="min-h-screen bg-[#F4F7FA] flex items-center justify-center font-sans">
          <div className="text-center">
            <div className="w-8 h-8 border-3 border-[#061B2B] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            <p className="text-xs font-semibold text-slate-500">Loading checkout...</p>
          </div>
        </div>
      }
    >
      <CheckoutContent />
    </React.Suspense>
  );
}
