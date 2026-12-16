"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, usePathname } from "next/navigation";
import {
  Search,
  User,
  Heart,
  ShoppingBag,
  Menu,
  X,
  MapPin,
  ChevronDown,
  Truck,
  Headphones,
  Laptop,
  Smartphone,
  Watch,
  Tablet,
  Camera,
  Gamepad2,
  Plug,
  ShieldCheck,
  BadgeCheck,
  ArrowRight,
  Clock,
  Mail,
} from "lucide-react";
import { useCart } from "@/context/CartContext";
import { useAuth } from "@/context/AuthContext";
import { useSearch } from "@/context/SearchContext";
import { useWishlist } from "@/context/WishlistContext";
import { siteConfig } from "@/config/siteConfig";
import { useRecentlyViewed, addRecentlyViewed } from "@/lib/recentlyViewed";
import { DEFAULT_PRODUCTS } from "@/data/zupeProducts";
import {
  useSyncedStoreCategories,
  renderIconOrCustom,
  resolveCategoryHref,
  resolveCategoryQueryValue,
  isAllCategoryItem,
} from "@/components/CategoryPills";

export function Navbar() {
  const router = useRouter();
  const pathname = usePathname();
  const { totalItems, subtotal, openCart } = useCart();
  const { isAuthenticated, openAuthModal } = useAuth();
  const { openSearch } = useSearch();
  const { totalWishlistItems } = useWishlist();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [departmentOpen, setDepartmentOpen] = useState(false);
  const [searchCategory, setSearchCategory] = useState("All Categories");
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [recentlyViewedOpen, setRecentlyViewedOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const { items: recentlyViewedItems, clear: clearRecentlyViewedItems } = useRecentlyViewed();

  useEffect(() => {
    const handleScroll = () => {
      const y = window.scrollY;
      setIsScrolled((prev) => (prev ? y > 10 : y > 40));
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const departmentRef = useRef<HTMLDivElement>(null);
  const categorySelectRef = useRef<HTMLDivElement>(null);
  const recentlyViewedRef = useRef<HTMLDivElement>(null);

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (departmentRef.current && !departmentRef.current.contains(target)) {
        setDepartmentOpen(false);
      }
      if (categorySelectRef.current && !categorySelectRef.current.contains(target)) {
        setCategoryDropdownOpen(false);
      }
      if (recentlyViewedRef.current && !recentlyViewedRef.current.contains(target)) {
        setRecentlyViewedOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleAccountClick = (e: React.MouseEvent) => {
    e.preventDefault();
    if (isAuthenticated) {
      router.push("/account");
    } else {
      openAuthModal("login");
    }
  };

  const syncedCategories = useSyncedStoreCategories();
  const navbarDepartments = React.useMemo(
    () =>
      syncedCategories.filter(
        (c) => c.active !== false && c.showInNavbar !== false && !isAllCategoryItem(c)
      ),
    [syncedCategories]
  );

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchInput.trim()) {
      const matched = navbarDepartments.find((d) => d.name === searchCategory);
      const queryVal = matched ? resolveCategoryQueryValue(matched) : searchCategory;
      const catParam =
        searchCategory !== "All Categories"
          ? `&category=${encodeURIComponent(queryVal)}`
          : "";
      router.push(`/products?search=${encodeURIComponent(searchInput.trim())}${catParam}`);
    } else {
      openSearch();
    }
  };

  const categoriesList = React.useMemo(
    () => ["All Categories", ...navbarDepartments.map((d) => d.name)],
    [navbarDepartments]
  );

  return (
    <header className="sticky top-0 z-50 w-full bg-white font-sans">
      {/* =================================================================== */}
      {/* TIER 1: TOP ANNOUNCEMENT & TRUST BAR (White/Off-white)              */}
      {/* =================================================================== */}
      <div
        className={`bg-[#FFFFFF] text-slate-600 text-[10px] sm:text-[11px] px-4 sm:px-6 lg:px-8 overflow-hidden transition-all duration-300 ease-in-out ${
          isScrolled
            ? "max-h-0 py-0 opacity-0 border-b-0"
            : "max-h-12 py-1 opacity-100 border-b border-slate-200"
        }`}
      >
        <div className="max-w-[1680px] mx-auto flex items-center justify-between">
          {/* Left Trust Badges */}
          <div className="flex items-center gap-2 sm:gap-3">
            <span className="flex items-center gap-1.5 font-medium text-slate-700">
              <BadgeCheck className="w-3 h-3 text-[#27AAE1]" />
              <span>100% Genuine Products</span>
            </span>
            <span className="text-slate-300">|</span>
            <span className="flex items-center gap-1.5 font-medium text-slate-700">
              <Truck className="w-3 h-3 text-emerald-600" />
              <span>Express Delivery</span>
            </span>
            <span className="hidden md:inline text-slate-300">|</span>
            <span className="hidden md:flex items-center gap-1.5 font-medium text-slate-700">
              <ShieldCheck className="w-3 h-3 text-[#061B2B]" />
              <span>Warranty Across India</span>
            </span>
          </div>

          {/* Right Links */}
          <div className="flex items-center gap-2 sm:gap-4 font-medium text-slate-600">
            <span className="hidden sm:inline text-slate-700">
              Free Express Delivery on Orders Above ₹2,999
            </span>
            <span className="hidden sm:inline text-slate-300">|</span>
            <Link
              href="/order-tracking"
              className="hover:text-[#27AAE1] transition-colors flex items-center gap-1"
            >
              <span>Track Order</span>
            </Link>
            <span className="text-slate-300">|</span>
            <a
              href={`https://wa.me/${siteConfig.whatsappNumber}?text=Hi%2C%20I%20need%20help%20with%20Vittal%20Digital`}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#27AAE1] transition-colors flex items-center gap-1"
            >
              <span>Help</span>
            </a>
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* TIER 2: MAIN BRAND HEADER (Logo, Primary Nav, Contact, User Items)  */}
      {/* =================================================================== */}
      <div className="bg-white border-b border-slate-200/70 py-1.5 sm:py-2 px-4 sm:px-6 lg:px-8">
        <div className="max-w-[1680px] mx-auto flex items-center justify-between gap-4">
          {/* Mobile menu button + Brand Logo */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-slate-700 hover:text-slate-900 rounded-lg hover:bg-slate-100"
              aria-label="Open mobile menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <Link href="/" className="flex items-center gap-2 group">
              <div className="relative h-8 sm:h-9 w-36 sm:w-44">
                <Image
                  src="/vittal-digital-logo.png"
                  alt="Vittal Digital"
                  fill
                  className="object-contain object-left"
                  priority
                />
              </div>
            </Link>
          </div>

          {/* Desktop Navigation Links */}
          <nav className="hidden lg:flex items-center gap-6 text-xs sm:text-sm font-semibold text-[#171C24]">
            <Link
              href="/"
              className={`transition-colors ${
                pathname === "/" ? "text-[#27AAE1] font-semibold" : "hover:text-[#27AAE1]"
              }`}
            >
              Home
            </Link>
            <Link
              href="/products"
              className="hover:text-[#27AAE1] transition-colors flex items-center gap-1"
            >
              <span>Shop</span>
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </Link>
            <Link
              href="/about"
              className={`transition-colors ${
                pathname === "/about" ? "text-[#27AAE1] font-semibold" : "hover:text-[#27AAE1]"
              }`}
            >
              About
            </Link>
            <Link
              href="/contact"
              className={`transition-colors ${
                pathname === "/contact" ? "text-[#27AAE1] font-semibold" : "hover:text-[#27AAE1]"
              }`}
            >
              Contact
            </Link>
          </nav>

          {/* User & Support Actions */}
          <div className="flex items-center gap-2.5 sm:gap-5 shrink-0">
            {/* Wishlist */}
            <Link
              href="/wishlist"
              className="hidden sm:flex items-center gap-1.5 text-[#171C24] hover:text-[#27AAE1] transition-colors group"
              aria-label="Wishlist"
            >
              <div className="relative">
                <Heart className="w-4.5 h-4.5 text-[#171C24] group-hover:text-[#27AAE1] transition-colors" />
                {totalWishlistItems > 0 && (
                  <span className="absolute -top-1.5 -right-2 bg-[#27AAE1] text-white text-[9px] font-semibold rounded-full w-4 h-4 flex items-center justify-center">
                    {totalWishlistItems}
                  </span>
                )}
              </div>
              <div className="text-left text-xs font-semibold leading-tight">
                <span className="block text-slate-400 text-[9px]">Wishlist</span>
                <span className="block text-[#171C24] font-semibold">({totalWishlistItems})</span>
              </div>
            </Link>

            {/* Account */}
            <button
              onClick={handleAccountClick}
              className="hidden sm:flex items-center gap-1.5 text-[#171C24] hover:text-[#27AAE1] transition-colors group"
              aria-label="Account"
            >
              <div className="w-7.5 h-7.5 rounded-full bg-[#F4F7FA] group-hover:bg-[#CFEAF9] flex items-center justify-center text-[#061B2B] group-hover:text-[#061B2B] transition-colors">
                <User className="w-4 h-4" />
              </div>
              <div className="text-left text-xs font-semibold leading-tight">
                <span className="block text-slate-400 text-[9px]">Account</span>
                <span className="block text-[#171C24] font-semibold">
                  {isAuthenticated ? "My Profile" : "Sign In"}
                </span>
              </div>
            </button>

            {/* Cart Button with Vittal Blue Badge & Total */}
            <button
              onClick={openCart}
              className="flex items-center gap-2 p-1 sm:px-2.5 sm:py-1 rounded-lg hover:bg-[#F4F7FA] transition-colors group cursor-pointer"
              aria-label="View Shopping Cart"
            >
              <div className="relative">
                <div className="w-8 h-8 rounded-full bg-[#CFEAF9]/70 group-hover:bg-[#CFEAF9] flex items-center justify-center transition-colors">
                  <ShoppingBag className="w-4.5 h-4.5 text-[#061B2B]" />
                </div>
                <span className="absolute -top-1 -right-1 bg-[#27AAE1] text-white text-[9px] font-semibold rounded-full min-w-[17px] h-[17px] px-1 flex items-center justify-center border-2 border-white shadow-xs">
                  {totalItems}
                </span>
              </div>
              <div className="hidden sm:block text-left text-xs leading-tight">
                <span className="block text-slate-400 text-[9px] font-medium">Cart</span>
                <span className="block text-[#061B2B] font-semibold">
                  ₹{subtotal.toLocaleString("en-IN")}
                </span>
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* TIER 3: UTILITY BAR (Midnight Navy #061B2B with Curved Edge Style)  */}
      {/* =================================================================== */}
      <div className="bg-white py-1.5 px-4 sm:px-6 lg:px-8">
        <div className="max-w-[1680px] mx-auto bg-[#061B2B] text-white rounded-xl sm:rounded-2xl px-3 sm:px-4 py-1.5 shadow-md flex items-center justify-between gap-3 sm:gap-4">
          {/* Shop by Department Dropdown */}
          <div className="relative shrink-0" ref={departmentRef}>
            <button
              onClick={() => setDepartmentOpen((prev) => !prev)}
              className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 bg-white/10 hover:bg-white/15 active:bg-white/20 text-white rounded-lg sm:rounded-xl font-semibold text-xs sm:text-sm transition-colors border border-white/15 shrink-0"
            >
              <Menu className="w-3.5 h-3.5 text-[#27AAE1]" />
              <span className="tracking-wide md:hidden">Categories</span>
              <span className="tracking-wide hidden md:inline">Shop by Department</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform text-white/80 ${
                  departmentOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {/* Department Dropdown Menu */}
            {departmentOpen && (
              <div className="absolute top-full left-0 mt-2 w-64 bg-white text-slate-800 rounded-2xl shadow-2xl border border-slate-200 py-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                <div className="px-4 py-2 border-b border-slate-100 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  All Departments
                </div>
                {navbarDepartments.map((dep) => (
                  <Link
                    key={dep.id || dep.name}
                    href={resolveCategoryHref(dep)}
                    onClick={() => setDepartmentOpen(false)}
                    className="flex items-center justify-between px-4 py-2 text-slate-700 hover:bg-[#CFEAF9]/50 hover:text-[#061B2B] text-xs font-semibold transition-colors"
                  >
                    <span className="flex items-center gap-3">
                      <span className="w-4 h-4 flex items-center justify-center [&>svg]:w-4 [&>svg]:h-4 text-[#27AAE1]">
                        {renderIconOrCustom({
                          iconName: dep.icon,
                          customIcon: dep.customIcon,
                          iconSize: dep.iconSize || 85,
                          fallbackName: dep.name,
                        })}
                      </span>
                      <span>{dep.name}</span>
                    </span>
                    <ArrowRight className="w-3 h-3 text-slate-400" />
                  </Link>
                ))}
                <div className="border-t border-slate-100 mt-2 pt-2 px-4 pb-1">
                  <Link
                    href="/products"
                    onClick={() => setDepartmentOpen(false)}
                    className="text-xs font-semibold text-[#27AAE1] hover:underline flex items-center gap-1"
                  >
                    View All Products →
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* Integrated Search Bar with Rounded Card Edges & Yellow Action Button */}
          <form
            onSubmit={handleSearchSubmit}
            className="flex-1 max-w-3xl flex items-center bg-white rounded-lg sm:rounded-xl overflow-hidden shadow-inner border border-white/20 h-8 sm:h-auto"
          >
            {/* Category Dropdown Pill */}
            <div className="relative shrink-0 hidden md:block" ref={categorySelectRef}>
              <button
                type="button"
                onClick={() => setCategoryDropdownOpen((prev) => !prev)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200/80 border-r border-slate-200 transition-colors h-full"
              >
                <span className="max-w-[110px] truncate">{searchCategory}</span>
                <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
              </button>

              {categoryDropdownOpen && (
                <div className="absolute top-full left-0 mt-1 w-52 bg-white text-slate-800 rounded-xl shadow-xl border border-slate-200 py-1.5 z-50">
                  {categoriesList.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setSearchCategory(cat);
                        setCategoryDropdownOpen(false);
                      }}
                      className={`w-full text-left px-3 py-1.5 text-xs font-medium hover:bg-[#CFEAF9]/50 hover:text-[#061B2B] transition-colors ${
                        searchCategory === cat ? "font-semibold text-[#061B2B] bg-[#CFEAF9]/60" : ""
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Input field */}
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search for electronics, gadgets, accessories..."
              className="flex-1 px-2.5 sm:px-3.5 py-1 sm:py-1.5 text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none min-w-0"
            />

            {/* Vittal Blue Search Button */}
            <button
              type="submit"
              className="bg-[#27AAE1] hover:bg-[#1D96CA] active:bg-[#167EAD] text-white px-2.5 sm:px-3.5 py-1.5 sm:py-2 transition-colors flex items-center justify-center shrink-0 cursor-pointer"
              aria-label="Search"
            >
              <Search className="w-4 h-4 stroke-[2.5]" />
            </button>
          </form>

          {/* Right Utility: Recently Viewed & Order Status */}
          <div className="hidden lg:flex items-center gap-4 text-xs font-semibold text-white/90">
            {/* Recently Viewed Dropdown */}
            <div className="relative" ref={recentlyViewedRef}>
              <button
                onClick={() => setRecentlyViewedOpen((prev) => !prev)}
                className="flex items-center gap-1.5 hover:text-[#5CC9FF] transition-colors cursor-pointer"
                aria-label="Toggle Recently Viewed Products"
              >
                <span>Recently Viewed</span>
                {recentlyViewedItems.length > 0 && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#27AAE1] inline-block" />
                )}
                <ChevronDown className="w-3 h-3 text-white/70" />
              </button>

              {recentlyViewedOpen && (
                <div className="absolute right-0 top-full mt-2 w-80 sm:w-88 bg-white text-slate-800 rounded-2xl shadow-2xl border border-slate-200/90 p-3.5 z-50 animate-in fade-in slide-in-from-top-1 duration-150">
                  {/* Dropdown Header */}
                  <div className="flex items-center justify-between pb-2.5 mb-2 border-b border-slate-100">
                    <div className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#27AAE1]" />
                      <span className="text-[11px] font-semibold text-slate-900 tracking-wide uppercase">
                        Recently Viewed {recentlyViewedItems.length > 0 && `(${recentlyViewedItems.length})`}
                      </span>
                    </div>
                    {recentlyViewedItems.length > 0 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          clearRecentlyViewedItems();
                        }}
                        className="text-[10px] font-medium text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                      >
                        Clear All
                      </button>
                    )}
                  </div>

                  {/* Dropdown Body */}
                  {recentlyViewedItems.length > 0 ? (
                    <div className="max-h-[340px] overflow-y-auto space-y-1.5 pr-0.5 divide-y divide-slate-100/70">
                      {recentlyViewedItems.map((item) => (
                        <Link
                          key={item.id}
                          href={`/products/${item.id || item.slug}`}
                          onClick={() => setRecentlyViewedOpen(false)}
                          className="pt-1.5 first:pt-0 block group"
                        >
                          <div className="flex items-center gap-3 p-1.5 rounded-xl hover:bg-slate-50 transition-colors">
                            <div className="w-12 h-12 rounded-lg bg-slate-50 border border-slate-200/80 p-1 shrink-0 flex items-center justify-center overflow-hidden">
                              <img
                                src={item.poster_image || "/vittal-digital-logo.png"}
                                alt={item.name}
                                className="w-full h-full object-contain group-hover:scale-105 transition-transform"
                                onError={(e) => {
                                  (e.currentTarget as HTMLImageElement).src = "/vittal-digital-logo.png";
                                }}
                              />
                            </div>
                            <div className="flex-1 min-w-0">
                              <h5 className="text-xs font-semibold text-slate-900 group-hover:text-[#27AAE1] transition-colors truncate">
                                {item.name}
                              </h5>
                              <p className="text-[10px] text-slate-400 truncate mt-0.5">
                                {item.category || "Flagship Electronics"}
                              </p>
                              <div className="flex items-center gap-1.5 mt-1">
                                <span className="text-xs font-semibold text-[#061B2B]">
                                  ₹{item.price.toLocaleString("en-IN")}
                                </span>
                                {item.mrp && item.mrp > item.price && (
                                  <span className="text-[10px] text-slate-400 line-through">
                                    ₹{item.mrp.toLocaleString("en-IN")}
                                  </span>
                                )}
                              </div>
                            </div>
                            <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-[#27AAE1] group-hover:translate-x-0.5 transition-all shrink-0" />
                          </div>
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <div className="py-3 text-center">
                      <div className="w-10 h-10 rounded-full bg-[#CFEAF9]/55 border border-[#CFEAF9] flex items-center justify-center mx-auto mb-2 text-[#061B2B]">
                        <Clock className="w-5 h-5" />
                      </div>
                      <p className="text-xs font-semibold text-slate-800">
                        No recently viewed items yet.
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Items you browse will show up here for quick access.
                      </p>

                      {/* Popular Right Now Recommendations */}
                      <div className="mt-3 pt-3 border-t border-slate-100 text-left">
                        <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block mb-2">
                          Popular Right Now
                        </span>
                        <div className="space-y-1.5">
                          {DEFAULT_PRODUCTS.slice(0, 2).map((pop) => (
                            <Link
                              key={pop.id}
                              href={`/products/${pop.id}`}
                              onClick={() => {
                                addRecentlyViewed(pop);
                                setRecentlyViewedOpen(false);
                              }}
                              className="flex items-center gap-2.5 p-1.5 rounded-lg hover:bg-slate-50 transition-colors group"
                            >
                              <div className="w-9 h-9 rounded-md bg-slate-50 border border-slate-200/80 p-0.5 shrink-0 flex items-center justify-center overflow-hidden">
                                <img
                                  src={pop.poster_image}
                                  alt={pop.name}
                                  className="w-full h-full object-contain"
                                />
                              </div>
                              <div className="flex-1 min-w-0">
                                <span className="block text-[11px] font-semibold text-slate-900 group-hover:text-[#27AAE1] truncate">
                                  {pop.name}
                                </span>
                                <span className="text-[10px] font-semibold text-[#061B2B]">
                                  ₹{pop.price.toLocaleString("en-IN")}
                                </span>
                              </div>
                            </Link>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Dropdown Footer */}
                  <div className="pt-2.5 mt-2 border-t border-slate-100">
                    <Link
                      href="/products"
                      onClick={() => setRecentlyViewedOpen(false)}
                      className="flex items-center justify-center gap-1.5 text-center text-xs font-semibold text-[#061B2B] hover:text-[#27AAE1] py-1 transition-colors"
                    >
                      <span>Explore All Products</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              )}
            </div>

            <span className="text-white/20">|</span>

            {/* Order Status */}
            <Link
              href="/order-tracking"
              className="flex items-center gap-1.5 hover:text-[#5CC9FF] transition-colors"
            >
              <span>Order Status</span>
              <ChevronDown className="w-3 h-3 text-white/70" />
            </Link>
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* MOBILE DRAWER / SLIDE-OUT MENU                                      */}
      {/* =================================================================== */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />

          {/* Drawer content */}
          <div className="fixed inset-y-0 left-0 w-[85%] max-w-sm bg-white shadow-2xl flex flex-col z-50 overflow-y-auto">
            {/* Header */}
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="relative h-9 w-36">
                <Image
                  src="/vittal-digital-logo.png"
                  alt="Vittal Digital"
                  fill
                  className="object-contain object-left"
                />
              </div>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Navigation links */}
            <div className="p-4 space-y-4 flex-1">
              {/* Primary links */}
              <div className="space-y-1">
                <Link
                  href="/"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block px-3 py-2 rounded-lg text-sm font-semibold text-[#061B2B] bg-[#CFEAF9]/50"
                >
                  Home
                </Link>
                <Link
                  href="/products"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block px-3 py-2 rounded-lg text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Shop All Products
                </Link>
                <Link
                  href="/about"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`block px-3 py-2 rounded-lg text-sm font-semibold transition-colors ${
                    pathname === "/about"
                      ? "text-[#061B2B] bg-[#CFEAF9]/50 font-semibold"
                      : "text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  About Vittal Digital
                </Link>
                <Link
                  href="/contact"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`block px-3 py-2 rounded-lg text-sm font-semibold transition-colors ${
                    pathname === "/contact"
                      ? "text-[#061B2B] bg-[#CFEAF9]/50 font-semibold"
                      : "text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  Contact Us &amp; Support
                </Link>
                <Link
                  href="/order-tracking"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block px-3 py-2 rounded-lg text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Track Order / Status
                </Link>
                <Link
                  href="/wishlist"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block px-3 py-2 rounded-lg text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  My Wishlist ({totalWishlistItems})
                </Link>
                <button
                  onClick={(e) => {
                    setMobileMenuOpen(false);
                    handleAccountClick(e);
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {isAuthenticated ? "My Account" : "Sign In / Register"}
                </button>
              </div>

              {/* Departments */}
              <div className="border-t border-slate-200 pt-3">
                <p className="px-3 text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Shop By Department
                </p>
                <div className="space-y-1">
                  {navbarDepartments.map((dep) => (
                    <Link
                      key={dep.id || dep.name}
                      href={resolveCategoryHref(dep)}
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-semibold text-slate-700 hover:bg-[#CFEAF9]/40 hover:text-[#061B2B]"
                    >
                      <span className="w-4 h-4 flex items-center justify-center [&>svg]:w-4 [&>svg]:h-4 text-[#27AAE1]">
                        {renderIconOrCustom({
                          iconName: dep.icon,
                          customIcon: dep.customIcon,
                          iconSize: dep.iconSize || 85,
                          fallbackName: dep.name,
                        })}
                      </span>
                      <span>{dep.name}</span>
                    </Link>
                  ))}
                </div>
              </div>

              {/* Customer Support */}
              <div className="border-t border-slate-200 pt-3 space-y-2">
                <a
                  href="mailto:support@vittaldigital.com"
                  className="flex items-center gap-3 p-3 rounded-xl bg-[#CFEAF9]/40 hover:bg-[#CFEAF9]/70 transition-colors"
                >
                  <Mail className="w-5 h-5 text-[#061B2B] shrink-0" />
                  <div className="truncate">
                    <span className="block text-[10px] text-[#061B2B] font-semibold uppercase tracking-wider">
                      Email Support
                    </span>
                    <span className="block text-xs font-semibold text-slate-900 truncate">
                      support@vittaldigital.com
                    </span>
                  </div>
                </a>

                <a
                  href={`https://wa.me/${siteConfig.whatsappNumber}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-3 p-3 rounded-xl bg-emerald-50/70 hover:bg-emerald-100/70 transition-colors"
                >
                  <Headphones className="w-5 h-5 text-emerald-700 shrink-0" />
                  <div>
                    <span className="block text-[10px] text-emerald-900 font-semibold uppercase tracking-wider">
                      WhatsApp Support
                    </span>
                    <span className="block text-xs font-semibold text-slate-900">
                      +91 9744 17 5000
                    </span>
                  </div>
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
