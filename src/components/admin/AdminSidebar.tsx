"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  ShoppingBag,
  Truck,
  Box,
  Users,
  DollarSign,
  CreditCard,
  RotateCcw,
  BarChart2,
  UserCheck,
  Settings,
  TrendingUp,
  Palette,
  Star,
  Sparkles,
  X,
  LogOut,
  ShoppingCart,
  Tag,
  Calculator,
  MessageCircle,
  Share2,
  Menu,
} from "lucide-react";

interface AdminSidebarProps {
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export default function AdminSidebar({
  mobileOpen = false,
  onCloseMobile,
}: AdminSidebarProps) {
  const pathname = usePathname();

  const [ordersCount, setOrdersCount] = useState<number>(0);
  const [ndrCount, setNdrCount] = useState<number>(0);
  const [totalOrders, setTotalOrders] = useState<number>(0);
  const [deliveredOrdersCount, setDeliveredOrdersCount] = useState<number>(0);
  const [profitMargin, setProfitMargin] = useState<number>(0);
  const [metricsLoading, setMetricsLoading] = useState<boolean>(true);

  useEffect(() => {
    const fetchSidebarBadges = async () => {
      try {
        const res = await fetch("/api/admin/dashboard/stats?timeframe=monthly");
        const data = await res.json();
        if (data.success && data.kpis) {
          setOrdersCount(data.kpis.totalOrders || 0);
          setNdrCount(data.kpis.ndrOrders || 0);
          setTotalOrders(data.kpis.totalOrders || 0);
          setDeliveredOrdersCount(data.kpis.deliveredOrders || 0);
          if (data.kpis.profitMargin !== undefined) {
            setProfitMargin(data.kpis.profitMargin);
          }
        }
      } catch (err) {
        console.warn("Failed to fetch sidebar metrics:", err);
      } finally {
        setMetricsLoading(false);
      }
    };

    fetchSidebarBadges();
  }, []);

  // Lock body scroll when mobile sidebar is open
  useEffect(() => {
    if (mobileOpen) {
      document.body.classList.add("modal-open");
      document.documentElement.classList.add("modal-open");
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.classList.remove("modal-open");
        document.documentElement.classList.remove("modal-open");
        document.body.style.overflow = prevOverflow;
      };
    }
  }, [mobileOpen]);

  type NavItem = {
    name: string;
    href: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
    badgeColor?: string;
    highlight?: boolean;
  };

  const navSections: Array<{ label: string; items: NavItem[] }> = [
    {
      label: "Operations",
      items: [
        { name: "Dashboard", href: "/admin", icon: LayoutDashboard },
        {
          name: "Orders",
          href: "/admin/orders",
          icon: ShoppingBag,
          badge: ordersCount > 0 ? String(ordersCount) : undefined,
        },
        {
          name: "Shipments",
          href: "/admin/shipments",
          icon: Truck,
          badge: ndrCount > 0 ? `${ndrCount} NDR` : undefined,
          badgeColor: "bg-rose-500/20 text-rose-300 border border-rose-500/30",
        },
        {
          name: "WhatsApp",
          href: "/admin/whatsapp",
          icon: MessageCircle,
          badge: "Live",
          badgeColor: "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30",
        },
        {
          name: "Abandoned Carts",
          href: "/admin/abandoned-carts",
          icon: ShoppingCart,
        },
      ],
    },
    {
      label: "Money & Finance",
      items: [
        { name: "Payments", href: "/admin/payments", icon: CreditCard },
        { name: "Expenses", href: "/admin/expenses", icon: DollarSign },
        {
          name: "RTO Refund Balance",
          href: "/admin/rto-refund-balance",
          icon: RotateCcw,
          highlight: true,
        },
        { name: "Reports", href: "/admin/reports", icon: BarChart2 },
        {
          name: "Profit Studio",
          href: "/admin/calculator",
          icon: Calculator,
          badge: "Calc",
          badgeColor: "bg-orange-500/20 text-[#FF7A00] border border-orange-500/30",
        },
      ],
    },
    {
      label: "Catalog & CRM",
      items: [
        { name: "Products", href: "/admin/products", icon: Box },
        { name: "Suppliers", href: "/admin/suppliers", icon: Users },
        { name: "Customers", href: "/admin/customers", icon: UserCheck },
      ],
    },
    {
      label: "Growth & Storefront",
      items: [
        {
          name: "Influencer Orders",
          href: "/admin/influencers",
          icon: Share2,
          badge: "Affiliate",
          badgeColor: "bg-purple-500/20 text-purple-400 border border-purple-500/30",
        },
        { name: "Promo Codes", href: "/admin/promo-codes", icon: Tag },
        { name: "Social Proof", href: "/admin/reviews", icon: Sparkles },
        { name: "Website Content", href: "/admin/website-content", icon: Palette },
      ],
    },
    {
      label: "System",
      items: [{ name: "Settings", href: "/admin/settings", icon: Settings }],
    },
  ];

  return (
    <>
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-slate-900/60 z-40 lg:hidden backdrop-blur-sm"
          onClick={onCloseMobile}
        />
      )}

      {/* Sidebar Container */}
      <aside
        data-lenis-prevent
        className={`fixed inset-y-0 left-0 z-50 w-56 h-dvh bg-[#0F172A] text-slate-300 flex flex-col overflow-hidden transition-transform duration-300 ease-in-out lg:translate-x-0 border-r border-white/[0.07] ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Brand / Logo */}
        <div className="h-14 shrink-0 flex items-center justify-between px-4 border-b border-white/[0.08]">
            <Link href="/admin" className="flex items-center gap-2.5 group">
              <div className="relative w-8 h-8 rounded-lg bg-white p-1 shadow-md flex items-center justify-center group-hover:scale-105 transition-transform overflow-hidden flex-shrink-0">
                <Image
                  src="/zupe-logo.webp"
                  alt="Zupe Store"
                  width={30}
                  height={30}
                  className="object-contain w-full h-full"
                  priority
                />
              </div>
              <div className="flex flex-col justify-center">
                <div className="flex items-center">
                  <Image
                    src="/zupe-label-white.png"
                    alt="Zupestore"
                    width={100}
                    height={24}
                    className="h-5 w-auto object-contain"
                    priority
                  />
                </div>
                <span className="text-[9px] uppercase tracking-widest text-slate-400 font-semibold mt-0.5">
                  Admin Panel
                </span>
              </div>
            </Link>
            {onCloseMobile && (
              <button
                onClick={onCloseMobile}
                className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            )}
        </div>

        {/* Navigation Links */}
        <nav
          data-lenis-prevent
          className="flex-1 min-h-0 px-2.5 py-2.5 space-y-3 overflow-y-auto overscroll-contain"
        >
          {navSections.map((section) => (
            <div key={section.label} className="space-y-0.5">
              <p className="px-2.5 text-[9px] font-bold uppercase tracking-[0.14em] text-slate-500">
                {section.label}
              </p>
              <div className="space-y-0.5">
                {section.items.map((item) => {
                  const isActive =
                    item.href === "/admin"
                      ? pathname === "/admin"
                      : pathname.startsWith(item.href);

                  return (
                    <Link
                      key={item.name}
                      href={item.href}
                      onClick={onCloseMobile}
                      className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all duration-150 group ${
                        isActive
                          ? "bg-gradient-to-r from-[#FF7A00] to-[#FF9633] text-white shadow-md shadow-orange-500/25 font-semibold"
                          : "text-slate-300/85 hover:text-white hover:bg-white/[0.06] hover:translate-x-0.5"
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <item.icon
                          className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 group-hover:scale-110 ${
                            isActive
                              ? "text-white"
                              : item.highlight
                              ? "text-[#FF7A00]"
                              : "text-slate-400 group-hover:text-slate-200"
                          }`}
                        />
                        <span className="truncate">{item.name}</span>
                      </div>

                      {item.badge && (
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded-full font-semibold shrink-0 ${
                            item.badgeColor
                              ? item.badgeColor
                              : isActive
                              ? "bg-white/20 text-white"
                              : "bg-white/10 text-slate-300"
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom Orders Sparkline Card & Brand Footnote */}
        <div className="shrink-0 p-3 space-y-2 border-t border-white/[0.08]">
          <div className="p-2.5 rounded-xl bg-[#181B20] border border-white/[0.08] flex items-center justify-between shadow-inner">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                Total Live Orders
              </p>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="text-sm font-bold text-white">
                  {metricsLoading ? "..." : totalOrders.toLocaleString()}
                </span>
                {!metricsLoading && deliveredOrdersCount > 0 && (
                  <span
                    className={`text-[11px] font-medium flex items-center ${
                      profitMargin >= 0 ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    <TrendingUp className="w-3 h-3 mr-0.5" /> {profitMargin}% margin
                  </span>
                )}
              </div>
            </div>
            {/* Mini Sparkline Bar Chart Icon */}
            <div className="w-9 h-7 flex items-end justify-between gap-1 px-1">
              <div className="w-1.5 h-3 bg-[#FF7A00]/50 rounded-t" />
              <div className="w-1.5 h-4 bg-[#FF7A00]/80 rounded-t" />
              <div className="w-1.5 h-6 bg-[#FF7A00] rounded-t" />
            </div>
          </div>

          <div className="flex items-center justify-between px-1 pt-1">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded bg-[#FF7A00]/15 text-[#FF7A00] flex items-center justify-center text-xs font-bold">
                Z
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-200">Zupe Store</p>
                <p className="text-[10px] text-slate-500">Live Production ERP</p>
              </div>
            </div>

            <button
              onClick={async () => {
                await fetch("/api/admin/auth/logout", { method: "POST" });
                window.location.href = "/";
              }}
              title="Lock Admin Session"
              className="inline-flex items-center gap-1 p-1.5 rounded-lg text-slate-400 hover:text-[#FF7A00] hover:bg-white/[0.06] transition-colors text-xs"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Exit</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Bottom Quick-Dock (Thumb-friendly navigation on phones) */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#0F172A]/95 backdrop-blur-md border-t border-white/10 px-2 py-1.5 flex items-center justify-around shadow-[0_-8px_24px_rgba(2,6,23,0.22)]">
        {[
          { label: "Home", href: "/admin", icon: LayoutDashboard },
          { label: "Orders", href: "/admin/orders", icon: ShoppingBag, count: ordersCount },
          { label: "Ship", href: "/admin/shipments", icon: Truck, alert: ndrCount > 0 },
          { label: "Money", href: "/admin/payments", icon: CreditCard },
        ].map((tab) => {
          const active =
            tab.href === "/admin" ? pathname === "/admin" : pathname.startsWith(tab.href);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`relative flex flex-col items-center justify-center gap-0.5 px-3 py-1 rounded-xl text-[10px] font-semibold transition-all ${
                active ? "text-[#FF7A00]" : "text-slate-400 hover:text-white"
              }`}
            >
              <tab.icon className={`w-4 h-4 ${active ? "stroke-[2.5]" : ""}`} />
              <span>{tab.label}</span>
              {tab.count ? (
                <span className="absolute -top-0.5 right-1.5 px-1 min-w-[16px] h-4 rounded-full bg-[#FF7A00] text-white text-[9px] font-bold flex items-center justify-center">
                  {tab.count > 99 ? "99+" : tab.count}
                </span>
              ) : null}
              {tab.alert ? (
                <span className="absolute top-0.5 right-2.5 w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
              ) : null}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent("zupe-open-mobile-sidebar"))}
          className="flex flex-col items-center justify-center gap-0.5 px-3 py-1 rounded-xl text-[10px] font-semibold text-slate-400 hover:text-white transition-all"
        >
          <Menu className="w-4 h-4" />
          <span>Menu</span>
        </button>
      </div>
    </>
  );
}
