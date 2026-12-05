"use client";

import React, { useState, useEffect } from "react";
import AdminSidebar from "@/components/admin/AdminSidebar";
import AdminHeader from "@/components/admin/AdminHeader";
import {
  CreditCard,
  Plus,
  Download,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Building,
  RefreshCw,
  X,
  FileCheck,
} from "lucide-react";
import { RemittanceRecord, ERPOrder } from "@/lib/erpStore";

export default function AdminPaymentsPage() {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"cod" | "prepaid">("cod");
  const [remittances, setRemittances] = useState<RemittanceRecord[]>([]);
  const [prepaidOrders, setPrepaidOrders] = useState<ERPOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [metrics, setMetrics] = useState({
    totalCollected: 0,
    totalDeducted: 0,
    totalRemitted: 0,
    pendingCODRemittance: 0,
    totalPrepaidAmount: 0,
    prepaidOrdersCount: 0,
  });

  const [showAddModal, setShowAddModal] = useState(false);
  const [crnId, setCrnId] = useState("");
  const [courier, setCourier] = useState("Shiprocket (Delhivery)");
  const [collected, setCollected] = useState("");
  const [deducted, setDeducted] = useState("");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [bankUtr, setBankUtr] = useState("");
  const [ordersCount, setOrdersCount] = useState("5");

  const fetchRemittances = async () => {
    setIsRefreshing(true);
    try {
      const res = await fetch("/api/admin/remittances", { cache: "no-store" });
      const data = await res.json();
      if (data.success) {
        setRemittances(data.remittances || []);
        if (Array.isArray(data.prepaidOrders)) {
          setPrepaidOrders(data.prepaidOrders);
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

  // Lock background scroll when modals are open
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

  const handleAddRemittance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!crnId || !collected || !date) return;

    try {
      const res = await fetch("/api/admin/remittances", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          crn_id: crnId,
          courier,
          total_cod_collected: Number(collected),
          courier_charges_deducted: Number(deducted || 0),
          remittance_date: date,
          bank_utr: bankUtr,
          status: "Remitted",
          orders_count: Number(ordersCount),
        }),
      });
      const data = await res.json();
      if (data.success) {
        setShowAddModal(false);
        setCrnId("");
        setCollected("");
        setDeducted("");
        setBankUtr("");
        fetchRemittances();
      }
    } catch (err) {
      console.error(err);
    }
  };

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
                Reconcile COD courier cash remittances and view real-time prepaid gateway settlements.
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              {activeTab === "cod" && (
                <button
                  onClick={() => setShowAddModal(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-[#FFBE00] hover:bg-[#E5AA00] text-slate-950 font-bold text-xs sm:text-sm font-semibold rounded-xl transition-all shadow-sm shadow-amber-500/20"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                  <span>Record Remittance</span>
                </button>
              )}
            </div>
          </div>

          {/* Navigation Tabs (COD vs Prepaid) */}
          <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
            <button
              onClick={() => setActiveTab("cod")}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                activeTab === "cod"
                  ? "bg-[#FFBE00] text-slate-950 text-white shadow-sm shadow-amber-500/20"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Building className="w-4 h-4" />
              <span>COD Courier Remittances</span>
              <span
                className={`ml-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                  activeTab === "cod"
                    ? "bg-white/20 text-white"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {remittances.length} batches
              </span>
            </button>

            <button
              onClick={() => setActiveTab("prepaid")}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                activeTab === "prepaid"
                  ? "bg-[#FFBE00] text-slate-950 text-white shadow-sm shadow-amber-500/20"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              <CreditCard className="w-4 h-4" />
              <span>Prepaid & Online Payments</span>
              <span
                className={`ml-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                  activeTab === "prepaid"
                    ? "bg-white/20 text-white"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {prepaidOrders.length} orders
              </span>
            </button>
          </div>

          {/* TAB 1: COD COURIER REMITTANCES */}
          {activeTab === "cod" && (
            <>
              {/* 4 COD Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-5">
                <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-sm flex flex-col justify-between">
                  <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
                    Total COD Collected
                  </p>
                  <p className="text-base sm:text-2xl font-bold text-slate-900 mt-1 truncate">
                    ₹{metrics.totalCollected.toLocaleString("en-IN")}
                  </p>
                  <span className="text-[10px] sm:text-xs text-slate-500 mt-1 block truncate">Doorstep cash receipts</span>
                </div>

                <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-sm flex flex-col justify-between">
                  <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
                    Courier Charges Deducted
                  </p>
                  <p className="text-base sm:text-2xl font-bold text-rose-600 mt-1 truncate">
                    ₹{metrics.totalDeducted.toLocaleString("en-IN")}
                  </p>
                  <span className="text-[10px] sm:text-xs text-slate-500 mt-1 block truncate">Freight & processing fees</span>
                </div>

                <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-sm flex flex-col justify-between">
                  <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
                    Net Remitted to Bank
                  </p>
                  <p className="text-base sm:text-2xl font-bold text-emerald-600 mt-1 truncate">
                    ₹{metrics.totalRemitted.toLocaleString("en-IN")}
                  </p>
                  <span className="text-[10px] sm:text-xs text-emerald-600 font-semibold mt-1 block truncate">Settled via NEFT / RTGS</span>
                </div>

                <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-sm flex flex-col justify-between">
                  <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
                    Pending COD Remittance
                  </p>
                  <p className="text-base sm:text-2xl font-bold text-amber-600 mt-1 truncate">
                    ₹{metrics.pendingCODRemittance.toLocaleString("en-IN")}
                  </p>
                  <span className="text-[10px] sm:text-xs text-amber-700 font-semibold mt-1 block truncate">Courier payout pipeline</span>
                </div>
              </div>

              {/* Remittance Batches Table */}
              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
                <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                  <h3 className="font-bold text-slate-900 text-base">
                    Courier Remittance Settlements (CRN History)
                  </h3>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm text-slate-700">
                    <thead className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                      <tr>
                        <th className="py-3.5 px-4 sm:px-6">Remittance Date</th>
                        <th className="py-3.5 px-4">CRN ID</th>
                        <th className="py-3.5 px-4">Courier Partner</th>
                        <th className="py-3.5 px-4">Orders</th>
                        <th className="py-3.5 px-4">COD Collected</th>
                        <th className="py-3.5 px-4">Deductions</th>
                        <th className="py-3.5 px-4">Net Deposited</th>
                        <th className="py-3.5 px-4">Bank UTR Ref</th>
                        <th className="py-3.5 px-4 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium">
                      {remittances.map((rem) => (
                        <tr key={rem.id} className="hover:bg-slate-50/70">
                          <td className="py-3.5 px-4 sm:px-6 font-mono text-slate-600 whitespace-nowrap">
                            {rem.remittance_date}
                          </td>
                          <td className="py-3.5 px-4 font-mono font-bold text-[#002D62] whitespace-nowrap">
                            {rem.crn_id}
                          </td>
                          <td className="py-3.5 px-4 font-semibold text-slate-800 whitespace-nowrap">
                            {rem.courier}
                          </td>
                          <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap">
                            {rem.orders_count} pkgs
                          </td>
                          <td className="py-3.5 px-4 font-bold text-slate-900 whitespace-nowrap">
                            ₹{rem.total_cod_collected.toLocaleString("en-IN")}
                          </td>
                          <td className="py-3.5 px-4 text-rose-600 font-semibold whitespace-nowrap">
                            -₹{rem.courier_charges_deducted.toLocaleString("en-IN")}
                          </td>
                          <td className="py-3.5 px-4 text-emerald-600 font-bold whitespace-nowrap">
                            ₹{rem.net_remitted_amount.toLocaleString("en-IN")}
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
                              {rem.status === "Remitted" ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                              {rem.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {/* TAB 2: PREPAID & ONLINE PAYMENTS */}
          {activeTab === "prepaid" && (
            <>
              {/* Prepaid KPI Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-5">
                <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-sm flex flex-col justify-between">
                  <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
                    Total Online Collections
                  </p>
                  <p className="text-base sm:text-2xl font-bold text-emerald-600 mt-1 truncate">
                    ₹{metrics.totalPrepaidAmount.toLocaleString("en-IN")}
                  </p>
                  <span className="text-[10px] sm:text-xs text-slate-500 mt-1 block truncate">Paid via UPI / Cards</span>
                </div>

                <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-sm flex flex-col justify-between">
                  <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
                    Prepaid Orders Count
                  </p>
                  <p className="text-base sm:text-2xl font-bold text-slate-900 mt-1 truncate">
                    {prepaidOrders.length}
                  </p>
                  <span className="text-[10px] sm:text-xs text-emerald-600 font-medium mt-1 block truncate">Zero RTO risk upfront</span>
                </div>

                <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-sm col-span-2 sm:col-span-1 flex flex-col justify-between">
                  <p className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
                    Gateway Settlement
                  </p>
                  <p className="text-base sm:text-2xl font-bold text-sky-700 mt-1 truncate">
                    100% Settled
                  </p>
                  <span className="text-[10px] sm:text-xs text-slate-500 mt-1 block truncate">T+1 bank payout schedule</span>
                </div>
              </div>

              {/* Prepaid Orders Table */}
              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
                <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                  <h3 className="font-bold text-slate-900 text-base">
                    Prepaid Customer Transactions (Razorpay & Online)
                  </h3>
                  <span className="text-xs text-slate-500 font-medium">
                    Read-only payment verification ledger
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm text-slate-700">
                    <thead className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                      <tr>
                        <th className="py-3.5 px-4 sm:px-6">Order ID</th>
                        <th className="py-3.5 px-4">Payment Date</th>
                        <th className="py-3.5 px-4">Customer</th>
                        <th className="py-3.5 px-4">Gateway</th>
                        <th className="py-3.5 px-4">Amount</th>
                        <th className="py-3.5 px-4">Payment Status</th>
                        <th className="py-3.5 px-4">Delivery Status</th>
                        <th className="py-3.5 px-4 text-right">Settlement</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium">
                      {prepaidOrders.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-8 text-center text-slate-400">
                            No prepaid orders found in the database.
                          </td>
                        </tr>
                      ) : (
                        prepaidOrders.map((ord) => (
                          <tr key={ord.id} className="hover:bg-slate-50/70">
                            <td className="py-3.5 px-4 sm:px-6 font-bold text-[#002D62] whitespace-nowrap">
                              {ord.shopify_order_id || ord.id}
                            </td>
                            <td className="py-3.5 px-4 font-mono text-slate-600 whitespace-nowrap">
                              {ord.created_at?.split(" ")[0] || "Today"}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <p className="font-semibold text-slate-900">{ord.customer_name}</p>
                              <p className="text-[11px] text-slate-400">{ord.customer_phone}</p>
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <span className="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
                                {ord.payment_method || "Razorpay / UPI"}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 font-bold text-slate-900 whitespace-nowrap">
                              ₹{Number(ord.total_amount).toLocaleString("en-IN")}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {ord.payment_status || "Completed"}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                                {ord.delivery_status || "In Transit"}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <FileCheck className="w-3.5 h-3.5" />
                                Settled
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
        </main>
      </div>

      {/* Record Remittance Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto overscroll-contain">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-base">
                Record Courier Remittance
              </h3>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddRemittance} className="mt-4 space-y-4 text-xs sm:text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    CRN ID
                  </label>
                  <input
                    type="text"
                    placeholder="CRN-SR-20261005"
                    value={crnId}
                    onChange={(e) => setCrnId(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#002D62]/20 focus:border-[#002D62] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Courier Partner
                  </label>
                  <input
                    type="text"
                    value={courier}
                    onChange={(e) => setCourier(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#002D62]/20 focus:border-[#002D62] focus:outline-none"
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
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#002D62]/20 focus:border-[#002D62] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Charges Deducted (₹)
                  </label>
                  <input
                    type="number"
                    placeholder="1800"
                    value={deducted}
                    onChange={(e) => setDeducted(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#002D62]/20 focus:border-[#002D62] focus:outline-none"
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
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#002D62]/20 focus:border-[#002D62] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Bank UTR Reference
                  </label>
                  <input
                    type="text"
                    placeholder="HDFC000987654"
                    value={bankUtr}
                    onChange={(e) => setBankUtr(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#002D62]/20 focus:border-[#002D62] focus:outline-none"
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
                  className="px-5 py-2 bg-[#FFBE00] text-slate-950 text-white rounded-xl hover:bg-[#E66E00] font-semibold shadow-sm shadow-amber-500/20"
                >
                  Save Remittance
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
