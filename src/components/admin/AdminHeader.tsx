"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Search,
  Calendar,
  Bell,
  ChevronDown,
  Menu,
  ExternalLink,
  RefreshCw,
  X,
  AlertTriangle,
  RotateCcw,
  ShoppingBag,
  CheckCircle2,
  Truck,
  Sun,
  Moon,
} from "lucide-react";
import { useAdminTheme } from "@/context/AdminThemeContext";

interface AdminHeaderProps {
  onOpenMobile?: () => void;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  selectedRange?: string;
  onRangeChange?: (range: string) => void;
}

interface AdminAlert {
  id: string;
  type: "wallet" | "ndr" | "pickup_exception" | "new_order";
  title: string;
  description: string;
  time: string;
  href: string;
}

export default function AdminHeader({
  onOpenMobile,
  onRefresh,
  isRefreshing = false,
  selectedRange: externalRange,
  onRangeChange,
}: AdminHeaderProps) {
  const router = useRouter();
  const { theme, toggleTheme } = useAdminTheme();
  const [searchQuery, setSearchQuery] = useState("");
  const [internalRange, setInternalRange] = useState("This Month");
  const selectedRange = externalRange || internalRange;
  const [showRangeDropdown, setShowRangeDropdown] = useState(false);
  const [showAdminUserDropdown, setShowAdminUserDropdown] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);

  const [alerts, setAlerts] = useState<AdminAlert[]>([]);
  const [alertsLoading, setAlertsLoading] = useState(true);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  useEffect(() => {
    if (!onOpenMobile) return;
    const handler = () => onOpenMobile();
    window.addEventListener("zupe-open-mobile-sidebar", handler);
    return () => window.removeEventListener("zupe-open-mobile-sidebar", handler);
  }, [onOpenMobile]);

  const fetchAlerts = async () => {
    try {
      const res = await fetch("/api/admin/notifications", { cache: "no-store" });
      const data = await res.json();
      if (data.success && Array.isArray(data.alerts)) {
        setAlerts(data.alerts);
      }
    } catch {
      // ignore transient errors
    } finally {
      setAlertsLoading(false);
    }
  };

  useEffect(() => {
    fetchAlerts();
  }, []);

  const notifRef = useRef<HTMLDivElement>(null);
  const userRef = useRef<HTMLDivElement>(null);
  const rangeRef = useRef<HTMLDivElement>(null);

  // Close dropdowns on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setShowNotifications(false);
      }
      if (userRef.current && !userRef.current.contains(event.target as Node)) {
        setShowAdminUserDropdown(false);
      }
      if (rangeRef.current && !rangeRef.current.contains(event.target as Node)) {
        setShowRangeDropdown(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    router.push(`/admin/orders?search=${encodeURIComponent(searchQuery.trim())}`);
  };

  const dateOptions = [
    "Today",
    "Yesterday",
    "Last 7 Days",
    "This Month",
    "Last Month",
    "This Year",
    "All Time",
  ];

  return (
    <header className="bg-white/95 backdrop-blur-md border-b border-slate-200/80 sticky top-0 z-30">
      <div className="h-14 sm:h-16 flex items-center justify-between px-3 sm:px-6">
      {/* Left: Mobile hamburger & Global Search */}
      <div className="flex items-center gap-2 sm:gap-3 flex-1 max-w-xl">
        <button
          onClick={onOpenMobile}
          className="lg:hidden p-1.5 sm:p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
          aria-label="Open sidebar"
        >
          <Menu className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => setMobileSearchOpen((v) => !v)}
          className="sm:hidden p-1.5 rounded-lg text-slate-500 hover:text-[#FF7A00] hover:bg-orange-50 transition-colors"
          aria-label="Toggle search"
        >
          <Search className="w-4 h-4" />
        </button>

        <form onSubmit={handleSearch} className="relative w-full max-w-md hidden sm:block">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search orders, customers, AWB..."
            className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00] transition-all"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5 rounded-full hover:bg-slate-200/60"
              aria-label="Clear admin search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </form>
      </div>

      {/* Right Controls: Date Picker, Notifications, User Profile */}
      <div className="flex items-center gap-1.5 sm:gap-4">
        {onRefresh && (
          <button
            onClick={onRefresh}
            disabled={isRefreshing}
            className="p-1.5 sm:p-2 text-slate-500 hover:text-[#FF7A00] hover:bg-orange-50 rounded-xl transition-all"
            title="Refresh ERP Data"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? "animate-spin text-[#FF7A00]" : ""}`} />
          </button>
        )}

        <Link
          href="/"
          target="_blank"
          className="hidden md:flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-[#FF7A00] hover:bg-orange-50 hover:border-orange-200 rounded-xl border border-slate-200/70 transition-all"
        >
          <span>Live Storefront</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </Link>

        {/* Option A: Animated Theme Pill Toggle */}
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === "dark" ? "Switch to Light Theme" : "Switch to Dark Theme"}
          title={theme === "dark" ? "Switch to Light Theme" : "Switch to Dark Theme"}
          className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all duration-200 select-none cursor-pointer ${
            theme === "dark"
              ? "bg-[#182234] border-white/15 text-amber-300 hover:bg-[#1E293B] hover:border-amber-400/40 shadow-sm"
              : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 hover:border-slate-300 shadow-sm"
          }`}
        >
          {theme === "dark" ? (
            <>
              <Sun className="w-3.5 h-3.5 text-amber-400 animate-in spin-in-90 duration-200" />
              <span className="hidden sm:inline">Light Mode</span>
            </>
          ) : (
            <>
              <Moon className="w-3.5 h-3.5 text-slate-500 animate-in spin-in-90 duration-200" />
              <span className="hidden sm:inline">Dark Mode</span>
            </>
          )}
        </button>

        {/* Date Range Selector Dropdown */}
        <div className="relative" ref={rangeRef}>
          <button
            onClick={() => setShowRangeDropdown(!showRangeDropdown)}
            className="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-1.5 bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-xl text-xs sm:text-sm font-semibold text-slate-700 transition-all"
          >
            <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-500" />
            <span className="hidden sm:inline">{selectedRange}</span>
            <ChevronDown className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-400" />
          </button>

          {showRangeDropdown && (
            <div className="absolute right-0 mt-2 w-48 bg-white border border-slate-200 rounded-xl shadow-xl py-1 z-50 text-xs sm:text-sm">
              {dateOptions.map((opt) => (
                <button
                  key={opt}
                  onClick={() => {
                    if (onRangeChange) {
                      onRangeChange(opt);
                    } else {
                      setInternalRange(opt);
                    }
                    setShowRangeDropdown(false);
                  }}
                  className={`w-full text-left px-4 py-2 hover:bg-slate-50 font-medium ${
                    selectedRange === opt ? "text-[#FF7A00] bg-orange-50/80 font-semibold" : "text-slate-700"
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Notifications Popover */}
        <div className="relative" ref={notifRef}>
          <button
            onClick={() => setShowNotifications(!showNotifications)}
            className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl relative transition-all"
            title="Notifications & Alerts"
          >
            <Bell className="w-4 h-4" />
            {alerts.length > 0 && (
              <span className="absolute top-1.5 right-1.5 w-4 h-4 bg-[#FF7A00] text-white text-[10px] font-bold rounded-full flex items-center justify-center animate-pulse">
                {alerts.length}
              </span>
            )}
          </button>

          {showNotifications && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-slate-200 rounded-2xl shadow-2xl py-2 z-50 animate-in fade-in">
              <div className="px-4 py-2 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <h4 className="font-bold text-slate-900 text-sm">ERP Alerts</h4>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-orange-100 text-[#FF7A00]">
                    {alerts.length} New
                  </span>
                </div>
                <button
                  onClick={() => setAlerts([])}
                  className="text-xs text-slate-400 hover:text-slate-600 font-medium"
                >
                  Clear all
                </button>
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                {alertsLoading ? (
                  <div className="p-6 text-center text-xs text-slate-400">
                    Loading live alerts...
                  </div>
                ) : alerts.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400">
                    No active alerts. All operations running smoothly!
                  </div>
                ) : (
                  alerts.map((alt) => {
                    const Icon =
                      alt.type === "wallet"
                        ? AlertTriangle
                        : alt.type === "ndr" || alt.type === "pickup_exception"
                        ? Truck
                        : ShoppingBag;
                    const iconColor =
                      alt.type === "wallet"
                        ? "text-rose-600 bg-rose-50"
                        : alt.type === "ndr" || alt.type === "pickup_exception"
                        ? "text-amber-600 bg-amber-50"
                        : "text-emerald-600 bg-emerald-50";
                    return (
                      <Link
                        key={alt.id}
                        href={alt.href}
                        onClick={() => setShowNotifications(false)}
                        className="p-3.5 flex items-start gap-3 hover:bg-slate-50 transition-colors block"
                      >
                        <div className={`p-2 rounded-xl shrink-0 ${iconColor}`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between">
                            <p className="text-xs font-bold text-slate-900 truncate">
                              {alt.title}
                            </p>
                            <span className="text-[10px] text-slate-400 font-mono">
                              {alt.time}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">
                            {alt.description}
                          </p>
                        </div>
                      </Link>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        {/* User Avatar & Dropdown */}
        <div className="relative pl-2 border-l border-slate-200" ref={userRef}>
          <button
            onClick={() => setShowAdminUserDropdown(!showAdminUserDropdown)}
            className="flex items-center gap-2 hover:opacity-80 transition-opacity"
          >
            <div className="w-8 h-8 rounded-full bg-[#0F172A] text-[#FF7A00] font-extrabold flex items-center justify-center text-xs shadow-sm ring-2 ring-[#FF7A00]/30">
              Z
            </div>
            <span className="text-xs sm:text-sm font-semibold text-slate-800 hidden md:inline">
              Administrator
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden md:inline" />
          </button>

          {showAdminUserDropdown && (
            <div className="absolute right-0 mt-2 w-48 bg-white border border-slate-200 rounded-xl shadow-xl py-1 z-50 text-xs sm:text-sm">
              <div className="px-4 py-2 border-b border-slate-100">
                <p className="font-bold text-slate-900">Zupe Store Admin</p>
                <p className="text-[11px] text-slate-400">admin@zupestore.in</p>
              </div>
              <Link
                href="/admin/settings"
                onClick={() => setShowAdminUserDropdown(false)}
                className="block px-4 py-2 text-slate-700 hover:text-[#FF7A00] hover:bg-orange-50/60 font-medium"
              >
                Store Settings
              </Link>
              <Link
                href="/admin/reports"
                onClick={() => setShowAdminUserDropdown(false)}
                className="block px-4 py-2 text-slate-700 hover:text-[#FF7A00] hover:bg-orange-50/60 font-medium"
              >
                P&L Reports
              </Link>
              <button
                type="button"
                onClick={() => {
                  toggleTheme();
                  setShowAdminUserDropdown(false);
                }}
                className="w-full flex items-center justify-between px-4 py-2 text-xs font-medium text-slate-700 hover:text-[#FF7A00] hover:bg-orange-50/60 transition-colors"
              >
                <span className="flex items-center gap-2">
                  {theme === "dark" ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-slate-500" />}
                  Theme
                </span>
                <span className="text-[11px] font-bold text-[#FF7A00] uppercase">
                  {theme}
                </span>
              </button>
              <button
                onClick={async () => {
                  await fetch("/api/admin/auth/logout", { method: "POST" });
                  window.location.href = "/";
                }}
                className="w-full text-left px-4 py-2 text-rose-600 hover:bg-rose-50 font-semibold border-t border-slate-100"
              >
                Lock & Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
      </div>

      {/* Expandable Mobile Search Bar */}
      {mobileSearchOpen && (
        <form
          onSubmit={(e) => {
            handleSearch(e);
            setMobileSearchOpen(false);
          }}
          className="sm:hidden px-3 pb-2.5 pt-0.5 flex items-center gap-2 admin-animate-in"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search orders, customers, AWB..."
              className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <button
            type="submit"
            className="px-3 py-2 bg-[#FF7A00] text-white text-xs font-bold rounded-xl shrink-0"
          >
            Go
          </button>
        </form>
      )}
    </header>
  );
}
