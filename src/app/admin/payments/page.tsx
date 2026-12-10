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
  RefreshCw,
  X,
  FileCheck,
  Landmark,
  MessageCircle,
  AlertTriangle,
  Percent,
} from "lucide-react";
import { RemittanceRecord, ERPOrder } from "@/lib/erpStore";

interface PrepaidOrderRow extends ERPOrder {
  computed_fee?: number;
  computed_fee_pct?: number;
  computed_net_settled?: number;
  is_fee_estimated?: boolean;
}

interface FailedPaymentRow {
  id: string;
  amount: number;
  contact?: string;
  email?: string;
  description?: string;
  error_description?: string;
  created_at: string;
}

export default function AdminPaymentsPage() {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"cod" | "prepaid" | "failed">("cod");
  const [remittances, setRemittances] = useState<RemittanceRecord[]>([]);
  const [codOrders, setCodOrders] = useState<ERPOrder[]>([]);
  const [prepaidOrders, setPrepaidOrders] = useState<PrepaidOrderRow[]>([]);
  const [failedPayments, setFailedPayments] = useState<FailedPaymentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [syncingRazorpay, setSyncingRazorpay] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const [metrics, setMetrics] = useState({
    totalCollected: 0,
    totalDeducted: 0,
    totalRemitted: 0,
    pendingCODRemittance: 0,
    expectedCOD: 0,
    receivableCOD: 0,
    receivableShiprocket: 0,
    receivableDirect: 0,
    receivedThisMonth: 0,
    comingIn7Days: 0,
    totalPrepaidAmount: 0,
    prepaidOrdersCount: 0,
    chargesSummary: {
      razorpayFees: 0,
      shiprocketCharges: 0,
      totalCharges: 0,
      totalCollections: 0,
      chargesPercent: 0,
    },
  });

  // Batch Record Remittance Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [payoutOwnerFilter, setPayoutOwnerFilter] = useState<"Shiprocket" | "Direct to me">("Shiprocket");
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [crnId, setCrnId] = useState("");
  const [receivedAmountInput, setReceivedAmountInput] = useState("");
  const [deducted, setDeducted] = useState("");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [bankUtr, setBankUtr] = useState("");

  // Month Close Modal State
  const [showMonthCloseModal, setShowMonthCloseModal] = useState(false);
  const [monthCloseData, setMonthCloseData] = useState<{
    period: string;
    openingBalance: number;
    moneyReceived: number;
    moneyPaid: number;
    expectedClosing: number;
    history: any[];
  } | null>(null);
  const [actualClosingInput, setActualClosingInput] = useState("");
  const [monthCloseNotes, setMonthCloseNotes] = useState("");
  const [savingMonthClose, setSavingMonthClose] = useState(false);

  const fetchRemittances = async () => {
    setIsRefreshing(true);
    try {
      const res = await fetch("/api/admin/remittances", { cache: "no-store" });
      const data = await res.json();
      if (data.success) {
        setRemittances(data.remittances || []);
        if (Array.isArray(data.codOrders)) setCodOrders(data.codOrders);
        if (Array.isArray(data.prepaidOrders)) setPrepaidOrders(data.prepaidOrders);
        if (data.metrics) setMetrics(data.metrics);
      }
    } catch (err) {
      console.warn("Error fetching remittances:", err);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  };

  const syncRazorpayNow = async () => {
    setSyncingRazorpay(true);
    setSyncNotice(null);
    try {
      const res = await fetch("/api/admin/sync/razorpay", { method: "POST" });
      const data = await res.json();
      if (data.success) {
        if (Array.isArray(data.failedPayments)) {
          setFailedPayments(data.failedPayments);
        }
        setSyncNotice(
          `Synced ${data.paymentsCount} Razorpay payments & ${data.settlementsCount} settlements (${data.failedPayments?.length || 0} failed).`
        );
        await fetchRemittances();
      } else {
        setSyncNotice(data.error || "Razorpay sync failed");
      }
    } catch (err: any) {
      setSyncNotice(err?.message || "Razorpay sync failed");
    } finally {
      setSyncingRazorpay(false);
    }
  };

  useEffect(() => {
    fetchRemittances();
    fetch("/api/admin/sync/razorpay")
      .then((r) => r.json())
      .then((d) => {
        if (d?.success && Array.isArray(d.failedPayments)) {
          setFailedPayments(d.failedPayments);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (showAddModal || showMonthCloseModal) {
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
  }, [showAddModal, showMonthCloseModal]);

  // Orders eligible for batch remittance under selected payout owner
  const eligibleBatchOrders = useMemo(() => {
    return codOrders.filter(
      (o) =>
        o.delivery_status === "Delivered" &&
        (o.remittance_status === "Pending" || !o.remittance_status) &&
        (o.payout_owner || "Shiprocket") === payoutOwnerFilter
    );
  }, [codOrders, payoutOwnerFilter]);

  const getOrderCodDue = (o: ERPOrder) => {
    const adv = Number(o.advance_amount) || 0;
    return Number(o.expected_payout) > 0
      ? Number(o.expected_payout)
      : Math.max(0, (Number(o.total_amount) || 0) - adv);
  };

  const selectedExpectedTotal = useMemo(() => {
    return eligibleBatchOrders
      .filter((o) => selectedOrderIds.includes(o.id))
      .reduce((s, o) => s + getOrderCodDue(o), 0);
  }, [eligibleBatchOrders, selectedOrderIds]);

  const parsedReceived = Number(receivedAmountInput) || 0;
  const parsedDeducted = Number(deducted) || Math.max(0, selectedExpectedTotal - parsedReceived);
  const batchDifference = Number((selectedExpectedTotal - parsedReceived - (Number(deducted) || 0)).toFixed(2));
  const deductionPct =
    selectedExpectedTotal > 0 ? ((parsedDeducted / selectedExpectedTotal) * 100).toFixed(2) : "0.00";

  const toggleBatchOrder = (id: string) => {
    setSelectedOrderIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      const nextExp = eligibleBatchOrders
        .filter((o) => next.includes(o.id))
        .reduce((s, o) => s + getOrderCodDue(o), 0);
      setReceivedAmountInput(nextExp > 0 ? String(nextExp) : "");
      return next;
    });
  };

  const handleAddRemittance = async (e: React.FormEvent) => {
    e.preventDefault();
    const totalCod = selectedExpectedTotal > 0 ? selectedExpectedTotal : parsedReceived + (Number(deducted) || 0);
    if (!crnId || !date || totalCod <= 0) return;

    const finalDeducted =
      deducted !== "" ? Number(deducted) : Math.max(0, Number((totalCod - parsedReceived).toFixed(2)));

    try {
      const res = await fetch("/api/admin/remittances", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          crn_id: crnId,
          courier: payoutOwnerFilter,
          total_cod_collected: totalCod,
          courier_charges_deducted: finalDeducted,
          remittance_date: date,
          bank_utr: bankUtr,
          status: "Remitted",
          orders_count: selectedOrderIds.length || 1,
          order_ids: selectedOrderIds,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setShowAddModal(false);
        setCrnId("");
        setSelectedOrderIds([]);
        setReceivedAmountInput("");
        setDeducted("");
        setBankUtr("");
        fetchRemittances();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleChangePayoutOwner = async (orderId: string, nextOwner: string) => {
    setCodOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, payout_owner: nextOwner } : o)));
    await fetch("/api/admin/remittances", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ order_id: orderId, payout_owner: nextOwner }),
    });
    fetchRemittances();
  };

  const openMonthClose = async () => {
    setShowMonthCloseModal(true);
    try {
      const res = await fetch("/api/admin/month-close");
      const data = await res.json();
      if (data.success) {
        setMonthCloseData(data);
        setActualClosingInput(String(data.expectedClosing || 0));
      }
    } catch (err) {
      console.warn("Month close load error:", err);
    }
  };

  const saveMonthClose = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!monthCloseData) return;
    setSavingMonthClose(true);
    try {
      const res = await fetch("/api/admin/month-close", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          period: monthCloseData.period,
          opening_balance: monthCloseData.openingBalance,
          money_received: monthCloseData.moneyReceived,
          money_paid: monthCloseData.moneyPaid,
          actual_closing: Number(actualClosingInput || 0),
          notes: monthCloseNotes,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setSyncNotice(`Month Close saved for ${monthCloseData.period}.`);
        setShowMonthCloseModal(false);
      }
    } finally {
      setSavingMonthClose(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7FA] text-slate-800 font-sans">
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

        <main className="flex-1 px-2 sm:px-3 py-2.5 sm:py-3 w-full space-y-3 sm:space-y-3.5">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                Payments &amp; Cash Reconciliation
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Track bank receipts, receivable COD &amp; Razorpay settlements, gateway/courier fees, and month close.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={syncRazorpayNow}
                disabled={syncingRazorpay}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl transition-all shadow-sm disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-sky-600 ${syncingRazorpay ? "animate-spin" : ""}`} />
                <span>{syncingRazorpay ? "Syncing Razorpay..." : "Sync Razorpay"}</span>
              </button>

              <button
                type="button"
                onClick={openMonthClose}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-bold rounded-xl transition-all shadow-sm"
              >
                <Landmark className="w-3.5 h-3.5 text-indigo-600" />
                <span>Month Close</span>
              </button>

              <button
                onClick={() => setShowAddModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#27AAE1] hover:bg-[#1D96CA] text-white font-bold text-xs rounded-xl transition-all shadow-sm shadow-[#27AAE1]/20"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>Record Remittance</span>
              </button>
            </div>
          </div>

          {syncNotice && (
            <div className="p-2.5 px-3.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 text-xs font-semibold flex items-center justify-between">
              <span>{syncNotice}</span>
              <button onClick={() => setSyncNotice(null)} className="text-sky-600 hover:text-sky-900">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* 4 Money Overview Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
            <div className="bg-white rounded-xl p-3.5 border border-slate-200/90 shadow-sm flex flex-col justify-between">
              <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
                Expected (In Transit)
              </p>
              <p className="text-base sm:text-xl font-bold text-slate-900 mt-1 truncate">
                {loading ? "..." : `₹${metrics.expectedCOD.toLocaleString("en-IN")}`}
              </p>
              <span className="text-[10px] sm:text-xs text-slate-500 mt-0.5 block truncate">
                Shipped COD, not yet delivered
              </span>
            </div>

            <div className="bg-white rounded-xl p-3.5 border border-slate-200/90 shadow-sm flex flex-col justify-between">
              <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
                Receivable (Delivered, Unpaid)
              </p>
              <p className="text-base sm:text-xl font-bold text-amber-600 mt-1 truncate">
                {loading ? "..." : `₹${metrics.receivableCOD.toLocaleString("en-IN")}`}
              </p>
              <span className="text-[10px] text-slate-500 mt-0.5 block truncate">
                Shiprocket: ₹{metrics.receivableShiprocket.toLocaleString("en-IN")} · Direct: ₹
                {metrics.receivableDirect.toLocaleString("en-IN")}
              </span>
            </div>

            <div className="bg-white rounded-xl p-3.5 border border-slate-200/90 shadow-sm flex flex-col justify-between">
              <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
                Received This Month
              </p>
              <p className="text-base sm:text-xl font-bold text-emerald-600 mt-1 truncate">
                {loading ? "..." : `₹${metrics.receivedThisMonth.toLocaleString("en-IN")}`}
              </p>
              <span className="text-[10px] sm:text-xs text-emerald-600 font-semibold mt-0.5 block truncate">
                Bank settled (Razorpay + COD)
              </span>
            </div>

            <div className="bg-white rounded-xl p-3.5 border border-slate-200/90 shadow-sm flex flex-col justify-between">
              <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
                Coming in Next 7 Days
              </p>
              <p className="text-base sm:text-xl font-bold text-[#061B2B] mt-1 truncate">
                {loading ? "..." : `₹${metrics.comingIn7Days.toLocaleString("en-IN")}`}
              </p>
              <span className="text-[10px] sm:text-xs text-slate-500 mt-0.5 block truncate">
                Receivable + Razorpay T+2 unsettled
              </span>
            </div>
          </div>

          {/* Charges Summary Strip */}
          <div className="bg-white rounded-xl px-3.5 py-2.5 border border-slate-200/90 shadow-sm flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-semibold text-slate-700">
              <Percent className="w-3.5 h-3.5 text-rose-500" />
              <span>
                Charges this month:{" "}
                <strong className="text-slate-900">
                  ₹{metrics.chargesSummary.totalCharges.toLocaleString("en-IN")}
                </strong>{" "}
                (Razorpay ₹{metrics.chargesSummary.razorpayFees.toLocaleString("en-IN")}, Shiprocket ₹
                {metrics.chargesSummary.shiprocketCharges.toLocaleString("en-IN")})
              </span>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-bold text-[11px]">
              {metrics.chargesSummary.chargesPercent}% of collections
            </span>
          </div>

          {/* Navigation Tabs */}
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
            <button
              onClick={() => setActiveTab("cod")}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                activeTab === "cod"
                  ? "bg-[#27AAE1] text-white shadow-sm shadow-[#27AAE1]/20"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Building className="w-3.5 h-3.5" />
              <span>COD Remittances &amp; Pipeline</span>
              <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-black/10">
                {remittances.length} batches
              </span>
            </button>

            <button
              onClick={() => setActiveTab("prepaid")}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                activeTab === "prepaid"
                  ? "bg-[#27AAE1] text-white shadow-sm shadow-[#27AAE1]/20"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>Prepaid &amp; Online Receipts</span>
              <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-black/10">
                {prepaidOrders.length} orders
              </span>
            </button>

            <button
              onClick={() => setActiveTab("failed")}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                activeTab === "failed"
                  ? "bg-rose-600 text-white shadow-sm"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Failed Payments</span>
              <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-black/10">
                {failedPayments.length}
              </span>
            </button>
          </div>

          {/* TAB 1: COD REMITTANCES & PIPELINE */}
          {activeTab === "cod" && (
            <div className="space-y-3.5">
              {/* COD Orders Pipeline (with Payout Owner selector) */}
              <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm overflow-hidden">
                <div className="p-3.5 border-b border-slate-100 flex items-center justify-between">
                  <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                    COD Orders Pipeline (Expected &amp; Receivable)
                  </h3>
                  <span className="text-[11px] text-slate-500">
                    Use &quot;Record Remittance&quot; above to mark delivered orders as received with UTR/CRF
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-700">
                    <thead className="bg-slate-50 border-b border-slate-200/80 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      <tr>
                        <th className="py-2.5 px-3">Order ID</th>
                        <th className="py-2.5 px-3">Customer</th>
                        <th className="py-2.5 px-3">Payout Owner</th>
                        <th className="py-2.5 px-3">Order Total</th>
                        <th className="py-2.5 px-3">Advance</th>
                        <th className="py-2.5 px-3">Expected Payout</th>
                        <th className="py-2.5 px-3">Delivery Status</th>
                        <th className="py-2.5 px-3 text-right">Remittance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium">
                      {codOrders.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-6 text-center text-slate-400">
                            No COD orders found.
                          </td>
                        </tr>
                      ) : (
                        codOrders.slice(0, 50).map((ord) => {
                          const due = getOrderCodDue(ord);
                          const isDelivered = ord.delivery_status === "Delivered";
                          const isRemitted = ord.remittance_status === "Remitted" || ord.remittance_status === "Settled";
                          const bucketLabel = isRemitted
                            ? "Received"
                            : isDelivered
                            ? "Receivable"
                            : ord.delivery_status === "Processing"
                            ? "Processing"
                            : "Expected";
                          return (
                            <tr key={ord.id} className="hover:bg-slate-50/70">
                              <td className="py-2 px-3 font-mono font-bold text-[#061B2B]">
                                {ord.shopify_order_id || ord.id}
                              </td>
                              <td className="py-2 px-3">
                                <div className="font-semibold text-slate-900">{ord.customer_name}</div>
                                <div className="text-[10px] text-slate-400">{ord.customer_phone}</div>
                              </td>
                              <td className="py-2 px-3">
                                <select
                                  value={ord.payout_owner || "Shiprocket"}
                                  onChange={(e) => handleChangePayoutOwner(ord.id, e.target.value)}
                                  className="px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-[11px] font-semibold"
                                >
                                  <option value="Shiprocket">Shiprocket</option>
                                  <option value="Direct to me">Direct to me (UPI)</option>
                                </select>
                              </td>
                              <td className="py-2 px-3 font-bold">₹{Number(ord.total_amount).toLocaleString("en-IN")}</td>
                              <td className="py-2 px-3">₹{(Number(ord.advance_amount) || 0).toLocaleString("en-IN")}</td>
                              <td className="py-2 px-3 font-bold text-[#061B2B]">₹{due.toLocaleString("en-IN")}</td>
                              <td className="py-2 px-3">{ord.delivery_status}</td>
                              <td className="py-2 px-3 text-right">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    bucketLabel === "Received"
                                      ? "bg-emerald-100 text-emerald-700"
                                      : bucketLabel === "Receivable"
                                      ? "bg-amber-100 text-amber-800"
                                      : "bg-slate-100 text-slate-600"
                                  }`}
                                >
                                  {bucketLabel}
                                </span>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Settlement Batches Table */}
              <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm overflow-hidden">
                <div className="p-3.5 border-b border-slate-100 flex items-center justify-between">
                  <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                    Settlement Batches (Shiprocket CRN &amp; Direct UPI)
                  </h3>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-700">
                    <thead className="bg-slate-50 border-b border-slate-200/80 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      <tr>
                        <th className="py-2.5 px-3">Date</th>
                        <th className="py-2.5 px-3">CRN / Ref</th>
                        <th className="py-2.5 px-3">Payout Owner</th>
                        <th className="py-2.5 px-3">Orders</th>
                        <th className="py-2.5 px-3">COD Collected</th>
                        <th className="py-2.5 px-3">Deductions</th>
                        <th className="py-2.5 px-3">Net Deposited</th>
                        <th className="py-2.5 px-3">Bank UTR</th>
                        <th className="py-2.5 px-3 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium">
                      {remittances.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="py-6 text-center text-slate-400">
                            No settlement batches recorded yet.
                          </td>
                        </tr>
                      ) : (
                        remittances.map((rem) => (
                          <tr key={rem.id} className="hover:bg-slate-50/70">
                            <td className="py-2 px-3 font-mono text-slate-600 whitespace-nowrap">
                              {rem.remittance_date}
                            </td>
                            <td className="py-2 px-3 font-mono font-bold text-[#061B2B] whitespace-nowrap">
                              {rem.crn_id}
                            </td>
                            <td className="py-2 px-3 font-semibold text-slate-800 whitespace-nowrap">
                              {rem.courier}
                            </td>
                            <td className="py-2 px-3 text-slate-700 whitespace-nowrap">
                              {rem.orders_count} orders
                            </td>
                            <td className="py-2 px-3 font-bold text-slate-900 whitespace-nowrap">
                              ₹{rem.total_cod_collected.toLocaleString("en-IN")}
                            </td>
                            <td className="py-2 px-3 text-rose-600 font-semibold whitespace-nowrap">
                              -₹{rem.courier_charges_deducted.toLocaleString("en-IN")}
                            </td>
                            <td className="py-2 px-3 text-emerald-600 font-bold whitespace-nowrap">
                              ₹{rem.net_remitted_amount.toLocaleString("en-IN")}
                            </td>
                            <td className="py-2 px-3 font-mono text-slate-500 whitespace-nowrap">
                              {rem.bank_utr || "-"}
                            </td>
                            <td className="py-2 px-3 text-right whitespace-nowrap">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">
                                <CheckCircle2 className="w-3 h-3" />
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
            </div>
          )}

          {/* TAB 2: PREPAID & ONLINE RECEIPTS */}
          {activeTab === "prepaid" && (
            <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm overflow-hidden">
              <div className="p-3.5 border-b border-slate-100 flex items-center justify-between">
                <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                  Prepaid &amp; Online Receipts (Razorpay)
                </h3>
                <span className="text-[11px] text-slate-500 font-medium">
                  Shows real Razorpay fee &amp; UTR once settled; estimated from Settings until T+2 settlement
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 border-b border-slate-200/80 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3">Order ID</th>
                      <th className="py-2.5 px-3">Customer</th>
                      <th className="py-2.5 px-3">Paid ₹</th>
                      <th className="py-2.5 px-3">Fee ₹</th>
                      <th className="py-2.5 px-3">Fee %</th>
                      <th className="py-2.5 px-3">Net Settled ₹</th>
                      <th className="py-2.5 px-3">Settlement Date</th>
                      <th className="py-2.5 px-3">UTR</th>
                      <th className="py-2.5 px-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {prepaidOrders.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-8 text-center text-slate-400">
                          No prepaid orders found.
                        </td>
                      </tr>
                    ) : (
                      prepaidOrders.map((ord) => (
                        <tr key={ord.id} className="hover:bg-slate-50/70">
                          <td className="py-2 px-3 font-bold text-[#061B2B] whitespace-nowrap">
                            {ord.shopify_order_id || ord.id}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap">
                            <p className="font-semibold text-slate-900">{ord.customer_name}</p>
                            <p className="text-[10px] text-slate-400">{ord.customer_phone}</p>
                          </td>
                          <td className="py-2 px-3 font-bold text-slate-900 whitespace-nowrap">
                            ₹{Number(ord.total_amount).toLocaleString("en-IN")}
                          </td>
                          <td className="py-2 px-3 text-rose-600 font-semibold whitespace-nowrap">
                            -₹{(ord.computed_fee ?? 0).toLocaleString("en-IN")}
                            {ord.is_fee_estimated && (
                              <span className="ml-1 text-[9px] px-1 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                                Est
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap">{ord.computed_fee_pct ?? 2.36}%</td>
                          <td className="py-2 px-3 font-bold text-emerald-700 whitespace-nowrap">
                            ₹{(ord.computed_net_settled ?? Number(ord.total_amount)).toLocaleString("en-IN")}
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-600 whitespace-nowrap">
                            {ord.received_date || "Pending T+2"}
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-500 whitespace-nowrap">
                            {ord.received_utr || "-"}
                          </td>
                          <td className="py-2 px-3 text-right whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                ord.received_utr || ord.payment_status === "Settled"
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : "bg-amber-50 text-amber-700 border-amber-200"
                              }`}
                            >
                              <FileCheck className="w-3 h-3" />
                              {ord.received_utr || ord.payment_status === "Settled" ? "Settled" : "Unsettled (T+2)"}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: FAILED PAYMENTS LIST */}
          {activeTab === "failed" && (
            <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm overflow-hidden">
              <div className="p-3.5 border-b border-slate-100 flex items-center justify-between">
                <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                  Failed / Timed-Out Razorpay Payments
                </h3>
                <button
                  type="button"
                  onClick={syncRazorpayNow}
                  className="text-xs font-semibold text-[#27AAE1] hover:underline"
                >
                  Refresh from Razorpay
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 border-b border-slate-200/80 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3">Payment ID</th>
                      <th className="py-2.5 px-3">Customer / Contact</th>
                      <th className="py-2.5 px-3">Product / Notes</th>
                      <th className="py-2.5 px-3">Amount</th>
                      <th className="py-2.5 px-3">Time</th>
                      <th className="py-2.5 px-3">Reason</th>
                      <th className="py-2.5 px-3 text-right">Recover</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {failedPayments.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-400">
                          No failed Razorpay payments found in recent sync.
                        </td>
                      </tr>
                    ) : (
                      failedPayments.map((fp) => {
                        const cleanPhone = (fp.contact || "").replace(/\D/g, "").slice(-10);
                        const waText = encodeURIComponent(
                          `Hi! We noticed your ₹${fp.amount} payment for ${fp.description || "your Vittal Digital order"} didn't go through. Reply here if you'd like help completing it or switching to COD!`
                        );
                        return (
                          <tr key={fp.id} className="hover:bg-slate-50/70">
                            <td className="py-2 px-3 font-mono text-[11px] text-slate-600">{fp.id}</td>
                            <td className="py-2 px-3">
                              <div className="font-semibold text-slate-900">{fp.contact || "-"}</div>
                              <div className="text-[10px] text-slate-400">{fp.email || ""}</div>
                            </td>
                            <td className="py-2 px-3">{fp.description || "Store Checkout"}</td>
                            <td className="py-2 px-3 font-bold text-rose-600">₹{fp.amount.toLocaleString("en-IN")}</td>
                            <td className="py-2 px-3 text-[11px] text-slate-500">
                              {new Date(fp.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
                            </td>
                            <td className="py-2 px-3 text-[11px] text-slate-500 max-w-xs truncate">
                              {fp.error_description || "Timed out / Cancelled"}
                            </td>
                            <td className="py-2 px-3 text-right">
                              {cleanPhone ? (
                                <a
                                  href={`https://wa.me/91${cleanPhone}?text=${waText}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold"
                                >
                                  <MessageCircle className="w-3 h-3" />
                                  <span>WhatsApp</span>
                                </a>
                              ) : (
                                <span className="text-slate-400 text-[10px]">No phone</span>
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
          )}
        </main>
      </div>

      {/* Batch Record Remittance Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-5 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto overscroll-contain">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-base">
                Record Remittance Batch
              </h3>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddRemittance} className="mt-4 space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Payout Owner *</label>
                  <select
                    value={payoutOwnerFilter}
                    onChange={(e) => {
                      setPayoutOwnerFilter(e.target.value as any);
                      setSelectedOrderIds([]);
                      setReceivedAmountInput("");
                    }}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                  >
                    <option value="Shiprocket">Shiprocket</option>
                    <option value="Direct to me">Direct to me (UPI)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">CRF / Batch Ref *</label>
                  <input
                    type="text"
                    placeholder="CRF-12244441"
                    value={crnId}
                    onChange={(e) => setCrnId(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Remittance Date *</label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              {/* Order Checklist */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Tick Delivered Orders Covered ({eligibleBatchOrders.length} pending)
                </label>
                <div className="max-h-40 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100 bg-slate-50/50">
                  {eligibleBatchOrders.length === 0 ? (
                    <div className="p-3 text-center text-slate-400">
                      No pending delivered orders for {payoutOwnerFilter}. You can still enter totals manually below.
                    </div>
                  ) : (
                    eligibleBatchOrders.map((ord) => {
                      const due = getOrderCodDue(ord);
                      const checked = selectedOrderIds.includes(ord.id);
                      return (
                        <label
                          key={ord.id}
                          className="flex items-center justify-between px-3 py-2 hover:bg-white cursor-pointer"
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleBatchOrder(ord.id)}
                              className="rounded border-slate-300"
                            />
                            <span className="font-mono font-bold text-[#061B2B]">
                              {ord.shopify_order_id || ord.id}
                            </span>
                            <span className="text-slate-600">{ord.customer_name}</span>
                          </div>
                          <span className="font-bold text-slate-900">₹{due.toLocaleString("en-IN")}</span>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Amount Received in Bank (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="1484.16"
                    value={receivedAmountInput}
                    onChange={(e) => setReceivedAmountInput(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Deductions (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="14.84"
                    value={deducted}
                    onChange={(e) => setDeducted(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Bank UTR Reference</label>
                  <input
                    type="text"
                    placeholder="AXIS000987654"
                    value={bankUtr}
                    onChange={(e) => setBankUtr(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              {selectedExpectedTotal > 0 && (
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span>
                    Expected: <strong>₹{selectedExpectedTotal.toLocaleString("en-IN")}</strong>
                  </span>
                  <span>
                    Deduction: <strong className="text-rose-600">₹{parsedDeducted.toFixed(2)} ({deductionPct}%)</strong>
                  </span>
                  <span>
                    Difference:{" "}
                    <strong className={Math.abs(batchDifference) < 1 ? "text-emerald-600" : "text-amber-600"}>
                      ₹{batchDifference}
                    </strong>
                  </span>
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#27AAE1] hover:bg-[#1D96CA] text-white rounded-xl font-bold shadow-sm"
                >
                  Save Remittance Batch
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Month Close (Bank Balance Match) Modal */}
      {showMonthCloseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto overscroll-contain">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Landmark className="w-4 h-4 text-indigo-600" />
                <h3 className="font-bold text-slate-900 text-base">
                  Month Close — Bank Balance Match
                </h3>
              </div>
              <button onClick={() => setShowMonthCloseModal(false)} className="text-slate-400 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            {!monthCloseData ? (
              <div className="py-8 text-center text-xs text-slate-400">Calculating period balances...</div>
            ) : (
              <form onSubmit={saveMonthClose} className="mt-4 space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2.5 bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <div>
                    <span className="text-slate-500 block">Period</span>
                    <strong className="text-slate-900 font-mono">{monthCloseData.period}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Opening Balance</span>
                    <strong className="text-slate-900">₹{monthCloseData.openingBalance.toLocaleString("en-IN")}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">+ Money Received</span>
                    <strong className="text-emerald-600">+₹{monthCloseData.moneyReceived.toLocaleString("en-IN")}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">− Money Paid Out</span>
                    <strong className="text-rose-600">-₹{monthCloseData.moneyPaid.toLocaleString("en-IN")}</strong>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-indigo-50/60 border border-indigo-200 flex items-center justify-between">
                  <span className="font-semibold text-indigo-900">Expected Bank Closing Balance</span>
                  <strong className="text-base font-black text-indigo-700">
                    ₹{monthCloseData.expectedClosing.toLocaleString("en-IN")}
                  </strong>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Actual Bank Closing Balance (from your bank app) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={actualClosingInput}
                    onChange={(e) => setActualClosingInput(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>

                {actualClosingInput !== "" && (
                  <div
                    className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-between ${
                      Math.abs(Number(actualClosingInput) - monthCloseData.expectedClosing) < 1
                        ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                        : "bg-amber-50 border-amber-200 text-amber-800"
                    }`}
                  >
                    <span>Difference (Actual − Expected)</span>
                    <span>
                      ₹{(Number(actualClosingInput) - monthCloseData.expectedClosing).toFixed(2)}
                    </span>
                  </div>
                )}

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Notes</label>
                  <input
                    type="text"
                    placeholder="e.g. Matched with bank statement"
                    value={monthCloseNotes}
                    onChange={(e) => setMonthCloseNotes(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>

                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowMonthCloseModal(false)}
                    className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingMonthClose}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold"
                  >
                    {savingMonthClose ? "Saving..." : "Save Month Close"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
