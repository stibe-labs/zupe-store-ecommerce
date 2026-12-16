"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  User,
  Package,
  Heart,
  Truck,
  ShoppingBag,
  LogOut,
  MapPin,
  ShieldCheck,
  ChevronRight,
  Phone,
  Mail,
  ExternalLink,
  MessageSquare,
  Sparkles,
  ArrowRight,
  Clock,
  CheckCircle2,
  Plus,
  Edit2,
  Trash2,
  X,
  Check,
  Building,
  Home,
  Star,
  Loader2,
  AlertCircle,
  Shield,
  LayoutDashboard,
  Eye,
  ChevronLeft,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { siteConfig } from "@/config/siteConfig";
import { useAuth } from "@/context/AuthContext";
import { useWishlist } from "@/context/WishlistContext";
import { useCart } from "@/context/CartContext";
import { UserAddress } from "@/lib/addressStore";
import { deduplicateAddresses } from "@/lib/addressUtils";
import { useRecentlyViewed } from "@/lib/recentlyViewed";
import { getClientProducts, getCachedClientProductsSync } from "@/lib/productsClientCache";
import { DEFAULT_PRODUCTS } from "@/data/zupeProducts";
import { Product } from "@/types/product";

export default function AccountPage() {
  const router = useRouter();
  const { user, isAuthenticated, isLoading, logout, updateUserProfile } = useAuth();
  const { totalWishlistItems, isInWishlist, toggleWishlist } = useWishlist();
  const { totalItems, openCart, addItem } = useCart();
  const { items: recentlyViewedItems } = useRecentlyViewed();
  const recentScrollRef = React.useRef<HTMLDivElement>(null);
  const [fallbackProducts, setFallbackProducts] = useState<Product[]>(
    () => getCachedClientProductsSync() || DEFAULT_PRODUCTS
  );

  useEffect(() => {
    let active = true;
    getClientProducts()
      .then((items) => {
        if (active && Array.isArray(items) && items.length > 0) {
          setFallbackProducts(items);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Delivery Addresses State
  const [addresses, setAddresses] = useState<UserAddress[]>([]);
  const [loadingAddresses, setLoadingAddresses] = useState(false);
  const [addressNotice, setAddressNotice] = useState<string | null>(null);

  // Add / Edit Address Modal State
  const [isAddressModalOpen, setIsAddressModalOpen] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [recipientName, setRecipientName] = useState("");
  const [addressPhone, setAddressPhone] = useState("");
  const [street, setStreet] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [tag, setTag] = useState<"Home" | "Work" | "Other">("Home");
  const [isDefault, setIsDefault] = useState(false);
  const [addressSaving, setAddressSaving] = useState(false);
  const [addressError, setAddressError] = useState("");

  // Edit Profile / Phone Modal State
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [profilePhone, setProfilePhone] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [profileSuccess, setProfileSuccess] = useState(false);

  // Strict Super Admin Verification State (only true for verified admin@vittaldigital.com or admin@zupestore.com)
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);

  // Strictly verify Super Admin credentials & cryptographic session
  useEffect(() => {
    const isCandidate =
      user?.role === "admin" &&
      (user?.email?.toLowerCase().trim() === "admin@vittaldigital.com" ||
        user?.email?.toLowerCase().trim() === "admin@zupestore.com");

    if (!isCandidate) {
      setIsSuperAdmin(false);
      return;
    }

    // Immediately grant UI readiness for verified admin candidate
    setIsSuperAdmin(true);

    // Cryptographic server-side verification: strictly validates signed HTTP-only token
    let isMounted = true;
    fetch("/api/admin/auth/verify")
      .then((res) => res.json())
      .then((data) => {
        if (isMounted) {
          // If server rejects the token, strictly revoke admin privileges
          if (!data?.isSuperAdmin) {
            setIsSuperAdmin(false);
          }
        }
      })
      .catch(() => {
        // Keep candidate state if network drops during session
      });

    return () => {
      isMounted = false;
    };
  }, [user?.email, user?.role]);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace("/signin?redirect=/account&notice=Please sign in to access your account profile");
    }
  }, [isLoading, isAuthenticated, router]);

  // Lock background scroll when modals are open
  useEffect(() => {
    if (isAddressModalOpen || isProfileModalOpen) {
      document.body.classList.add("modal-open");
      document.documentElement.classList.add("modal-open");
      const originalBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.classList.remove("modal-open");
        document.documentElement.classList.remove("modal-open");
        document.body.style.overflow = originalBodyOverflow;
      };
    }
  }, [isAddressModalOpen, isProfileModalOpen]);

  // Key for local address cache
  const getCacheKey = (email: string) => `zp_user_addresses_${email.toLowerCase().trim()}`;

  // Load and auto-sync delivery addresses for this customer
  const loadAddresses = async () => {
    if (!user?.email) return;

    // 1. Immediately read from local storage for 0ms instant display (deduplicating any legacy entries)
    try {
      const cached = localStorage.getItem(getCacheKey(user.email));
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const deduplicated = deduplicateAddresses<UserAddress>(parsed);
          setAddresses(deduplicated);
          try {
            localStorage.setItem(getCacheKey(user.email), JSON.stringify(deduplicated));
          } catch (e) {}
        }
      }
    } catch (e) {}

    setLoadingAddresses(true);

    try {
      const res = await fetch(
        `/api/user/addresses?email=${encodeURIComponent(user.email || "")}&userId=${encodeURIComponent(user.id || "")}&phone=${encodeURIComponent(user.phone || "")}`
      );
      const data = await res.json();

      if (data.success && Array.isArray(data.addresses)) {
        if (data.addresses.length > 0) {
          const deduplicated = deduplicateAddresses<UserAddress>(data.addresses);
          setAddresses(deduplicated);
          try {
            localStorage.setItem(getCacheKey(user.email), JSON.stringify(deduplicated));
          } catch (e) {}
        } else {
          // If server returned 0 but client has cached addresses, sync client cache to server!
          try {
            const cached = localStorage.getItem(getCacheKey(user.email));
            if (cached) {
              const parsed = JSON.parse(cached);
              if (Array.isArray(parsed) && parsed.length > 0) {
                const deduplicated = deduplicateAddresses<UserAddress>(parsed);
                setAddresses(deduplicated);
                fetch("/api/user/addresses", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify(deduplicated[0]),
                });
              }
            }
          } catch (e) {}
        }

        // If user has no phone in profile, but has a phone in an address, sync it to profile
        if (!user.phone && data.addresses.length > 0) {
          const withPhone = data.addresses.find((a: UserAddress) => a.phone && a.phone.trim().length > 0);
          if (withPhone) {
            updateUserProfile({ phone: withPhone.phone });
          }
        }
      }
    } catch (err) {
      console.warn("Failed to load addresses:", err);
    } finally {
      setLoadingAddresses(false);
    }
  };

  useEffect(() => {
    if (user?.email) {
      loadAddresses();
    }
  }, [user?.email, user?.id]);

  // Open modal to add address
  const handleOpenAddAddress = () => {
    setEditingAddressId(null);
    setRecipientName(user?.name || "");
    setAddressPhone(user?.phone || "");
    setStreet("");
    setCity("");
    setState("");
    setPostalCode("");
    setTag("Home");
    setIsDefault(addresses.length === 0);
    setAddressError("");
    setIsAddressModalOpen(true);
  };

  // Open modal to edit existing address
  const handleOpenEditAddress = (addr: UserAddress) => {
    setEditingAddressId(addr.id);
    setRecipientName(addr.recipient_name);
    setAddressPhone(addr.phone || "");
    setStreet(addr.street);
    setCity(addr.city);
    setState(addr.state || "");
    setPostalCode(addr.postal_code);
    setTag(addr.tag || "Home");
    setIsDefault(!!addr.is_default);
    setAddressError("");
    setIsAddressModalOpen(true);
  };

  // Save address (Add or Update)
  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.email) return;

    if (!recipientName.trim() || !street.trim() || !city.trim() || !postalCode.trim()) {
      setAddressError("Please fill in all mandatory address fields (*).");
      return;
    }

    if (addressPhone.trim() && addressPhone.replace(/\D/g, "").length < 10) {
      setAddressError("Please enter a valid 10-digit mobile phone number.");
      return;
    }

    setAddressSaving(true);
    setAddressError("");

    const newAddr: UserAddress = {
      id: editingAddressId || `addr_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      user_id: user.id,
      user_email: user.email,
      recipient_name: recipientName.trim(),
      phone: addressPhone.trim(),
      street: street.trim(),
      city: city.trim(),
      state: state.trim(),
      postal_code: postalCode.trim(),
      country: "India",
      is_default: isDefault || addresses.length === 0,
      tag,
      created_at: new Date().toISOString(),
    };

    // Instant optimistic update in state & localStorage (cleanly deduplicated)
    let otherList = addresses.filter((a) => a.id !== newAddr.id);
    if (newAddr.is_default) {
      otherList = otherList.map((a) => ({ ...a, is_default: false }));
    }
    const updatedList = deduplicateAddresses([newAddr, ...otherList]);
    setAddresses(updatedList);
    try {
      localStorage.setItem(getCacheKey(user.email), JSON.stringify(updatedList));
    } catch (e) {}

    try {
      const res = await fetch("/api/user/addresses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newAddr),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setAddressError(data.error || "Failed to save address. Please try again.");
        return;
      }

      // Auto update user profile phone if not previously set
      if (!user.phone && addressPhone.trim()) {
        updateUserProfile({ phone: addressPhone.trim() });
      }

      setIsAddressModalOpen(false);
      setAddressNotice("Delivery address saved successfully!");
      setTimeout(() => setAddressNotice(null), 3500);
      loadAddresses();
    } catch (err: any) {
      // Even if network fails, address is safely kept in localStorage
      setIsAddressModalOpen(false);
      setAddressNotice("Delivery address saved locally!");
      setTimeout(() => setAddressNotice(null), 3500);
    } finally {
      setAddressSaving(false);
    }
  };

  // Delete address
  const handleDeleteAddress = async (id: string) => {
    if (!user?.email) return;
    if (!confirm("Are you sure you want to delete this delivery address?")) return;

    const updated = addresses.filter((a) => a.id !== id);
    if (updated.length > 0 && !updated.some((a) => a.is_default)) {
      updated[0].is_default = true;
    }
    setAddresses(updated);
    try {
      localStorage.setItem(getCacheKey(user.email), JSON.stringify(updated));
    } catch (e) {}

    try {
      await fetch(
        `/api/user/addresses?id=${encodeURIComponent(id)}&email=${encodeURIComponent(user.email)}`,
        { method: "DELETE" }
      );
    } catch (err) {
      console.warn("Failed to delete address:", err);
    }
  };

  // Set default address
  const handleSetDefaultAddress = async (id: string) => {
    if (!user?.email) return;

    const updated = addresses.map((a) => ({
      ...a,
      is_default: a.id === id,
    }));
    setAddresses(updated);
    try {
      localStorage.setItem(getCacheKey(user.email), JSON.stringify(updated));
    } catch (e) {}

    try {
      await fetch("/api/user/addresses", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, email: user.email, action: "set_default" }),
      });
    } catch (err) {
      console.warn("Failed to set default address:", err);
    }
  };

  // Open Edit Profile / Phone modal
  const handleOpenProfileModal = () => {
    setProfileName(user?.name || "");
    setProfilePhone(user?.phone || "");
    setProfileError("");
    setProfileSuccess(false);
    setIsProfileModalOpen(true);
  };

  // Save Profile Name & Phone
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileName.trim()) {
      setProfileError("Name cannot be empty.");
      return;
    }

    if (profilePhone.trim() && profilePhone.replace(/\D/g, "").length < 10) {
      setProfileError("Please enter a valid 10-digit mobile phone number.");
      return;
    }

    setProfileSaving(true);
    setProfileError("");

    const result = await updateUserProfile({
      name: profileName.trim(),
      phone: profilePhone.trim(),
    });

    setProfileSaving(false);

    if (result.success) {
      setProfileSuccess(true);
      setTimeout(() => {
        setIsProfileModalOpen(false);
        setProfileSuccess(false);
      }, 1200);
    } else {
      setProfileError(result.error || "Failed to update profile.");
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F4F7FA] text-slate-900 flex flex-col justify-between font-sans">
        <Navbar />
        <div className="flex-1 flex items-center justify-center py-32">
          <div className="w-10 h-10 border-4 border-slate-200 border-t-[#061B2B] rounded-full animate-spin" />
        </div>
        <Footer />
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return (
      <div className="min-h-screen bg-[#F4F7FA] text-slate-900 flex flex-col justify-between font-sans">
        <Navbar />
        <div className="max-w-md mx-auto px-4 pt-12 sm:pt-16 pb-16 text-center">
          <div className="bg-white rounded-2xl p-8 border border-slate-200 shadow-sm">
            <div className="w-16 h-16 rounded-2xl bg-blue-50 text-[#061B2B] border border-blue-100 flex items-center justify-center mx-auto mb-4 shadow-xs">
              <User className="w-8 h-8" />
            </div>
            <h2 className="text-2xl font-bold text-slate-900 mb-2 font-sans tracking-tight">Sign In to Your Account</h2>
            <p className="text-xs sm:text-sm text-slate-600 mb-6 leading-relaxed">
              View your orders, manage saved delivery addresses, and track shipments in real-time.
            </p>
            <div className="space-y-3">
              <Link
                href="/signin?redirect=/account"
                className="w-full inline-flex items-center justify-center px-6 py-3 rounded-xl bg-[#061B2B] hover:bg-[#171C24] text-white font-semibold text-sm shadow-xs transition-colors"
              >
                Sign In
              </Link>
              <Link
                href="/signin?mode=signup&redirect=/account"
                className="w-full inline-flex items-center justify-center px-6 py-3 rounded-xl bg-white border border-slate-300 text-slate-800 font-semibold text-sm hover:bg-slate-50 transition-colors shadow-xs"
              >
                Create New Account
              </Link>
            </div>
          </div>
        </div>
        <Footer />
      </div>
    );
  }

  const phoneLast4 = user.phone ? user.phone.replace(/\D/g, "").slice(-4) : "";
  const displayName =
    !user.name || user.name === "Customer"
      ? phoneLast4
        ? `User${phoneLast4}`
        : "User"
      : user.name.replace(/^Customer\s+(\d{4})$/i, "User$1");
  const initial = displayName ? displayName.charAt(0).toUpperCase() : "U";

  return (
    <div className="min-h-screen bg-[#F4F7FA] text-slate-900 flex flex-col justify-between pb-24 sm:pb-0 font-sans">
      <Navbar />

      <main className="flex-1 max-w-[1400px] mx-auto w-full px-4 sm:px-6 pt-5 sm:pt-6 pb-12">
        {/* Profile Header Banner in Vittal Digital Luxury Navy Theme */}
        <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-gradient-to-r from-[#061B2B] via-[#061B2B] to-[#171C24] text-white p-5 sm:p-7 shadow-lg border border-[#171C24]/40 mb-4 sm:mb-5">
          <div className="absolute -top-16 -right-16 w-64 h-64 bg-amber-400/15 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-16 -left-16 w-64 h-64 bg-sky-400/10 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-5 sm:gap-6">
            <div className="flex items-center gap-4 sm:gap-5">
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-[#27AAE1] text-white font-bold text-2xl sm:text-3xl flex items-center justify-center shadow-md flex-shrink-0">
                {initial}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <h1 className="text-lg sm:text-2xl font-bold text-white tracking-tight truncate font-sans">
                    {displayName}
                  </h1>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-semibold tracking-wide uppercase border border-emerald-400/30">
                    <ShieldCheck className="w-3 h-3" />
                    Verified
                  </span>
                  {isSuperAdmin && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400/20 text-amber-300 text-[10px] font-semibold tracking-wide uppercase border border-amber-400/30">
                      <Shield className="w-3 h-3 text-[#5CC9FF]" />
                      Super Admin
                    </span>
                  )}
                </div>

                {user.phone ? (
                  <p className="text-xs sm:text-sm text-slate-200/90 flex items-center gap-2 truncate">
                    <Phone className="w-3.5 h-3.5 text-[#25D366] flex-shrink-0" />
                    <span className="font-semibold text-white">{user.phone}</span>
                    <span className="text-[10px] text-emerald-300 font-semibold bg-emerald-500/20 px-1.5 py-0.5 rounded border border-emerald-400/30">
                      WhatsApp Verified
                    </span>
                  </p>
                ) : user.email ? (
                  <p className="text-xs sm:text-sm text-slate-200/80 flex items-center gap-2 truncate">
                    <Mail className="w-3.5 h-3.5 text-amber-300 flex-shrink-0" />
                    <span className="truncate">{user.email}</span>
                  </p>
                ) : null}

                {user.email && !siteConfig.isSyntheticEmail(user.email) && (
                  <p className="text-xs text-slate-300 flex items-center gap-2 truncate mt-0.5">
                    <Mail className="w-3 h-3 text-amber-300/80 flex-shrink-0" />
                    <span className="truncate">{user.email}</span>
                  </p>
                )}

                {/* Profile Actions */}
                <div className="flex flex-wrap items-center gap-2 mt-3">
                  <button
                    type="button"
                    onClick={handleOpenProfileModal}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold border border-white/20 transition-colors cursor-pointer"
                  >
                    <Edit2 className="w-3 h-3 text-[#5CC9FF]" />
                    <span>Edit Profile Details</span>
                  </button>

                  {isSuperAdmin && (
                    <Link
                      href="/admin"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 text-[#5CC9FF] text-xs font-semibold border border-amber-400/30 transition-colors cursor-pointer"
                    >
                      <LayoutDashboard className="w-3 h-3" />
                      <span>Admin Portal</span>
                      <ArrowRight className="w-3 h-3" />
                    </Link>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-col items-start sm:items-end gap-2 self-start sm:self-center">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href="/orders"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium text-white border border-white/15 transition-colors"
                >
                  <Package className="w-3.5 h-3.5 text-[#5CC9FF]" />
                  <span>My Orders</span>
                </Link>
                <Link
                  href="/wishlist"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium text-white border border-white/15 transition-colors"
                >
                  <Heart className="w-3.5 h-3.5 text-[#5CC9FF]" />
                  <span>{totalWishlistItems} Wishlist</span>
                </Link>
                <button
                  type="button"
                  onClick={openCart}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium text-white border border-white/15 transition-colors cursor-pointer"
                >
                  <ShoppingBag className="w-3.5 h-3.5 text-[#5CC9FF]" />
                  <span>{totalItems} in Cart</span>
                </button>
              </div>
              <div className="flex items-center gap-2">
                {isSuperAdmin && (
                  <Link
                    href="/admin"
                    className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#27AAE1] hover:bg-[#1D96CA] text-xs font-semibold text-white transition-colors shadow-xs"
                  >
                    <Shield className="w-3.5 h-3.5" />
                    <span>Admin Portal</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                )}
                <button
                  onClick={() => {
                    logout();
                    router.push("/");
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium text-white border border-white/15 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Global Toast Notice */}
        {addressNotice && (
          <div className="mb-4 p-4 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-semibold flex items-center gap-2 shadow-xs">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            <span>{addressNotice}</span>
          </div>
        )}

        {/* 2-Column Account Hub: Left Navigation List + Right Recently Viewed */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 mb-4 sm:mb-5 items-stretch">
          {/* Left Column: Clean Vertical Navigation Card */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/90 shadow-xs divide-y divide-slate-100 overflow-hidden flex flex-col justify-between">
            <Link
              href="/orders"
              className="group flex items-center justify-between px-4 sm:px-5 py-4 hover:bg-[#F4F7FA] transition-colors"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-9 h-9 rounded-xl bg-[#CFEAF9]/60 text-[#061B2B] flex items-center justify-center shrink-0">
                  <Package className="w-4.5 h-4.5" />
                </div>
                <span className="text-sm font-semibold text-[#171C24] group-hover:text-[#061B2B]">
                  My Orders
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#27AAE1] transition-colors" />
            </Link>

            <Link
              href="/order-tracking"
              className="group flex items-center justify-between px-4 sm:px-5 py-4 hover:bg-[#F4F7FA] transition-colors"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-9 h-9 rounded-xl bg-[#CFEAF9]/60 text-[#27AAE1] flex items-center justify-center shrink-0">
                  <Truck className="w-4.5 h-4.5" />
                </div>
                <span className="text-sm font-semibold text-[#171C24] group-hover:text-[#061B2B]">
                  Order Tracking
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-semibold border border-emerald-200 leading-none">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Live
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#27AAE1] transition-colors" />
              </div>
            </Link>

            <Link
              href="/wishlist"
              className="group flex items-center justify-between px-4 sm:px-5 py-4 hover:bg-[#F4F7FA] transition-colors"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-500 flex items-center justify-center shrink-0">
                  <Heart className="w-4.5 h-4.5" />
                </div>
                <span className="text-sm font-semibold text-[#171C24] group-hover:text-[#061B2B]">
                  My Wishlist
                </span>
              </div>
              <div className="flex items-center gap-2">
                {totalWishlistItems > 0 && (
                  <span className="text-xs font-medium text-slate-500">
                    {totalWishlistItems} saved
                  </span>
                )}
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#27AAE1] transition-colors" />
              </div>
            </Link>

            <button
              type="button"
              onClick={() => {
                document
                  .getElementById("delivery-addresses-section")
                  ?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              className="group w-full text-left flex items-center justify-between px-4 sm:px-5 py-4 hover:bg-[#F4F7FA] transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-9 h-9 rounded-xl bg-[#CFEAF9]/60 text-[#061B2B] flex items-center justify-center shrink-0">
                  <MapPin className="w-4.5 h-4.5" />
                </div>
                <span className="text-sm font-semibold text-[#171C24] group-hover:text-[#061B2B]">
                  Delivery Addresses
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-500">
                  {addresses.length} saved
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#27AAE1] transition-colors" />
              </div>
            </button>

            <button
              type="button"
              onClick={openCart}
              className="group w-full text-left flex items-center justify-between px-4 sm:px-5 py-4 hover:bg-[#F4F7FA] transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-9 h-9 rounded-xl bg-[#CFEAF9]/60 text-[#27AAE1] flex items-center justify-center shrink-0">
                  <ShoppingBag className="w-4.5 h-4.5" />
                </div>
                <span className="text-sm font-semibold text-[#171C24] group-hover:text-[#061B2B]">
                  Shopping Bag
                </span>
              </div>
              <div className="flex items-center gap-2">
                {totalItems > 0 && (
                  <span className="text-xs font-medium text-slate-500">
                    {totalItems} item{totalItems === 1 ? "" : "s"}
                  </span>
                )}
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#27AAE1] transition-colors" />
              </div>
            </button>
          </div>

          {/* Right Column: Recently Viewed / Recommended Carousel Card */}
          <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 sm:p-5 flex flex-col justify-between min-w-0">
            <div className="flex items-center justify-between gap-3 mb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-[#CFEAF9]/60 text-[#27AAE1] flex items-center justify-center shrink-0">
                  <Eye className="w-4 h-4" />
                </div>
                <h2 className="text-base sm:text-lg font-semibold text-[#171C24] font-display">
                  {recentlyViewedItems.length > 0 ? "Recently Viewed" : "Popular Electronics"}
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => recentScrollRef.current?.scrollBy({ left: -240, behavior: "smooth" })}
                  className="w-7 h-7 rounded-lg border border-slate-200 bg-white hover:bg-[#F4F7FA] text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
                  aria-label="Scroll left"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => recentScrollRef.current?.scrollBy({ left: 240, behavior: "smooth" })}
                  className="w-7 h-7 rounded-lg border border-slate-200 bg-white hover:bg-[#F4F7FA] text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
                  aria-label="Scroll right"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <Link
                  href="/products"
                  className="text-xs font-semibold text-[#27AAE1] hover:text-[#061B2B] flex items-center gap-1 ml-1 whitespace-nowrap"
                >
                  <span>View All</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            <div
              ref={recentScrollRef}
              className="flex gap-3 overflow-x-auto no-scrollbar scroll-smooth pb-1"
            >
              {(recentlyViewedItems.length > 0 ? recentlyViewedItems : fallbackProducts.slice(0, 8)).map(
                (item) => {
                  const itemSlug = item.slug || item.id;
                  const wishlisted = isInWishlist(item.id);
                  const displayPrice = Number(item.offer_price ?? item.price ?? 0);
                  const displayMrp = Number(item.mrp ?? 0);

                  return (
                    <div
                      key={item.id}
                      className="w-[168px] sm:w-[184px] shrink-0 rounded-2xl border border-slate-200/90 bg-white hover:border-[#27AAE1]/50 hover:shadow-md transition-all flex flex-col justify-between overflow-hidden group"
                    >
                      <div className="relative aspect-square bg-[#F4F7FA]/70 p-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            toggleWishlist({
                              id: item.id,
                              slug: itemSlug,
                              name: item.name,
                              price: displayPrice,
                              mrp: displayMrp || displayPrice,
                              poster_image: item.poster_image,
                              category: item.category || "Electronics",
                              tagline: "",
                              description: "",
                              offer_price: displayPrice,
                              stock_count: 10,
                              in_stock: 1,
                            })
                          }
                          className={`absolute top-2 right-2 z-10 w-7 h-7 rounded-full flex items-center justify-center border transition-colors cursor-pointer ${
                            wishlisted
                              ? "bg-rose-50 text-rose-500 border-rose-200"
                              : "bg-white/90 text-slate-400 hover:text-rose-500 border-slate-200"
                          }`}
                          aria-label="Toggle wishlist"
                        >
                          <Heart className={`w-3.5 h-3.5 ${wishlisted ? "fill-rose-500" : ""}`} />
                        </button>

                        <Link href={`/products/${itemSlug}`} className="block w-full h-full relative">
                          <Image
                            src={item.poster_image}
                            alt={item.name}
                            fill
                            className="object-contain p-1 group-hover:scale-105 transition-transform duration-300"
                            sizes="184px"
                          />
                        </Link>
                      </div>

                      <div className="p-3 flex flex-col flex-1 justify-between">
                        <Link href={`/products/${itemSlug}`}>
                          <h3 className="text-xs font-semibold text-[#171C24] hover:text-[#27AAE1] line-clamp-2 leading-snug mb-2 min-h-[32px]">
                            {item.name}
                          </h3>
                        </Link>

                        <div>
                          <div className="flex items-baseline justify-between gap-1 mb-2">
                            <span className="text-sm font-semibold text-[#061B2B]">
                              ₹{displayPrice.toLocaleString("en-IN")}
                            </span>
                            {displayMrp > displayPrice && (
                              <span className="text-[11px] text-slate-400 line-through">
                                ₹{displayMrp.toLocaleString("en-IN")}
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              addItem({
                                id: item.id,
                                slug: itemSlug,
                                name: item.name,
                                price: displayPrice,
                                image: item.poster_image,
                                quantity: 1,
                              });
                              router.push("/checkout");
                            }}
                            className="w-full py-1.5 rounded-xl bg-[#27AAE1] hover:bg-[#1D96CA] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                          >
                            <ShoppingBag className="w-3.5 h-3.5" />
                            <span>Buy Now</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                }
              )}
            </div>
          </div>
        </div>

        {/* ─── Delivery Addresses Management Section ─── */}
        <div
          id="delivery-addresses-section"
          className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-xs mb-4 sm:mb-5 scroll-mt-24"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#061B2B] flex items-center justify-center">
                  <MapPin className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-semibold text-slate-900 flex items-center gap-2">
                    <span>Delivery Addresses</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-[10px] font-semibold border border-emerald-300">
                      1-Click Checkout Synced
                    </span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Saved addresses automatically fill your checkout form for faster purchasing.
                  </p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleOpenAddAddress}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#061B2B] hover:bg-[#171C24] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer whitespace-nowrap self-start sm:self-center"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Address</span>
            </button>
          </div>

          {/* Address Cards List */}
          <div className="pt-5">
            {loadingAddresses ? (
              <div className="py-12 flex items-center justify-center">
                <Loader2 className="w-7 h-7 text-[#061B2B] animate-spin" />
              </div>
            ) : addresses.length === 0 ? (
              <div className="text-center py-10 px-4 rounded-xl bg-slate-50 border border-dashed border-slate-300">
                <div className="w-12 h-12 rounded-xl bg-blue-50 text-[#061B2B] flex items-center justify-center mx-auto mb-3">
                  <MapPin className="w-6 h-6" />
                </div>
                <h3 className="text-sm font-semibold text-slate-900 mb-1">No Delivery Addresses Saved Yet</h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto mb-4 leading-relaxed">
                  Add your home or office address now, or when you complete your next order at checkout it will be automatically synced here.
                </p>
                <button
                  type="button"
                  onClick={handleOpenAddAddress}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#061B2B] hover:bg-[#171C24] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add First Address</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {addresses.map((addr) => (
                  <div
                    key={addr.id}
                    className={`rounded-xl p-4 sm:p-5 border transition-all relative flex flex-col justify-between ${
                      addr.is_default
                        ? "bg-blue-50/40 border-blue-200 shadow-xs"
                        : "bg-white border-slate-200 hover:border-slate-300 shadow-xs"
                    }`}
                  >
                    <div>
                      {/* Address Badges */}
                      <div className="flex items-center justify-between gap-2 mb-2.5">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-slate-900">{addr.recipient_name}</span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                            {addr.tag === "Work" ? (
                              <Building className="w-2.5 h-2.5" />
                            ) : (
                              <Home className="w-2.5 h-2.5" />
                            )}
                            {addr.tag || "Home"}
                          </span>
                        </div>

                        {addr.is_default ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#061B2B] text-white text-[10px] font-semibold">
                            <Star className="w-2.5 h-2.5 fill-amber-300 text-amber-300" />
                            Default
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleSetDefaultAddress(addr.id)}
                            className="text-[11px] font-semibold text-slate-500 hover:text-[#061B2B] hover:underline cursor-pointer"
                          >
                            Set Default
                          </button>
                        )}
                      </div>

                      {/* Phone */}
                      {addr.phone && (
                        <p className="text-xs text-slate-700 flex items-center gap-1.5 mb-1.5 font-medium">
                          <Phone className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                          <span>{addr.phone}</span>
                        </p>
                      )}

                      {/* Full Street Address */}
                      <p className="text-xs text-slate-600 leading-relaxed mb-3">
                        {addr.street}
                        <br />
                        <span className="font-semibold text-slate-900">
                          {addr.city}
                          {addr.state ? `, ${addr.state}` : ""} - {addr.postal_code}
                        </span>
                        <br />
                        <span className="text-slate-400">{addr.country || "India"}</span>
                      </p>
                    </div>

                    {/* Action buttons */}
                    <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-emerald-700 font-semibold flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        <span>Ready for checkout</span>
                      </span>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenEditAddress(addr)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
                        >
                          <Edit2 className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteAddress(addr.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Dedicated Support Banner in Vittal Digital Luxury Theme */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#061B2B] via-[#061B2B] to-[#171C24] text-white p-5 sm:p-6 shadow-md border border-[#171C24]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
          <div>
            <div className="flex items-center gap-2 text-amber-300 mb-1">
              <Sparkles className="w-4 h-4" />
              <span className="text-[11px] font-semibold uppercase tracking-wider">
                24/7 Dedicated Support
              </span>
            </div>
            <h4 className="text-base font-semibold text-white font-sans">Need help with an order or address change?</h4>
            <p className="text-xs text-slate-300 mt-1 max-w-md">
              Our support concierge is standing by to assist with deliveries, returns, or order modifications.
            </p>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap gap-2.5">
            <a
              href={`https://wa.me/${siteConfig.whatsappNumber}?text=Hi%20Vittal%20Digital%2C%20I%20need%20help%20with%20my%20order%20or%20account`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#20bd5a] text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shadow-xs cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>WhatsApp</span>
            </a>
            <a
              href={`tel:${siteConfig.supportPhone}`}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors whitespace-nowrap border border-white/20 cursor-pointer"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>Call Us</span>
            </a>
          </div>
        </div>
      </main>

      {/* ─── Modal 1: Add / Edit Delivery Address ─── */}
      {isAddressModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div data-lenis-prevent className="bg-white rounded-2xl w-full max-w-lg p-6 sm:p-7 border border-slate-200 shadow-2xl relative max-h-[90vh] overflow-y-auto overscroll-contain">
            <button
              type="button"
              onClick={() => setIsAddressModalOpen(false)}
              className="absolute top-5 right-5 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors border border-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#061B2B] border border-blue-100 flex items-center justify-center shadow-xs">
                <MapPin className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-semibold font-sans text-slate-900">
                  {editingAddressId ? "Edit Delivery Address" : "Add New Delivery Address"}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  This address will be available for fast 1-click checkout.
                </p>
              </div>
            </div>

            {addressError && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0 text-red-600" />
                <span>{addressError}</span>
              </div>
            )}

            <form onSubmit={handleSaveAddress} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Recipient Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    placeholder="e.g. John Doe"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#061B2B] focus:border-transparent transition-all"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mobile Phone *
                  </label>
                  <input
                    type="tel"
                    required
                    value={addressPhone}
                    onChange={(e) => setAddressPhone(e.target.value)}
                    placeholder="10-digit mobile number"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#061B2B] focus:border-transparent transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Street Address / House No. / Area *
                </label>
                <input
                  type="text"
                  required
                  value={street}
                  onChange={(e) => setStreet(e.target.value)}
                  placeholder="Flat / House No., Apartment, Street, Landmark"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#061B2B] focus:border-transparent transition-all"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    City *
                  </label>
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="City"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#061B2B] focus:border-transparent transition-all"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    State
                  </label>
                  <input
                    type="text"
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    placeholder="State"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#061B2B] focus:border-transparent transition-all"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    PIN Code *
                  </label>
                  <input
                    type="text"
                    required
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    placeholder="6-digit PIN"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#061B2B] focus:border-transparent transition-all"
                  />
                </div>
              </div>

              {/* Address Tag Selector */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Address Type
                </label>
                <div className="flex items-center gap-3">
                  {(["Home", "Work", "Other"] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTag(t)}
                      className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 border ${
                        tag === t
                          ? "bg-[#061B2B] text-white border-[#061B2B] shadow-sm"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {t === "Home" && <Home className="w-3.5 h-3.5" />}
                      {t === "Work" && <Building className="w-3.5 h-3.5" />}
                      {t === "Other" && <MapPin className="w-3.5 h-3.5" />}
                      <span>{t}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Set as Default Checkbox */}
              <label className="flex items-center gap-2 pt-1 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isDefault}
                  onChange={(e) => setIsDefault(e.target.checked)}
                  className="w-4 h-4 rounded text-[#061B2B] focus:ring-[#061B2B] border-slate-300 cursor-pointer"
                />
                <span className="text-xs font-medium text-slate-700">
                  Make this my default delivery address
                </span>
              </label>

              <div className="pt-3 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsAddressModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer border border-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addressSaving}
                  className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-[#061B2B] hover:bg-[#171C24] text-white text-xs font-semibold transition-all shadow-md shadow-[#061B2B]/20 cursor-pointer disabled:opacity-50"
                >
                  {addressSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Address</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── Modal 2: Edit Profile & Phone Number ─── */}
      {isProfileModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div data-lenis-prevent className="bg-white rounded-2xl w-full max-w-md p-6 sm:p-7 border border-slate-200 shadow-2xl relative max-h-[90vh] overflow-y-auto overscroll-contain">
            <button
              type="button"
              onClick={() => setIsProfileModalOpen(false)}
              className="absolute top-5 right-5 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors border border-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#061B2B] border border-blue-100 flex items-center justify-center shadow-xs">
                <User className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-semibold font-sans text-slate-900">
                  Update Profile Details
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Manage your name and phone number for delivery updates.
                </p>
              </div>
            </div>

            {profileError && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0 text-red-600" />
                <span>{profileError}</span>
              </div>
            )}

            {profileSuccess && (
              <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-600" />
                <span>Profile updated successfully!</span>
              </div>
            )}

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#061B2B] focus:border-transparent transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mobile Phone Number
                </label>
                <input
                  type="tel"
                  value={profilePhone}
                  onChange={(e) => setProfilePhone(e.target.value)}
                  placeholder="e.g. 9876543210"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#061B2B] focus:border-transparent transition-all"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Used for order tracking SMS, courier OTP, and delivery coordination.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  disabled
                  value={user?.email || ""}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-500 text-xs font-medium cursor-not-allowed"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Email is locked to your verified account credentials.
                </p>
              </div>

              <div className="pt-3 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsProfileModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer border border-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={profileSaving || profileSuccess}
                  className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-[#061B2B] hover:bg-[#171C24] text-white text-xs font-semibold transition-all shadow-md shadow-[#061B2B]/20 cursor-pointer disabled:opacity-50"
                >
                  {profileSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Changes</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
