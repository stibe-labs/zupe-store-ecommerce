"use client";

import React, { useState, useEffect } from "react";
import { siteConfig } from "@/config/siteConfig";
import AdminSidebar from "@/components/admin/AdminSidebar";
import AdminHeader from "@/components/admin/AdminHeader";
import {
  RotateCcw,
  MinusCircle,
  Wallet,
  Clock,
  HelpCircle,
  Plus,
  Search,
  Filter,
  Download,
  CheckCircle2,
  PlayCircle,
  CheckCircle,
  MoreVertical,
  X,
  ExternalLink,
  ArrowRight,
  TrendingUp,
  Info,
} from "lucide-react";
import { RTOLedgerEntry, Supplier } from "@/lib/erpStore";

export default function RTORefundBalancePage() {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<
    "ledger" | "used" | "pending" | "suppliers" | "reports"
  >("ledger");

  const [ledger, setLedger] = useState<RTOLedgerEntry[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [supplierFilter, setSupplierFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  // Modals
  const [showAddCreditModal, setShowAddCreditModal] = useState(false);
  const [showUseCreditModal, setShowUseCreditModal] = useState(false);
  const [showHowItWorksModal, setShowHowItWorksModal] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<RTOLedgerEntry | null>(null);

  // Form state for Add Credit
  const [formSupplierId, setFormSupplierId] = useState("sup-a");
  const [formOrderId, setFormOrderId] = useState("");
  const [formProductName, setFormProductName] = useState("");
  const [formAmount, setFormAmount] = useState("");
  const [formStatus, setFormStatus] = useState<"Credited" | "Pending">("Credited");
  const [formNotes, setFormNotes] = useState("");

  // Form state for Use Credit
  const [useSupplierId, setUseSupplierId] = useState("sup-a");
  const [useOrderId, setUseOrderId] = useState("");
  const [useAmount, setUseAmount] = useState("");
  const [useNotes, setUseNotes] = useState("");

  // Summary Metrics (live from D1 / ERP — no hardcoded mock data)
  const [metrics, setMetrics] = useState({
    totalCreditsAdded: 0,
    totalCreditsUsed: 0,
    availableBalance: 0,
    pendingCredits: 0,
    statusBreakdown: {
      credited: { count: 0, amount: 0 },
      pending: { count: 0, amount: 0 },
      partiallyUsed: { count: 0, amount: 0 },
      fullyUsed: { count: 0, amount: 0 },
    },
  });

  const fetchData = async () => {
    setIsRefreshing(true);
    try {
      const url = new URL("/api/admin/rto-ledger", window.location.origin);
      if (supplierFilter !== "all") url.searchParams.set("supplier_id", supplierFilter);
      if (statusFilter !== "all") url.searchParams.set("status", statusFilter);
      if (searchQuery.trim()) url.searchParams.set("search", searchQuery.trim());

      const res = await fetch(url.toString());
      const data = await res.json();

      if (data.success) {
        setLedger(data.ledger || []);
        setSuppliers(data.suppliers || []);
        if (data.metrics) setMetrics(data.metrics);
      }
    } catch (err) {
      console.warn("Failed to fetch RTO ledger:", err);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [supplierFilter, statusFilter, searchQuery]);

  // Lock background scroll when modals are open
  useEffect(() => {
    if (showAddCreditModal || showUseCreditModal || showHowItWorksModal || Boolean(selectedEntry)) {
      document.body.classList.add("modal-open");
      document.documentElement.classList.add("modal-open");
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.classList.remove("modal-open");
        document.documentElement.classList.remove("modal-open");
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [showAddCreditModal, showUseCreditModal, showHowItWorksModal, selectedEntry]);

  // Handle Add RTO Credit submit
  const handleAddCredit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formOrderId || !formProductName || !formAmount) return;

    try {
      const res = await fetch("/api/admin/rto-ledger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          supplier_id: formSupplierId,
          order_id: formOrderId.startsWith("#") ? formOrderId : `#${formOrderId}`,
          product_name: formProductName,
          amount: Number(formAmount),
          status: formStatus,
          date: new Date().toLocaleDateString("en-GB", {
            day: "2-digit",
            month: "short",
            year: "numeric",
          }),
          notes: formNotes,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setShowAddCreditModal(false);
        setFormOrderId("");
        setFormProductName("");
        setFormAmount("");
        setFormNotes("");
        fetchData();
      } else {
        alert(data.error || "Failed to add RTO credit");
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Handle Use Credit submit
  const handleUseCredit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!useOrderId || !useAmount) return;

    try {
      const res = await fetch("/api/admin/rto-ledger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "use_credit",
          supplier_id: useSupplierId,
          order_id: "PO-OFFSET",
          used_against_order_id: useOrderId.startsWith("#") ? useOrderId : `#${useOrderId}`,
          amount_to_use: Number(useAmount),
          product_name: "Inventory PO Deduction",
          date: new Date().toLocaleDateString("en-GB", {
            day: "2-digit",
            month: "short",
            year: "numeric",
          }),
          notes: useNotes || `Deducted against order ${useOrderId}`,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setShowUseCreditModal(false);
        setUseOrderId("");
        setUseAmount("");
        setUseNotes("");
        fetchData();
      } else {
        alert(data.error || "Failed to apply credit");
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Export to CSV
  const handleExportCSV = () => {
    const headers = [
      "Date",
      "Order ID",
      "Supplier",
      "Product",
      "Type",
      "Amount (INR)",
      "Running Balance (INR)",
      "Status",
      "Used Against",
      "Notes",
    ];

    const rows = filteredLedger.map((row) => [
      `"${row.date}"`,
      `"${row.order_id}"`,
      `"${row.supplier_name || row.supplier_id}"`,
      `"${row.product_name}"`,
      `"${row.type}"`,
      row.amount,
      row.running_balance,
      `"${row.status}"`,
      `"${row.used_against_order_id || "-"}"`,
      `"${row.notes || ""}"`,
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `${siteConfig.slug}_rto_refund_balance_${new Date().toISOString().split("T")[0]}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Tab Filtering
  const filteredLedger = ledger.filter((item) => {
    if (activeTab === "used") return item.type === "Credit Used" || item.status === "Used";
    if (activeTab === "pending") return item.status === "Pending";
    return true;
  });

  return (
    <div className="min-h-screen bg-[#F4F7FA] text-slate-800 font-sans">
      {/* Sidebar */}
      <AdminSidebar
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      {/* Main Content Area */}
      <div className="lg:pl-56 flex flex-col min-h-screen">
        {/* Top Header */}
        <AdminHeader
          onOpenMobile={() => setMobileSidebarOpen(true)}
          onRefresh={fetchData}
          isRefreshing={isRefreshing}
        />

        {/* Page Body */}
        <main className="flex-1 px-2 sm:px-3 py-2.5 sm:py-3 w-full space-y-3 sm:space-y-3.5">
          {/* Header Row: Title, Subtitle & Action Buttons */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-emerald-100/80 text-emerald-600 flex items-center justify-center shadow-sm">
                <RotateCcw className="w-6 h-6 stroke-[2.2]" />
              </div>
              <div>
                <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                  RTO Refund Balance
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  Manage supplier credits from returned orders and track usage.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                onClick={() => setShowHowItWorksModal(true)}
                className="inline-flex items-center gap-2 px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold rounded-xl transition-all shadow-sm"
              >
                <HelpCircle className="w-4 h-4 text-[#061B2B]" />
                <span>How it works?</span>
              </button>

              <button
                onClick={() => setShowUseCreditModal(true)}
                className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2 bg-white border border-orange-200 hover:bg-orange-50 text-[#061B2B] text-xs sm:text-sm font-semibold rounded-xl transition-all shadow-sm"
              >
                <MinusCircle className="w-4 h-4 text-[#061B2B]" />
                <span>Use Credit</span>
              </button>

              <button
                onClick={() => setShowAddCreditModal(true)}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#27AAE1] hover:bg-[#1D96CA] text-white font-semibold text-xs sm:text-sm font-semibold rounded-xl transition-all shadow-sm shadow-[#27AAE1]/20"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>Add RTO Credit</span>
              </button>
            </div>
          </div>

          {/* 4 Top KPI Cards (Matching Image 3) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-5">
            {/* Card 1: Total RTO Credits Added */}
            <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-sm flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-4 hover:border-slate-300 transition-all">
              <div className="w-8 h-8 sm:w-12 sm:h-12 rounded-lg sm:rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 border border-emerald-100">
                <RotateCcw className="w-4 h-4 sm:w-6 sm:h-6 stroke-[2.2]" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
                  Total Credits Added
                </p>
                <p className="text-base sm:text-2xl font-bold text-slate-900 mt-0.5 tracking-tight truncate">
                  ₹{metrics.totalCreditsAdded.toLocaleString("en-IN")}
                </p>
                <p className="text-[10px] sm:text-xs text-slate-500 mt-0.5 truncate">
                  {metrics.statusBreakdown.credited.count + metrics.statusBreakdown.pending.count} RTO entries
                </p>
              </div>
            </div>

            {/* Card 2: Total Credits Used */}
            <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-sm flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-4 hover:border-slate-300 transition-all">
              <div className="w-8 h-8 sm:w-12 sm:h-12 rounded-lg sm:rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0 border border-rose-100">
                <MinusCircle className="w-4 h-4 sm:w-6 sm:h-6 stroke-[2.2]" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
                  Total Credits Used
                </p>
                <p className="text-base sm:text-2xl font-bold text-slate-900 mt-0.5 tracking-tight truncate">
                  ₹{metrics.totalCreditsUsed.toLocaleString("en-IN")}
                </p>
                <p className="text-[10px] sm:text-xs text-slate-500 mt-0.5 truncate">
                  {metrics.statusBreakdown.partiallyUsed.count + metrics.statusBreakdown.fullyUsed.count} reconciled
                </p>
              </div>
            </div>

            {/* Card 3: Available RTO Balance */}
            <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-sm flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-4 hover:border-slate-300 transition-all">
              <div className="w-8 h-8 sm:w-12 sm:h-12 rounded-lg sm:rounded-xl bg-orange-50 text-[#061B2B] flex items-center justify-center shrink-0 border border-orange-100">
                <Wallet className="w-4 h-4 sm:w-6 sm:h-6 stroke-[2.2]" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
                  Available Balance
                </p>
                <p className="text-base sm:text-2xl font-bold text-slate-900 mt-0.5 tracking-tight truncate">
                  ₹{metrics.availableBalance.toLocaleString("en-IN")}
                </p>
                <div className="flex items-center gap-1 mt-0.5 text-[10px] sm:text-xs text-[#061B2B] font-medium truncate">
                  <span>In-House Recovery Pool</span>
                  <Info className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#061B2B] shrink-0" />
                </div>
              </div>
            </div>

            {/* Card 4: Pending Supplier Credits */}
            <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-sm flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-4 hover:border-slate-300 transition-all">
              <div className="w-8 h-8 sm:w-12 sm:h-12 rounded-lg sm:rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0 border border-amber-100">
                <Clock className="w-4 h-4 sm:w-6 sm:h-6 stroke-[2.2]" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
                  Pending Credits
                </p>
                <p className="text-base sm:text-2xl font-bold text-slate-900 mt-0.5 tracking-tight truncate">
                  ₹{metrics.pendingCredits.toLocaleString("en-IN")}
                </p>
                <p className="text-[10px] sm:text-xs text-slate-500 mt-0.5 truncate">
                  {metrics.statusBreakdown.pending.count} pending entries
                </p>
              </div>
            </div>
          </div>

          {/* 3 Visual & Analytical Cards (Matching Image 3) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Chart 1: RTO Balance Overview (col-span-5) */}
            <div className="lg:col-span-5 bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/90 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">
                    RTO Balance Overview
                  </h3>
                  <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-500">
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" /> Credits Added
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-rose-500" /> Credits Used
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-[#27AAE1] text-white" /> Balance
                    </span>
                  </div>
                </div>

                {/* SVG Visual Chart */}
                <div className="mt-6 relative h-48 w-full flex flex-col justify-between">
                  {/* Grid Lines */}
                  <div className="absolute inset-0 flex flex-col justify-between pointer-events-none text-[10px] text-slate-400">
                    <div className="border-b border-slate-100 pb-0.5 flex justify-between">
                      <span>₹20,000</span>
                    </div>
                    <div className="border-b border-slate-100 pb-0.5 flex justify-between">
                      <span>₹15,000</span>
                    </div>
                    <div className="border-b border-slate-100 pb-0.5 flex justify-between">
                      <span>₹10,000</span>
                    </div>
                    <div className="border-b border-slate-100 pb-0.5 flex justify-between">
                      <span>₹5,000</span>
                    </div>
                    <div className="border-b border-slate-200 pb-0.5 flex justify-between">
                      <span>₹0</span>
                    </div>
                  </div>

                  {/* Live Ledger Trend Bars */}
                  <div className="relative z-10 pl-10 pr-2 h-full flex items-end justify-between">
                    {(() => {
                      const monthBuckets = new Map<string, { m: string; add: number; use: number }>();
                      for (const item of ledger) {
                        const dt = item.date || "Recent";
                        const label = dt.includes(" ") ? dt.split(" ")[1] : dt.slice(0, 7);
                        if (!monthBuckets.has(label)) {
                          monthBuckets.set(label, { m: label, add: 0, use: 0 });
                        }
                        const bucket = monthBuckets.get(label)!;
                        if (item.status === "Used" || item.status === "Partially Used") {
                          bucket.use += Number(item.amount) || 0;
                        } else {
                          bucket.add += Number(item.amount) || 0;
                        }
                      }
                      const cols = Array.from(monthBuckets.values()).slice(-8);
                      if (cols.length === 0) {
                        return (
                          <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
                            No RTO ledger entries yet
                          </div>
                        );
                      }
                      const maxVal = Math.max(1, ...cols.map((c) => Math.max(c.add, c.use)));
                      return cols.map((col, idx) => (
                        <div key={idx} className="flex flex-col items-center gap-1 group">
                          <div className="flex items-end gap-1 h-36">
                            <div
                              style={{ height: `${Math.max(6, Math.round((col.add / maxVal) * 100))}%` }}
                              className="w-2.5 bg-emerald-500 rounded-t transition-all group-hover:bg-emerald-600"
                              title={`Added: ₹${col.add.toLocaleString("en-IN")}`}
                            />
                            <div
                              style={{ height: `${Math.max(6, Math.round((col.use / maxVal) * 100))}%` }}
                              className="w-2.5 bg-rose-400 rounded-t transition-all group-hover:bg-rose-500"
                              title={`Used: ₹${col.use.toLocaleString("en-IN")}`}
                            />
                          </div>
                          <span className="text-[10px] text-slate-500 font-medium">{col.m}</span>
                        </div>
                      ));
                    })()}
                  </div>
                </div>
              </div>
            </div>

            {/* Chart 2: Vittal Digital Inventory Recovery Summary (col-span-4) */}
            <div className="lg:col-span-4 bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/90 shadow-sm flex flex-col justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                RTO Recovery Breakdown
              </h3>

              <div className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-3.5 sm:gap-4">
                <div className="relative w-36 h-36 flex items-center justify-center">
                  <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
                    <path
                      className="text-slate-100"
                      strokeWidth="4"
                      stroke="currentColor"
                      fill="none"
                      d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                    />
                    {metrics.totalCreditsAdded > 0 && (
                      <>
                        <path
                          className="text-emerald-500"
                          strokeDasharray={`${Math.min(100, Math.round((metrics.availableBalance / metrics.totalCreditsAdded) * 100))}, 100`}
                          strokeWidth="4"
                          stroke="currentColor"
                          fill="none"
                          d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                        />
                        <path
                          className="text-[#27AAE1]"
                          strokeDasharray={`${Math.min(100, Math.round((metrics.totalCreditsUsed / metrics.totalCreditsAdded) * 100))}, 100`}
                          strokeDashoffset={`-${Math.min(100, Math.round((metrics.availableBalance / metrics.totalCreditsAdded) * 100))}`}
                          strokeWidth="4"
                          stroke="currentColor"
                          fill="none"
                          d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                        />
                      </>
                    )}
                  </svg>

                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-sm font-semibold text-slate-900">
                      ₹{metrics.availableBalance.toLocaleString("en-IN")}
                    </span>
                    <span className="text-[10px] text-slate-500 font-medium">
                      Available
                    </span>
                  </div>
                </div>

                {/* Live Legend */}
                <div className="space-y-2.5 text-xs flex-1">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-slate-600">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Available Balance
                    </span>
                    <span className="font-semibold text-slate-900">₹{metrics.availableBalance.toLocaleString("en-IN")}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-slate-600">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#27AAE1]" /> Used / Settled
                    </span>
                    <span className="font-semibold text-slate-900">₹{metrics.totalCreditsUsed.toLocaleString("en-IN")}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-slate-600">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Pending Claim
                    </span>
                    <span className="font-semibold text-slate-900">₹{metrics.pendingCredits.toLocaleString("en-IN")}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Chart 3: RTO Status Breakdown (col-span-3) */}
            <div className="lg:col-span-3 bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/90 shadow-sm flex flex-col justify-between">
              <h3 className="text-sm font-semibold text-slate-900">RTO Status</h3>

              <div className="mt-4 space-y-3.5">
                {/* Credited */}
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <div className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
                      <CheckCircle2 className="w-3.5 h-3.5 stroke-[2.5]" />
                    </div>
                    <span className="font-semibold text-slate-800">Credited</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-slate-500">{metrics.statusBreakdown.credited.count}</span>
                    <span className="font-semibold text-slate-900">₹{metrics.statusBreakdown.credited.amount.toLocaleString("en-IN")}</span>
                  </div>
                </div>

                {/* Pending */}
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <div className="w-5 h-5 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center">
                      <Clock className="w-3.5 h-3.5 stroke-[2.5]" />
                    </div>
                    <span className="font-semibold text-slate-800">Pending</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-slate-500">{metrics.statusBreakdown.pending.count}</span>
                    <span className="font-semibold text-slate-900">₹{metrics.statusBreakdown.pending.amount.toLocaleString("en-IN")}</span>
                  </div>
                </div>

                {/* Partially Used */}
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <div className="w-5 h-5 rounded-full bg-orange-100 text-[#061B2B] flex items-center justify-center">
                      <PlayCircle className="w-3.5 h-3.5 stroke-[2.5]" />
                    </div>
                    <span className="font-semibold text-slate-800">Partially Used</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-slate-500">{metrics.statusBreakdown.partiallyUsed.count}</span>
                    <span className="font-semibold text-slate-900">₹{metrics.statusBreakdown.partiallyUsed.amount.toLocaleString("en-IN")}</span>
                  </div>
                </div>

                {/* Fully Used */}
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <div className="w-5 h-5 rounded-full bg-purple-100 text-purple-600 flex items-center justify-center">
                      <CheckCircle className="w-3.5 h-3.5 stroke-[2.5]" />
                    </div>
                    <span className="font-semibold text-slate-800">Fully Used</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-slate-500">{metrics.statusBreakdown.fullyUsed.count}</span>
                    <span className="font-semibold text-slate-900">₹{metrics.statusBreakdown.fullyUsed.amount.toLocaleString("en-IN")}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Sub-navigation Tabs (Matching Image 3) */}
          <div className="border-b border-slate-200">
            <nav className="flex space-x-6 sm:space-x-8 text-sm">
              {[
                { id: "ledger", label: "RTO Credit Ledger" },
                { id: "used", label: "Credits Used" },
                { id: "pending", label: "Pending Credits" },
                { id: "suppliers", label: "Supplier-wise" },
                { id: "reports", label: "Reports" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`pb-3 font-semibold text-xs sm:text-sm border-b-2 transition-all ${
                    activeTab === tab.id
                      ? "border-[#FF7A00] text-[#061B2B]"
                      : "border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </nav>
          </div>

          {/* Filters & Action Bar (Matching Image 3) */}
          <div className="bg-white rounded-xl p-3 border border-slate-200/90 shadow-sm flex flex-col md:flex-row items-center justify-between gap-3">
            {/* Search */}
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search order ID, product, supplier..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-8 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#061B2B]/20 focus:border-[#061B2B]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5 rounded-full hover:bg-slate-200/60"
                  aria-label="Clear RTO search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Dropdown Filters */}
            <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
              <select
                value={supplierFilter}
                onChange={(e) => setSupplierFilter(e.target.value)}
                className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-700 focus:outline-none"
              >
                <option value="all">All Suppliers</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-700 focus:outline-none"
              >
                <option value="all">All Status</option>
                <option value="Credited">Credited</option>
                <option value="Used">Used</option>
                <option value="Partially Used">Partially Used</option>
                <option value="Pending">Pending</option>
              </select>

              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setSupplierFilter("all");
                  setStatusFilter("all");
                }}
                disabled={searchQuery.trim() === "" && supplierFilter === "all" && statusFilter === "all"}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                  searchQuery.trim() !== "" || supplierFilter !== "all" || statusFilter !== "all"
                    ? "bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer shadow-xs"
                    : "bg-slate-100 text-slate-400 border border-slate-200/60 cursor-not-allowed opacity-60"
                }`}
                title="Reset all filters"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Filters</span>
              </button>

              <button
                onClick={handleExportCSV}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs sm:text-sm font-semibold rounded-xl transition-all"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export</span>
              </button>
            </div>
          </div>

          {/* Ledger Table (Matching Image 3) */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm text-slate-700">
                <thead className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <tr>
                    <th className="py-2.5 px-3 sm:px-6">Date</th>
                    <th className="py-2.5 px-3">Order ID</th>
                    <th className="py-2.5 px-3">Supplier</th>
                    <th className="py-2.5 px-3">Product</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3">Amount (₹)</th>
                    <th className="py-2.5 px-3">Balance (₹)</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Used Against</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {filteredLedger.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-8 text-center text-slate-400">
                        No RTO ledger entries found matching your criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredLedger.map((row) => (
                      <tr
                        key={row.id}
                        className="hover:bg-slate-50/70 transition-colors"
                      >
                        <td className="py-2.5 px-3 sm:px-6 text-slate-600 whitespace-nowrap">
                          {row.date}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-[#061B2B] hover:underline cursor-pointer whitespace-nowrap">
                          {row.order_id}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 font-semibold whitespace-nowrap">
                          {row.supplier_name || row.supplier_id}
                        </td>
                        <td className="py-2.5 px-3 text-slate-900 font-medium max-w-[200px] truncate">
                          {row.product_name}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {row.type === "RTO Credit" ? (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                              RTO Credit
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200/60">
                              Credit Used
                            </span>
                          )}
                        </td>
                        <td
                          className={`py-2.5 px-3 font-semibold whitespace-nowrap ${
                            row.amount > 0 ? "text-emerald-600" : "text-rose-600"
                          }`}
                        >
                          {row.amount > 0 ? `+${row.amount}` : row.amount}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-900 whitespace-nowrap">
                          {row.running_balance.toLocaleString("en-IN")}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {row.status === "Credited" && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100/70 text-emerald-700">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" /> Credited
                            </span>
                          )}
                          {row.status === "Used" && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-sky-100/70 text-sky-700">
                              <span className="w-1.5 h-1.5 rounded-full bg-sky-600" /> Used
                            </span>
                          )}
                          {row.status === "Partially Used" && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-orange-100/70 text-[#061B2B]">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#27AAE1] text-white" /> Partially Used
                            </span>
                          )}
                          {row.status === "Pending" && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100/70 text-amber-700">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-600" /> Pending
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap font-medium">
                          {row.used_against_order_id ? (
                            <span className="text-[#061B2B] font-semibold">
                              {row.used_against_order_id}
                            </span>
                          ) : (
                            "-"
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <button
                            onClick={() => setSelectedEntry(row)}
                            className="text-[#061B2B] font-semibold hover:text-[#E66E00] hover:underline text-xs mr-3"
                          >
                            View
                          </button>
                          <button className="text-slate-400 hover:text-slate-700">
                            <MoreVertical className="w-4 h-4 inline" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </main>
      </div>

      {/* ======================================================== */}
      {/* MODAL 1: ADD RTO CREDIT */}
      {/* ======================================================== */}
      {showAddCreditModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto overscroll-contain">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-600 flex items-center justify-center">
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                </div>
                <h3 className="font-semibold text-slate-900 text-base">
                  Add RTO Supplier Credit
                </h3>
              </div>
              <button
                onClick={() => setShowAddCreditModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddCredit} className="mt-4 space-y-4 text-xs sm:text-sm">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Supplier
                </label>
                <select
                  value={formSupplierId}
                  onChange={(e) => setFormSupplierId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#061B2B]/20 focus:border-[#061B2B]"
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} (Current Credit: ₹{s.available_rto_balance})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Returned Order ID
                  </label>
                  <input
                    type="text"
                    placeholder="#1060"
                    value={formOrderId}
                    onChange={(e) => setFormOrderId(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#061B2B]/20 focus:border-[#061B2B]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Credit Amount (₹)
                  </label>
                  <input
                    type="number"
                    placeholder="500"
                    value={formAmount}
                    onChange={(e) => setFormAmount(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#061B2B]/20 focus:border-[#061B2B]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Product Name
                </label>
                <input
                  type="text"
                  placeholder="Themra Epimedium Herbal Macun"
                  value={formProductName}
                  onChange={(e) => setFormProductName(e.target.value)}
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#061B2B]/20 focus:border-[#061B2B]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Status
                </label>
                <select
                  value={formStatus}
                  onChange={(e) => setFormStatus(e.target.value as any)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#061B2B]/20 focus:border-[#061B2B]"
                >
                  <option value="Credited">Credited (Supplier Restocked & Approved)</option>
                  <option value="Pending">Pending (Delivered to Supplier, Pending Verification)</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Notes
                </label>
                <textarea
                  rows={2}
                  placeholder="Returned unopened. Supplier credit memo received."
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#061B2B]/20 focus:border-[#061B2B]"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowAddCreditModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#27AAE1] text-white text-white rounded-xl hover:bg-[#E66E00] font-semibold shadow-sm shadow-[#27AAE1]/20"
                >
                  Save Credit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 2: USE CREDIT AGAINST NEW ORDER */}
      {/* ======================================================== */}
      {showUseCreditModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto overscroll-contain">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-orange-100 text-[#061B2B] flex items-center justify-center">
                  <MinusCircle className="w-4 h-4 stroke-[2.5]" />
                </div>
                <h3 className="font-semibold text-slate-900 text-base">
                  Deduct RTO Credit Against New Purchase
                </h3>
              </div>
              <button
                onClick={() => setShowUseCreditModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUseCredit} className="mt-4 space-y-4 text-xs sm:text-sm">
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-xs flex items-start gap-2">
                <Info className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
                <span>
                  Supplier credits are strictly isolated. You may only deduct credit against purchase orders for the same supplier.
                </span>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Select Supplier
                </label>
                <select
                  value={useSupplierId}
                  onChange={(e) => setUseSupplierId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#061B2B]/20 focus:border-[#061B2B]"
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} — Available Balance: ₹{s.available_rto_balance}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    New Order / PO ID
                  </label>
                  <input
                    type="text"
                    placeholder="#1076"
                    value={useOrderId}
                    onChange={(e) => setUseOrderId(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#061B2B]/20 focus:border-[#061B2B]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Credit to Apply (₹)
                  </label>
                  <input
                    type="number"
                    placeholder="300"
                    value={useAmount}
                    onChange={(e) => setUseAmount(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#061B2B]/20 focus:border-[#061B2B]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Notes
                </label>
                <textarea
                  rows={2}
                  placeholder="Offsetting product cost for customer order"
                  value={useNotes}
                  onChange={(e) => setUseNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#061B2B]/20 focus:border-[#061B2B]"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowUseCreditModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#27AAE1] text-white text-white rounded-xl hover:bg-[#E66E00] font-semibold shadow-sm shadow-[#27AAE1]/20"
                >
                  Apply Deduction
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 3: HOW IT WORKS (ACCOUNTING EXPLAINER) */}
      {/* ======================================================== */}
      {showHowItWorksModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 sm:p-7 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto overscroll-contain">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-orange-100 text-[#061B2B] flex items-center justify-center">
                  <HelpCircle className="w-5 h-5 stroke-[2.2]" />
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900 text-base">
                    How RTO Refund Balance Works
                  </h3>
                  <p className="text-xs text-slate-500">
                    Supplier credit lifecycle & double-entry accounting rules
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowHowItWorksModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-5 space-y-4 text-xs sm:text-sm text-slate-700">
              <div className="p-4 bg-orange-50/70 border border-orange-200 rounded-xl space-y-2">
                <h4 className="font-semibold text-orange-950 flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-[#27AAE1] text-white text-white text-[11px] font-semibold flex items-center justify-center">
                    1
                  </span>
                  Order Returns (RTO) to Supplier
                </h4>
                <p className="text-xs text-orange-900 leading-relaxed pl-6.5">
                  When a courier marks an order as RTO and delivers the parcel back to the supplier, the supplier inspects and restocks the goods, issuing you a Product Cost Credit Note.
                </p>
              </div>

              <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-2">
                <h4 className="font-semibold text-emerald-900 flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[11px] font-semibold flex items-center justify-center">
                    2
                  </span>
                  Credit Accrues in Supplier Balance
                </h4>
                <p className="text-xs text-emerald-800 leading-relaxed pl-6.5">
                  The refunded product cost (e.g. ₹500) is added to that specific supplier's RTO Refund Balance.
                </p>
              </div>

              <div className="p-4 bg-purple-50/70 border border-purple-200 rounded-xl space-y-2">
                <h4 className="font-semibold text-purple-900 flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-purple-600 text-white text-[11px] font-semibold flex items-center justify-center">
                    3
                  </span>
                  Auto-Deducted from Future Purchase Orders
                </h4>
                <p className="text-xs text-purple-800 leading-relaxed pl-6.5">
                  When you place subsequent customer orders with that supplier, the system deducts the product cost from the available balance. Cash payable to supplier becomes ₹0 until the balance is exhausted.
                </p>
              </div>

              <div className="p-3.5 bg-slate-900 text-white rounded-xl text-xs space-y-1">
                <p className="font-semibold text-amber-300 uppercase tracking-wider text-[11px]">
                  Important Accounting Rule:
                </p>
                <p className="text-slate-300">
                  The system does not count RTO Refund Balance as cash in hand or bank balance. It is an Accounts Receivable / Supplier Credit ledger strictly isolated per supplier.
                </p>
              </div>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                onClick={() => setShowHowItWorksModal(false)}
                className="px-5 py-2 bg-[#27AAE1] hover:bg-[#1D96CA] text-white font-semibold rounded-xl font-semibold text-xs sm:text-sm shadow-sm shadow-[#27AAE1]/20"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 4: ENTRY DETAILS VIEW */}
      {/* ======================================================== */}
      {selectedEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto overscroll-contain">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-semibold text-slate-900 text-base">
                Transaction Detail
              </h3>
              <button
                onClick={() => setSelectedEntry(null)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs sm:text-sm">
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Order ID:</span>
                <span className="font-semibold text-[#061B2B]">{selectedEntry.order_id}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Supplier:</span>
                <span className="font-semibold text-slate-800">{selectedEntry.supplier_name || selectedEntry.supplier_id}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Product:</span>
                <span className="font-medium text-slate-800">{selectedEntry.product_name}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Transaction Type:</span>
                <span className="font-semibold">{selectedEntry.type}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Amount:</span>
                <span className={`font-semibold ${selectedEntry.amount > 0 ? "text-emerald-600" : "text-rose-600"}`}>
                  ₹{Math.abs(selectedEntry.amount)}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Running Balance:</span>
                <span className="font-semibold text-slate-900">₹{selectedEntry.running_balance.toLocaleString("en-IN")}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Status:</span>
                <span className="font-semibold text-slate-800">{selectedEntry.status}</span>
              </div>
              {selectedEntry.used_against_order_id && (
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Used Against:</span>
                  <span className="font-semibold text-[#061B2B]">{selectedEntry.used_against_order_id}</span>
                </div>
              )}
              {selectedEntry.notes && (
                <div className="pt-1">
                  <span className="text-slate-500 block mb-1">Notes:</span>
                  <p className="p-2 bg-slate-50 rounded-lg text-slate-700 text-xs">
                    {selectedEntry.notes}
                  </p>
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end">
              <button
                onClick={() => setSelectedEntry(null)}
                className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold text-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
