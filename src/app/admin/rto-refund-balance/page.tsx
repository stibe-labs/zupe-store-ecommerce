"use client";

import React, { useState, useEffect } from "react";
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
  Edit2,
  Trash2,
  AlertCircle,
  RefreshCw,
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

  // Floating 3-dots Action Menu
  const [openActionMenu, setOpenActionMenu] = useState<{
    kind: "ledger" | "supplier";
    id: string;
    top: number;
    right: number;
  } | null>(null);

  // Edit / Delete Ledger Entry State
  const [editingEntry, setEditingEntry] = useState<RTOLedgerEntry | null>(null);
  const [editEntryOrderId, setEditEntryOrderId] = useState("");
  const [editEntryProduct, setEditEntryProduct] = useState("");
  const [editEntryAmount, setEditEntryAmount] = useState("");
  const [editEntryStatus, setEditEntryStatus] = useState<RTOLedgerEntry["status"]>("Credited");
  const [editEntryDate, setEditEntryDate] = useState("");
  const [editEntryUsedAgainst, setEditEntryUsedAgainst] = useState("");
  const [editEntryNotes, setEditEntryNotes] = useState("");
  const [deletingEntry, setDeletingEntry] = useState<RTOLedgerEntry | null>(null);
  const [entrySubmitting, setEntrySubmitting] = useState(false);
  const [entryActionError, setEntryActionError] = useState("");

  // Edit Balance / Delete Supplier State
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [editSupAvailable, setEditSupAvailable] = useState("");
  const [editSupAdded, setEditSupAdded] = useState("");
  const [editSupUsed, setEditSupUsed] = useState("");
  const [editSupPending, setEditSupPending] = useState("");
  const [deletingSupplier, setDeletingSupplier] = useState<Supplier | null>(null);
  const [supplierSubmitting, setSupplierSubmitting] = useState(false);
  const [supplierActionError, setSupplierActionError] = useState("");

  // Form state for Add Credit / Opening Balance
  const [formSupplierId, setFormSupplierId] = useState("");
  const [formEntryType, setFormEntryType] = useState<"RTO Credit" | "Opening Balance">("RTO Credit");
  const [formOrderId, setFormOrderId] = useState("");
  const [formProductName, setFormProductName] = useState("");
  const [formAmount, setFormAmount] = useState("");
  const [formStatus, setFormStatus] = useState<"Credited" | "Pending">("Credited");
  const [formNotes, setFormNotes] = useState("");

  // Form state for Use Credit
  const [useSupplierId, setUseSupplierId] = useState("");
  const [useOrderId, setUseOrderId] = useState("");
  const [useAmount, setUseAmount] = useState("");
  const [useNotes, setUseNotes] = useState("");

  // Summary Metrics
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
        const sups = data.suppliers || [];
        setSuppliers(sups);
        if (sups.length > 0) {
          setFormSupplierId((prev) => (prev && sups.some((s: Supplier) => s.id === prev) ? prev : sups[0].id));
          setUseSupplierId((prev) => (prev && sups.some((s: Supplier) => s.id === prev) ? prev : sups[0].id));
        }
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

  // Close floating 3-dots menu on outside click or Escape
  useEffect(() => {
    if (!openActionMenu) return;
    const closeMenu = () => setOpenActionMenu(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeMenu();
    };
    window.addEventListener("click", closeMenu);
    window.addEventListener("scroll", closeMenu, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("click", closeMenu);
      window.removeEventListener("scroll", closeMenu, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [openActionMenu]);

  // Lock background scroll when modals are open
  useEffect(() => {
    if (
      showAddCreditModal ||
      showUseCreditModal ||
      showHowItWorksModal ||
      Boolean(selectedEntry) ||
      Boolean(editingEntry) ||
      Boolean(deletingEntry) ||
      Boolean(editingSupplier) ||
      Boolean(deletingSupplier)
    ) {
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
  }, [
    showAddCreditModal,
    showUseCreditModal,
    showHowItWorksModal,
    selectedEntry,
    editingEntry,
    deletingEntry,
    editingSupplier,
    deletingSupplier,
  ]);

  // Handle Add RTO Credit / Opening Balance submit
  const handleAddCredit = async (e: React.FormEvent) => {
    e.preventDefault();
    const isOpening = formEntryType === "Opening Balance";
    const resolvedOrderId = isOpening ? formOrderId.trim() || "OPENING-BAL" : formOrderId.trim();
    const resolvedProductName = isOpening
      ? formProductName.trim() || "Opening Balance Carryforward"
      : formProductName.trim();
    if (!formSupplierId || !resolvedOrderId || !resolvedProductName || !formAmount) return;

    try {
      const res = await fetch("/api/admin/rto-ledger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          supplier_id: formSupplierId,
          type: formEntryType,
          order_id:
            isOpening || resolvedOrderId.startsWith("#")
              ? resolvedOrderId
              : `#${resolvedOrderId}`,
          product_name: resolvedProductName,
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
        setFormEntryType("RTO Credit");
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

  // Open 3-dots dropdown anchored cleanly to viewport
  const toggleActionMenu = (
    e: React.MouseEvent<HTMLButtonElement>,
    kind: "ledger" | "supplier",
    id: string
  ) => {
    e.stopPropagation();
    if (openActionMenu && openActionMenu.kind === kind && openActionMenu.id === id) {
      setOpenActionMenu(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const menuHeight = kind === "ledger" ? 132 : 96;
    const openUpward = rect.bottom + menuHeight > window.innerHeight - 12;
    setOpenActionMenu({
      kind,
      id,
      top: openUpward ? Math.max(8, rect.top - menuHeight - 6) : rect.bottom + 6,
      right: Math.max(8, window.innerWidth - rect.right),
    });
  };

  const openEditEntryModal = (row: RTOLedgerEntry) => {
    setEntryActionError("");
    setEditingEntry(row);
    setEditEntryOrderId(row.order_id || "");
    setEditEntryProduct(row.product_name || "");
    setEditEntryAmount(String(Math.abs(Number(row.amount) || 0)));
    setEditEntryStatus(row.status);
    setEditEntryDate(row.date || "");
    setEditEntryUsedAgainst(row.used_against_order_id || "");
    setEditEntryNotes(row.notes || "");
  };

  const handleSaveEditEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEntry) return;
    setEntrySubmitting(true);
    setEntryActionError("");

    try {
      const res = await fetch("/api/admin/rto-ledger", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingEntry.id,
          order_id: editEntryOrderId.trim(),
          product_name: editEntryProduct.trim(),
          amount: Number(editEntryAmount),
          status: editEntryStatus,
          date: editEntryDate.trim(),
          used_against_order_id: editEntryUsedAgainst.trim() || null,
          notes: editEntryNotes.trim(),
        }),
      });
      const data = await res.json();
      if (data.success) {
        setEditingEntry(null);
        fetchData();
      } else {
        setEntryActionError(data.error || "Failed to update ledger entry.");
      }
    } catch (err: any) {
      setEntryActionError(err.message || "Network error while updating entry.");
    } finally {
      setEntrySubmitting(false);
    }
  };

  const handleConfirmDeleteEntry = async () => {
    if (!deletingEntry) return;
    setEntrySubmitting(true);
    setEntryActionError("");

    try {
      const res = await fetch(
        `/api/admin/rto-ledger?id=${encodeURIComponent(deletingEntry.id)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (data.success) {
        setDeletingEntry(null);
        fetchData();
      } else {
        setEntryActionError(data.error || "Failed to delete ledger entry.");
      }
    } catch (err: any) {
      setEntryActionError(err.message || "Network error while deleting entry.");
    } finally {
      setEntrySubmitting(false);
    }
  };

  const openEditSupplierBalanceModal = (sup: Supplier) => {
    setSupplierActionError("");
    setEditingSupplier(sup);
    setEditSupAvailable(String(Number(sup.available_rto_balance) || 0));
    setEditSupAdded(String(Number(sup.total_credits_added) || 0));
    setEditSupUsed(String(Number(sup.total_credits_used) || 0));
    setEditSupPending(String(Number(sup.pending_credits) || 0));
  };

  const handleSaveEditSupplierBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSupplier) return;
    setSupplierSubmitting(true);
    setSupplierActionError("");

    try {
      const res = await fetch("/api/admin/suppliers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingSupplier.id,
          available_rto_balance: Number(editSupAvailable || 0),
          total_credits_added: Number(editSupAdded || 0),
          total_credits_used: Number(editSupUsed || 0),
          pending_credits: Number(editSupPending || 0),
        }),
      });
      const data = await res.json();
      if (data.success) {
        setEditingSupplier(null);
        fetchData();
      } else {
        setSupplierActionError(data.error || "Failed to update supplier balance.");
      }
    } catch (err: any) {
      setSupplierActionError(err.message || "Network error while updating supplier balance.");
    } finally {
      setSupplierSubmitting(false);
    }
  };

  const handleConfirmDeleteSupplier = async () => {
    if (!deletingSupplier) return;
    setSupplierSubmitting(true);
    setSupplierActionError("");

    try {
      const res = await fetch(
        `/api/admin/suppliers?id=${encodeURIComponent(deletingSupplier.id)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (data.success) {
        setDeletingSupplier(null);
        if (supplierFilter === deletingSupplier.id) {
          setSupplierFilter("all");
        }
        fetchData();
      } else {
        setSupplierActionError(data.error || "Failed to delete supplier.");
      }
    } catch (err: any) {
      setSupplierActionError(err.message || "Network error while deleting supplier.");
    } finally {
      setSupplierSubmitting(false);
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
      `zupe_rto_refund_balance_${new Date().toISOString().split("T")[0]}.csv`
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
    <div className="min-h-screen bg-[#F4F6FA] text-slate-800 font-sans">
      {/* Sidebar */}
      <AdminSidebar
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      {/* Main Content Area */}
      <div className="lg:pl-64 flex flex-col min-h-screen">
        {/* Top Header */}
        <AdminHeader
          onOpenMobile={() => setMobileSidebarOpen(true)}
          onRefresh={fetchData}
          isRefreshing={isRefreshing}
        />

        {/* Page Body */}
        <main className="flex-1 p-3 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto space-y-4 sm:space-y-6">
          {/* Header Row: Title, Subtitle & Action Buttons */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
            <div className="flex items-center gap-2.5 sm:gap-3.5">
              <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-emerald-100/80 text-emerald-600 flex items-center justify-center shadow-sm shrink-0">
                <RotateCcw className="w-4 h-4 sm:w-6 sm:h-6 stroke-[2.2]" />
              </div>
              <div>
                <h1 className="text-lg sm:text-2xl font-bold text-slate-900 tracking-tight">
                  RTO Refund Balance
                </h1>
                <p className="text-[11px] sm:text-sm text-slate-500 mt-0.5">
                  Manage supplier credits from returned orders and track usage.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5">
              <button
                onClick={() => setShowHowItWorksModal(true)}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-[11px] sm:text-sm font-semibold rounded-xl transition-all shadow-sm"
              >
                <HelpCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#FF7A00]" />
                <span>How it works?</span>
              </button>

              <button
                onClick={() => setShowUseCreditModal(true)}
                className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2 bg-white border border-orange-200 hover:bg-orange-50 text-[#FF7A00] text-xs sm:text-sm font-semibold rounded-xl transition-all shadow-sm"
              >
                <MinusCircle className="w-4 h-4 text-[#FF7A00]" />
                <span>Use Credit</span>
              </button>

              <button
                onClick={() => setShowAddCreditModal(true)}
                className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 bg-[#FF7A00] hover:bg-[#E66E00] text-white text-[11px] sm:text-sm font-semibold rounded-xl transition-all shadow-sm shadow-orange-500/25"
              >
                <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.5]" />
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
                  {metrics.statusBreakdown?.credited?.count || 0} order{metrics.statusBreakdown?.credited?.count === 1 ? "" : "s"}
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
                  {metrics.statusBreakdown?.fullyUsed?.count || 0} order{metrics.statusBreakdown?.fullyUsed?.count === 1 ? "" : "s"}
                </p>
              </div>
            </div>

            {/* Card 3: Available RTO Balance */}
            <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-sm flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-4 hover:border-slate-300 transition-all">
              <div className="w-8 h-8 sm:w-12 sm:h-12 rounded-lg sm:rounded-xl bg-orange-50 text-[#FF7A00] flex items-center justify-center shrink-0 border border-orange-100">
                <Wallet className="w-4 h-4 sm:w-6 sm:h-6 stroke-[2.2]" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
                  Available Balance
                </p>
                <p className="text-base sm:text-2xl font-bold text-slate-900 mt-0.5 tracking-tight truncate">
                  ₹{metrics.availableBalance.toLocaleString("en-IN")}
                </p>
                <div className="flex items-center gap-1 mt-0.5 text-[10px] sm:text-xs text-[#FF7A00] font-medium truncate">
                  <span>Supplier Credit</span>
                  <Info className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#FF7A00] shrink-0" />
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
                  {metrics.statusBreakdown?.pending?.count || 0} order{metrics.statusBreakdown?.pending?.count === 1 ? "" : "s"}
                </p>
              </div>
            </div>
          </div>

          {/* 3 Visual & Analytical Cards (Matching Image 3) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Chart 1: RTO Balance Overview (col-span-5) */}
            <div className="lg:col-span-5 bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">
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
                      <span className="w-2 h-2 rounded-full bg-[#FF7A00]" /> Balance
                    </span>
                  </div>
                </div>

                {/* SVG Visual Chart */}
                <div className="mt-6 relative h-48 w-full flex flex-col justify-between">
                  {ledger.length === 0 ? (
                    <div className="w-full h-full flex flex-col items-center justify-center text-center p-4">
                      <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 mb-2">
                        <RotateCcw className="w-5 h-5" />
                      </div>
                      <p className="text-xs font-semibold text-slate-700">No RTO transactions yet</p>
                      <p className="text-[10px] text-slate-400 mt-0.5 max-w-[240px]">
                        When an order is returned via courier, monthly credits and trends will appear here automatically.
                      </p>
                    </div>
                  ) : (
                    <>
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

                      {/* Bars & Trendline */}
                      <div className="relative z-10 pl-10 pr-2 h-full flex items-end justify-between">
                        {["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct"].map((m, idx) => (
                          <div key={idx} className="flex flex-col items-center gap-1 group">
                            <div className="flex items-end gap-0.5 h-36">
                              <div
                                style={{ height: "0%" }}
                                className="w-1.5 sm:w-2 bg-emerald-500 rounded-t transition-all group-hover:bg-emerald-600"
                              />
                            </div>
                            <span className="text-[10px] text-slate-500 font-medium">{m}</span>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Chart 2: Supplier-wise RTO Balance (col-span-4) */}
            <div className="lg:col-span-4 bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-sm flex flex-col justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Supplier-wise RTO Balance
              </h3>

              <div className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-6">
                {/* Donut representation */}
                <div className="relative w-36 h-36 flex items-center justify-center shrink-0">
                  <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
                    {/* Background Circle */}
                    <path
                      className="text-slate-100"
                      strokeWidth="4"
                      stroke="currentColor"
                      fill="none"
                      d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                    />
                    {metrics.availableBalance > 0 && (
                      <path
                        className="text-[#FF7A00]"
                        strokeDasharray="100, 100"
                        strokeWidth="4"
                        stroke="currentColor"
                        fill="none"
                        d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                      />
                    )}
                  </svg>

                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-sm font-bold text-slate-900">
                      ₹{metrics.availableBalance.toLocaleString("en-IN")}
                    </span>
                    <span className="text-[10px] text-slate-500 font-medium">
                      Total Balance
                    </span>
                  </div>
                </div>

                {/* Legend */}
                <div className="space-y-2.5 text-xs flex-1 min-w-0">
                  {suppliers.length === 0 ? (
                    <div className="text-slate-400 text-xs italic py-2">
                      No suppliers registered yet.
                    </div>
                  ) : (
                    suppliers.slice(0, 4).map((sup, idx) => {
                      const colors = ["bg-[#FF7A00]", "bg-amber-500", "bg-emerald-500", "bg-purple-600"];
                      return (
                        <div key={sup.id} className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-2 text-slate-600 truncate">
                            <span className={`w-2.5 h-2.5 rounded-full ${colors[idx % colors.length]} shrink-0`} />
                            <span className="truncate">{sup.name}</span>
                          </span>
                          <span className="font-bold text-slate-900 shrink-0">
                            ₹{(Number(sup.available_rto_balance) || 0).toLocaleString("en-IN")}
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            {/* Chart 3: RTO Status Breakdown (col-span-3) */}
            <div className="lg:col-span-3 bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-sm flex flex-col justify-between">
              <h3 className="text-sm font-bold text-slate-900">RTO Status</h3>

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
                    <span className="text-slate-500">{metrics.statusBreakdown?.credited?.count || 0}</span>
                    <span className="font-bold text-slate-900">
                      ₹{(metrics.statusBreakdown?.credited?.amount || 0).toLocaleString("en-IN")}
                    </span>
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
                    <span className="text-slate-500">{metrics.statusBreakdown?.pending?.count || 0}</span>
                    <span className="font-bold text-slate-900">
                      ₹{(metrics.statusBreakdown?.pending?.amount || 0).toLocaleString("en-IN")}
                    </span>
                  </div>
                </div>

                {/* Partially Used */}
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <div className="w-5 h-5 rounded-full bg-orange-100 text-[#FF7A00] flex items-center justify-center">
                      <PlayCircle className="w-3.5 h-3.5 stroke-[2.5]" />
                    </div>
                    <span className="font-semibold text-slate-800">Partially Used</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-slate-500">{metrics.statusBreakdown?.partiallyUsed?.count || 0}</span>
                    <span className="font-bold text-slate-900">
                      ₹{(metrics.statusBreakdown?.partiallyUsed?.amount || 0).toLocaleString("en-IN")}
                    </span>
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
                    <span className="text-slate-500">{metrics.statusBreakdown?.fullyUsed?.count || 0}</span>
                    <span className="font-bold text-slate-900">
                      ₹{(metrics.statusBreakdown?.fullyUsed?.amount || 0).toLocaleString("en-IN")}
                    </span>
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
                      ? "border-[#FF7A00] text-[#FF7A00]"
                      : "border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </nav>
          </div>

          {/* Filters & Action Bar (Matching Image 3) */}
          <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-sm flex flex-col md:flex-row items-center justify-between gap-3">
            {/* Search */}
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search order ID, product, supplier..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-8 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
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

          {/* Ledger Table or Supplier-wise Table */}
          {activeTab === "suppliers" ? (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm text-slate-700">
                  <thead className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <tr>
                      <th className="py-3.5 px-4 sm:px-6">Supplier</th>
                      <th className="py-3.5 px-4">Code</th>
                      <th className="py-3.5 px-4">Contact</th>
                      <th className="py-3.5 px-4">Credits Added (₹)</th>
                      <th className="py-3.5 px-4">Credits Used (₹)</th>
                      <th className="py-3.5 px-4">Pending (₹)</th>
                      <th className="py-3.5 px-4">Available Balance (₹)</th>
                      <th className="py-3.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {suppliers
                      .filter((s) => {
                        if (supplierFilter !== "all" && s.id !== supplierFilter) return false;
                        if (!searchQuery.trim()) return true;
                        const q = searchQuery.toLowerCase();
                        return (
                          s.name.toLowerCase().includes(q) ||
                          s.code.toLowerCase().includes(q) ||
                          (s.contact_person && s.contact_person.toLowerCase().includes(q))
                        );
                      })
                      .map((sup) => (
                        <tr key={sup.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3.5 px-4 sm:px-6 font-bold text-slate-900 whitespace-nowrap">
                            {sup.name}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[11px] font-bold">
                              {sup.code}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                            {sup.contact_person || sup.phone || "—"}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-emerald-600 whitespace-nowrap">
                            ₹{(Number(sup.total_credits_added) || 0).toLocaleString("en-IN")}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-rose-600 whitespace-nowrap">
                            ₹{(Number(sup.total_credits_used) || 0).toLocaleString("en-IN")}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-amber-600 whitespace-nowrap">
                            ₹{(Number(sup.pending_credits) || 0).toLocaleString("en-IN")}
                          </td>
                          <td className="py-3.5 px-4 font-extrabold text-slate-900 whitespace-nowrap">
                            ₹{(Number(sup.available_rto_balance) || 0).toLocaleString("en-IN")}
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={(e) => toggleActionMenu(e, "supplier", sup.id)}
                              aria-label={`Actions for ${sup.name}`}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                            >
                              <MoreVertical className="w-4 h-4 inline" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    {suppliers.length === 0 && (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-slate-400">
                          No suppliers found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm text-slate-700">
                  <thead className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <tr>
                      <th className="py-3.5 px-4 sm:px-6">Date</th>
                      <th className="py-3.5 px-4">Order ID</th>
                      <th className="py-3.5 px-4">Supplier</th>
                      <th className="py-3.5 px-4">Product</th>
                      <th className="py-3.5 px-4">Type</th>
                      <th className="py-3.5 px-4">Amount (₹)</th>
                      <th className="py-3.5 px-4">Balance (₹)</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4">Used Against</th>
                      <th className="py-3.5 px-4 text-right">Action</th>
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
                          <td className="py-3.5 px-4 sm:px-6 text-slate-600 whitespace-nowrap">
                            {row.date}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-[#FF7A00] hover:underline cursor-pointer whitespace-nowrap">
                            {row.order_id}
                          </td>
                          <td className="py-3.5 px-4 text-slate-700 font-semibold whitespace-nowrap">
                            {row.supplier_name || row.supplier_id}
                          </td>
                          <td className="py-3.5 px-4 text-slate-900 font-medium max-w-[200px] truncate">
                            {row.product_name}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {row.type === "RTO Credit" ? (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                                RTO Credit
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200/60">
                                Credit Used
                              </span>
                            )}
                          </td>
                          <td
                            className={`py-3.5 px-4 font-bold whitespace-nowrap ${
                              row.amount > 0 ? "text-emerald-600" : "text-rose-600"
                            }`}
                          >
                            {row.amount > 0 ? `+${row.amount}` : row.amount}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-slate-900 whitespace-nowrap">
                            {row.running_balance.toLocaleString("en-IN")}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {row.status === "Credited" && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100/70 text-emerald-700">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" /> Credited
                              </span>
                            )}
                            {row.status === "Used" && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-100/70 text-sky-700">
                                <span className="w-1.5 h-1.5 rounded-full bg-sky-600" /> Used
                              </span>
                            )}
                            {row.status === "Partially Used" && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-orange-100/70 text-[#FF7A00]">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#FF7A00]" /> Partially Used
                              </span>
                            )}
                            {row.status === "Pending" && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100/70 text-amber-700">
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-600" /> Pending
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-slate-500 whitespace-nowrap font-medium">
                            {row.used_against_order_id ? (
                              <span className="text-[#FF7A00] font-semibold">
                                {row.used_against_order_id}
                              </span>
                            ) : (
                              "-"
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setSelectedEntry(row)}
                              className="text-[#FF7A00] font-semibold hover:text-[#E66E00] hover:underline text-xs mr-2 cursor-pointer"
                            >
                              View
                            </button>
                            <button
                              type="button"
                              onClick={(e) => toggleActionMenu(e, "ledger", row.id)}
                              aria-label={`More actions for ${row.order_id}`}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                            >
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
          )}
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
                <h3 className="font-bold text-slate-900 text-base">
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
                  Entry Type
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFormEntryType("RTO Credit")}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                      formEntryType === "RTO Credit"
                        ? "bg-orange-50 border-[#FF7A00] text-[#FF7A00]"
                        : "bg-slate-50 border-slate-200 text-slate-600"
                    }`}
                  >
                    RTO Credit (Per Order)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFormEntryType("Opening Balance");
                      if (!formOrderId) setFormOrderId("OPENING-BAL");
                      if (!formProductName) setFormProductName("Opening Balance Carryforward");
                    }}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                      formEntryType === "Opening Balance"
                        ? "bg-orange-50 border-[#FF7A00] text-[#FF7A00]"
                        : "bg-slate-50 border-slate-200 text-slate-600"
                    }`}
                  >
                    Opening Balance
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Supplier
                </label>
                <select
                  value={formSupplierId}
                  onChange={(e) => setFormSupplierId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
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
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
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
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Product Name
                </label>
                <input
                  type="text"
                  placeholder="Dynamic Water Ripple Night Light"
                  value={formProductName}
                  onChange={(e) => setFormProductName(e.target.value)}
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Status
                </label>
                <select
                  value={formStatus}
                  onChange={(e) => setFormStatus(e.target.value as any)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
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
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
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
                  className="px-5 py-2 bg-[#FF7A00] text-white rounded-xl hover:bg-[#E66E00] font-semibold shadow-sm shadow-orange-500/25"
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
                <div className="w-8 h-8 rounded-lg bg-orange-100 text-[#FF7A00] flex items-center justify-center">
                  <MinusCircle className="w-4 h-4 stroke-[2.5]" />
                </div>
                <h3 className="font-bold text-slate-900 text-base">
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
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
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
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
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
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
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
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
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
                  className="px-5 py-2 bg-[#FF7A00] text-white rounded-xl hover:bg-[#E66E00] font-semibold shadow-sm shadow-orange-500/25"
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
                <div className="w-9 h-9 rounded-xl bg-orange-100 text-[#FF7A00] flex items-center justify-center">
                  <HelpCircle className="w-5 h-5 stroke-[2.2]" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">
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
                <h4 className="font-bold text-orange-950 flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-[#FF7A00] text-white text-[11px] font-bold flex items-center justify-center">
                    1
                  </span>
                  Order Returns (RTO) to Supplier
                </h4>
                <p className="text-xs text-orange-900 leading-relaxed pl-6.5">
                  When a courier marks an order as RTO and delivers the parcel back to the supplier, the supplier inspects and restocks the goods, issuing you a Product Cost Credit Note.
                </p>
              </div>

              <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-2">
                <h4 className="font-bold text-emerald-900 flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[11px] font-bold flex items-center justify-center">
                    2
                  </span>
                  Credit Accrues in Supplier Balance
                </h4>
                <p className="text-xs text-emerald-800 leading-relaxed pl-6.5">
                  The refunded product cost (e.g. ₹500) is added to that specific supplier's RTO Refund Balance.
                </p>
              </div>

              <div className="p-4 bg-purple-50/70 border border-purple-200 rounded-xl space-y-2">
                <h4 className="font-bold text-purple-900 flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-purple-600 text-white text-[11px] font-bold flex items-center justify-center">
                    3
                  </span>
                  Auto-Deducted from Future Purchase Orders
                </h4>
                <p className="text-xs text-purple-800 leading-relaxed pl-6.5">
                  When you place subsequent customer orders with that supplier, the system deducts the product cost from the available balance. Cash payable to supplier becomes ₹0 until the balance is exhausted.
                </p>
              </div>

              <div className="p-3.5 bg-slate-900 text-white rounded-xl text-xs space-y-1">
                <p className="font-bold text-amber-300 uppercase tracking-wider text-[11px]">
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
                className="px-5 py-2 bg-[#FF7A00] hover:bg-[#E66E00] text-white rounded-xl font-semibold text-xs sm:text-sm shadow-sm shadow-orange-500/25"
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
              <h3 className="font-bold text-slate-900 text-base">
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
                <span className="font-bold text-[#FF7A00]">{selectedEntry.order_id}</span>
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
                <span className="font-bold">{selectedEntry.type}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Amount:</span>
                <span className={`font-bold ${selectedEntry.amount > 0 ? "text-emerald-600" : "text-rose-600"}`}>
                  ₹{Math.abs(selectedEntry.amount)}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Running Balance:</span>
                <span className="font-bold text-slate-900">₹{selectedEntry.running_balance.toLocaleString("en-IN")}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Status:</span>
                <span className="font-semibold text-slate-800">{selectedEntry.status}</span>
              </div>
              {selectedEntry.used_against_order_id && (
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Used Against:</span>
                  <span className="font-bold text-[#FF7A00]">{selectedEntry.used_against_order_id}</span>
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

      {/* ======================================================== */}
      {/* FLOATING 3-DOTS ACTION DROPDOWN MENU */}
      {/* ======================================================== */}
      {openActionMenu && (() => {
        const targetLedger =
          openActionMenu.kind === "ledger"
            ? ledger.find((l) => l.id === openActionMenu.id)
            : null;
        const targetSupplier =
          openActionMenu.kind === "supplier"
            ? suppliers.find((s) => s.id === openActionMenu.id)
            : null;

        if (!targetLedger && !targetSupplier) return null;

        return (
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ top: openActionMenu.top, right: openActionMenu.right }}
            className="fixed z-50 w-44 rounded-xl bg-white border border-slate-200 shadow-xl py-1.5 text-xs font-semibold text-slate-700 animate-in fade-in zoom-in-95 duration-150"
          >
            {targetLedger && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setOpenActionMenu(null);
                    setSelectedEntry(targetLedger);
                  }}
                  className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                  <span>View Details</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenActionMenu(null);
                    openEditEntryModal(targetLedger);
                  }}
                  className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5 text-[#FF7A00]" />
                  <span>Edit Entry</span>
                </button>
                <div className="my-1 border-t border-slate-100" />
                <button
                  type="button"
                  onClick={() => {
                    setOpenActionMenu(null);
                    setEntryActionError("");
                    setDeletingEntry(targetLedger);
                  }}
                  className="w-full px-3.5 py-2 text-left hover:bg-rose-50 flex items-center gap-2 text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Entry</span>
                </button>
              </>
            )}

            {targetSupplier && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setOpenActionMenu(null);
                    openEditSupplierBalanceModal(targetSupplier);
                  }}
                  className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5 text-[#FF7A00]" />
                  <span>Edit Balance</span>
                </button>
                <div className="my-1 border-t border-slate-100" />
                <button
                  type="button"
                  onClick={() => {
                    setOpenActionMenu(null);
                    setSupplierActionError("");
                    setDeletingSupplier(targetSupplier);
                  }}
                  className="w-full px-3.5 py-2 text-left hover:bg-rose-50 flex items-center gap-2 text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Supplier</span>
                </button>
              </>
            )}
          </div>
        );
      })()}

      {/* ======================================================== */}
      {/* MODAL 5: EDIT RTO LEDGER ENTRY */}
      {/* ======================================================== */}
      {editingEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto overscroll-contain">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Edit2 className="w-5 h-5 text-[#FF7A00]" />
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Edit RTO Entry</h3>
                  <p className="text-[11px] text-slate-500">
                    {editingEntry.supplier_name || editingEntry.supplier_id} • {editingEntry.type}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={entrySubmitting}
                onClick={() => setEditingEntry(null)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEditEntry} className="mt-4 space-y-3.5 text-xs sm:text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Order ID</label>
                  <input
                    type="text"
                    required
                    value={editEntryOrderId}
                    onChange={(e) => setEditEntryOrderId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Date</label>
                  <input
                    type="text"
                    required
                    value={editEntryDate}
                    onChange={(e) => setEditEntryDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Product Name</label>
                <input
                  type="text"
                  required
                  value={editEntryProduct}
                  onChange={(e) => setEditEntryProduct(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Amount (₹)</label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={editEntryAmount}
                    onChange={(e) => setEditEntryAmount(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00] font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Status</label>
                  <select
                    value={editEntryStatus}
                    onChange={(e) => setEditEntryStatus(e.target.value as any)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
                  >
                    <option value="Credited">Credited</option>
                    <option value="Pending">Pending</option>
                    <option value="Partially Used">Partially Used</option>
                    <option value="Used">Used</option>
                  </select>
                </div>
              </div>

              {editingEntry.type === "Credit Used" && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Used Against Order ID
                  </label>
                  <input
                    type="text"
                    value={editEntryUsedAgainst}
                    onChange={(e) => setEditEntryUsedAgainst(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
                  />
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={editEntryNotes}
                  onChange={(e) => setEditEntryNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
                />
              </div>

              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800">
                Saving automatically adjusts{" "}
                <strong>{editingEntry.supplier_name || editingEntry.supplier_id}</strong>&apos;s RTO
                balances by the difference.
              </div>

              {entryActionError && (
                <div className="p-2.5 rounded-xl bg-rose-100 border border-rose-300 text-xs text-rose-800 font-semibold">
                  {entryActionError}
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={entrySubmitting}
                  onClick={() => setEditingEntry(null)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={entrySubmitting}
                  className="px-4 py-2 bg-[#FF7A00] hover:bg-[#E66E00] text-white rounded-xl font-semibold shadow-sm disabled:opacity-60 cursor-pointer flex items-center gap-1.5"
                >
                  {entrySubmitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Changes</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 6: DELETE RTO LEDGER ENTRY CONFIRMATION */}
      {/* ======================================================== */}
      {deletingEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-rose-200 space-y-4">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                  <Trash2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Delete RTO Entry?</h3>
                  <p className="text-[11px] text-slate-500">
                    {deletingEntry.order_id} • {deletingEntry.supplier_name || deletingEntry.supplier_id}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={entrySubmitting}
                onClick={() => setDeletingEntry(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Type / Status:</span>
                <span className="font-bold text-slate-900">
                  {deletingEntry.type} ({deletingEntry.status})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Product:</span>
                <span className="font-semibold text-slate-800 truncate max-w-[220px]">
                  {deletingEntry.product_name}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Amount:</span>
                <span className="font-bold text-slate-900">
                  ₹{Math.abs(deletingEntry.amount).toLocaleString("en-IN")}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200/80 space-y-2 text-xs text-slate-700">
              <p className="font-bold text-rose-900 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>What clicking &quot;Delete Entry&quot; will do:</span>
              </p>
              <ul className="space-y-1.5 pl-5 list-disc text-[11px] leading-relaxed">
                <li>
                  <strong>Permanently deletes this ledger row</strong> ({deletingEntry.order_id}) from
                  the RTO Credit Ledger.
                </li>
                <li>
                  <strong>Reverses its balance impact</strong> on{" "}
                  <strong>{deletingEntry.supplier_name || deletingEntry.supplier_id}</strong> (
                  {deletingEntry.type === "Credit Used"
                    ? `adds ₹${Math.abs(deletingEntry.amount).toLocaleString("en-IN")} back to Available Balance`
                    : deletingEntry.status === "Pending"
                    ? `subtracts ₹${Math.abs(deletingEntry.amount).toLocaleString("en-IN")} from Pending Credits`
                    : `subtracts ₹${Math.abs(deletingEntry.amount).toLocaleString("en-IN")} from Available Balance & Credits Added`}
                  ).
                </li>
              </ul>
            </div>

            {entryActionError && (
              <div className="p-2.5 rounded-xl bg-rose-100 border border-rose-300 text-xs text-rose-800 font-semibold">
                {entryActionError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={entrySubmitting}
                onClick={() => setDeletingEntry(null)}
                className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={entrySubmitting}
                onClick={handleConfirmDeleteEntry}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-sm disabled:opacity-60 cursor-pointer flex items-center gap-1.5"
              >
                {entrySubmitting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Entry</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 7: EDIT SUPPLIER BALANCE */}
      {/* ======================================================== */}
      {editingSupplier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto overscroll-contain">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Wallet className="w-5 h-5 text-[#FF7A00]" />
                <div>
                  <h3 className="font-bold text-slate-900 text-base">
                    Edit Supplier Opening &amp; RTO Balance
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {editingSupplier.name} ({editingSupplier.code})
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={supplierSubmitting}
                onClick={() => setEditingSupplier(null)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEditSupplierBalance} className="mt-4 space-y-3.5 text-xs sm:text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Opening / Available Balance (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={editSupAvailable}
                    onChange={(e) => setEditSupAvailable(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00] font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Total Credits Added (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={editSupAdded}
                    onChange={(e) => setEditSupAdded(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00] font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Credits Used (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={editSupUsed}
                    onChange={(e) => setEditSupUsed(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00] font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Pending Credits (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={editSupPending}
                    onChange={(e) => setEditSupPending(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00] font-bold"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] text-slate-600">
                <span>Need to clear all balances for {editingSupplier.name}?</span>
                <button
                  type="button"
                  onClick={() => {
                    setEditSupAvailable("0");
                    setEditSupAdded("0");
                    setEditSupUsed("0");
                    setEditSupPending("0");
                  }}
                  className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold border border-rose-200 cursor-pointer"
                >
                  Reset to ₹0
                </button>
              </div>

              {supplierActionError && (
                <div className="p-2.5 rounded-xl bg-rose-100 border border-rose-300 text-xs text-rose-800 font-semibold">
                  {supplierActionError}
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={supplierSubmitting}
                  onClick={() => setEditingSupplier(null)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={supplierSubmitting}
                  className="px-4 py-2 bg-[#FF7A00] hover:bg-[#E66E00] text-white rounded-xl font-semibold shadow-sm disabled:opacity-60 cursor-pointer flex items-center gap-1.5"
                >
                  {supplierSubmitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Balance</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 8: DELETE SUPPLIER CONFIRMATION */}
      {/* ======================================================== */}
      {deletingSupplier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-rose-200 space-y-4">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                  <Trash2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Delete Supplier?</h3>
                  <p className="text-[11px] text-slate-500">
                    {deletingSupplier.name} ({deletingSupplier.code})
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={supplierSubmitting}
                onClick={() => setDeletingSupplier(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Available Balance:</span>
                <span className="font-bold text-slate-900">
                  ₹{(Number(deletingSupplier.available_rto_balance) || 0).toLocaleString("en-IN")}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Total Credits Added:</span>
                <span className="font-semibold text-emerald-700">
                  ₹{(Number(deletingSupplier.total_credits_added) || 0).toLocaleString("en-IN")}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Pending Credits:</span>
                <span className="font-semibold text-amber-700">
                  ₹{(Number(deletingSupplier.pending_credits) || 0).toLocaleString("en-IN")}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200/80 space-y-2 text-xs text-slate-700">
              <p className="font-bold text-rose-900 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>What clicking &quot;Delete Supplier&quot; will do:</span>
              </p>
              <ul className="space-y-1.5 pl-5 list-disc text-[11px] leading-relaxed">
                <li>
                  <strong>Permanently deletes {deletingSupplier.name}:</strong> Removes this supplier
                  from Suppliers and RTO Refund Balance. This cannot be undone.
                </li>
                <li>
                  <strong>Removes all RTO ledger entries for this supplier</strong> and deducts its{" "}
                  <strong>
                    ₹{(Number(deletingSupplier.available_rto_balance) || 0).toLocaleString("en-IN")}
                  </strong>{" "}
                  balance from the top KPI cards.
                </li>
                <li>
                  <strong>Customer orders stay safe:</strong> Existing storefront orders in{" "}
                  <strong>Admin → Orders</strong> are NOT deleted.
                </li>
              </ul>
            </div>

            {supplierActionError && (
              <div className="p-2.5 rounded-xl bg-rose-100 border border-rose-300 text-xs text-rose-800 font-semibold">
                {supplierActionError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={supplierSubmitting}
                onClick={() => setDeletingSupplier(null)}
                className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={supplierSubmitting}
                onClick={handleConfirmDeleteSupplier}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-sm disabled:opacity-60 cursor-pointer flex items-center gap-1.5"
              >
                {supplierSubmitting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Supplier</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
