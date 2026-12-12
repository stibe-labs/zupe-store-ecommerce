"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import AdminSidebar from "@/components/admin/AdminSidebar";
import AdminHeader from "@/components/admin/AdminHeader";
import {
  CreditCard,
  Plus,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Building,
  RefreshCw,
  X,
  FileCheck,
  Landmark,
  MessageCircle,
  Wallet,
  CalendarCheck,
  Percent,
} from "lucide-react";
import { RemittanceRecord, ERPOrder } from "@/lib/erpStore";

interface OnlineOrderRow extends ERPOrder {
  online_paid_amount: number;
  is_cod_advance: boolean;
  computed_fee: number;
  computed_fee_pct: number;
  computed_net_settled: number;
  fee_is_estimated: boolean;
}

interface FailedPaymentRow {
  id: string;
  order_id: string;
  amount: number;
  contact: string;
  email: string;
  product: string;
  error: string;
  method: string;
  created_at: string;
}

export default function AdminPaymentsPage() {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"cod" | "prepaid">("cod");
  const [codSubTab, setCodSubTab] = useState<"receivable" | "expected" | "received" | "batches">("receivable");
  const [prepaidSubTab, setPrepaidSubTab] = useState<"receipts" | "failed">("receipts");

  const [remittances, setRemittances] = useState<RemittanceRecord[]>([]);
  const [prepaidOrders, setPrepaidOrders] = useState<OnlineOrderRow[]>([]);
  const [codExpectedOrders, setCodExpectedOrders] = useState<ERPOrder[]>([]);
  const [codReceivableOrders, setCodReceivableOrders] = useState<ERPOrder[]>([]);
  const [codReceivedOrders, setCodReceivedOrders] = useState<ERPOrder[]>([]);
  const [failedPayments, setFailedPayments] = useState<FailedPaymentRow[]>([]);
  const [loadingFailed, setLoadingFailed] = useState(false);

  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [syncingRazorpay, setSyncingRazorpay] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const [moneyOverview, setMoneyOverview] = useState<{
    expectedTotal: number;
    receivableTotal: number;
    receivableByOwner: Record<string, number>;
    receivedThisMonth: number;
    comingNext7Days: number;
  }>({
    expectedTotal: 0,
    receivableTotal: 0,
    receivableByOwner: {},
    receivedThisMonth: 0,
    comingNext7Days: 0,
  });

  const [chargesSummary, setChargesSummary] = useState({
    razorpayChargesMonth: 0,
    shiprocketChargesMonth: 0,
    totalChargesMonth: 0,
    collectionsMonth: 0,
    chargesPct: 0,
  });

  // Batch Record Remittance Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [batchPayoutOwner, setBatchPayoutOwner] = useState<"Shiprocket" | "Direct to me">("Shiprocket");
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [crnId, setCrnId] = useState("");
  const [receivedAmount, setReceivedAmount] = useState("");
  const [deducted, setDeducted] = useState("");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [bankUtr, setBankUtr] = useState("");
  const [savingBatch, setSavingBatch] = useState(false);
  const [batchError, setBatchError] = useState<string | null>(null);
  const [directUpiOrder, setDirectUpiOrder] = useState<ERPOrder | null>(null);
  const [directUpiUtr, setDirectUpiUtr] = useState("");
  const [directUpiAmount, setDirectUpiAmount] = useState("");
  const [savingDirectUpi, setSavingDirectUpi] = useState(false);

  // Quick Rate Card drawer right in Payments
  const [showRateCard, setShowRateCard] = useState(false);
  const [rateCardFeePct, setRateCardFeePct] = useState("2");
  const [rateCardGstPct, setRateCardGstPct] = useState("18");
  const [rateCardSrRemPct, setRateCardSrRemPct] = useState("0.99");
  const [savingRateCard, setSavingRateCard] = useState(false);

  // Month Close Modal
  const [showMonthCloseModal, setShowMonthCloseModal] = useState(false);
  const [closeMonth, setCloseMonth] = useState(new Date().toISOString().slice(0, 7));
  const [monthCloseData, setMonthCloseData] = useState<any>(null);
  const [actualBankBalance, setActualBankBalance] = useState("");
  const [monthCloseNotes, setMonthCloseNotes] = useState("");
  const [savingMonthClose, setSavingMonthClose] = useState(false);

  const getCodDue = (o: ERPOrder) =>
    Number(o.balance_due) > 0
      ? Number(o.balance_due)
      : Math.max(0, (Number(o.total_amount) || 0) - (Number(o.advance_paid) || 0));

  const fetchRemittances = async () => {
    setIsRefreshing(true);
    try {
      const res = await fetch("/api/admin/remittances", { cache: "no-store" });
      const data = await res.json();
      if (data.success) {
        setRemittances(data.remittances || []);
        if (Array.isArray(data.prepaidOrders)) setPrepaidOrders(data.prepaidOrders);
        if (Array.isArray(data.codExpectedOrders)) setCodExpectedOrders(data.codExpectedOrders);
        if (Array.isArray(data.codReceivableOrders)) setCodReceivableOrders(data.codReceivableOrders);
        if (Array.isArray(data.codReceivedOrders)) setCodReceivedOrders(data.codReceivedOrders);
        if (data.moneyOverview) setMoneyOverview(data.moneyOverview);
        if (data.chargesSummary) setChargesSummary(data.chargesSummary);
      }
    } catch (err) {
      console.warn("Error fetching remittances:", err);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  };

  const fetchFailedPayments = async () => {
    setLoadingFailed(true);
    try {
      const res = await fetch("/api/admin/razorpay/sync", { cache: "no-store" });
      const data = await res.json();
      if (data.success && Array.isArray(data.failedPayments)) {
        setFailedPayments(data.failedPayments);
      }
    } catch (err) {
      console.warn("Error fetching failed Razorpay payments:", err);
    } finally {
      setLoadingFailed(false);
    }
  };

  useEffect(() => {
    fetchRemittances();
    fetch("/api/admin/settings", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.success && d.settings?.charges) {
          setRateCardFeePct(String(d.settings.charges.razorpayFeePct ?? 2));
          setRateCardGstPct(String(d.settings.charges.razorpayGstPct ?? 18));
          setRateCardSrRemPct(String(d.settings.charges.shiprocketRemittanceFeePct ?? 0.99));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (activeTab === "prepaid" && prepaidSubTab === "failed" && failedPayments.length === 0) {
      fetchFailedPayments();
    }
  }, [activeTab, prepaidSubTab]);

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

  const handleSyncRazorpay = async () => {
    setSyncingRazorpay(true);
    setSyncMessage(null);
    try {
      const res = await fetch("/api/admin/razorpay/sync", { method: "POST" });
      const data = await res.json();
      setSyncMessage(data.message || (data.success ? "Razorpay synced!" : data.error));
      await fetchRemittances();
    } catch (err: any) {
      setSyncMessage(err?.message || "Razorpay sync failed");
    } finally {
      setSyncingRazorpay(false);
    }
  };

  const handleUpdatePayoutOwner = async (orderId: string, payoutOwner: string) => {
    try {
      await fetch("/api/admin/remittances", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order_id: orderId, payout_owner: payoutOwner }),
      });
      await fetchRemittances();
    } catch (err) {
      console.error("Update payout owner failed:", err);
    }
  };

  const handleMarkDirectUpiReceived = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!directUpiOrder || !directUpiUtr.trim() || savingDirectUpi) return;
    setSavingDirectUpi(true);
    try {
      const res = await fetch("/api/admin/remittances", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "mark_direct_upi_received",
          order_id: directUpiOrder.id,
          received_utr: directUpiUtr.trim(),
          received_amount: Number(directUpiAmount || getCodDue(directUpiOrder)),
        }),
      });
      const data = await res.json();
      if (data.success) {
        setDirectUpiOrder(null);
        setDirectUpiUtr("");
        setDirectUpiAmount("");
        await fetchRemittances();
      } else {
        setSyncMessage(data.error || "Failed to mark Direct UPI payment");
      }
    } catch (err: any) {
      setSyncMessage(err?.message || "Failed to mark Direct UPI payment");
    } finally {
      setSavingDirectUpi(false);
    }
  };

  const handleSaveRateCard = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRateCard(true);
    try {
      const curRes = await fetch("/api/admin/settings", { cache: "no-store" });
      const curData = await curRes.json();
      const existingCharges = curData?.settings?.charges || {};
      const feeNum = Number(rateCardFeePct);
      const gstNum = Number(rateCardGstPct);
      const srNum = Number(rateCardSrRemPct);
      await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          charges: {
            ...existingCharges,
            razorpayFeePct: Number.isFinite(feeNum) ? feeNum : 2,
            razorpayGstPct: Number.isFinite(gstNum) ? gstNum : 18,
            shiprocketRemittanceFeePct: Number.isFinite(srNum) ? srNum : 0.99,
          },
        }),
      });
      setShowRateCard(false);
      await fetchRemittances();
    } catch (err) {
      console.error("Failed saving rate card:", err);
    } finally {
      setSavingRateCard(false);
    }
  };

  const eligibleBatchOrders = codReceivableOrders.filter(
    (o) => (o.payout_owner || "Shiprocket") === batchPayoutOwner
  );
  const selectedBatchExpected = eligibleBatchOrders
    .filter((o) => selectedOrderIds.includes(o.id))
    .reduce((s, o) => s + getCodDue(o), 0);

  const toggleOrderSelection = (id: string) => {
    setSelectedOrderIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const openBatchRemittanceModal = () => {
    setBatchPayoutOwner("Shiprocket");
    setSelectedOrderIds([]);
    setCrnId(`CRF-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}`);
    setReceivedAmount("");
    setDeducted("");
    setBankUtr("");
    setShowAddModal(true);
  };

  const handleAddRemittance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!crnId || !date || savingBatch) return;
    setBatchError(null);

    const recNum = Number(receivedAmount || 0);
    const dedNum =
      deducted !== ""
        ? Number(deducted)
        : Math.max(0, (selectedBatchExpected > 0 ? selectedBatchExpected : recNum) - recNum);
    const grossTotal =
      deducted !== ""
        ? recNum + dedNum
        : selectedBatchExpected > 0
        ? Math.max(selectedBatchExpected, recNum + dedNum)
        : recNum + dedNum;

    if (grossTotal <= 0) {
      setBatchError("Enter a valid received amount greater than ₹0.");
      return;
    }

    setSavingBatch(true);
    try {
      const res = await fetch("/api/admin/remittances", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          crn_id: crnId.trim(),
          courier: batchPayoutOwner,
          payout_owner: batchPayoutOwner,
          total_cod_collected: grossTotal,
          courier_charges_deducted: dedNum,
          remittance_date: date,
          bank_utr: bankUtr.trim() || crnId.trim(),
          status: "Remitted",
          orders_count: selectedOrderIds.length || 1,
          order_ids: selectedOrderIds,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setShowAddModal(false);
        setSelectedOrderIds([]);
        setCrnId("");
        setReceivedAmount("");
        setDeducted("");
        setBankUtr("");
        setBatchError(null);
        await fetchRemittances();
      } else {
        setBatchError(data.error || "Failed to save batch remittance.");
      }
    } catch (err: any) {
      setBatchError(err?.message || "Failed to save batch remittance.");
    } finally {
      setSavingBatch(false);
    }
  };

  const openMonthClose = async (monthStr = closeMonth) => {
    setShowMonthCloseModal(true);
    try {
      const res = await fetch(`/api/admin/month-close?month=${encodeURIComponent(monthStr)}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (data.success) setMonthCloseData(data);
    } catch (err) {
      console.warn("Month close fetch error:", err);
    }
  };

  const handleSaveMonthClose = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actualBankBalance || !monthCloseData || savingMonthClose) return;
    setSavingMonthClose(true);
    try {
      const res = await fetch("/api/admin/month-close", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          month: closeMonth,
          closing_balance: Number(actualBankBalance),
          expected_balance: monthCloseData.expectedClosing,
          notes: monthCloseNotes.trim(),
        }),
      });
      const data = await res.json();
      if (data.success) {
        setActualBankBalance("");
        setMonthCloseNotes("");
        await openMonthClose(closeMonth);
      }
    } finally {
      setSavingMonthClose(false);
    }
  };

  const renderCodOrdersTable = (rows: ERPOrder[], emptyLabel: string, showOwnerEdit = false) => (
    <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs sm:text-sm text-slate-700">
          <thead className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            <tr>
              <th className="py-2.5 px-3 sm:px-4">Order ID</th>
              <th className="py-2.5 px-3">Customer</th>
              <th className="py-2.5 px-3">Payout Owner</th>
              <th className="py-2.5 px-3 text-right">Order Total</th>
              <th className="py-2.5 px-3 text-right">₹1 Adv Paid</th>
              <th className="py-2.5 px-3 text-right">COD Balance Due</th>
              <th className="py-2.5 px-3">Delivery Status</th>
              <th className="py-2.5 px-3 text-right">Remittance / UTR</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-medium">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-8 text-center text-slate-400">
                  {emptyLabel}
                </td>
              </tr>
            ) : (
              rows.map((ord) => {
                const due = getCodDue(ord);
                return (
                  <tr key={ord.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 sm:px-4 font-bold text-[#002D62] whitespace-nowrap">
                      {ord.shopify_order_id || ord.id}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <p className="font-semibold text-slate-900">{ord.customer_name}</p>
                      <p className="text-[11px] text-slate-400">{ord.customer_phone}</p>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {showOwnerEdit ? (
                        <select
                          value={ord.payout_owner || "Shiprocket"}
                          onChange={(e) => handleUpdatePayoutOwner(ord.id, e.target.value)}
                          className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-800"
                        >
                          <option value="Shiprocket">Shiprocket</option>
                          <option value="Direct to me">Direct to me (UPI)</option>
                        </select>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700">
                          {ord.payout_owner || "Shiprocket"}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-700 whitespace-nowrap">
                      ₹{Number(ord.total_amount).toLocaleString("en-IN")}
                    </td>
                    <td className="py-2.5 px-3 text-right text-emerald-600 whitespace-nowrap">
                      ₹{Number(ord.advance_paid || 0).toLocaleString("en-IN")}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-slate-900 whitespace-nowrap">
                      ₹{due.toLocaleString("en-IN")}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700">
                        {ord.delivery_status || "Processing"}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      {(ord.remittance_status === "Remitted" || ord.remittance_status === "Settled") &&
                      (ord.settlement_batch_id || (ord.payout_owner === "Direct to me" && ord.received_utr)) ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-700">
                          <CheckCircle2 className="w-3 h-3" />
                          {ord.received_utr || "Remitted"}
                        </span>
                      ) : ord.payout_owner === "Direct to me" && ord.delivery_status === "Delivered" ? (
                        <button
                          type="button"
                          onClick={() => {
                            setDirectUpiOrder(ord);
                            setDirectUpiAmount(String(due));
                            setDirectUpiUtr("");
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          Mark UPI Received
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                          <Clock className="w-3 h-3" />
                          {ord.delivery_status === "Delivered" ? "Receivable" : "In Transit"}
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
  );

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

        <main className="flex-1 px-2 sm:px-3 py-2.5 sm:py-3 w-full space-y-3 sm:space-y-3.5">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                Payments &amp; Settlement Ledger
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Track bank cash, COD receivables by payout owner, Razorpay settlements &amp; fees, and Month Close bank matching.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => openMonthClose()}
                className="inline-flex items-center gap-2 px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 font-bold text-xs sm:text-sm rounded-xl transition-all shadow-sm"
              >
                <Landmark className="w-4 h-4 text-[#002D62]" />
                <span>Month Close</span>
              </button>

              <button
                type="button"
                onClick={openBatchRemittanceModal}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#FFBE00] hover:bg-[#E5AA00] text-slate-950 font-bold text-xs sm:text-sm rounded-xl transition-all shadow-sm shadow-amber-500/20"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>Record Remittance</span>
              </button>
            </div>
          </div>

          {syncMessage && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-800 flex items-center justify-between">
              <span>{syncMessage}</span>
              <button onClick={() => setSyncMessage(null)} className="text-emerald-600 hover:text-emerald-900">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* 4 Money Overview Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
            <div className="bg-white rounded-xl p-3 sm:p-3.5 border border-slate-200/90 shadow-sm flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
                  Expected (Shipped)
                </p>
                <Clock className="w-4 h-4 text-sky-600 shrink-0" />
              </div>
              <p className="text-base sm:text-xl font-bold text-slate-900 mt-1 truncate">
                ₹{moneyOverview.expectedTotal.toLocaleString("en-IN")}
              </p>
              <span className="text-[10px] sm:text-xs text-slate-500 mt-1 block truncate">
                {codExpectedOrders.length} COD orders in transit
              </span>
            </div>

            <div className="bg-white rounded-xl p-3 sm:p-3.5 border border-slate-200/90 shadow-sm flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
                  Receivable (Delivered)
                </p>
                <Wallet className="w-4 h-4 text-amber-600 shrink-0" />
              </div>
              <p className="text-base sm:text-xl font-bold text-amber-600 mt-1 truncate">
                ₹{moneyOverview.receivableTotal.toLocaleString("en-IN")}
              </p>
              <span className="text-[10px] sm:text-xs text-slate-500 mt-1 block truncate">
                {Object.keys(moneyOverview.receivableByOwner).length > 0
                  ? Object.entries(moneyOverview.receivableByOwner)
                      .map(([k, v]) => `${k}: ₹${v.toLocaleString("en-IN")}`)
                      .join(" • ")
                  : "All delivered COD settled"}
              </span>
            </div>

            <div className="bg-white rounded-xl p-3 sm:p-3.5 border border-slate-200/90 shadow-sm flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
                  Received This Month
                </p>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              </div>
              <p className="text-base sm:text-xl font-bold text-emerald-600 mt-1 truncate">
                ₹{moneyOverview.receivedThisMonth.toLocaleString("en-IN")}
              </p>
              <span className="text-[10px] sm:text-xs text-emerald-700 font-semibold mt-1 block truncate">
                COD remittances + Razorpay + UPI
              </span>
            </div>

            <div className="bg-white rounded-xl p-3 sm:p-3.5 border border-slate-200/90 shadow-sm flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
                  Coming Next 7 Days
                </p>
                <CalendarCheck className="w-4 h-4 text-[#002D62] shrink-0" />
              </div>
              <p className="text-base sm:text-xl font-bold text-[#002D62] mt-1 truncate">
                ₹{moneyOverview.comingNext7Days.toLocaleString("en-IN")}
              </p>
              <span className="text-[10px] sm:text-xs text-slate-500 mt-1 block truncate">
                COD Receivable + Razorpay T+2
              </span>
            </div>
          </div>

          {/* Charges Summary Strip + Inline Razorpay/Courier Fee Settings */}
          <div className="bg-white rounded-xl px-4 py-3 border border-slate-200/90 shadow-xs space-y-3 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-slate-700 font-semibold">
                <Percent className="w-4 h-4 text-rose-500 shrink-0" />
                <span>
                  Charges this month:{" "}
                  <strong className="text-slate-900">
                    ₹{chargesSummary.totalChargesMonth.toLocaleString("en-IN")}
                  </strong>{" "}
                  (Razorpay ₹{chargesSummary.razorpayChargesMonth.toLocaleString("en-IN")}, Shiprocket ₹
                  {chargesSummary.shiprocketChargesMonth.toLocaleString("en-IN")}) ={" "}
                  <strong className="text-rose-600">{chargesSummary.chargesPct}%</strong> of collections
                </span>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowRateCard((v) => !v)}
                  className="text-[#002D62] font-bold hover:underline"
                >
                  {showRateCard ? "Hide Razorpay & Fee Settings" : "Edit Razorpay & Fee Settings"}
                </button>
                <Link href="/admin/settings" className="text-[#0B5D44] font-semibold hover:underline">
                  Full Settings →
                </Link>
              </div>
            </div>

            {showRateCard && (
              <form onSubmit={handleSaveRateCard} className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Razorpay Fee (%)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={rateCardFeePct}
                    onChange={(e) => setRateCardFeePct(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">GST on Razorpay (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={rateCardGstPct}
                    onChange={(e) => setRateCardGstPct(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Shiprocket Remittance Fee (%)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={rateCardSrRemPct}
                    onChange={(e) => setRateCardSrRemPct(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-mono text-xs"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={savingRateCard}
                    className="px-3.5 py-1.5 bg-[#0B5D44] hover:bg-[#094A36] text-white rounded-lg font-bold text-xs disabled:opacity-50"
                  >
                    {savingRateCard ? "Saving..." : "Save Charges"}
                  </button>
                  <span className="text-[11px] text-slate-400">
                    Eff: {((Number(rateCardFeePct || 0) * (1 + Number(rateCardGstPct || 0) / 100))).toFixed(2)}%
                  </span>
                </div>
              </form>
            )}
          </div>

          {/* Main Tabs */}
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
            <button
              onClick={() => setActiveTab("cod")}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                activeTab === "cod"
                  ? "bg-[#111111] text-[#10B981] shadow-sm"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Building className="w-4 h-4" />
              <span>COD &amp; Remittances</span>
              <span className="ml-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-white/15">
                {codReceivableOrders.length} due
              </span>
            </button>

            <button
              onClick={() => setActiveTab("prepaid")}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                activeTab === "prepaid"
                  ? "bg-[#111111] text-[#10B981] shadow-sm"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              <CreditCard className="w-4 h-4" />
              <span>Prepaid &amp; Online Receipts</span>
              <span className="ml-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-white/15">
                {prepaidOrders.length}
              </span>
            </button>
          </div>

          {/* TAB 1: COD & REMITTANCES */}
          {activeTab === "cod" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { id: "receivable", label: `Receivable (${codReceivableOrders.length})` },
                  { id: "expected", label: `Expected (${codExpectedOrders.length})` },
                  { id: "received", label: `Received (${codReceivedOrders.length})` },
                  { id: "batches", label: `Settlement Batches (${remittances.length})` },
                ].map((sub) => (
                  <button
                    key={sub.id}
                    onClick={() => setCodSubTab(sub.id as any)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      codSubTab === sub.id
                        ? "bg-[#FFBE00] text-slate-950 shadow-xs"
                        : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>

              {codSubTab === "receivable" &&
                renderCodOrdersTable(codReceivableOrders, "No delivered COD orders awaiting remittance.", true)}
              {codSubTab === "expected" &&
                renderCodOrdersTable(codExpectedOrders, "No shipped COD orders currently in transit.", true)}
              {codSubTab === "received" &&
                renderCodOrdersTable(codReceivedOrders, "No remitted COD orders yet.", false)}

              {codSubTab === "batches" && (
                <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                    <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                      Settlement Batches (CRF / Bank Remittances)
                    </h3>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs sm:text-sm text-slate-700">
                      <thead className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                        <tr>
                          <th className="py-2.5 px-3 sm:px-4">Remittance Date</th>
                          <th className="py-2.5 px-3">CRF / CRN ID</th>
                          <th className="py-2.5 px-3">Payout Owner</th>
                          <th className="py-2.5 px-3">Orders</th>
                          <th className="py-2.5 px-3">COD Collected</th>
                          <th className="py-2.5 px-3">Deductions</th>
                          <th className="py-2.5 px-3">Net Deposited</th>
                          <th className="py-2.5 px-3">Bank UTR Ref</th>
                          <th className="py-2.5 px-3 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-medium">
                        {remittances.length === 0 ? (
                          <tr>
                            <td colSpan={9} className="py-8 text-center text-slate-400">
                              No settlement batches recorded yet. Click &quot;Record Remittance&quot; to log one.
                            </td>
                          </tr>
                        ) : (
                          remittances.map((rem) => (
                            <tr key={rem.id} className="hover:bg-slate-50/70">
                              <td className="py-2.5 px-3 sm:px-4 font-mono text-slate-600 whitespace-nowrap">
                                {rem.remittance_date}
                              </td>
                              <td className="py-2.5 px-3 font-mono font-bold text-[#002D62] whitespace-nowrap">
                                {rem.crn_id}
                              </td>
                              <td className="py-2.5 px-3 font-semibold text-slate-800 whitespace-nowrap">
                                {rem.courier}
                              </td>
                              <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                                {rem.orders_count} orders
                              </td>
                              <td className="py-2.5 px-3 font-bold text-slate-900 whitespace-nowrap">
                                ₹{rem.total_cod_collected.toLocaleString("en-IN")}
                              </td>
                              <td className="py-2.5 px-3 text-rose-600 font-semibold whitespace-nowrap">
                                -₹{rem.courier_charges_deducted.toLocaleString("en-IN")}
                              </td>
                              <td className="py-2.5 px-3 text-emerald-600 font-bold whitespace-nowrap">
                                ₹{rem.net_remitted_amount.toLocaleString("en-IN")}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-slate-500 whitespace-nowrap">
                                {rem.bank_utr || "-"}
                              </td>
                              <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-700">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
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
              )}
            </div>
          )}

          {/* TAB 2: PREPAID & ONLINE RECEIPTS */}
          {activeTab === "prepaid" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setPrepaidSubTab("receipts")}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      prepaidSubTab === "receipts"
                        ? "bg-[#FFBE00] text-slate-950 shadow-xs"
                        : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    Online Receipts ({prepaidOrders.length})
                  </button>
                  <button
                    onClick={() => setPrepaidSubTab("failed")}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      prepaidSubTab === "failed"
                        ? "bg-rose-600 text-white shadow-xs"
                        : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    Failed Payments ({failedPayments.length})
                  </button>
                </div>

                {prepaidSubTab === "receipts" ? (
                  <button
                    type="button"
                    onClick={handleSyncRazorpay}
                    disabled={syncingRazorpay}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 rounded-xl text-xs font-bold shadow-xs disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 text-sky-600 ${syncingRazorpay ? "animate-spin" : ""}`} />
                    <span>{syncingRazorpay ? "Syncing Razorpay..." : "Sync Razorpay Fees & UTR"}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={fetchFailedPayments}
                    disabled={loadingFailed}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 rounded-xl text-xs font-bold shadow-xs disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 text-rose-600 ${loadingFailed ? "animate-spin" : ""}`} />
                    <span>{loadingFailed ? "Loading..." : "Refresh Failed"}</span>
                  </button>
                )}
              </div>

              {prepaidSubTab === "receipts" ? (
                <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs sm:text-sm text-slate-700">
                      <thead className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                        <tr>
                          <th className="py-2.5 px-3 sm:px-4">Order ID</th>
                          <th className="py-2.5 px-3">Date</th>
                          <th className="py-2.5 px-3">Customer</th>
                          <th className="py-2.5 px-3">Type</th>
                          <th className="py-2.5 px-3 text-right">Paid ₹</th>
                          <th className="py-2.5 px-3 text-right">Fee ₹</th>
                          <th className="py-2.5 px-3 text-right">Fee %</th>
                          <th className="py-2.5 px-3 text-right">Net Settled ₹</th>
                          <th className="py-2.5 px-3">Settlement Date</th>
                          <th className="py-2.5 px-3 text-right">UTR</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-medium">
                        {prepaidOrders.length === 0 ? (
                          <tr>
                            <td colSpan={10} className="py-8 text-center text-slate-400">
                              No online receipts found.
                            </td>
                          </tr>
                        ) : (
                          prepaidOrders.map((ord) => (
                            <tr key={ord.id} className="hover:bg-slate-50/70">
                              <td className="py-2.5 px-3 sm:px-4 font-bold text-[#002D62] whitespace-nowrap">
                                {ord.shopify_order_id || ord.id}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                                {(ord.created_at || "").split("T")[0].split(" ")[0]}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <p className="font-semibold text-slate-900">{ord.customer_name}</p>
                                <p className="text-[11px] text-slate-400">{ord.customer_phone}</p>
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <span
                                  className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                                    ord.is_cod_advance
                                      ? "bg-amber-50 text-amber-800 border-amber-200"
                                      : "bg-sky-50 text-sky-700 border-sky-200"
                                  }`}
                                >
                                  {ord.is_cod_advance ? "₹1 COD Adv" : "Prepaid"}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold text-slate-900 whitespace-nowrap">
                                ₹{ord.online_paid_amount.toLocaleString("en-IN")}
                              </td>
                              <td className="py-2.5 px-3 text-right text-rose-600 whitespace-nowrap">
                                ₹{ord.computed_fee.toFixed(2)}
                                {ord.fee_is_estimated && (
                                  <span className="ml-1 text-[9px] px-1 py-0.5 rounded bg-slate-100 text-slate-500">
                                    Est.
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right text-slate-500 font-mono whitespace-nowrap">
                                {ord.computed_fee_pct}%
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold text-emerald-600 whitespace-nowrap">
                                ₹{ord.computed_net_settled.toFixed(2)}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                                {ord.settlement_date || "T+2 Pending"}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono text-xs text-slate-600 whitespace-nowrap">
                                {ord.settlement_utr ? (
                                  <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                                    <FileCheck className="w-3.5 h-3.5" />
                                    {ord.settlement_utr}
                                  </span>
                                ) : (
                                  <span className="text-slate-400">Pending</span>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs sm:text-sm text-slate-700">
                      <thead className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                        <tr>
                          <th className="py-2.5 px-3 sm:px-4">Time</th>
                          <th className="py-2.5 px-3">Customer / Contact</th>
                          <th className="py-2.5 px-3">Product / Purpose</th>
                          <th className="py-2.5 px-3 text-right">Amount</th>
                          <th className="py-2.5 px-3">Failure Reason</th>
                          <th className="py-2.5 px-3 text-right">Follow-up</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-medium">
                        {loadingFailed ? (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-slate-400">
                              Fetching failed Razorpay attempts...
                            </td>
                          </tr>
                        ) : failedPayments.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-slate-400">
                              No recent failed payments found on Razorpay.
                            </td>
                          </tr>
                        ) : (
                          failedPayments.map((fp) => (
                            <tr key={fp.id} className="hover:bg-slate-50/70">
                              <td className="py-2.5 px-3 sm:px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                                {fp.created_at.replace("T", " ").slice(0, 16)}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <p className="font-semibold text-slate-900">{fp.contact || "No phone"}</p>
                                <p className="text-[11px] text-slate-400">{fp.email || fp.id}</p>
                              </td>
                              <td className="py-2.5 px-3 text-slate-700">{fp.product}</td>
                              <td className="py-2.5 px-3 text-right font-bold text-slate-900 whitespace-nowrap">
                                ₹{fp.amount.toLocaleString("en-IN")}
                              </td>
                              <td className="py-2.5 px-3 text-xs text-rose-600 max-w-xs truncate">
                                {fp.error}
                              </td>
                              <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                {fp.contact ? (
                                  <Link
                                    href={`/admin/whatsapp?chat=${encodeURIComponent(fp.contact)}`}
                                    className="inline-flex items-center gap-1 px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold"
                                  >
                                    <MessageCircle className="w-3.5 h-3.5" />
                                    <span>WhatsApp</span>
                                  </Link>
                                ) : (
                                  <span className="text-xs text-slate-400">-</span>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Batch Record Remittance Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-xl max-w-2xl w-full p-4 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto overscroll-contain">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-base">
                Record Remittance (Batch Payout)
              </h3>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            {batchError && (
              <div className="mt-3 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                {batchError}
              </div>
            )}

            <form onSubmit={handleAddRemittance} className="mt-4 space-y-4 text-xs sm:text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Payout Owner
                  </label>
                  <select
                    value={batchPayoutOwner}
                    onChange={(e) => {
                      setBatchPayoutOwner(e.target.value as any);
                      setSelectedOrderIds([]);
                    }}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                  >
                    <option value="Shiprocket">Shiprocket</option>
                    <option value="Direct to me">Direct to me (UPI)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    CRF / Reference ID *
                  </label>
                  <input
                    type="text"
                    value={crnId}
                    onChange={(e) => setCrnId(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                  />
                </div>
              </div>

              {/* Tick Delivered Orders */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-semibold text-slate-700">
                    Tick Receivable Orders ({selectedOrderIds.length} selected • Expected: ₹
                    {selectedBatchExpected.toLocaleString("en-IN")})
                  </label>
                  {eligibleBatchOrders.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedOrderIds(
                          selectedOrderIds.length === eligibleBatchOrders.length
                            ? []
                            : eligibleBatchOrders.map((o) => o.id)
                        )
                      }
                      className="text-xs font-semibold text-[#002D62] hover:underline"
                    >
                      {selectedOrderIds.length === eligibleBatchOrders.length ? "Clear All" : "Select All"}
                    </button>
                  )}
                </div>

                <div className="max-h-44 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100 bg-slate-50/50">
                  {eligibleBatchOrders.length === 0 ? (
                    <p className="p-4 text-center text-xs text-slate-400">
                      No pending delivered COD orders for {batchPayoutOwner}. You can still log a manual batch amount below.
                    </p>
                  ) : (
                    eligibleBatchOrders.map((o) => {
                      const due = getCodDue(o);
                      const checked = selectedOrderIds.includes(o.id);
                      return (
                        <label
                          key={o.id}
                          className="flex items-center justify-between px-3 py-2 text-xs cursor-pointer hover:bg-white"
                        >
                          <div className="flex items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleOrderSelection(o.id)}
                              className="w-4 h-4 rounded text-[#0B5D44]"
                            />
                            <span className="font-bold text-[#002D62]">{o.shopify_order_id || o.id}</span>
                            <span className="text-slate-600">{o.customer_name}</span>
                          </div>
                          <span className="font-bold text-slate-900">₹{due.toLocaleString("en-IN")}</span>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Amount Received in Bank (₹) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder={selectedBatchExpected ? String(selectedBatchExpected) : "1484.16"}
                    value={receivedAmount}
                    onChange={(e) => setReceivedAmount(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Deductions (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Auto-calculated if blank"
                    value={deducted}
                    onChange={(e) => setDeducted(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              {selectedBatchExpected > 0 && receivedAmount !== "" && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex items-center justify-between">
                  <span className="text-slate-600">
                    Expected: <strong>₹{selectedBatchExpected.toLocaleString("en-IN")}</strong> vs Received:{" "}
                    <strong>₹{Number(receivedAmount).toLocaleString("en-IN")}</strong>
                  </span>
                  <span className="font-bold text-rose-600">
                    Diff: ₹{(selectedBatchExpected - Number(receivedAmount)).toFixed(2)} (
                    {(((selectedBatchExpected - Number(receivedAmount)) / selectedBatchExpected) * 100).toFixed(2)}%)
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Remittance Date *
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Bank UTR Reference
                  </label>
                  <input
                    type="text"
                    placeholder="AXIS000987654"
                    value={bankUtr}
                    onChange={(e) => setBankUtr(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingBatch}
                  className="px-5 py-2 bg-[#FFBE00] hover:bg-[#E5AA00] text-slate-950 rounded-xl font-bold shadow-sm disabled:opacity-50"
                >
                  {savingBatch ? "Saving..." : "Save Remittance Batch"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Month Close (Bank Match) Modal */}
      {showMonthCloseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto overscroll-contain">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-base">
                Month Close (Bank Match)
              </h3>
              <button onClick={() => setShowMonthCloseModal(false)} className="text-slate-400 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveMonthClose} className="mt-4 space-y-4 text-xs sm:text-sm">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Month</label>
                <input
                  type="month"
                  value={closeMonth}
                  onChange={(e) => {
                    setCloseMonth(e.target.value);
                    openMonthClose(e.target.value);
                  }}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                />
              </div>

              {monthCloseData && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Previous Month Closing:</span>
                    <span className="font-bold">₹{Number(monthCloseData.prevClosingBalance).toLocaleString("en-IN")}</span>
                  </div>
                  <div className="flex justify-between text-emerald-700">
                    <span>+ Money Received (Remittances + Razorpay + UPI):</span>
                    <span className="font-bold">+₹{Number(monthCloseData.moneyReceived).toLocaleString("en-IN")}</span>
                  </div>
                  <div className="flex justify-between text-rose-600">
                    <span>− Money Paid (Expenses, Transfers &amp; Withdrawals):</span>
                    <span className="font-bold">-₹{Number(monthCloseData.moneyPaid).toLocaleString("en-IN")}</span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-slate-200 text-sm font-bold text-slate-900">
                    <span>Expected Bank Closing:</span>
                    <span>₹{Number(monthCloseData.expectedClosing).toLocaleString("en-IN")}</span>
                  </div>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Actual Closing Balance from Bank App (₹) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={actualBankBalance}
                  onChange={(e) => setActualBankBalance(e.target.value)}
                  placeholder="Enter exact closing balance"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
                />
              </div>

              {monthCloseData && actualBankBalance !== "" && (
                <div
                  className={`p-3 rounded-xl text-xs font-bold flex items-center justify-between ${
                    Math.abs(Number(actualBankBalance) - Number(monthCloseData.expectedClosing)) < 1
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : "bg-amber-50 text-amber-800 border border-amber-200"
                  }`}
                >
                  <span>Difference (Actual − Expected):</span>
                  <span>
                    ₹{(Number(actualBankBalance) - Number(monthCloseData.expectedClosing)).toFixed(2)}
                  </span>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Notes</label>
                <input
                  type="text"
                  value={monthCloseNotes}
                  onChange={(e) => setMonthCloseNotes(e.target.value)}
                  placeholder="Optional reconciliation note"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowMonthCloseModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 font-semibold"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={savingMonthClose}
                  className="px-5 py-2 bg-[#FFBE00] hover:bg-[#E5AA00] text-slate-950 rounded-xl font-bold shadow-sm disabled:opacity-50"
                >
                  {savingMonthClose ? "Saving..." : "Save Month Close"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mark Direct UPI COD Received Modal */}
      {directUpiOrder && (
        <div className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Record Direct UPI Receipt</h3>
                <p className="text-xs text-slate-500">
                  Order {directUpiOrder.shopify_order_id || directUpiOrder.id} • {directUpiOrder.customer_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDirectUpiOrder(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleMarkDirectUpiReceived} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Amount Received (₹) *</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={directUpiAmount}
                  onChange={(e) => setDirectUpiAmount(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">UPI / Bank UTR Reference *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 432109876543"
                  value={directUpiUtr}
                  onChange={(e) => setDirectUpiUtr(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDirectUpiOrder(null)}
                  className="px-3.5 py-1.5 border border-slate-200 rounded-xl font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingDirectUpi}
                  className="px-4 py-1.5 bg-[#0B5D44] hover:bg-[#094A36] text-white rounded-xl font-bold disabled:opacity-50"
                >
                  {savingDirectUpi ? "Saving..." : "Confirm Receipt"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
