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
  MessageSquare,
  Target,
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
  const [refundPendingCount, setRefundPendingCount] = useState<number>(0);
  const [totalOrders, setTotalOrders] = useState<number | null>(null);
  const [monthlyMargin, setMonthlyMargin] = useState<number | null>(null);

  useEffect(() => {
    const fetchSidebarBadges = async () => {
      try {
        const [statsRes, refundRes] = await Promise.all([
          fetch("/api/admin/dashboard/stats?timeframe=monthly"),
          fetch("/api/admin/refund-requests", { cache: "no-store" }),
        ]);
        const data = await statsRes.json();
        if (data.success && data.kpis) {
          setOrdersCount(data.kpis.totalOrders || 0);
          setNdrCount(data.kpis.ndrOrders || 0);
          setTotalOrders(data.kpis.totalOrders || 0);
          if (data.kpis.totalSales > 0 && data.kpis.profitMargin !== undefined) {
            setMonthlyMargin(data.kpis.profitMargin);
          } else {
            setMonthlyMargin(null);
          }
        }
        const refundData = await refundRes.json();
        if (refundData.success && refundData.summary) {
          setRefundPendingCount(Number(refundData.summary.pendingCount || 0));
        }
      } catch (err) {
        console.warn("Failed to fetch sidebar metrics:", err);
      }
    };

    fetchSidebarBadges();
    const intervalId = setInterval(fetchSidebarBadges, 30000);
    return () => clearInterval(intervalId);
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
      badgeColor: "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30",
      highlight: true,
    },
    {
      name: "Meta CRM",
      href: "/admin/crm",
      icon: Target,
      badge: "Pixel CAPI",
      badgeColor: "bg-indigo-500/20 text-indigo-300 border border-indigo-500/30",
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
      badgeColor: "bg-rose-500/20 text-rose-300 border border-rose-500/30",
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
      icon: RotateCcw,
      badge: refundPendingCount > 0 ? String(refundPendingCount) : undefined,
      badgeColor: "bg-amber-500/20 text-amber-300 border border-amber-500/30",
      highlight: refundPendingCount > 0,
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
      badgeColor: "bg-[#27AAE1]/20 text-[#5CC9FF] border border-[#27AAE1]/40",
    },
    { name: "Customers", href: "/admin/customers", icon: UserCheck },
    { name: "Settings", href: "/admin/settings", icon: Settings },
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
        className={`fixed top-0 bottom-0 left-0 z-50 w-56 bg-[#061B2B] text-slate-300 flex flex-col justify-between overflow-y-auto overscroll-contain transition-transform duration-300 ease-in-out lg:translate-x-0 border-r border-white/10 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Brand / Logo */}
        <div>
          <div className="h-14 flex items-center justify-between px-4 border-b border-white/10">
            <Link href="/admin" className="flex items-center gap-2 group">
              <div className="relative h-8 w-28 flex items-center justify-start group-hover:scale-105 transition-transform overflow-hidden flex-shrink-0">
                <Image
                  src="/vittal-digital-logo-white.png"
                  alt="Vittal Digital"
                  width={112}
                  height={32}
                  className="object-contain w-auto h-7"
                  priority
                />
              </div>
              <div className="flex flex-col justify-center">
                <span className="text-[9px] uppercase tracking-wider text-[#5CC9FF] font-semibold">
                  Admin ERP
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
          <nav className="p-2.5 space-y-0.5 overflow-y-auto max-h-[calc(100vh-195px)]">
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
                  className={`flex items-center justify-between px-3 py-2 rounded-lg text-[13px] font-medium transition-all group ${
                    isActive
                      ? "bg-[#171C24] text-white border-l-4 border-[#27AAE1] shadow-md shadow-black/30 font-bold"
                      : "text-slate-400 hover:text-white hover:bg-white/[0.06]"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <item.icon
                      className={`w-4 h-4 shrink-0 transition-transform group-hover:scale-110 ${
                        isActive ? "text-white" : "text-slate-400 group-hover:text-slate-200"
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
          </nav>
        </div>

        {/* Bottom Orders Sparkline Card & Brand Footnote */}
        <div className="p-3 space-y-2 border-t border-white/10">
          <div className="p-2.5 rounded-xl bg-[#171C24] border border-white/10 flex items-center justify-between shadow-inner">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                Total Live Orders
              </p>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-base font-semibold text-white">
                  {totalOrders === null ? "..." : totalOrders.toLocaleString()}
                </span>
                {monthlyMargin !== null ? (
                  <span
                    className={`text-xs font-medium flex items-center ${
                      monthlyMargin >= 0 ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    <TrendingUp className="w-3 h-3 mr-0.5" /> {monthlyMargin}% this month
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-400">
                    {totalOrders === null ? "Loading..." : "This month"}
                  </span>
                )}
              </div>
            </div>
            {/* Mini Sparkline Bar Chart Icon */}
            <div className="w-9 h-7 flex items-end justify-between gap-1 px-1">
              <div className="w-1.5 h-3 bg-[#27AAE1]/50 rounded-t" />
              <div className="w-1.5 h-4 bg-[#27AAE1]/80 rounded-t" />
              <div className="w-1.5 h-6 bg-[#27AAE1] rounded-t" />
            </div>
          </div>

          <div className="flex items-center justify-between px-1 pt-1">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded bg-[#27AAE1] text-white flex items-center justify-center text-xs font-semibold">
                V
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-200">Vittal Digital</p>
                <p className="text-[10px] text-slate-500">Live Production ERP</p>
              </div>
            </div>

            <button
              onClick={async () => {
                await fetch("/api/admin/auth/logout", { method: "POST" });
                window.location.href = "/";
              }}
              title="Lock Admin Session"
              className="inline-flex items-center gap-1 p-1.5 rounded-lg text-slate-400 hover:text-[#5CC9FF] hover:bg-white/[0.06] transition-colors text-xs"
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
