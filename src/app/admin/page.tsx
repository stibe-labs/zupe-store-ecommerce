"use client";

import React, { useState, useEffect } from "react";
import AdminSidebar from "@/components/admin/AdminSidebar";
import AdminHeader from "@/components/admin/AdminHeader";
import Link from "next/link";
import {
  ShoppingBag,
  TrendingUp,
  Package,
  Truck,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  DollarSign,
  CreditCard,
  Percent,
  RefreshCw,
  ArrowUpRight,
  ArrowDownRight,
  ExternalLink,
  ChevronRight,
  Calendar,
  Sparkles,
  BarChart3,
  Layers,
  Activity,
  Award,
  Clock,
  Landmark,
  Wallet,
} from "lucide-react";
import type { ERPOrder } from "@/lib/erpStore";
import { formatINR, formatSignedINR, roundCurrency } from "@/lib/currency";

// ==========================================
// SMOOTH NUMBER COUNT-UP INTRO ANIMATION
// ==========================================
function AnimatedCounter({
  value,
  prefix = "",
  suffix = "",
  decimals = 0,
  isCurrency = false,
  duration = 900,
}: {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  isCurrency?: boolean;
  duration?: number;
}) {
  const [displayValue, setDisplayValue] = useState(0);

  useEffect(() => {
    let startTime: number | null = null;
    let animId: number;
    const startVal = 0;
    const endVal = Number(value) || 0;

    const step = (timestamp: number) => {
      if (!startTime) startTime = timestamp;
      const elapsed = timestamp - startTime;
      const progress = Math.min(elapsed / duration, 1);

      // Smooth ease-out exponential curve: 1 - 2^(-10 * progress)
      const ease = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      const current = startVal + (endVal - startVal) * ease;

      setDisplayValue(current);

      if (progress < 1) {
        animId = requestAnimationFrame(step);
      } else {
        setDisplayValue(endVal);
      }
    };

    animId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(animId);
  }, [value, duration]);

  const formatted = isCurrency
    ? Math.round(displayValue).toLocaleString("en-IN")
    : decimals > 0
    ? displayValue.toFixed(decimals)
    : Math.round(displayValue).toLocaleString("en-IN");

  return <span>{prefix}{formatted}{suffix}</span>;
}

// Chart Point Interface
interface ChartPoint {
  label: string;
  sales: number;
  netProfit: number;
  orders: number;
  margin: number;
}

export default function AdminDashboardPage() {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [timeframe, setTimeframe] = useState<
    "today" | "yesterday" | "weekly" | "monthly" | "last_month" | "yearly" | "all" | "custom"
  >("today");
  const [customStartDate, setCustomStartDate] = useState(
    new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0]
  );
  const [customEndDate, setCustomEndDate] = useState(
    new Date().toISOString().split("T")[0]
  );

  const getHeaderRangeLabel = (tf: string): string => {
    switch (tf) {
      case "today":
        return "Today";
      case "yesterday":
        return "Yesterday";
      case "weekly":
        return "Last 7 Days";
      case "monthly":
        return "This Month";
      case "last_month":
        return "Last Month";
      case "yearly":
        return "This Year";
      case "all":
        return "All Time";
      case "custom":
        return "Custom Range";
      default:
        return "Today";
    }
  };

  const handleHeaderRangeChange = (label: string) => {
    switch (label) {
      case "Today":
        setTimeframe("today");
        break;
      case "Yesterday":
        setTimeframe("yesterday");
        break;
      case "Last 7 Days":
      case "This Week":
        setTimeframe("weekly");
        break;
      case "This Month":
        setTimeframe("monthly");
        break;
      case "Last Month":
        setTimeframe("last_month");
        break;
      case "This Year":
        setTimeframe("yearly");
        break;
      case "All Time":
        setTimeframe("all");
        break;
      case "Custom Range":
        setTimeframe("custom");
        break;
      default:
        setTimeframe("today");
    }
  };
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [chartViewMode, setChartViewMode] = useState<"dual" | "margin" | "product">("dual");
  const [hoveredPoint, setHoveredPoint] = useState<ChartPoint | null>(null);
  const [walletInfo, setWalletInfo] = useState<{ balance: number | null; threshold: number; isLow: boolean }>({
    balance: null,
    threshold: 300,
    isLow: false,
  });

  const [kpis, setKpis] = useState<{
    totalOrders: number;
    confirmedOrders: number;
    shippedOrders: number;
    deliveredOrders: number;
    ndrOrders: number;
    rtoOrders: number;
    grossSales?: number;
    prepaidSales?: number;
    codSales?: number;
    inTransitSales?: number;
    totalSales: number;
    productCosts: number;
    shippingCosts: number;
    rtoCharges: number;
    adSpend: number;
    otherExpenses: number;
    grossProfit: number;
    netProfit: number;
    profitMargin: number;
    rtoPercentage: number;
    pendingCODRemittance: number;
    totalRTOBalance: number;
    cashInBank?: number;
    totalReceivable?: number;
    allPendingCOD?: number;
    realProfitThisMonth?: number;
    expectedProfit?: number;
    shiprocketWalletMin?: number;
    productChartData?: Array<{
      name: string;
      orders: number;
      sales: number;
      netProfit: number;
      adSpend: number;
      margin: number;
    }>;
    chartData?: ChartPoint[];
  }>({
    totalOrders: 0,
    confirmedOrders: 0,
    shippedOrders: 0,
    deliveredOrders: 0,
    ndrOrders: 0,
    rtoOrders: 0,
    grossSales: 0,
    prepaidSales: 0,
    codSales: 0,
    inTransitSales: 0,
    totalSales: 0,
    productCosts: 0,
    shippingCosts: 0,
    rtoCharges: 0,
    adSpend: 0,
    otherExpenses: 0,
    grossProfit: 0,
    netProfit: 0,
    profitMargin: 0,
    rtoPercentage: 0,
    pendingCODRemittance: 0,
    totalRTOBalance: 0,
    cashInBank: 0,
    totalReceivable: 0,
    allPendingCOD: 0,
    realProfitThisMonth: 0,
    expectedProfit: 0,
    shiprocketWalletMin: 300,
    productChartData: [],
    chartData: [],
  });

  const [recentOrders, setRecentOrders] = useState<ERPOrder[]>([]);

  const loadDashboardData = async () => {
    setIsRefreshing(true);
    try {
      let statsUrl = `/api/admin/dashboard/stats?timeframe=${timeframe}`;
      if (timeframe === "custom") {
        statsUrl += `&startDate=${customStartDate}&endDate=${customEndDate}`;
      }
      const [statsRes, ordersRes, notifRes] = await Promise.all([
        fetch(statsUrl, { cache: "no-store" }),
        fetch("/api/admin/orders", { cache: "no-store" }),
        fetch("/api/admin/notifications", { cache: "no-store" }).catch(() => null),
      ]);

      if (statsRes.status === 401 || ordersRes.status === 401) {
        window.location.href = "/admin/login?notice=Please+sign+in+to+access+the+admin+dashboard";
        return;
      }

      const statsData = await statsRes.json();
      const ordersData = await ordersRes.json();
      const notifData = notifRes ? await notifRes.json().catch(() => null) : null;

      if (statsData.success && statsData.kpis) {
        setKpis(statsData.kpis);
      }
      if (ordersData.success && Array.isArray(ordersData.orders)) {
        setRecentOrders(ordersData.orders.slice(0, 6));
      }
      if (notifData?.success) {
        setWalletInfo({
          balance: notifData.walletBalance ?? null,
          threshold: Number(notifData.walletThreshold ?? 300),
          isLow: Boolean(notifData.isWalletLow),
        });
      }
    } catch (err) {
      console.warn("Error loading dashboard data:", err);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
    const interval = setInterval(loadDashboardData, 15000);
    const onFocus = () => loadDashboardData();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [timeframe, customStartDate, customEndDate]);

  const triggerShiprocketSync = async () => {
    setSyncStatus("Syncing Shiprocket tracking & NDR/RTO...");
    try {
      const res = await fetch("/api/admin/sync/shiprocket");
      const data = await res.json();
      setSyncStatus(data.message || "Shiprocket synced!");
      setTimeout(() => setSyncStatus(null), 4000);
      loadDashboardData();
    } catch (err) {
      setSyncStatus("Shiprocket sync failed");
      setTimeout(() => setSyncStatus(null), 3000);
    }
  };

  // Derive points for chart
  const chartPoints: ChartPoint[] = (kpis.chartData && kpis.chartData.length > 0)
    ? kpis.chartData
    : [];

  const maxSalesVal = Math.max(...chartPoints.map((p) => p.sales), 1000);
  const peakPoint = [...chartPoints].sort((a, b) => b.sales - a.sales)[0] || null;
  const bestMarginPoint = [...chartPoints].sort((a, b) => b.margin - a.margin)[0] || null;

  return (
    <div className="min-h-screen bg-[#F4F6FA] text-slate-800 font-sans">
      <AdminSidebar
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="lg:pl-64 flex flex-col min-h-screen">
        <AdminHeader
          onOpenMobile={() => setMobileSidebarOpen(true)}
          onRefresh={loadDashboardData}
          isRefreshing={isRefreshing}
          selectedRange={getHeaderRangeLabel(timeframe)}
          onRangeChange={handleHeaderRangeChange}
        />

        <main className="flex-1 p-3 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto space-y-4 sm:space-y-6">
          {/* Top Banner & Quick Sync */}
          <div className="admin-animate-in relative overflow-hidden bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-sm">
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#FF7A00] via-[#FF9633] to-[#FFC107]" />
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg sm:text-2xl font-bold text-slate-900 tracking-tight">
                    Operations &amp; Profit Command Center
                  </h1>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-orange-50 text-[#FF7A00] border border-orange-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#FF7A00] animate-pulse" />
                    Live Edge Sync
                  </span>
                </div>
                <p className="text-[11px] sm:text-sm text-slate-500 mt-1">
                  Live Zupestore orders, Shiprocket logistics tracking, COD remittance &amp; double-entry supplier credit ledger.
                </p>
                {syncStatus && (
                  <div className="mt-2 text-xs font-semibold text-[#FF7A00] flex items-center gap-1.5 animate-pulse">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>{syncStatus}</span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={triggerShiprocketSync}
                  className={`inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 border text-xs sm:text-sm font-semibold rounded-xl transition-all shadow-sm cursor-pointer ${
                    walletInfo.isLow
                      ? "bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-800"
                      : "bg-white hover:bg-slate-50 border-slate-200 text-slate-700"
                  }`}
                >
                  <Truck className={`w-3.5 h-3.5 ${walletInfo.isLow ? "text-rose-600" : "text-[#FF7A00]"}`} />
                  <span>Sync Shiprocket</span>
                  {walletInfo.balance !== null && (
                    <span
                      className={`ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                        walletInfo.isLow
                          ? "bg-rose-600 text-white"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {walletInfo.isLow ? `Low ₹${walletInfo.balance.toFixed(0)}` : `₹${walletInfo.balance.toFixed(0)}`}
                    </span>
                  )}
                </button>

                <Link
                  href="/admin/rto-refund-balance"
                  className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 bg-gradient-to-r from-[#FF7A00] to-[#FF9633] hover:from-[#E66E00] hover:to-[#FF7A00] text-white text-xs sm:text-sm font-semibold rounded-xl transition-all shadow-sm shadow-orange-500/25"
                >
                  <RotateCcw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                  <span>
                    {loading ? (
                      "RTO Balance (...)"
                    ) : (
                      <>
                        RTO Balance (
                        <AnimatedCounter isCurrency value={kpis.totalRTOBalance} prefix="₹" />
                        )
                      </>
                    )}
                  </span>
                </Link>
              </div>
            </div>

            {/* Timeframe Selector Pills & Custom Date Range */}
            <div className="mt-4 pt-3.5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {[
                  { id: "today", label: "Today" },
                  { id: "yesterday", label: "Yesterday" },
                  { id: "weekly", label: "This Week" },
                  { id: "monthly", label: "This Month" },
                  { id: "last_month", label: "Last Month" },
                  { id: "yearly", label: "This Year" },
                  { id: "all", label: "All Time" },
                  { id: "custom", label: "Custom" },
                ].map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setTimeframe(p.id as any)}
                    className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                      timeframe === p.id
                        ? "bg-[#0F172A] text-white shadow-sm ring-2 ring-[#FF7A00]/30"
                        : "bg-slate-50 border border-slate-200/80 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* Quick Workflows */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {[
                  { label: "Orders", href: "/admin/orders" },
                  { label: "Payments", href: "/admin/payments" },
                  { label: "Expenses", href: "/admin/expenses" },
                  { label: "Shipments", href: "/admin/shipments" },
                ].map((q) => (
                  <Link
                    key={q.href}
                    href={q.href}
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-50/80 hover:bg-orange-100 text-[#E66E00] border border-orange-200/70 text-[11px] font-semibold transition-colors"
                  >
                    <span>{q.label}</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </Link>
                ))}
              </div>
            </div>

            {timeframe === "custom" && (
              <div className="mt-3 flex flex-wrap items-center gap-2 bg-slate-50 px-3.5 py-2 rounded-xl border border-slate-200/90 text-xs">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <span className="font-semibold text-slate-500">From:</span>
                <input
                  type="date"
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  className="px-2 py-1 bg-white border border-slate-200 rounded-lg text-slate-700 font-medium text-xs focus:outline-none focus:ring-1 focus:ring-[#FF7A00]"
                />
                <span className="font-semibold text-slate-500">To:</span>
                <input
                  type="date"
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  className="px-2 py-1 bg-white border border-slate-200 rounded-lg text-slate-700 font-medium text-xs focus:outline-none focus:ring-1 focus:ring-[#FF7A00]"
                />
                <button
                  onClick={loadDashboardData}
                  className="px-3 py-1 bg-[#FF7A00] hover:bg-[#E66E00] text-white rounded-lg font-semibold text-xs transition-all shadow-sm shadow-orange-500/20"
                >
                  Apply Filter
                </button>
              </div>
            )}
          </div>

          {/* TIER 1: NEEDS MY ACTION (Priority Action Center) */}
          {(() => {
            const pendingWaCount = recentOrders.filter((o) => o.whatsapp_confirm_status === "pending_whatsapp").length;
            const hasActions =
              pendingWaCount > 0 ||
              kpis.ndrOrders > 0 ||
              walletInfo.isLow ||
              (kpis.pendingCODRemittance ?? 0) > 0;

            if (!hasActions) {
              return (
                <div className="admin-animate-in flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 text-xs">
                  <div className="flex items-center gap-2 text-emerald-800 font-semibold">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>All operational queues clear — no pending WhatsApp, NDR, or low-wallet alerts right now.</span>
                  </div>
                  <Link href="/admin/orders" className="text-emerald-700 font-bold hover:underline shrink-0">
                    Open Orders →
                  </Link>
                </div>
              );
            }

            return (
              <section className="space-y-2.5 admin-animate-in">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#FF7A00] animate-pulse" />
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Needs My Action
                    </h2>
                  </div>
                  <span className="text-[11px] text-slate-400 font-medium">Priority queue</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 admin-stagger">
                  {pendingWaCount > 0 && (
                    <Link
                      href="/admin/orders"
                      className="admin-card-interactive bg-gradient-to-br from-amber-50 to-orange-50/90 p-3.5 rounded-2xl border border-amber-200/90 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-amber-100 border border-amber-200 text-amber-800 flex items-center justify-center shrink-0">
                          <Clock className="w-4 h-4 animate-pulse" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-amber-950 truncate">
                            {pendingWaCount} Awaiting WA Confirm
                          </p>
                          <p className="text-[11px] text-amber-800 truncate">
                            Verify before dispatch
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-amber-700 shrink-0" />
                    </Link>
                  )}

                  {kpis.ndrOrders > 0 && (
                    <Link
                      href="/admin/shipments"
                      className="admin-card-interactive bg-rose-50/80 p-3.5 rounded-2xl border border-rose-200/90 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                          <AlertTriangle className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-rose-950 truncate">
                            {kpis.ndrOrders} NDR Exception{kpis.ndrOrders > 1 ? "s" : ""}
                          </p>
                          <p className="text-[11px] text-rose-700 truncate">
                            Reattempt or update courier
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-rose-600 shrink-0" />
                    </Link>
                  )}

                  {walletInfo.isLow && (
                    <button
                      type="button"
                      onClick={triggerShiprocketSync}
                      className="admin-card-interactive text-left bg-rose-50/80 p-3.5 rounded-2xl border border-rose-200/90 flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                          <Wallet className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-rose-950 truncate">
                            Shiprocket Wallet Low (₹{walletInfo.balance?.toFixed(0)})
                          </p>
                          <p className="text-[11px] text-rose-700 truncate">
                            Below ₹{walletInfo.threshold} min threshold
                          </p>
                        </div>
                      </div>
                      <RefreshCw className="w-4 h-4 text-rose-600 shrink-0" />
                    </button>
                  )}

                  {(kpis.pendingCODRemittance ?? 0) > 0 && (
                    <Link
                      href="/admin/payments"
                      className="admin-card-interactive bg-white p-3.5 rounded-2xl border border-slate-200/90 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-orange-50 text-[#FF7A00] flex items-center justify-center shrink-0">
                          <CreditCard className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">
                            ₹{formatINR(kpis.pendingCODRemittance)} COD Pending
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            Reconcile courier payouts
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#FF7A00] shrink-0" />
                    </Link>
                  )}
                </div>
              </section>
            );
          })()}

          {/* TIER 2: MONEY & PROFIT OVERVIEW */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Money &amp; Profitability
              </h2>
              <Link href="/admin/payments" className="text-xs font-semibold text-[#FF7A00] hover:underline">
                Payments &amp; Ledger →
              </Link>
            </div>

            {/* Executive Financial Top Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 admin-stagger">
              <Link
                href="/admin/payments"
                className="admin-card-interactive bg-gradient-to-br from-[#0F172A] to-[#1E293B] text-white rounded-2xl p-4 sm:p-5 border border-slate-800 shadow-sm flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                    Cash in Bank (Net Cash Position)
                  </span>
                  <p className="text-xl sm:text-2xl font-bold mt-1">
                    {formatSignedINR(kpis.cashInBank ?? 0)}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                    Opening + period in/out (Bank only) →
                  </p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-[#FF7A00]/15 text-[#FF7A00] flex items-center justify-center shrink-0">
                  <Landmark className="w-5 h-5" />
                </div>
              </Link>

              <Link
                href="/admin/payments"
                className="admin-card-interactive bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-sm hover:border-amber-200 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Total Receivable (COD)
                  </span>
                  <p className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">
                    ₹{formatINR(kpis.totalReceivable ?? 0)}
                  </p>
                  <p className="text-[11px] text-amber-700 font-medium mt-0.5 truncate">
                    Supplier credit (not cash): ₹{formatINR(kpis.totalRTOBalance)}
                  </p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                  <Wallet className="w-5 h-5" />
                </div>
              </Link>

              <Link
                href="/admin/reports"
                className="admin-card-interactive bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-sm hover:border-emerald-200 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Realised Profit This Month
                  </span>
                  <p className={`text-xl sm:text-2xl font-bold mt-1 ${(kpis.realProfitThisMonth ?? 0) >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                    {formatSignedINR(kpis.realProfitThisMonth ?? 0)}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                    Delivered orders only − period expenses
                  </p>
                </div>
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${(kpis.realProfitThisMonth ?? 0) >= 0 ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-600"}`}>
                  <TrendingUp className="w-5 h-5" />
                </div>
              </Link>

              <Link
                href="/admin/reports"
                className="admin-card-interactive bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-sm hover:border-sky-200 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Expected Profit
                  </span>
                  <p className={`text-xl sm:text-2xl font-bold mt-1 ${(kpis.expectedProfit ?? 0) >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                    {formatSignedINR(kpis.expectedProfit ?? 0)}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                    Includes confirmed &amp; in-transit orders
                  </p>
                </div>
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${(kpis.expectedProfit ?? 0) >= 0 ? "bg-sky-50 text-sky-600" : "bg-rose-50 text-rose-600"}`}>
                  <Sparkles className="w-5 h-5" />
                </div>
              </Link>
            </div>

            {/* Period Sales & Margin Summary (4 Cards) */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 admin-stagger">
              {/* Card 1: Total Sales Revenue */}
              <div className="admin-card-interactive bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-sm hover:border-orange-300 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-[10px] sm:text-[11px] font-semibold text-slate-500 uppercase tracking-wider truncate">
                    Total Sales (All Orders)
                  </span>
                  <div className="w-6 h-6 sm:w-8 sm:h-8 rounded-lg bg-orange-50 text-[#FF7A00] flex items-center justify-center shrink-0">
                    <DollarSign className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.5]" />
                  </div>
                </div>
                <div className="my-1.5 sm:my-2">
                  <p className="text-base sm:text-2xl font-bold text-slate-900 tracking-tight">
                    <AnimatedCounter isCurrency value={kpis.grossSales ?? kpis.totalSales} prefix="₹" />
                  </p>
                </div>
                <div className="text-[10px] sm:text-[11px] text-slate-500 space-y-0.5">
                  <div className="flex items-center justify-between gap-1 truncate">
                    <span>Delivered: <strong className="text-slate-700">₹{formatINR(kpis.totalSales)}</strong></span>
                  </div>
                  <div className="truncate text-slate-400">
                    Prepaid ₹{formatINR(kpis.prepaidSales || 0)} • COD ₹{formatINR(kpis.codSales || 0)}
                  </div>
                </div>
              </div>

              {/* Card 2: Gross Profit */}
              <div className="admin-card-interactive bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-sm hover:border-emerald-300 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] sm:text-[11px] font-semibold text-slate-500 uppercase tracking-wider truncate">
                    Gross Profit (Sales - COGS)
                  </span>
                  <div className="w-6 h-6 sm:w-8 sm:h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                    <TrendingUp className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.5]" />
                  </div>
                </div>
                <div className="my-1.5 sm:my-2">
                  <p className="text-base sm:text-2xl font-bold text-emerald-600 tracking-tight">
                    <AnimatedCounter isCurrency value={kpis.grossProfit} prefix="₹" />
                  </p>
                </div>
                <div className="text-[10px] sm:text-[11px] text-slate-500 truncate">
                  <span>Delivered Rev: ₹{formatINR(kpis.totalSales)} • COGS: <AnimatedCounter isCurrency value={kpis.productCosts} prefix="₹" /></span>
                </div>
              </div>

              {/* Card 3: Realised Profit (True Net) */}
              <div className="admin-card-interactive bg-white rounded-2xl p-3.5 sm:p-5 border-2 border-emerald-500/30 bg-gradient-to-br from-white to-emerald-50/40 shadow-sm hover:border-emerald-500 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] sm:text-[11px] font-bold text-emerald-900 uppercase tracking-wider truncate">
                    Realised Profit (True Net)
                  </span>
                  <div className="w-6 h-6 sm:w-8 sm:h-8 rounded-lg bg-emerald-500 text-white flex items-center justify-center shadow-sm shrink-0">
                    <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.5]" />
                  </div>
                </div>
                <div className="my-1.5 sm:my-2">
                  <p className={`text-base sm:text-2xl font-black tracking-tight ${(kpis.netProfit ?? 0) >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                    {formatSignedINR(kpis.netProfit ?? 0)}
                  </p>
                </div>
                <div className="flex items-center justify-between text-[10px] sm:text-[11px]">
                  <span className="font-bold text-emerald-800">
                    <AnimatedCounter value={kpis.profitMargin} decimals={1} suffix="% Margin" />
                  </span>
                  <span className="text-slate-500 truncate">Delivered only</span>
                </div>
              </div>

              {/* Card 4: Pending COD Remittance */}
              <div className="admin-card-interactive bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-sm hover:border-amber-300 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] sm:text-[11px] font-semibold text-slate-500 uppercase tracking-wider truncate">
                    Pending COD Remittance
                  </span>
                  <div className="w-6 h-6 sm:w-8 sm:h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                    <CreditCard className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.5]" />
                  </div>
                </div>
                <div className="my-1.5 sm:my-2">
                  <p className="text-base sm:text-2xl font-bold text-amber-600 tracking-tight">
                    <AnimatedCounter isCurrency value={kpis.pendingCODRemittance} prefix="₹" />
                  </p>
                </div>
                <div className="flex items-center justify-between text-[10px] sm:text-[11px]">
                  <span className="text-slate-500 truncate">In couriers</span>
                  <Link
                    href="/admin/payments"
                    className="text-[#FF7A00] font-semibold hover:underline"
                  >
                    Reconcile →
                  </Link>
                </div>
              </div>
            </div>
          </section>

          {/* TIER 3: ORDERS PIPELINE & LIVE OPERATIONS */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Orders &amp; Fulfillment Pipeline
              </h2>
              <Link href="/admin/orders" className="text-xs font-semibold text-[#FF7A00] hover:underline">
                Manage All Orders →
              </Link>
            </div>

            {/* Order Funnel KPI Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3.5 admin-stagger">
              <Link href="/admin/orders" className="admin-card-interactive bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/90 shadow-sm hover:border-orange-200">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Total Orders
                </span>
                <p className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">
                  <AnimatedCounter value={kpis.totalOrders} />
                </p>
                <span className="text-[11px] text-[#FF7A00] font-semibold flex items-center mt-1 truncate">
                  <ShoppingBag className="w-3 h-3 mr-1 shrink-0" /> ₹{formatINR(kpis.grossSales ?? kpis.totalSales)} Sales
                </span>
              </Link>

              <Link href="/admin/orders" className="admin-card-interactive bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/90 shadow-sm hover:border-emerald-200">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Confirmed
                </span>
                <p className="text-xl sm:text-2xl font-bold text-emerald-600 mt-1">
                  <AnimatedCounter value={kpis.confirmedOrders} />
                </p>
                <span className="text-[11px] text-slate-500 font-medium mt-1 block">
                  Ready / Packed
                </span>
              </Link>

              <Link href="/admin/shipments" className="admin-card-interactive bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/90 shadow-sm hover:border-sky-200">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Shipped
                </span>
                <p className="text-xl sm:text-2xl font-bold text-sky-700 mt-1">
                  <AnimatedCounter value={kpis.shippedOrders} />
                </p>
                <span className="text-[11px] text-slate-500 font-medium mt-1 block">
                  In Courier Transit
                </span>
              </Link>

              <Link href="/admin/orders" className="admin-card-interactive bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/90 shadow-sm hover:border-emerald-200">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Delivered
                </span>
                <p className="text-xl sm:text-2xl font-bold text-emerald-700 mt-1">
                  <AnimatedCounter value={kpis.deliveredOrders} />
                </p>
                <span className="text-[11px] text-emerald-600 font-semibold flex items-center mt-1">
                  <CheckCircle2 className="w-3 h-3 mr-1" />
                  <AnimatedCounter
                    value={kpis.totalOrders > 0 ? (kpis.deliveredOrders / kpis.totalOrders) * 100 : 0}
                    decimals={1}
                    suffix="% Delivery"
                  />
                </span>
              </Link>

              <Link href="/admin/shipments" className="admin-card-interactive bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/90 shadow-sm hover:border-amber-200">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  NDR Orders
                </span>
                <p className="text-xl sm:text-2xl font-bold text-amber-600 mt-1">
                  <AnimatedCounter value={kpis.ndrOrders} />
                </p>
                <span className="text-[11px] text-amber-700 font-semibold flex items-center mt-1">
                  <AlertTriangle className="w-3 h-3 mr-1" /> Action Required
                </span>
              </Link>

              <Link href="/admin/rto-refund-balance" className="admin-card-interactive bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/90 shadow-sm hover:border-rose-200">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  RTO Orders
                </span>
                <p className="text-xl sm:text-2xl font-bold text-rose-600 mt-1">
                  <AnimatedCounter value={kpis.rtoOrders} />
                </p>
                <span className="text-[11px] text-rose-600 font-semibold flex items-center mt-1">
                  <RotateCcw className="w-3 h-3 mr-1" />
                  <AnimatedCounter value={kpis.rtoPercentage} decimals={1} suffix="% RTO Rate" />
                </span>
              </Link>
            </div>

            {/* Recent Orders Snapshot (Mobile Cards + Desktop Table) */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                    Live Operations &amp; Order Flow
                  </h3>
                  <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                    Synced in real time across Shopify, Shiprocket &amp; Cloudflare D1
                  </p>
                </div>

                <Link
                  href="/admin/orders"
                  className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-[#FF7A00] hover:text-[#E66E00] shrink-0"
                >
                  <span>View All</span>
                  <ChevronRight className="w-4 h-4" />
                </Link>
              </div>

              {/* Phone-Friendly Order Cards */}
              <div className="md:hidden divide-y divide-slate-100">
                {recentOrders.map((ord) => {
                  const isCancelled =
                    ord.delivery_status === "Cancelled" ||
                    ord.status === "Cancelled" ||
                    ord.whatsapp_confirm_status === "cancelled";
                  const profit = isCancelled ? 0 : roundCurrency(ord.net_profit || 0);
                  const isCodOrd =
                    ord.payment_method === "COD" ||
                    (ord.payment_method && ord.payment_method.toLowerCase().includes("cash"));

                  return (
                    <Link
                      key={ord.id}
                      href="/admin/orders"
                      className="block p-3.5 hover:bg-slate-50/70 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-bold text-sm text-[#FF7A00]">
                            {ord.shopify_order_id}
                          </span>
                          <span className="font-semibold text-xs text-slate-900 truncate">
                            {ord.customer_name}
                          </span>
                        </div>
                        <span
                          className={`text-xs font-bold shrink-0 ${
                            profit >= 0 ? "text-emerald-600" : "text-rose-600"
                          }`}
                        >
                          {formatSignedINR(profit)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 mt-1.5 text-[11px]">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`px-1.5 py-0.5 rounded font-bold ${
                              isCodOrd
                                ? "bg-amber-50 text-amber-700 border border-amber-200"
                                : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            }`}
                          >
                            {ord.payment_method}
                          </span>
                          <span className="text-slate-500 truncate">
                            {ord.courier_partner || "Awaiting Dispatch"}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-bold text-slate-900">
                            ₹{formatINR(ord.total_amount)}
                          </span>
                          <span className="px-2 py-0.5 rounded-full font-bold bg-slate-100 text-slate-700">
                            {ord.whatsapp_confirm_status === "pending_whatsapp"
                              ? "Awaiting WA"
                              : isCancelled
                              ? "Cancelled"
                              : ord.delivery_status || "Processing"}
                          </span>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-slate-50 text-[11px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200/70">
                    <tr>
                      <th className="py-3 px-5">Order ID</th>
                      <th className="py-3 px-4">Customer</th>
                      <th className="py-3 px-4">Payment</th>
                      <th className="py-3 px-4">Courier &amp; AWB</th>
                      <th className="py-3 px-4">Delivery Status</th>
                      <th className="py-3 px-4">Selling Price</th>
                      <th className="py-3 px-4">Net Profit</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {recentOrders.map((ord) => (
                      <tr key={ord.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-5 font-bold text-[#FF7A00] whitespace-nowrap">
                          {ord.shopify_order_id}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <p className="font-semibold text-slate-900">{ord.customer_name}</p>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <p className="text-[11px] text-slate-400">{ord.customer_phone}</p>
                            {(() => {
                              let itemsList: any[] = [];
                              if (Array.isArray(ord.items)) itemsList = ord.items;
                              else if (typeof ord.items === "string") {
                                try { itemsList = JSON.parse(ord.items); } catch { itemsList = []; }
                              }
                              const hasBundle = itemsList.some((it) => (it.bundle_tier && Number(it.bundle_tier) > 1) || it.offer_label);
                              if (!hasBundle) return null;
                              return (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-orange-100 text-[#E65100]">
                                  ✨ Save More
                                </span>
                              );
                            })()}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold ${
                              ord.payment_method === "COD" || (ord.payment_method && ord.payment_method.toLowerCase().includes("cash"))
                                ? "bg-amber-50 text-amber-700 border border-amber-200"
                                : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            }`}
                          >
                            {ord.payment_method}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <p className="font-semibold text-slate-800">{ord.courier_partner || "Awaiting Dispatch"}</p>
                          <p className="text-[11px] text-slate-500 font-mono">{ord.shiprocket_awb || "AWB Pending"}</p>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {ord.whatsapp_confirm_status === "pending_whatsapp" ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 animate-pulse">
                              <Clock className="w-3 h-3 text-amber-600" /> Awaiting WA
                            </span>
                          ) : (ord.whatsapp_confirm_status === "cancelled" || ord.delivery_status === "Cancelled" || ord.status === "Cancelled") ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-600" /> Cancelled
                            </span>
                          ) : ord.delivery_status === "Delivered" ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" /> Delivered
                            </span>
                          ) : ord.delivery_status === "In Transit" ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-sky-100 text-sky-700">
                              <span className="w-1.5 h-1.5 rounded-full bg-sky-600" /> In Transit
                            </span>
                          ) : ord.delivery_status === "NDR" ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-700">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-600" /> NDR (Action)
                            </span>
                          ) : ord.delivery_status === "RTO Delivered" ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-600" /> RTO Delivered
                            </span>
                          ) : ord.delivery_status === "Out for Delivery" ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-700">
                              <span className="w-1.5 h-1.5 rounded-full bg-purple-600" /> Out for Delivery
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                              <span className="w-1.5 h-1.5 rounded-full bg-slate-500" /> Processing
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 font-bold text-slate-900 whitespace-nowrap">
                          ₹{formatINR(ord.total_amount)}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {(() => {
                            const isCancelled =
                              ord.delivery_status === "Cancelled" ||
                              ord.status === "Cancelled" ||
                              ord.whatsapp_confirm_status === "cancelled";
                            const profit = isCancelled ? 0 : roundCurrency(ord.net_profit || 0);
                            return (
                              <span
                                className={`font-bold ${
                                  profit >= 0 ? "text-emerald-600" : "text-rose-600"
                                }`}
                              >
                                {formatSignedINR(profit)}
                              </span>
                            );
                          })()}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <Link
                            href="/admin/orders"
                            className="text-xs font-semibold text-[#FF7A00] hover:underline"
                          >
                            Details
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {/* TIER 4: VELOCITY ANALYTICS & COST STRUCTURE */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Velocity Analytics &amp; Cost Breakdown
              </h2>
              <Link href="/admin/reports" className="text-xs font-semibold text-[#FF7A00] hover:underline">
                Full P&amp;L Reports →
              </Link>
            </div>

            {/* Compact Animated Bar Graph */}
            <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-sm flex flex-col justify-between space-y-3 overflow-hidden">
              {/* Graph Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                <div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h3 className="font-bold text-slate-900 text-sm sm:text-base tracking-tight">
                      Sales & Profit Velocity
                    </h3>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-50 text-[#FF7A00] border border-orange-200">
                      <BarChart3 className="w-3 h-3" />
                      Live BI
                    </span>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-800 border border-slate-200">
                      Total Sales: ₹{formatINR(kpis.grossSales ?? kpis.totalSales)}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Gross revenue vs. net retained earnings
                  </p>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-2 flex-wrap">
                  <div className="flex items-center gap-2 sm:gap-2.5 text-[10px] sm:text-[11px] font-medium mr-1">
                    <span className="flex items-center gap-1 text-slate-700">
                      <span className="w-2.5 h-2.5 rounded-sm bg-gradient-to-t from-[#FF7A00] to-[#FFA742]" />
                      <span>Sales</span>
                    </span>
                    <span className="flex items-center gap-1 text-slate-700">
                      <span className="w-2.5 h-2.5 rounded-sm bg-gradient-to-t from-[#10B981] to-[#34D399]" />
                      <span>Profit</span>
                    </span>
                  </div>

                  <div className="inline-flex p-0.5 bg-slate-100 rounded-lg text-[10px] sm:text-[11px] font-semibold">
                    <button
                      onClick={() => setChartViewMode("dual")}
                      className={`px-2 sm:px-2.5 py-0.5 rounded-md transition-all ${
                        chartViewMode === "dual"
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-slate-500 hover:text-slate-900"
                      }`}
                    >
                      Dual Bar
                    </button>
                    <button
                      onClick={() => setChartViewMode("margin")}
                      className={`px-2 sm:px-2.5 py-0.5 rounded-md transition-all ${
                        chartViewMode === "margin"
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-slate-500 hover:text-slate-900"
                      }`}
                    >
                      Margin %
                    </button>
                    <button
                      onClick={() => setChartViewMode("product")}
                      className={`px-2 sm:px-2.5 py-0.5 rounded-md transition-all ${
                        chartViewMode === "product"
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-slate-500 hover:text-slate-900"
                      }`}
                    >
                      By Product
                    </button>
                  </div>
                </div>
              </div>

              {chartViewMode === "product" ? (
                <div className="pt-2 pb-1 space-y-2.5 max-h-[210px] overflow-y-auto pr-1">
                  {(!kpis.productChartData || kpis.productChartData.length === 0) ? (
                    <div className="h-36 flex items-center justify-center text-xs text-slate-400">
                      No product orders in the selected period.
                    </div>
                  ) : (
                    kpis.productChartData.map((prod) => {
                      const maxProdSales = Math.max(
                        ...(kpis.productChartData || []).map((x) => x.sales),
                        1
                      );
                      const salesW = Math.min(100, Math.round((prod.sales / maxProdSales) * 100));
                      return (
                        <div key={prod.name} className="p-2 rounded-xl bg-slate-50/80 border border-slate-100">
                          <div className="flex items-center justify-between text-xs gap-2 mb-1">
                            <span className="font-bold text-slate-900 truncate">{prod.name}</span>
                            <div className="flex items-center gap-2 shrink-0 text-[11px]">
                              <span className="text-slate-500">{prod.orders} units</span>
                              <span className="font-semibold text-slate-700">₹{formatINR(prod.sales)}</span>
                              <span className={`font-bold ${prod.netProfit >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                                {formatSignedINR(prod.netProfit)} ({prod.margin}%)
                              </span>
                            </div>
                          </div>
                          <div className="w-full h-1.5 bg-slate-200/80 rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#FF7A00] to-[#FFA742]"
                              style={{ width: `${salesW}%` }}
                            />
                          </div>
                          {prod.adSpend > 0 && (
                            <p className="text-[10px] text-purple-600 mt-0.5 font-medium">
                              Includes ₹{formatINR(prod.adSpend)} allocated Meta Ad spend
                            </p>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              ) : (
              /* The Compact Visual Bar Chart Container */
              <div className="relative pt-3 pb-1 w-full overflow-hidden">
                {/* Background Horizontal Grid Lines */}
                <div className="absolute inset-x-0 top-3 bottom-7 flex flex-col justify-between pointer-events-none opacity-40">
                  <div className="border-b border-dashed border-slate-200 w-full flex justify-end">
                    <span className="text-[9px] text-slate-400 font-mono pr-1 -mt-2 bg-white/80 px-0.5 rounded">
                      ₹{maxSalesVal.toLocaleString("en-IN")}
                    </span>
                  </div>
                  <div className="border-b border-dashed border-slate-200 w-full flex justify-end">
                    <span className="text-[9px] text-slate-400 font-mono pr-1 -mt-2 bg-white/80 px-0.5 rounded">
                      ₹{Math.round(maxSalesVal * 0.5).toLocaleString("en-IN")}
                    </span>
                  </div>
                  <div className="border-b border-slate-200 w-full flex justify-end">
                    <span className="text-[9px] text-slate-400 font-mono pr-1 -mt-2 bg-white/80 px-0.5 rounded">₹0</span>
                  </div>
                </div>

                {/* Bar Columns Container */}
                <div className="relative z-10 flex items-end justify-between sm:justify-around h-36 sm:h-40 px-0.5 sm:px-4 gap-1 sm:gap-3 w-full min-w-0">
                  {chartPoints.map((pt, idx) => {
                    const salesHeightPct = maxSalesVal > 0 ? Math.min(100, Math.round((pt.sales / maxSalesVal) * 100)) : 0;
                    const profitHeightPct = maxSalesVal > 0 ? Math.min(100, Math.max(0, Math.round((pt.netProfit / maxSalesVal) * 100))) : 0;
                    const marginHeightPct = Math.min(100, Math.max(0, Math.round(pt.margin * 3.2)));

                    const isHovered = hoveredPoint?.label === pt.label;
                    const isFirst = idx === 0;
                    const isLast = idx === chartPoints.length - 1;

                    return (
                      <div
                        key={pt.label}
                        onMouseEnter={() => setHoveredPoint(pt)}
                        onMouseLeave={() => setHoveredPoint(null)}
                        className="flex-1 min-w-0 max-w-[85px] flex flex-col items-center h-full justify-end group cursor-pointer relative"
                      >
                        {/* Floating Tooltip */}
                        {isHovered && (
                          <div
                            className={`absolute -top-20 z-30 bg-slate-900 text-white rounded-xl px-2.5 sm:px-3 py-2 shadow-2xl text-[11px] w-36 sm:w-40 pointer-events-none animate-in fade-in zoom-in-95 duration-150 ${
                              isFirst
                                ? "left-0 transform-none"
                                : isLast
                                ? "right-0 left-auto transform-none"
                                : "left-1/2 -translate-x-1/2"
                            }`}
                          >
                            <p className="font-bold text-slate-200 border-b border-slate-700/60 pb-1 mb-1 flex items-center justify-between text-[10px]">
                              <span className="truncate mr-1">{pt.label}</span>
                              <span className="text-slate-400 shrink-0">{pt.orders} ord</span>
                            </p>
                            <div className="space-y-0.5">
                              <div className="flex justify-between items-center text-slate-300">
                                <span className="text-[#FFA742]">Sales:</span>
                                <span className="font-bold text-white">₹{pt.sales.toLocaleString("en-IN")}</span>
                              </div>
                              <div className="flex justify-between items-center text-slate-300">
                                <span className="text-[#34D399]">Profit:</span>
                                <span className="font-bold text-emerald-400">₹{pt.netProfit.toLocaleString("en-IN")}</span>
                              </div>
                              <div className="flex justify-between items-center text-slate-300 border-t border-slate-800 pt-0.5">
                                <span className="text-purple-300">Margin:</span>
                                <span className="font-bold text-purple-300">{pt.margin}%</span>
                              </div>
                            </div>
                          </div>
                        )}

                        {/* Bar Visuals */}
                        {chartViewMode === "dual" ? (
                          <div className="w-full flex items-end justify-center gap-0.5 sm:gap-1.5 h-[85%]">
                            {/* Sales Bar */}
                            <div
                              className="w-1/2 max-w-[12px] sm:max-w-[18px] rounded-t bg-gradient-to-t from-[#FF7A00] to-[#FFA742] shadow-sm transition-all duration-700 ease-out group-hover:brightness-110 relative"
                              style={{
                                height: `${salesHeightPct}%`,
                                minHeight: pt.sales > 0 ? "5px" : "0px",
                                transitionDelay: `${idx * 45}ms`,
                              }}
                            />

                            {/* Profit Bar */}
                            <div
                              className={`w-1/2 max-w-[12px] sm:max-w-[18px] rounded-t transition-all duration-700 ease-out group-hover:brightness-110 relative ${
                                pt.netProfit >= 0
                                  ? "bg-gradient-to-t from-[#10B981] to-[#34D399]"
                                  : "bg-gradient-to-t from-rose-500 to-rose-400"
                              }`}
                              style={{
                                height: `${profitHeightPct}%`,
                                minHeight: pt.netProfit !== 0 ? "5px" : "0px",
                                transitionDelay: `${idx * 45 + 20}ms`,
                              }}
                            />
                          </div>
                        ) : (
                          /* Margin % Mode Bar */
                          <div className="w-full flex items-end justify-center h-[85%]">
                            <div
                              className={`w-full max-w-[16px] sm:max-w-[28px] rounded-t transition-all duration-700 ease-out group-hover:brightness-110 relative ${
                                pt.margin >= 20
                                  ? "bg-gradient-to-t from-emerald-600 to-emerald-400"
                                  : pt.margin >= 10
                                  ? "bg-gradient-to-t from-[#FF7A00] to-[#FFA742]"
                                  : "bg-gradient-to-t from-rose-500 to-rose-400"
                              }`}
                              style={{
                                height: `${marginHeightPct}%`,
                                minHeight: "6px",
                                transitionDelay: `${idx * 45}ms`,
                              }}
                            >
                              <span className="hidden sm:group-hover:block absolute -top-4 left-1/2 -translate-x-1/2 text-[9px] font-bold text-slate-700 whitespace-nowrap">
                                {pt.margin}%
                              </span>
                            </div>
                          </div>
                        )}

                        {/* X-Axis Interval Label */}
                        <div className="w-full text-center pt-1.5 border-t border-slate-200">
                          <span className="text-[9px] sm:text-[10px] font-semibold text-slate-600 group-hover:text-[#FF7A00] transition-colors block truncate w-full text-center tracking-tight">
                            {/* On small mobile: show compact "01-05", "26-31" */}
                            <span className="sm:hidden">
                              {pt.label.includes(" - ")
                                ? pt.label.replace(/^[A-Za-z]+\s*/, "").replace(/\s*-\s*/, "-")
                                : pt.label}
                            </span>
                            {/* On tablet/desktop: show full "Oct 01 - 05" */}
                            <span className="hidden sm:inline">{pt.label}</span>
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              )}

              {/* Compact Quick Executive Insights Footer */}
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-[11px]">
                <div className="flex items-center gap-1.5 sm:gap-2 p-2 rounded-xl bg-orange-50/70 border border-orange-100 min-w-0">
                  <Award className="w-3.5 h-3.5 text-[#FF7A00] shrink-0" />
                  <div className="min-w-0 flex-1 truncate">
                    <span className="text-slate-500 block text-[10px]">Peak Interval:</span>
                    <span className="font-bold text-slate-900 block truncate text-[10px] sm:text-[11px]">
                      {peakPoint && peakPoint.sales > 0
                        ? `${peakPoint.label} (₹${peakPoint.sales.toLocaleString("en-IN")})`
                        : "No sales recorded"}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2 p-2 rounded-xl bg-emerald-50/70 border border-emerald-100 min-w-0">
                  <TrendingUp className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <div className="min-w-0 flex-1 truncate">
                    <span className="text-slate-500 block text-[10px]">Best Margin:</span>
                    <span className="font-bold text-emerald-800 block truncate text-[10px] sm:text-[11px]">
                      {bestMarginPoint && bestMarginPoint.orders > 0 && bestMarginPoint.margin > 0
                        ? `${bestMarginPoint.label} (${bestMarginPoint.margin}%)`
                        : "—"}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Operational Expenses Breakdown Bar */}
            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900 mb-3.5">
                Cost Structure Breakdown (
                <AnimatedCounter
                  isCurrency
                  value={kpis.productCosts + kpis.shippingCosts + kpis.rtoCharges + kpis.adSpend + kpis.otherExpenses}
                  prefix="₹"
                /> Total Outflow)
              </h3>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 sm:gap-3 text-xs">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                  <span className="text-slate-500 block">Product Costs (COGS)</span>
                  <span className="text-base font-bold text-slate-900 block mt-0.5">
                    <AnimatedCounter isCurrency value={kpis.productCosts} prefix="₹" />
                  </span>
                </div>

                <div className="p-3 bg-sky-50/60 rounded-xl border border-sky-100">
                  <span className="text-sky-700 block">Shipping</span>
                  <span className="text-base font-bold text-sky-900 block mt-0.5">
                    <AnimatedCounter isCurrency value={kpis.shippingCosts} prefix="₹" />
                  </span>
                </div>

                <div className="p-3 bg-rose-50/60 rounded-xl border border-rose-100">
                  <span className="text-rose-700 block">RTO Reverse Charges</span>
                  <span className="text-base font-bold text-rose-900 block mt-0.5">
                    <AnimatedCounter isCurrency value={kpis.rtoCharges} prefix="₹" />
                  </span>
                </div>

                <div className="p-3 bg-purple-50/60 rounded-xl border border-purple-100">
                  <span className="text-purple-700 block">Meta Ads Spend</span>
                  <span className="text-base font-bold text-purple-900 block mt-0.5">
                    <AnimatedCounter isCurrency value={kpis.adSpend} prefix="₹" />
                  </span>
                </div>

                <div className="p-3 bg-amber-50/60 rounded-xl border border-amber-100">
                  <span className="text-amber-700 block">Software &amp; Other</span>
                  <span className="text-base font-bold text-amber-900 block mt-0.5">
                    <AnimatedCounter isCurrency value={kpis.otherExpenses} prefix="₹" />
                  </span>
                </div>
              </div>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
