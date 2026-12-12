"use client";

import React, { useState, useEffect, useMemo } from "react";
import AdminSidebar from "@/components/admin/AdminSidebar";
import AdminHeader from "@/components/admin/AdminHeader";
import {
  CreditCard,
  Plus,
  CheckCircle2,
  Clock,
  Building,
  X,
  FileCheck,
  Truck,
  Store,
  AlertCircle,
  Landmark,
} from "lucide-react";
import type { RemittanceRecord, ERPOrder } from "@/lib/erpStore";

interface EnrichedCodOrder extends ERPOrder {
  supplier_name?: string;
  supplier_payout_model?: string;
  online_advance: number;
  cod_balance: number;
  expected_payout: number;
  payout_owner: "shiprocket" | "supplier" | "direct_to_me";
  payout_owner_label?: string;
  effective_remittance_status: "Pending" | "Remitted" | "Cancelled / RTO";
  cod_stage: "processing" | "expected" | "receivable" | "received" | "cancelled_rto";
}

interface EnrichedOnlineTxn extends ERPOrder {
  payment_kind: "Full Prepaid" | "COD Advance";
  online_paid: number;
  cod_balance: number;
  razorpay_fee: number;
  razorpay_fee_pct: number;
  razorpay_net_settled: number;
  razorpay_settlement_date: string | null;
  razorpay_utr: string | null;
  razorpay_settled: boolean;
  is_estimated_fee: boolean;
}

interface FailedRazorpayPayment {
  id: string;
  order_id?: string;
  amount: number;
  method: string;
  contact: string;
  email: string;
  description: string;
  error_description: string;
  created_at: string;
}

export default function AdminPaymentsPage() {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"cod" | "prepaid">("cod");
  const [codFilter, setCodFilter] = useState<
    "all" | "expected" | "receivable" | "processing" | "shiprocket" | "supplier" | "direct_to_me" | "remitted"
  >("all");
  const [onlineFilter, setOnlineFilter] = useState<
    "all" | "prepaid" | "cod_advance" | "failed"
  >("all");

  const [remittances, setRemittances] = useState<RemittanceRecord[]>([]);
  const [codOrders, setCodOrders] = useState<EnrichedCodOrder[]>([]);
  const [onlineTransactions, setOnlineTransactions] = useState<EnrichedOnlineTxn[]>([]);
  const [failedPayments, setFailedPayments] = useState<FailedRazorpayPayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  const [metrics, setMetrics] = useState({
    totalCollected: 0,
    totalDeducted: 0,
    totalRemitted: 0,
    processingUnshippedCOD: 0,
    expectedShippedCOD: 0,
    receivableDeliveredCOD: 0,
    receivableShiprocketCOD: 0,
    receivableSupplierCOD: 0,
    receivableDirectCOD: 0,
    pendingCODRemittance: 0,
    pendingShiprocketCOD: 0,
    pendingSupplierCOD: 0,
    pendingDirectCOD: 0,
    pendingDeliveredCOD: 0,
    comingIn7Days: 0,
    totalPrepaidAmount: 0,
    fullPrepaidAmount: 0,
    fullPrepaidCount: 0,
    codAdvanceAmount: 0,
    codAdvanceCount: 0,
    prepaidOrdersCount: 0,
    totalRazorpayFees: 0,
    totalShiprocketCharges: 0,
    pendingCodCount: 0,
  });

  // Record Remittance Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [source, setSource] = useState<"shiprocket" | "supplier" | "direct_to_me">("shiprocket");
  const [crnId, setCrnId] = useState("");
  const [courier, setCourier] = useState("Shiprocket CRN Payout");
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [collected, setCollected] = useState("");
  const [deducted, setDeducted] = useState("");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [bankUtr, setBankUtr] = useState("");
  const [ordersCount, setOrdersCount] = useState("1");
  const [submittingBatch, setSubmittingBatch] = useState(false);

  // Month Close Bank Reconciliation Modal (Feature 14)
  const [showMonthCloseModal, setShowMonthCloseModal] = useState(false);
  const [mcMonth, setMcMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [mcLoading, setMcLoading] = useState(false);
  const [mcSaving, setMcSaving] = useState(false);
  const [mcData, setMcData] = useState<any>(null);
  const [mcOpeningInput, setMcOpeningInput] = useState("0");
  const [mcActualInput, setMcActualInput] = useState("");
  const [mcNotes, setMcNotes] = useState("");
  const [mcSavedToast, setMcSavedToast] = useState<string | null>(null);

  const loadMonthClose = async (monthStr: string) => {
    setMcLoading(true);
    setMcSavedToast(null);
    try {
      const res = await fetch(`/api/admin/month-close?month=${encodeURIComponent(monthStr)}`, { cache: "no-store" });
      const data = await res.json();
      if (data.success) {
        setMcData(data);
        setMcOpeningInput(String(data.openingBalance ?? 0));
        setMcActualInput(
          data.savedClose?.actualBankBalance !== undefined
            ? String(data.savedClose.actualBankBalance)
            : String(data.expectedClosing ?? 0)
        );
        setMcNotes(data.savedClose?.notes || "");
      }
    } catch (err) {
      console.warn("Month close load failed:", err);
    } finally {
      setMcLoading(false);
    }
  };

  const handleOpenMonthClose = () => {
    setShowMonthCloseModal(true);
    loadMonthClose(mcMonth);
  };

  const handleSaveMonthClose = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mcData) return;
    setMcSaving(true);
    const opening = Number(mcOpeningInput) || 0;
    const inflows = Number(mcData.inflows?.total) || 0;
    const outflows = Number(mcData.outflows?.total) || 0;
    const expectedClosing = Math.round((opening + inflows - outflows) * 100) / 100;
    const actualBank = Number(mcActualInput) || 0;
    try {
      const res = await fetch("/api/admin/month-close", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          month: mcMonth,
          openingBalance: opening,
          expectedClosing,
          actualBankBalance: actualBank,
          inflowsTotal: inflows,
          outflowsTotal: outflows,
          notes: mcNotes,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setMcSavedToast(`Saved close for ${mcMonth}.`);
        loadMonthClose(mcMonth);
      }
    } catch (err) {
      console.error("Save month close failed:", err);
    } finally {
      setMcSaving(false);
    }
  };

  const fetchRemittances = async () => {
    setIsRefreshing(true);
    try {
      const res = await fetch("/api/admin/remittances");
      const data = await res.json();
      if (data.success) {
        setRemittances(data.remittances || []);
        if (Array.isArray(data.codOrders)) {
          setCodOrders(data.codOrders);
        }
        if (Array.isArray(data.onlineTransactions)) {
          setOnlineTransactions(data.onlineTransactions);
        }
        if (Array.isArray(data.failedPayments)) {
          setFailedPayments(data.failedPayments);
        }
        if (data.metrics) setMetrics(data.metrics);
      }
    } catch (err) {
      console.warn("Error fetching remittances:", err);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchRemittances();
  }, []);

  useEffect(() => {
    if (showAddModal) {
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
  }, [showAddModal]);

  const pendingOrdersForSource = useMemo(() => {
    return codOrders.filter(
      (o) =>
        o.effective_remittance_status === "Pending" &&
        o.payout_owner === source
    );
  }, [codOrders, source]);

  const handleSourceChange = (nextSource: "shiprocket" | "supplier" | "direct_to_me") => {
    setSource(nextSource);
    setSelectedOrderIds([]);
    setCollected("");
    setOrdersCount("1");
    setCourier(
      nextSource === "shiprocket"
        ? "Shiprocket CRN Payout"
        : nextSource === "direct_to_me"
        ? "Direct to me (Customer UPI)"
        : "Supplier COD Settlement"
    );
  };

  const toggleOrderInBatch = (ord: EnrichedCodOrder) => {
    const exists = selectedOrderIds.includes(ord.id);
    const nextIds = exists
      ? selectedOrderIds.filter((id) => id !== ord.id)
      : [...selectedOrderIds, ord.id];
    setSelectedOrderIds(nextIds);

    if (nextIds.length > 0) {
      const sum = codOrders
        .filter((o) => nextIds.includes(o.id))
        .reduce((acc, o) => acc + (Number(o.expected_payout) || o.cod_balance), 0);
      setCollected(String(sum));
      setOrdersCount(String(nextIds.length));
    }
  };

  const openRecordRemittanceForOrder = (ord: EnrichedCodOrder) => {
    setSource(ord.payout_owner);
    setCourier(
      ord.payout_owner === "shiprocket"
        ? "Shiprocket CRN Payout"
        : ord.payout_owner === "direct_to_me"
        ? "Direct to me (Customer UPI)"
        : `${ord.supplier_name || "Supplier"} COD Payout`
    );
    setSelectedOrderIds([ord.id]);
    setCollected(String(Number(ord.expected_payout) || ord.cod_balance));
    setDeducted("0");
    setOrdersCount("1");
    setCrnId(
      ord.payout_owner === "direct_to_me"
        ? `UPI-${(ord.shopify_order_id || ord.id).replace("#", "")}`
        : ""
    );
    setShowAddModal(true);
  };

  const handleUpdatePayoutOwner = async (
    ord: EnrichedCodOrder,
    nextOwner: "shiprocket" | "supplier" | "direct_to_me"
  ) => {
    setUpdatingOrderId(ord.id);
    try {
      const res = await fetch("/api/admin/remittances", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_id: ord.id,
          payout_owner: nextOwner,
        }),
      });
      const data = await res.json();
      if (data.success) {
        await fetchRemittances();
      }
    } catch (err) {
      console.warn("Error updating payout owner:", err);
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const selectedExpectedTotal = useMemo(() => {
    if (selectedOrderIds.length === 0) return Number(collected) || 0;
    return codOrders
      .filter((o) => selectedOrderIds.includes(o.id))
      .reduce((acc, o) => acc + (Number(o.expected_payout) || o.cod_balance), 0);
  }, [codOrders, selectedOrderIds, collected]);

  const handleAddRemittance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!crnId || !collected || !date) return;

    setSubmittingBatch(true);
    try {
      const res = await fetch("/api/admin/remittances", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          crn_id: crnId,
          courier,
          source,
          order_ids: selectedOrderIds,
          total_cod_collected: Number(collected),
          courier_charges_deducted: Number(deducted || 0),
          remittance_date: date,
          bank_utr: bankUtr,
          status: "Remitted",
          orders_count: Number(ordersCount || 1),
        }),
      });
      const data = await res.json();
      if (data.success) {
        setShowAddModal(false);
        setCrnId("");
        setSelectedOrderIds([]);
        setCollected("");
        setDeducted("");
        setBankUtr("");
        setOrdersCount("1");
        fetchRemittances();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSubmittingBatch(false);
    }
  };

  const filteredCodOrders = useMemo(() => {
    return codOrders.filter((o) => {
      if (codFilter === "expected") return o.cod_stage === "expected";
      if (codFilter === "receivable") return o.cod_stage === "receivable";
      if (codFilter === "processing") return o.cod_stage === "processing";
      if (codFilter === "remitted") return o.effective_remittance_status === "Remitted";
      if (codFilter === "shiprocket") return o.payout_owner === "shiprocket";
      if (codFilter === "supplier") return o.payout_owner === "supplier";
      if (codFilter === "direct_to_me") return o.payout_owner === "direct_to_me";
      return true;
    });
  }, [codOrders, codFilter]);

  const filteredOnlineTxns = useMemo(() => {
    return onlineTransactions.filter((o) => {
      if (onlineFilter === "prepaid") return o.payment_kind === "Full Prepaid";
      if (onlineFilter === "cod_advance") return o.payment_kind === "COD Advance";
      if (onlineFilter === "failed") return false;
      return true;
    });
  }, [onlineTransactions, onlineFilter]);

  return (
    <div className="min-h-screen bg-[#F4F6FA] text-slate-800 font-sans">
      <AdminSidebar
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="lg:pl-56 flex flex-col min-h-screen">
        <AdminHeader
          onOpenMobile={() => setMobileSidebarOpen(true)}
          onRefresh={fetchRemittances}
          isRefreshing={isRefreshing}
        />

        <main className="flex-1 p-2.5 sm:p-4 lg:p-5 max-w-[1520px] w-full mx-auto space-y-3 sm:space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
            <div>
              <h1 className="text-base sm:text-xl font-bold text-slate-900 tracking-tight">
                Payments & Settlement Ledger
              </h1>
              <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                Track Shiprocket COD payouts, direct supplier COD settlements, and Razorpay online receipts (Full Prepaid + ₹19/₹49 COD advances).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5">
              <button
                type="button"
                onClick={handleOpenMonthClose}
                className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 sm:py-2 bg-slate-900 hover:bg-slate-800 text-white text-[11px] sm:text-sm font-semibold rounded-xl transition-all shadow-sm cursor-pointer"
              >
                <Landmark className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-300" />
                <span>Month Close</span>
              </button>
              {activeTab === "cod" && (
                <button
                  onClick={() => setShowAddModal(true)}
                  className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 sm:py-2 bg-[#FF7A00] hover:bg-[#E66E00] text-white text-[11px] sm:text-sm font-semibold rounded-xl transition-all shadow-sm shadow-orange-500/25 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.5]" />
                  <span>Record Remittance</span>
                </button>
              )}
            </div>
          </div>

          {/* Navigation Tabs (COD vs Prepaid) */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 border-b border-slate-200 pb-2">
            <button
              onClick={() => setActiveTab("cod")}
              className={`inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl text-[11px] sm:text-sm font-bold transition-all cursor-pointer ${
                activeTab === "cod"
                  ? "bg-[#FF7A00] text-white shadow-sm shadow-orange-500/20"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Building className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span>COD Remittances & Balances</span>
              <span
                className={`ml-0.5 sm:ml-1 px-1.5 sm:px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold ${
                  activeTab === "cod"
                    ? "bg-white/20 text-white"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {metrics.pendingCodCount} pending • {remittances.length} batches
              </span>
            </button>

            <button
              onClick={() => setActiveTab("prepaid")}
              className={`inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl text-[11px] sm:text-sm font-bold transition-all cursor-pointer ${
                activeTab === "prepaid"
                  ? "bg-[#FF7A00] text-white shadow-sm shadow-orange-500/20"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              <CreditCard className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span>Prepaid & Online Receipts</span>
              <span
                className={`ml-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                  activeTab === "prepaid"
                    ? "bg-white/20 text-white"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {onlineTransactions.length} txns
              </span>
            </button>
          </div>

          {/* TAB 1: COD COURIER & SUPPLIER REMITTANCES */}
          {activeTab === "cod" && (
            <>
              {/* 4 Money Overview KPI Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-5">
                <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-sm flex flex-col justify-between">
                  <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
                    Expected (Shipped, Not Delivered)
                  </p>
                  <p className="text-base sm:text-2xl font-bold text-amber-600 mt-1 truncate">
                    ₹{metrics.expectedShippedCOD.toLocaleString("en-IN")}
                  </p>
                  <span className="text-[10px] sm:text-xs text-slate-500 mt-1 block truncate">
                    Processing (unshipped): ₹{metrics.processingUnshippedCOD.toLocaleString("en-IN")}
                  </span>
                </div>

                <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-sm flex flex-col justify-between">
                  <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
                    Receivable (Delivered, Not Paid)
                  </p>
                  <p className="text-base sm:text-2xl font-bold text-indigo-600 mt-1 truncate">
                    ₹{metrics.receivableDeliveredCOD.toLocaleString("en-IN")}
                  </p>
                  <span className="text-[10px] sm:text-xs text-slate-500 mt-1 block truncate">
                    SR: ₹{metrics.receivableShiprocketCOD.toLocaleString("en-IN")} · Sup: ₹{metrics.receivableSupplierCOD.toLocaleString("en-IN")} · Direct: ₹{metrics.receivableDirectCOD.toLocaleString("en-IN")}
                  </span>
                </div>

                <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-sm flex flex-col justify-between">
                  <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
                    Received (In Bank)
                  </p>
                  <p className="text-base sm:text-2xl font-bold text-emerald-600 mt-1 truncate">
                    ₹{metrics.totalRemitted.toLocaleString("en-IN")}
                  </p>
                  <span className="text-[10px] sm:text-xs text-slate-500 mt-1 block truncate">
                    Deductions: ₹{metrics.totalDeducted.toLocaleString("en-IN")}
                  </span>
                </div>

                <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-sm flex flex-col justify-between">
                  <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
                    Coming in Next 7 Days
                  </p>
                  <p className="text-base sm:text-2xl font-bold text-slate-900 mt-1 truncate">
                    ₹{metrics.comingIn7Days.toLocaleString("en-IN")}
                  </p>
                  <span className="text-[10px] sm:text-xs text-slate-500 mt-1 block truncate">
                    Receivable COD + Unsettled Razorpay
                  </span>
                </div>
              </div>

              {/* Charges Summary Strip */}
              <div className="bg-white rounded-2xl px-4 py-3 border border-slate-200/90 shadow-sm flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-700">
                  Payment &amp; Courier Charges:{" "}
                  <strong className="text-rose-600">
                    ₹{(metrics.totalRazorpayFees + metrics.totalShiprocketCharges).toLocaleString("en-IN")}
                  </strong>{" "}
                  (Razorpay ₹{metrics.totalRazorpayFees.toLocaleString("en-IN")}, Shiprocket ₹{metrics.totalShiprocketCharges.toLocaleString("en-IN")})
                </span>
                <span className="text-[11px] text-slate-500">
                  {metrics.totalPrepaidAmount + metrics.totalCollected > 0
                    ? `${(
                        ((metrics.totalRazorpayFees + metrics.totalShiprocketCharges) /
                          (metrics.totalPrepaidAmount + metrics.totalCollected)) *
                        100
                      ).toFixed(2)}% of total collections`
                    : "0.00% of collections"}
                </span>
              </div>

              {/* Order-by-Order COD Balance Reconciliation Table */}
              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-slate-900 text-base">
                      COD Orders Reconciliation (Expected Payout &amp; Owner)
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Shows doorstep COD balance, expected net payout after supplier quotes, and editable payout owner.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: "all", label: "All COD" },
                        { id: "expected", label: "Expected" },
                        { id: "receivable", label: "Receivable" },
                        { id: "processing", label: "Processing" },
                        { id: "shiprocket", label: "Shiprocket" },
                        { id: "supplier", label: "Supplier" },
                        { id: "direct_to_me", label: "Direct to me" },
                        { id: "remitted", label: "Received" },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setCodFilter(f.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          codFilter === f.id
                            ? "bg-slate-900 text-white"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm text-slate-700">
                    <thead className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                      <tr>
                        <th className="py-3.5 px-4 sm:px-6">Order ID</th>
                        <th className="py-3.5 px-4">Customer</th>
                        <th className="py-3.5 px-4">Payout Owner (Editable)</th>
                        <th className="py-3.5 px-4">Order Total</th>
                        <th className="py-3.5 px-4">Online Advance</th>
                        <th className="py-3.5 px-4">Expected Payout</th>
                        <th className="py-3.5 px-4">Delivery Status</th>
                        <th className="py-3.5 px-4">Stage</th>
                        <th className="py-3.5 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium">
                      {loading ? (
                        <tr>
                          <td colSpan={9} className="py-8 text-center text-slate-400">
                            Loading COD orders...
                          </td>
                        </tr>
                      ) : filteredCodOrders.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="py-8 text-center text-slate-400">
                            No COD orders matching this filter.
                          </td>
                        </tr>
                      ) : (
                        filteredCodOrders.map((ord) => (
                          <tr key={ord.id} className="hover:bg-slate-50/70">
                            <td className="py-3.5 px-4 sm:px-6 font-bold text-[#FF7A00] whitespace-nowrap">
                              {ord.shopify_order_id || ord.id}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <p className="font-semibold text-slate-900">{ord.customer_name}</p>
                              <p className="text-[11px] text-slate-400">{ord.customer_phone}</p>
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <select
                                value={ord.payout_owner}
                                disabled={updatingOrderId === ord.id}
                                onChange={(e) =>
                                  handleUpdatePayoutOwner(
                                    ord,
                                    e.target.value as "shiprocket" | "supplier" | "direct_to_me"
                                  )
                                }
                                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#FF7A00]"
                              >
                                <option value="shiprocket">
                                  Shiprocket{ord.courier_partner ? ` (${ord.courier_partner})` : ""}
                                </option>
                                <option value="supplier">
                                  {ord.supplier_name || "Supplier"} (Direct)
                                </option>
                                <option value="direct_to_me">
                                  Direct to me (customer UPI)
                                </option>
                              </select>
                            </td>
                            <td className="py-3.5 px-4 font-semibold text-slate-600 whitespace-nowrap">
                              ₹{Number(ord.total_amount).toLocaleString("en-IN")}
                            </td>
                            <td className="py-3.5 px-4 font-semibold text-emerald-700 whitespace-nowrap">
                              {ord.online_advance > 0
                                ? `₹${ord.online_advance.toLocaleString("en-IN")}`
                                : "₹0"}
                            </td>
                            <td className="py-3.5 px-4 font-bold text-slate-900 whitespace-nowrap">
                              ₹{(ord.expected_payout ?? ord.cod_balance).toLocaleString("en-IN")}
                              {ord.expected_payout !== ord.cod_balance && ord.cod_balance > 0 && (
                                <span className="block text-[10px] font-medium text-slate-400">
                                  COD ₹{ord.cod_balance.toLocaleString("en-IN")} − quote
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                                {ord.delivery_status || "Processing"}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              {ord.cod_stage === "received" ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-700">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Received
                                </span>
                              ) : ord.cod_stage === "cancelled_rto" ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                  <AlertCircle className="w-3 h-3" />
                                  Cancelled / RTO
                                </span>
                              ) : ord.cod_stage === "receivable" ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-700">
                                  <Clock className="w-3 h-3" />
                                  Receivable
                                </span>
                              ) : ord.cod_stage === "expected" ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
                                  <Truck className="w-3 h-3" />
                                  Expected
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600">
                                  <Clock className="w-3 h-3" />
                                  Processing
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              {ord.cod_stage === "received" ? (
                                <span className="text-[11px] font-mono text-emerald-700">
                                  {(ord as any).remittance_utr || (ord as any).remittance_crn || (ord as any).remittance_date || "Settled"}
                                </span>
                              ) : ord.cod_stage !== "cancelled_rto" ? (
                                <button
                                  type="button"
                                  onClick={() => openRecordRemittanceForOrder(ord)}
                                  className="px-3 py-1 rounded-lg text-xs font-bold bg-orange-50 hover:bg-orange-100 text-[#FF7A00] border border-orange-200 transition-all cursor-pointer"
                                >
                                  Record Remittance
                                </button>
                              ) : (
                                <span className="text-xs text-slate-400">—</span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Remittance Batches Table */}
              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
                <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                  <h3 className="font-bold text-slate-900 text-base">
                    Settlement Batches (Shiprocket CRN & Supplier COD Payouts)
                  </h3>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm text-slate-700">
                    <thead className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                      <tr>
                        <th className="py-3.5 px-4 sm:px-6">Remittance Date</th>
                        <th className="py-3.5 px-4">Ref / CRN ID</th>
                        <th className="py-3.5 px-4">Source</th>
                        <th className="py-3.5 px-4">Courier / Supplier</th>
                        <th className="py-3.5 px-4">Orders</th>
                        <th className="py-3.5 px-4">COD Collected</th>
                        <th className="py-3.5 px-4">Deductions</th>
                        <th className="py-3.5 px-4">Net Deposited</th>
                        <th className="py-3.5 px-4">Bank UTR Ref</th>
                        <th className="py-3.5 px-4 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium">
                      {remittances.length === 0 ? (
                        <tr>
                          <td colSpan={10} className="py-8 text-center text-slate-400">
                            No settlement batches recorded yet. Click &ldquo;Record Remittance&rdquo; when Shiprocket or a supplier settles COD payouts.
                          </td>
                        </tr>
                      ) : (
                        remittances.map((rem) => (
                          <tr key={rem.id} className="hover:bg-slate-50/70">
                            <td className="py-3.5 px-4 sm:px-6 font-mono text-slate-600 whitespace-nowrap">
                              {rem.remittance_date}
                            </td>
                            <td className="py-3.5 px-4 font-mono font-bold text-[#FF7A00] whitespace-nowrap">
                              {rem.crn_id}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              {rem.source === "supplier" ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                  Supplier
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                  Shiprocket
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 px-4 font-semibold text-slate-800 whitespace-nowrap">
                              {rem.courier}
                            </td>
                            <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap">
                              {rem.orders_count} pkgs
                            </td>
                            <td className="py-3.5 px-4 font-bold text-slate-900 whitespace-nowrap">
                              ₹{Number(rem.total_cod_collected).toLocaleString("en-IN")}
                            </td>
                            <td className="py-3.5 px-4 text-rose-600 font-semibold whitespace-nowrap">
                              -₹{Number(rem.courier_charges_deducted).toLocaleString("en-IN")}
                            </td>
                            <td className="py-3.5 px-4 text-emerald-600 font-bold whitespace-nowrap">
                              ₹{Number(rem.net_remitted_amount).toLocaleString("en-IN")}
                            </td>
                            <td className="py-3.5 px-4 font-mono text-slate-500 whitespace-nowrap">
                              {rem.bank_utr || "-"}
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                  rem.status === "Remitted"
                                    ? "bg-emerald-100 text-emerald-700"
                                    : "bg-amber-100 text-amber-700"
                                }`}
                              >
                                {rem.status === "Remitted" ? (
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                ) : (
                                  <Clock className="w-3.5 h-3.5" />
                                )}
                                {rem.status}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {/* TAB 2: PREPAID & ONLINE RECEIPTS (RAZORPAY) */}
          {activeTab === "prepaid" && (
            <>
              {/* Online KPI Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-5">
                <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-sm flex flex-col justify-between">
                  <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
                    Total Razorpay Online Collections
                  </p>
                  <p className="text-base sm:text-2xl font-bold text-emerald-600 mt-1 truncate">
                    ₹{metrics.totalPrepaidAmount.toLocaleString("en-IN")}
                  </p>
                  <span className="text-[10px] sm:text-xs text-slate-500 mt-1 block truncate">
                    Full Prepaid + ₹19/₹49 COD Advances
                  </span>
                </div>

                <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-sm flex flex-col justify-between">
                  <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
                    Full Prepaid Orders
                  </p>
                  <p className="text-base sm:text-2xl font-bold text-slate-900 mt-1 truncate">
                    ₹{metrics.fullPrepaidAmount.toLocaleString("en-IN")}
                  </p>
                  <span className="text-[10px] sm:text-xs text-emerald-600 font-medium mt-1 block truncate">
                    {metrics.fullPrepaidCount} orders (100% paid upfront)
                  </span>
                </div>

                <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-sm col-span-2 sm:col-span-1 flex flex-col justify-between">
                  <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
                    COD Booking Advances (₹19 / ₹49)
                  </p>
                  <p className="text-base sm:text-2xl font-bold text-sky-700 mt-1 truncate">
                    ₹{metrics.codAdvanceAmount.toLocaleString("en-IN")}
                  </p>
                  <span className="text-[10px] sm:text-xs text-slate-500 mt-1 block truncate">
                    {metrics.codAdvanceCount} COD orders • Balance in COD tab
                  </span>
                </div>
              </div>

              {/* Online Transactions Table */}
              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-slate-900 text-base">
                      Razorpay Online Receipts (Prepaid & COD Booking Fees)
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      COD orders only count the ₹19 / ₹49 upfront Razorpay fee here; doorstep COD balances are tracked in the COD tab.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: "all", label: "All Online" },
                        { id: "prepaid", label: "Full Prepaid" },
                        { id: "cod_advance", label: "COD Advance (₹19/₹49)" },
                        { id: "failed", label: `Failed (${failedPayments.length})` },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setOnlineFilter(f.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          onlineFilter === f.id
                            ? "bg-slate-900 text-white"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {onlineFilter === "failed" ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs sm:text-sm text-slate-700">
                      <thead className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                        <tr>
                          <th className="py-3.5 px-4 sm:px-6">Payment ID</th>
                          <th className="py-3.5 px-4">Date &amp; Time</th>
                          <th className="py-3.5 px-4">Customer / Contact</th>
                          <th className="py-3.5 px-4">Amount</th>
                          <th className="py-3.5 px-4">Reason</th>
                          <th className="py-3.5 px-4 text-right">Follow Up</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-medium">
                        {failedPayments.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-slate-400">
                              No failed Razorpay attempts found.
                            </td>
                          </tr>
                        ) : (
                          failedPayments.map((fp) => (
                            <tr key={fp.id} className="hover:bg-slate-50/70">
                              <td className="py-3.5 px-4 sm:px-6 font-mono text-xs text-slate-700 whitespace-nowrap">
                                {fp.id}
                              </td>
                              <td className="py-3.5 px-4 font-mono text-xs text-slate-500 whitespace-nowrap">
                                {new Date(fp.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <p className="font-semibold text-slate-900">{fp.contact || "Guest"}</p>
                                <p className="text-[11px] text-slate-400">{fp.email || fp.description}</p>
                              </td>
                              <td className="py-3.5 px-4 font-bold text-rose-600 whitespace-nowrap">
                                ₹{fp.amount.toLocaleString("en-IN")}
                              </td>
                              <td className="py-3.5 px-4 text-xs text-slate-600">
                                {fp.error_description}
                              </td>
                              <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                {fp.contact ? (
                                  <a
                                    href={`/admin/whatsapp?phone=${encodeURIComponent(fp.contact)}`}
                                    className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200"
                                  >
                                    WhatsApp
                                  </a>
                                ) : (
                                  <span className="text-xs text-slate-400">—</span>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs sm:text-sm text-slate-700">
                      <thead className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                        <tr>
                          <th className="py-3.5 px-4 sm:px-6">Order ID</th>
                          <th className="py-3.5 px-4">Date</th>
                          <th className="py-3.5 px-4">Customer</th>
                          <th className="py-3.5 px-4">Type</th>
                          <th className="py-3.5 px-4">Paid ₹</th>
                          <th className="py-3.5 px-4">Fee ₹ (%)</th>
                          <th className="py-3.5 px-4">Net Settled ₹</th>
                          <th className="py-3.5 px-4">Settlement Date</th>
                          <th className="py-3.5 px-4 text-right">UTR</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-medium">
                        {filteredOnlineTxns.length === 0 ? (
                          <tr>
                            <td colSpan={9} className="py-8 text-center text-slate-400">
                              No online Razorpay transactions found.
                            </td>
                          </tr>
                        ) : (
                          filteredOnlineTxns.map((ord) => (
                            <tr key={ord.id} className="hover:bg-slate-50/70">
                              <td className="py-3.5 px-4 sm:px-6 font-bold text-[#FF7A00] whitespace-nowrap">
                                {ord.shopify_order_id || ord.id}
                              </td>
                              <td className="py-3.5 px-4 font-mono text-slate-600 whitespace-nowrap">
                                {ord.created_at?.split(" ")[0]?.split("T")[0] || "Today"}
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <p className="font-semibold text-slate-900">{ord.customer_name}</p>
                                <p className="text-[11px] text-slate-400">{ord.customer_phone}</p>
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                {ord.payment_kind === "Full Prepaid" ? (
                                  <span className="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
                                    Full Prepaid
                                  </span>
                                ) : (
                                  <span className="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                    COD Advance
                                  </span>
                                )}
                              </td>
                              <td className="py-3.5 px-4 font-bold text-slate-900 whitespace-nowrap">
                                ₹{Number(ord.online_paid).toLocaleString("en-IN")}
                              </td>
                              <td className="py-3.5 px-4 text-rose-600 whitespace-nowrap">
                                ₹{Number(ord.razorpay_fee).toLocaleString("en-IN")} ({ord.razorpay_fee_pct}%)
                                {ord.is_estimated_fee && (
                                  <span className="ml-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                                    Est.
                                  </span>
                                )}
                              </td>
                              <td className="py-3.5 px-4 font-bold text-emerald-700 whitespace-nowrap">
                                ₹{Number(ord.razorpay_net_settled).toLocaleString("en-IN")}
                              </td>
                              <td className="py-3.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                                {ord.razorpay_settlement_date || (
                                  <span className="text-amber-700 font-sans font-semibold">Pending T+2</span>
                                )}
                              </td>
                              <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-600 whitespace-nowrap">
                                {ord.razorpay_utr || "—"}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </main>
      </div>

      {/* Record Remittance Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto overscroll-contain">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-base">
                Record COD Settlement Batch
              </h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddRemittance} className="mt-4 space-y-4 text-xs sm:text-sm">
              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">
                  Payout Owner
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => handleSourceChange("shiprocket")}
                    className={`py-2 px-2 rounded-xl text-xs font-bold border flex items-center justify-center gap-1 cursor-pointer ${
                      source === "shiprocket"
                        ? "bg-amber-50 border-amber-400 text-amber-900"
                        : "bg-slate-50 border-slate-200 text-slate-600"
                    }`}
                  >
                    <Truck className="w-3.5 h-3.5" />
                    <span>Shiprocket</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSourceChange("supplier")}
                    className={`py-2 px-2 rounded-xl text-xs font-bold border flex items-center justify-center gap-1 cursor-pointer ${
                      source === "supplier"
                        ? "bg-indigo-50 border-indigo-400 text-indigo-900"
                        : "bg-slate-50 border-slate-200 text-slate-600"
                    }`}
                  >
                    <Store className="w-3.5 h-3.5" />
                    <span>Supplier</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSourceChange("direct_to_me")}
                    className={`py-2 px-2 rounded-xl text-xs font-bold border flex items-center justify-center gap-1 cursor-pointer ${
                      source === "direct_to_me"
                        ? "bg-emerald-50 border-emerald-400 text-emerald-900"
                        : "bg-slate-50 border-slate-200 text-slate-600"
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Direct to me</span>
                  </button>
                </div>
              </div>

              {pendingOrdersForSource.length > 0 && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Select Orders Covered by This Settlement
                  </label>
                  <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100 bg-slate-50/50">
                    {pendingOrdersForSource.map((ord) => {
                      const checked = selectedOrderIds.includes(ord.id);
                      return (
                        <label
                          key={ord.id}
                          className="flex items-center justify-between px-3 py-2 text-xs cursor-pointer hover:bg-white"
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleOrderInBatch(ord)}
                              className="rounded border-slate-300 text-[#FF7A00] focus:ring-[#FF7A00]"
                            />
                            <span className="font-bold text-slate-800">
                              {ord.shopify_order_id || ord.id}
                            </span>
                            <span className="text-slate-500 truncate max-w-[140px]">
                              {ord.customer_name}
                            </span>
                          </div>
                          <span className="font-bold text-slate-900">
                            ₹{(ord.expected_payout ?? ord.cod_balance).toLocaleString("en-IN")}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Expected vs Received & Deductions Summary */}
              {(() => {
                const rec = Number(collected || 0) - Number(deducted || 0);
                const exp = selectedExpectedTotal;
                const diff = rec - exp;
                const dedPct =
                  Number(collected || 0) > 0
                    ? ((Number(deducted || 0) / Number(collected || 0)) * 100).toFixed(2)
                    : "0.00";
                return (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs grid grid-cols-3 gap-2">
                    <div>
                      <span className="text-slate-400 block">Expected Total</span>
                      <strong className="text-slate-900">₹{exp.toLocaleString("en-IN")}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Net Received</span>
                      <strong className="text-emerald-700">₹{rec.toLocaleString("en-IN")}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Deductions ({dedPct}%)</span>
                      <strong className={diff < 0 ? "text-rose-600" : "text-slate-800"}>
                        Diff: {diff >= 0 ? "+" : ""}₹{diff.toLocaleString("en-IN")}
                      </strong>
                    </div>
                  </div>
                );
              })()}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {source === "shiprocket" ? "CRN ID" : "Settlement Ref"}
                  </label>
                  <input
                    type="text"
                    placeholder={source === "shiprocket" ? "CRN-SR-20261205" : "SUP-COD-20261205"}
                    value={crnId}
                    onChange={(e) => setCrnId(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {source === "shiprocket" ? "Courier Partner" : "Supplier / Carrier"}
                  </label>
                  <input
                    type="text"
                    value={courier}
                    onChange={(e) => setCourier(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    COD Collected (₹)
                  </label>
                  <input
                    type="number"
                    placeholder="15000"
                    value={collected}
                    onChange={(e) => setCollected(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Deductions / Freight (₹)
                  </label>
                  <input
                    type="number"
                    placeholder="0"
                    value={deducted}
                    onChange={(e) => setDeducted(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Remittance Date
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Orders Count
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={ordersCount}
                    onChange={(e) => setOrdersCount(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Bank UTR / Reference Number
                </label>
                <input
                  type="text"
                  placeholder="UTR202612058921"
                  value={bankUtr}
                  onChange={(e) => setBankUtr(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00] focus:outline-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-slate-600 font-semibold hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingBatch}
                  className="px-5 py-2 bg-[#FF7A00] hover:bg-[#E66E00] text-white font-bold rounded-xl shadow-sm shadow-orange-500/20 cursor-pointer disabled:opacity-50"
                >
                  {submittingBatch ? "Saving..." : "Save Settlement"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Month Close Bank Reconciliation Modal */}
      {showMonthCloseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto overscroll-contain space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-slate-900 text-emerald-300 flex items-center justify-center">
                  <Landmark className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Month Close — Bank Statement Match</h3>
                  <p className="text-xs text-slate-500">Compare expected inflows − outflows against your actual bank closing balance</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowMonthCloseModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
              <label className="text-xs font-bold text-slate-700">Reconcile Month:</label>
              <input
                type="month"
                value={mcMonth}
                onChange={(e) => {
                  setMcMonth(e.target.value);
                  loadMonthClose(e.target.value);
                }}
                className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800"
              />
            </div>

            {mcLoading ? (
              <div className="py-10 text-center text-xs text-slate-500">Calculating bank ledger for {mcMonth}...</div>
            ) : mcData ? (
              <form onSubmit={handleSaveMonthClose} className="space-y-4 text-xs sm:text-sm">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Opening Bank Balance (₹)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={mcOpeningInput}
                      onChange={(e) => setMcOpeningInput(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Actual Bank Statement Closing (₹)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={mcActualInput}
                      onChange={(e) => setMcActualInput(e.target.value)}
                      required
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-1.5">
                    <div className="flex justify-between items-center font-bold text-emerald-900">
                      <span>+ Total Inflows</span>
                      <span>₹{(mcData.inflows?.total || 0).toLocaleString("en-IN")}</span>
                    </div>
                    <div className="text-[11px] text-emerald-800 flex justify-between">
                      <span>Razorpay {mcData.inflows?.razorpayUsingSettlementApi ? "(Settled)" : "(Online Paid)"}</span>
                      <span>₹{(mcData.inflows?.razorpaySettled || 0).toLocaleString("en-IN")}</span>
                    </div>
                    <div className="text-[11px] text-emerald-800 flex justify-between">
                      <span>COD Remittances Received</span>
                      <span>₹{(mcData.inflows?.codRemittances || 0).toLocaleString("en-IN")}</span>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200 space-y-1.5">
                    <div className="flex justify-between items-center font-bold text-rose-900">
                      <span>− Total Outflows</span>
                      <span>₹{(mcData.outflows?.total || 0).toLocaleString("en-IN")}</span>
                    </div>
                    {Object.entries(mcData.outflows?.expenseByCategory || {}).map(([cat, amt]) => (
                      <div key={cat} className="text-[11px] text-rose-800 flex justify-between">
                        <span>{cat}</span>
                        <span>₹{Number(amt || 0).toLocaleString("en-IN")}</span>
                      </div>
                    ))}
                    {(mcData.outflows?.unloggedSupplierOutflow || 0) > 0 && (
                      <div className="text-[11px] text-rose-800 flex justify-between">
                        <span>Order Product Costs (outside Expenses)</span>
                        <span>₹{Number(mcData.outflows.unloggedSupplierOutflow).toLocaleString("en-IN")}</span>
                      </div>
                    )}
                  </div>
                </div>

                {(() => {
                  const opening = Number(mcOpeningInput) || 0;
                  const expected = Math.round((opening + (mcData.inflows?.total || 0) - (mcData.outflows?.total || 0)) * 100) / 100;
                  const actual = Number(mcActualInput) || 0;
                  const diff = Math.round((actual - expected) * 100) / 100;
                  const isMatched = Math.abs(diff) < 1;
                  return (
                    <div className={`p-4 rounded-xl border ${isMatched ? "bg-emerald-50 border-emerald-300" : "bg-amber-50 border-amber-300"}`}>
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div>
                          <span className="text-[11px] text-slate-600 block">Expected Closing</span>
                          <span className="font-bold text-slate-900 text-sm">₹{expected.toLocaleString("en-IN")}</span>
                        </div>
                        <div>
                          <span className="text-[11px] text-slate-600 block">Actual Bank</span>
                          <span className="font-bold text-slate-900 text-sm">₹{actual.toLocaleString("en-IN")}</span>
                        </div>
                        <div>
                          <span className="text-[11px] text-slate-600 block">Difference</span>
                          <span className={`font-bold text-sm ${isMatched ? "text-emerald-700" : "text-rose-700"}`}>
                            {diff >= 0 ? "+" : ""}₹{diff.toLocaleString("en-IN")}
                          </span>
                        </div>
                      </div>
                      {!isMatched && (
                        <p className="text-[11px] text-amber-900 mt-2 text-center">
                          Check unrecorded Razorpay/Shiprocket wallet transfers, bank charges, or supplier payments to bring Difference close to ₹0.
                        </p>
                      )}
                    </div>
                  );
                })()}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Reconciliation Notes</label>
                  <input
                    type="text"
                    placeholder="e.g. Verified against HDFC current account statement"
                    value={mcNotes}
                    onChange={(e) => setMcNotes(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                  />
                </div>

                {mcSavedToast && (
                  <p className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-lg">
                    {mcSavedToast}
                  </p>
                )}

                {Array.isArray(mcData.history) && mcData.history.length > 0 && (
                  <div className="pt-2 border-t border-slate-100">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">Previous Closes</p>
                    <div className="space-y-1 max-h-28 overflow-y-auto text-xs">
                      {mcData.history.map((h: any) => (
                        <div key={h.month} className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200/70">
                          <span className="font-mono font-bold text-slate-800">{h.month}</span>
                          <span className="text-slate-600">Bank: ₹{Number(h.actualBankBalance).toLocaleString("en-IN")}</span>
                          <span className={`font-semibold ${Math.abs(h.difference) < 1 ? "text-emerald-600" : "text-amber-700"}`}>
                            Diff: ₹{Number(h.difference).toLocaleString("en-IN")}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowMonthCloseModal(false)}
                    className="px-4 py-2 text-slate-600 font-semibold hover:bg-slate-100 rounded-xl cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={mcSaving}
                    className="px-5 py-2 bg-[#FF7A00] hover:bg-[#E66E00] text-white font-bold rounded-xl shadow-sm disabled:opacity-50 cursor-pointer"
                  >
                    {mcSaving ? "Saving..." : "Save Month Close"}
                  </button>
                </div>
              </form>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
