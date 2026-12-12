"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { VittalOfficialLogo } from "@/components/VittalOfficialLogo";
import {
  LayoutDashboard,
  ShoppingBag,
  Truck,
  Box,
  DollarSign,
  CreditCard,
  RotateCcw,
  BarChart2,
  UserCheck,
  Settings,
  TrendingUp,
  TrendingDown,
  Palette,
  Star,
  Sparkles,
  X,
  LogOut,
  ShoppingCart,
  Tag,
  Calculator,
  MessageSquare,
  Target,
  Wallet,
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
  const [pendingRefundCount, setPendingRefundCount] = useState<number>(0);
  const [totalOrders, setTotalOrders] = useState<number>(0);
  const [profitMargin, setProfitMargin] = useState<number>(0);
  const [metricsLoaded, setMetricsLoaded] = useState<boolean>(false);

  useEffect(() => {
    const fetchSidebarBadges = async () => {
      try {
        const [statsRes, refundRes] = await Promise.all([
          fetch("/api/admin/dashboard/stats?timeframe=all", { cache: "no-store" }),
          fetch("/api/admin/refund-requests", { cache: "no-store" }),
        ]);
        const data = await statsRes.json();
        if (data.success && data.kpis) {
          setOrdersCount(data.kpis.totalOrders || 0);
          setNdrCount(data.kpis.ndrOrders || 0);
          setTotalOrders(data.kpis.totalOrders || 0);
          if (data.kpis.deliveredMargin !== undefined || data.kpis.profitMargin !== undefined) {
            setProfitMargin(data.kpis.deliveredMargin ?? data.kpis.profitMargin);
          }
        }
        const refundData = await refundRes.json();
        if (refundData.success && refundData.summary) {
          setPendingRefundCount(refundData.summary.pendingCount || 0);
        }
      } catch (err) {
        console.warn("Failed to fetch sidebar metrics:", err);
      } finally {
        setMetricsLoaded(true);
      }
    };

    fetchSidebarBadges();
    const interval = setInterval(fetchSidebarBadges, 30000);
    const onFocus = () => fetchSidebarBadges();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [pathname]);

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

  const navigation = [
    { name: "Dashboard", href: "/admin", icon: LayoutDashboard },
    {
      name: "Orders",
      href: "/admin/orders",
      icon: ShoppingBag,
      badge: ordersCount > 0 ? String(ordersCount) : undefined,
    },
    {
      name: "WhatsApp",
      href: "/admin/whatsapp",
      icon: MessageSquare,
      badge: "Live",
      badgeColor: "bg-[#10B981]/20 text-[#0B5D44] border border-[#10B981]/50",
      highlight: true,
    },
    {
      name: "Meta CRM",
      href: "/admin/crm",
      icon: Target,
      badge: "Pixel CAPI",
      badgeColor: "bg-[#111111]/10 text-[#111111] border border-[#111111]/20",
    },
    {
      name: "Abandoned Carts",
      href: "/admin/abandoned-carts",
      icon: ShoppingCart,
    },
    {
      name: "Shipments",
      href: "/admin/shipments",
      icon: Truck,
      badge: ndrCount > 0 ? `${ndrCount} NDR` : undefined,
      badgeColor: "bg-rose-100 text-rose-600 border border-rose-200",
    },
    { name: "Products", href: "/admin/products", icon: Box },
    { name: "Promo Codes", href: "/admin/promo-codes", icon: Tag },
    { name: "Social Proof", href: "/admin/reviews", icon: Sparkles },
    { name: "Website Content", href: "/admin/website-content", icon: Palette },
    { name: "Expenses", href: "/admin/expenses", icon: DollarSign },
    { name: "Payments", href: "/admin/payments", icon: CreditCard },
    {
      name: "Refund Requests",
      href: "/admin/refund-requests",
      icon: Wallet,
      badge: pendingRefundCount > 0 ? String(pendingRefundCount) : undefined,
      badgeColor: "bg-amber-100 text-amber-800 border border-amber-200",
    },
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
      badgeColor: "bg-[#10B981]/20 text-[#0B5D44] border border-[#10B981]/40",
    },
    { name: "Customers", href: "/admin/customers", icon: UserCheck },
    { name: "Settings", href: "/admin/settings", icon: Settings },
  ];

  return (
    <>
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-40 lg:hidden backdrop-blur-sm"
          onClick={onCloseMobile}
        />
      )}

      {/* Sidebar Container — white with Imperial Emerald & Champagne Gold accents */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 w-56 bg-white text-neutral-700 flex flex-col justify-between overflow-hidden overscroll-contain transition-transform duration-300 ease-in-out lg:translate-x-0 border-r border-neutral-200/80 shadow-sm ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Brand / Logo */}
        <div className="flex flex-col flex-1 min-h-0">
          <div className="h-14 shrink-0 flex items-center justify-between px-3.5 border-b border-neutral-100">
            <Link href="/admin" className="flex items-center gap-2 group min-w-0">
              <div className="relative h-8 flex items-center justify-start group-hover:scale-[1.02] transition-transform flex-shrink-0">
                <VittalOfficialLogo
                  variant="horizontal"
                  surface="light"
                  size={22}
                />
              </div>
              <div className="flex flex-col justify-center shrink-0">
                <span className="text-[8.5px] uppercase tracking-wider text-[#0B5D44] font-bold bg-[#E8F3EC] border border-[#0B5D44]/25 px-1.5 py-0.5 rounded">
                  ERP
                </span>
              </div>
            </Link>
            {onCloseMobile && (
              <button
                onClick={onCloseMobile}
                className="lg:hidden p-1.5 rounded-lg text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>

          {/* Navigation Links */}
          <nav className="p-2 space-y-0.5 overflow-y-auto flex-1 min-h-0">
            {navigation.map((item) => {
              const isActive =
                item.href === "/admin"
                  ? pathname === "/admin"
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.name}
                  href={item.href}
                  onClick={onCloseMobile}
                  className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[12.5px] font-medium transition-all group ${
                    isActive
                      ? "bg-[#E8F3EC] text-[#0A2E22] border-l-4 border-[#0B5D44] shadow-2xs font-bold"
                      : "text-neutral-500 hover:text-[#1D1D1F] hover:bg-[#E8F3EC]/50"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <item.icon
                      className={`w-3.5 h-3.5 shrink-0 transition-transform group-hover:scale-110 ${
                        isActive ? "text-[#0B5D44]" : "text-neutral-400 group-hover:text-[#0B5D44]"
                      }`}
                    />
                    <span className="truncate">{item.name}</span>
                  </div>

                  {item.badge && (
                    <span
                      className={`text-[9.5px] px-1.5 py-0.5 rounded-full font-semibold shrink-0 ${
                        item.badgeColor
                          ? item.badgeColor
                          : isActive
                          ? "bg-[#111111]/10 text-[#111111]"
                          : "bg-neutral-100 text-neutral-500"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Bottom Orders Sparkline Card & Brand Footnote */}
        <div className="p-2.5 space-y-1.5 border-t border-neutral-100 shrink-0">
          <div className="p-2 rounded-lg bg-[#10B981]/10 border border-[#10B981]/40 flex items-center justify-between">
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-wider text-neutral-500 font-semibold truncate">
                Total Live Orders
              </p>
              <div className="flex items-center gap-1.5 mt-0.5">
                {!metricsLoaded ? (
                  <span className="inline-block w-20 h-3.5 bg-emerald-500/20 rounded animate-pulse" />
                ) : (
                  <>
                    <span className="text-sm font-bold text-[#111111]">
                      {totalOrders.toLocaleString()}
                    </span>
                    <span
                      className={`text-[11px] font-medium flex items-center truncate ${
                        Number(profitMargin) < 0 ? "text-rose-600" : "text-[#0B5D44]"
                      }`}
                      title="All-time delivered net profit margin"
                    >
                      {Number(profitMargin) < 0 ? (
                        <TrendingDown className="w-3 h-3 mr-0.5 shrink-0" />
                      ) : (
                        <TrendingUp className="w-3 h-3 mr-0.5 shrink-0" />
                      )}{" "}
                      {Number(profitMargin).toFixed(1)}%
                    </span>
                  </>
                )}
              </div>
            </div>
            {/* Mini Sparkline Bar Chart */}
            <div className="w-8 h-6 flex items-end justify-between gap-0.5 px-0.5 shrink-0">
              <div className="w-1.5 h-2.5 bg-[#10B981]/50 rounded-t" />
              <div className="w-1.5 h-3.5 bg-[#10B981]/80 rounded-t" />
              <div className="w-1.5 h-5 bg-[#10B981] rounded-t" />
            </div>
          </div>

          <div className="flex items-center justify-between px-1 pt-0.5">
            <div className="flex items-center gap-2">
              <div className="w-5 h-5 rounded-md bg-[#10B981] text-[#111111] flex items-center justify-center text-[10px] font-black">
                VL
              </div>
              <div>
                <p className="text-[11px] font-semibold text-neutral-800 leading-tight">Vittal Lifestyle</p>
                <p className="text-[9.5px] text-neutral-400 leading-tight">Live Production ERP</p>
              </div>
            </div>

            <button
              onClick={async () => {
                await fetch("/api/admin/auth/logout", { method: "POST" });
                window.location.href = "/";
              }}
              title="Lock Admin Session"
              className="inline-flex items-center gap-1 p-1.5 rounded-lg text-neutral-400 hover:text-rose-500 hover:bg-rose-50 transition-colors text-xs"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Exit</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
