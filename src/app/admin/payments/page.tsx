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
} from "lucide-react";
import { RemittanceRecord, ERPOrder } from "@/lib/erpStore";

interface EnrichedCodOrder extends ERPOrder {
  online_advance: number;
  cod_balance: number;
  payout_owner: "shiprocket" | "supplier";
  effective_remittance_status: "Pending" | "Remitted" | "Cancelled / RTO";
}

interface EnrichedOnlineTxn extends ERPOrder {
  payment_kind: "Full Prepaid" | "COD Advance";
  online_paid: number;
  cod_balance: number;
}

export default function AdminPaymentsPage() {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"cod" | "prepaid">("cod");
  const [codFilter, setCodFilter] = useState<
    "all" | "pending" | "shiprocket" | "supplier" | "remitted"
  >("all");
  const [onlineFilter, setOnlineFilter] = useState<
    "all" | "prepaid" | "cod_advance"
  >("all");

  const [remittances, setRemittances] = useState<RemittanceRecord[]>([]);
  const [codOrders, setCodOrders] = useState<EnrichedCodOrder[]>([]);
  const [onlineTransactions, setOnlineTransactions] = useState<EnrichedOnlineTxn[]>([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  const [metrics, setMetrics] = useState({
    totalCollected: 0,
    totalDeducted: 0,
    totalRemitted: 0,
    pendingCODRemittance: 0,
    pendingShiprocketCOD: 0,
    pendingSupplierCOD: 0,
    pendingDeliveredCOD: 0,
    totalPrepaidAmount: 0,
    fullPrepaidAmount: 0,
    fullPrepaidCount: 0,
    codAdvanceAmount: 0,
    codAdvanceCount: 0,
    prepaidOrdersCount: 0,
    pendingCodCount: 0,
  });

  // Record Remittance Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [source, setSource] = useState<"shiprocket" | "supplier">("shiprocket");
  const [crnId, setCrnId] = useState("");
  const [courier, setCourier] = useState("Shiprocket CRN Payout");
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [collected, setCollected] = useState("");
  const [deducted, setDeducted] = useState("");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [bankUtr, setBankUtr] = useState("");
  const [ordersCount, setOrdersCount] = useState("1");
  const [submittingBatch, setSubmittingBatch] = useState(false);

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

  const handleSourceChange = (nextSource: "shiprocket" | "supplier") => {
    setSource(nextSource);
    setSelectedOrderIds([]);
    setCollected("");
    setOrdersCount("1");
    setCourier(
      nextSource === "shiprocket"
        ? "Shiprocket CRN Payout"
        : "Supplier COD Settlement (India Post / Direct)"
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
        .reduce((acc, o) => acc + o.cod_balance, 0);
      setCollected(String(sum));
      setOrdersCount(String(nextIds.length));
    }
  };

  const handleToggleOrderRemittance = async (ord: EnrichedCodOrder) => {
    const nextStatus =
      ord.effective_remittance_status === "Remitted" ? "Pending" : "Remitted";
    setUpdatingOrderId(ord.id);
    try {
      const res = await fetch("/api/admin/remittances", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_id: ord.id,
          remittance_status: nextStatus,
        }),
      });
      const data = await res.json();
      if (data.success) {
        await fetchRemittances();
      }
    } catch (err) {
      console.warn("Error updating order remittance status:", err);
    } finally {
      setUpdatingOrderId(null);
    }
  };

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
      if (codFilter === "pending") return o.effective_remittance_status === "Pending";
      if (codFilter === "remitted") return o.effective_remittance_status === "Remitted";
      if (codFilter === "shiprocket") return o.payout_owner === "shiprocket";
      if (codFilter === "supplier") return o.payout_owner === "supplier";
      return true;
    });
  }, [codOrders, codFilter]);

  const filteredOnlineTxns = useMemo(() => {
    return onlineTransactions.filter((o) => {
      if (onlineFilter === "prepaid") return o.payment_kind === "Full Prepaid";
      if (onlineFilter === "cod_advance") return o.payment_kind === "COD Advance";
      return true;
    });
  }, [onlineTransactions, onlineFilter]);

  return (
    <div className="min-h-screen bg-[#F4F6FA] text-slate-800 font-sans">
      <AdminSidebar
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="lg:pl-64 flex flex-col min-h-screen">
        <AdminHeader
          onOpenMobile={() => setMobileSidebarOpen(true)}
          onRefresh={fetchRemittances}
          isRefreshing={isRefreshing}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                Payments & Settlement Ledger
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Track Shiprocket COD payouts, direct supplier COD settlements, and Razorpay online receipts (Full Prepaid + ₹19/₹49 COD advances).
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              {activeTab === "cod" && (
                <button
                  onClick={() => setShowAddModal(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-[#FF7A00] hover:bg-[#E66E00] text-white text-xs sm:text-sm font-semibold rounded-xl transition-all shadow-sm shadow-orange-500/25 cursor-pointer"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                  <span>Record Remittance</span>
                </button>
              )}
            </div>
          </div>

          {/* Navigation Tabs (COD vs Prepaid) */}
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
            <button
              onClick={() => setActiveTab("cod")}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                activeTab === "cod"
                  ? "bg-[#FF7A00] text-white shadow-sm shadow-orange-500/20"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Building className="w-4 h-4" />
              <span>COD Remittances & Balances</span>
              <span
                className={`ml-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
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
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                activeTab === "prepaid"
                  ? "bg-[#FF7A00] text-white shadow-sm shadow-orange-500/20"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              <CreditCard className="w-4 h-4" />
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
              {/* 4 COD KPI Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-5">
                <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-sm flex flex-col justify-between">
                  <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
                    Pending Shiprocket COD
                  </p>
                  <p className="text-base sm:text-2xl font-bold text-amber-600 mt-1 truncate">
                    ₹{metrics.pendingShiprocketCOD.toLocaleString("en-IN")}
                  </p>
                  <span className="text-[10px] sm:text-xs text-slate-500 mt-1 block truncate">
                    Shiprocket doorstep balances
                  </span>
                </div>

                <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-sm flex flex-col justify-between">
                  <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
                    Pending Supplier COD
                  </p>
                  <p className="text-base sm:text-2xl font-bold text-indigo-600 mt-1 truncate">
                    ₹{metrics.pendingSupplierCOD.toLocaleString("en-IN")}
                  </p>
                  <span className="text-[10px] sm:text-xs text-slate-500 mt-1 block truncate">
                    India Post / direct supplier balances
                  </span>
                </div>

                <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-sm flex flex-col justify-between">
                  <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
                    Delivered Ready for Payout
                  </p>
                  <p className="text-base sm:text-2xl font-bold text-slate-900 mt-1 truncate">
                    ₹{metrics.pendingDeliveredCOD.toLocaleString("en-IN")}
                  </p>
                  <span className="text-[10px] sm:text-xs text-amber-700 font-semibold mt-1 block truncate">
                    Total Pending: ₹{metrics.pendingCODRemittance.toLocaleString("en-IN")}
                  </span>
                </div>

                <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-sm flex flex-col justify-between">
                  <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
                    Net Remitted to Bank
                  </p>
                  <p className="text-base sm:text-2xl font-bold text-emerald-600 mt-1 truncate">
                    ₹{metrics.totalRemitted.toLocaleString("en-IN")}
                  </p>
                  <span className="text-[10px] sm:text-xs text-slate-500 mt-1 block truncate">
                    Deductions: ₹{metrics.totalDeducted.toLocaleString("en-IN")}
                  </span>
                </div>
              </div>

              {/* Order-by-Order COD Balance Reconciliation Table */}
              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-slate-900 text-base">
                      COD Orders Reconciliation (Doorstep Balance Due)
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Shows order total minus the ₹19/₹49 Razorpay advance, and whether Shiprocket or Supplier owes the COD payout.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: "all", label: "All COD" },
                        { id: "pending", label: "Pending" },
                        { id: "shiprocket", label: "Shiprocket" },
                        { id: "supplier", label: "Supplier Direct" },
                        { id: "remitted", label: "Remitted" },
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
                        <th className="py-3.5 px-4">Payout Owner</th>
                        <th className="py-3.5 px-4">Order Total</th>
                        <th className="py-3.5 px-4">Online Advance</th>
                        <th className="py-3.5 px-4">COD Balance Due</th>
                        <th className="py-3.5 px-4">Delivery Status</th>
                        <th className="py-3.5 px-4">Remittance</th>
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
                              {ord.payout_owner === "shiprocket" ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                  <Truck className="w-3 h-3" />
                                  Shiprocket{ord.courier_partner ? ` (${ord.courier_partner})` : ""}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                  <Store className="w-3 h-3" />
                                  Supplier{ord.courier_partner ? ` (${ord.courier_partner})` : " (Direct)"}
                                </span>
                              )}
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
                              ₹{ord.cod_balance.toLocaleString("en-IN")}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                                {ord.delivery_status || "Processing"}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              {ord.effective_remittance_status === "Remitted" ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-700">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Remitted
                                </span>
                              ) : ord.effective_remittance_status === "Cancelled / RTO" ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                  <AlertCircle className="w-3 h-3" />
                                  Cancelled / RTO
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
                                  <Clock className="w-3 h-3" />
                                  Pending
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              {ord.effective_remittance_status !== "Cancelled / RTO" ? (
                                <button
                                  type="button"
                                  disabled={updatingOrderId === ord.id}
                                  onClick={() => handleToggleOrderRemittance(ord)}
                                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer disabled:opacity-50 ${
                                    ord.effective_remittance_status === "Remitted"
                                      ? "bg-slate-100 hover:bg-slate-200 text-slate-700"
                                      : "bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200"
                                  }`}
                                >
                                  {updatingOrderId === ord.id
                                    ? "Saving..."
                                    : ord.effective_remittance_status === "Remitted"
                                    ? "Mark Pending"
                                    : "Mark Remitted"}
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

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm text-slate-700">
                    <thead className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                      <tr>
                        <th className="py-3.5 px-4 sm:px-6">Order ID</th>
                        <th className="py-3.5 px-4">Payment Date</th>
                        <th className="py-3.5 px-4">Customer</th>
                        <th className="py-3.5 px-4">Receipt Type</th>
                        <th className="py-3.5 px-4">Order Total</th>
                        <th className="py-3.5 px-4">Paid Online</th>
                        <th className="py-3.5 px-4">Delivery Status</th>
                        <th className="py-3.5 px-4 text-right">Gateway Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium">
                      {filteredOnlineTxns.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-8 text-center text-slate-400">
                            No online Razorpay transactions found.
                          </td>
                        </tr>
                      ) : (
                        filteredOnlineTxns.map((ord) => {
                          const payLower = (ord.payment_status || "").toLowerCase();
                          const isRefunded = payLower.includes("refund");
                          return (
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
                                    Full Prepaid (Online)
                                  </span>
                                ) : (
                                  <span className="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                    COD Advance (₹{ord.online_paid})
                                  </span>
                                )}
                              </td>
                              <td className="py-3.5 px-4 font-semibold text-slate-500 whitespace-nowrap">
                                ₹{Number(ord.total_amount).toLocaleString("en-IN")}
                              </td>
                              <td className="py-3.5 px-4 font-bold text-emerald-700 whitespace-nowrap">
                                ₹{Number(ord.online_paid).toLocaleString("en-IN")}
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                                  {ord.delivery_status || "Processing"}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                {isRefunded ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                                    {ord.payment_status}
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    <FileCheck className="w-3.5 h-3.5" />
                                    {ord.payment_kind === "COD Advance"
                                      ? "Advance Settled"
                                      : "Settled"}
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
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
                  Payout Source
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleSourceChange("shiprocket")}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 cursor-pointer ${
                      source === "shiprocket"
                        ? "bg-amber-50 border-amber-400 text-amber-900"
                        : "bg-slate-50 border-slate-200 text-slate-600"
                    }`}
                  >
                    <Truck className="w-3.5 h-3.5" />
                    <span>Shiprocket CRN</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSourceChange("supplier")}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 cursor-pointer ${
                      source === "supplier"
                        ? "bg-indigo-50 border-indigo-400 text-indigo-900"
                        : "bg-slate-50 border-slate-200 text-slate-600"
                    }`}
                  >
                    <Store className="w-3.5 h-3.5" />
                    <span>Supplier COD Payout</span>
                  </button>
                </div>
              </div>

              {pendingOrdersForSource.length > 0 && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Select Pending Orders Included (Optional)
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
                            ₹{ord.cod_balance.toLocaleString("en-IN")}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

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
    </div>
  );
}
