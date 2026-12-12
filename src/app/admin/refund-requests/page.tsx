"use client";

import React, { useState, useEffect, useCallback } from "react";
import AdminSidebar from "@/components/admin/AdminSidebar";
import AdminHeader from "@/components/admin/AdminHeader";
import {
  Wallet,
  Search,
  Clock,
  CheckCircle2,
  XCircle,
  Copy,
  Check,
  Eye,
  X,
  Phone,
  Mail,
  MapPin,
  Package,
  MessageCircle,
  RefreshCw,
  AlertTriangle,
  IndianRupee,
  ShieldCheck,
} from "lucide-react";
import type { RefundRequestRecord, RefundRequestStatus } from "@/lib/refundRequestStore";

const STATUS_BADGE_MAP: Record<
  RefundRequestStatus,
  { label: string; classes: string }
> = {
  pending: {
    label: "Pending Review",
    classes: "bg-amber-100 text-amber-800 border border-amber-200",
  },
  under_review: {
    label: "Under Review",
    classes: "bg-sky-100 text-sky-800 border border-sky-200",
  },
  approved: {
    label: "Approved",
    classes: "bg-emerald-100 text-emerald-800 border border-emerald-200",
  },
  refunded: {
    label: "Refunded",
    classes: "bg-purple-100 text-purple-800 border border-purple-200",
  },
  rejected: {
    label: "Rejected",
    classes: "bg-rose-100 text-rose-800 border border-rose-200",
  },
};

export default function AdminRefundRequestsPage() {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [requests, setRequests] = useState<RefundRequestRecord[]>([]);
  const [summary, setSummary] = useState({
    total: 0,
    pendingCount: 0,
    approvedCount: 0,
    refundedCount: 0,
    rejectedCount: 0,
    pendingAmount: 0,
    refundedAmount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [selectedReq, setSelectedReq] = useState<RefundRequestRecord | null>(null);
  const [editStatus, setEditStatus] = useState<RefundRequestStatus>("pending");
  const [editTxRef, setEditTxRef] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  const fetchRequests = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (search.trim()) params.set("search", search.trim());

      const res = await fetch(`/api/admin/refund-requests?${params.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (data.success) {
        setRequests(Array.isArray(data.requests) ? data.requests : []);
        if (data.summary) setSummary(data.summary);
      }
    } catch (err) {
      console.warn("Failed to load refund requests:", err);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  const handleCopyUpi = (upiId: string, key: string) => {
    navigator.clipboard.writeText(upiId);
    setCopiedId(key);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const openDetailModal = (req: RefundRequestRecord) => {
    setSelectedReq(req);
    setEditStatus(req.status);
    setEditTxRef(req.transaction_ref || "");
    setEditNotes(req.admin_notes || "");
  };

  const handleSaveUpdate = async (overrideStatus?: RefundRequestStatus) => {
    if (!selectedReq || isSaving) return;
    const targetStatus = overrideStatus || editStatus;
    setIsSaving(true);
    try {
      const res = await fetch("/api/admin/refund-requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedReq.id,
          status: targetStatus,
          transaction_ref: editTxRef.trim(),
          admin_notes: editNotes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast("error", data.error || "Failed to update refund request");
        return;
      }

      const updated: RefundRequestRecord = data.request;
      setSelectedReq(updated);
      setEditStatus(updated.status);
      setRequests((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      await fetchRequests();
      showToast(
        "success",
        targetStatus === "refunded"
          ? `Refund for ${updated.display_order_id || updated.order_id} marked as Refunded!`
          : `Refund request updated to ${STATUS_BADGE_MAP[targetStatus].label}.`
      );
    } catch (err: any) {
      showToast("error", err.message || "Network error updating refund request");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6FA] text-slate-800 font-sans">
      <AdminSidebar
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="lg:pl-56 flex flex-col min-h-screen">
        <AdminHeader
          onOpenMobile={() => setMobileSidebarOpen(true)}
          onRefresh={fetchRequests}
          isRefreshing={isRefreshing}
        />

        <main className="flex-1 px-2 sm:px-3 py-2.5 sm:py-3 w-full space-y-3 sm:space-y-3.5">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                Customer Refund Requests
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Review cancelled order refund forms, verify customer UPI IDs, and mark manual UPI transfers as completed.
              </p>
            </div>
            <button
              type="button"
              onClick={fetchRequests}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold rounded-xl shadow-sm cursor-pointer self-start sm:self-auto"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? "animate-spin text-[#0B5D44]" : "text-slate-500"}`} />
              <span>Refresh Queue</span>
            </button>
          </div>

          {/* KPI Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
            <div className="bg-white rounded-xl p-3 sm:p-3.5 border border-slate-200/90 shadow-sm">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Pending Review
              </span>
              <p className="text-xl font-bold text-amber-600 mt-1">{summary.pendingCount}</p>
              <span className="text-[11px] text-slate-500 mt-1 block">
                ₹{summary.pendingAmount.toLocaleString("en-IN")} awaiting payout
              </span>
            </div>

            <div className="bg-white rounded-xl p-3 sm:p-3.5 border border-slate-200/90 shadow-sm">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Approved
              </span>
              <p className="text-xl font-bold text-emerald-600 mt-1">{summary.approvedCount}</p>
              <span className="text-[11px] text-slate-500 mt-1 block">Ready for UPI payout</span>
            </div>

            <div className="bg-white rounded-xl p-3 sm:p-3.5 border border-slate-200/90 shadow-sm">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Refunded
              </span>
              <p className="text-xl font-bold text-purple-700 mt-1">{summary.refundedCount}</p>
              <span className="text-[11px] text-purple-600 font-semibold mt-1 block">
                ₹{summary.refundedAmount.toLocaleString("en-IN")} transferred
              </span>
            </div>

            <div className="bg-white rounded-xl p-3 sm:p-3.5 border border-slate-200/90 shadow-sm">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Total Requests
              </span>
              <p className="text-xl font-bold text-slate-900 mt-1">{summary.total}</p>
              <span className="text-[11px] text-slate-500 mt-1 block">
                {summary.rejectedCount} declined
              </span>
            </div>
          </div>

          {/* Search & Filter Bar */}
          <div className="bg-white rounded-xl p-3 border border-slate-200/90 shadow-sm flex flex-col md:flex-row items-center justify-between gap-3">
            <div className="relative w-full md:w-96">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search Order ID, Customer, Phone, UPI ID, Product..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0B5D44]/20 focus:border-[#0B5D44]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5 w-full md:w-auto">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full md:w-auto px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0B5D44]/20"
              >
                <option value="all">All Statuses</option>
                <option value="pending">Pending Review</option>
                <option value="under_review">Under Review</option>
                <option value="approved">Approved</option>
                <option value="refunded">Refunded</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>
          </div>

          {/* Requests Table */}
          <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm overflow-hidden">
            {loading ? (
              <div className="p-12 text-center text-sm text-slate-500">
                Loading refund requests...
              </div>
            ) : requests.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                  <Wallet className="w-6 h-6" />
                </div>
                <p className="text-sm font-bold text-slate-800">No refund requests found</p>
                <p className="text-xs text-slate-500">
                  When customers submit a manual refund request for a cancelled order, it will appear here with their UPI ID and full order details.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-slate-50 text-[11px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200/80">
                    <tr>
                      <th className="py-2.5 px-3">Order</th>
                      <th className="py-2.5 px-3">Customer</th>
                      <th className="py-2.5 px-3">Products</th>
                      <th className="py-2.5 px-3">Paid Amount</th>
                      <th className="py-2.5 px-3">UPI ID</th>
                      <th className="py-2.5 px-3">Cancellation Reason</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {requests.map((req) => {
                      const badge = STATUS_BADGE_MAP[req.status] || STATUS_BADGE_MAP.pending;
                      const prodSummary =
                        (req.items || []).map((it) => `${it.name} (×${it.quantity})`).join(", ") ||
                        "Order Item";

                      return (
                        <tr
                          key={req.id}
                          className="hover:bg-slate-50/70 transition-colors cursor-pointer"
                          onClick={() => openDetailModal(req)}
                        >
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className="font-mono font-bold text-slate-900 block">
                              {req.display_order_id || req.order_id}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              {new Date(req.created_at).toLocaleString("en-IN", {
                                day: "2-digit",
                                month: "short",
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <p className="font-semibold text-slate-900">{req.customer_name}</p>
                            <p className="text-[11px] text-slate-500 font-mono">{req.customer_phone}</p>
                          </td>
                          <td className="py-2.5 px-3 max-w-[220px]">
                            <p className="text-xs font-medium text-slate-700 truncate" title={prodSummary}>
                              {prodSummary}
                            </p>
                            <span className="text-[10px] text-slate-400">{req.payment_method}</span>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className="font-extrabold text-slate-900">
                              ₹{Number(req.paid_amount || 0).toLocaleString("en-IN")}
                            </span>
                            {req.total_amount !== req.paid_amount && (
                              <span className="block text-[10px] text-slate-400">
                                Order Total: ₹{Number(req.total_amount || 0).toLocaleString("en-IN")}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#E8F3EC] border border-[#0B5D44]/20">
                              <span className="font-mono text-xs font-bold text-[#0A2E22]">
                                {req.upi_id}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopyUpi(req.upi_id, req.id)}
                                className="text-[#0B5D44] hover:text-[#0A2E22] cursor-pointer"
                                title="Copy UPI ID"
                              >
                                {copiedId === req.id ? (
                                  <Check className="w-3.5 h-3.5" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 max-w-[200px]">
                            <p className="text-xs text-slate-600 truncate" title={req.cancellation_reason || "Not provided"}>
                              {req.cancellation_reason?.trim() ? req.cancellation_reason : "—"}
                            </p>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold ${badge.classes}`}>
                              {badge.label}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => openDetailModal(req)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#0B5D44] hover:bg-[#0A2E22] text-white text-xs font-bold shadow-xs cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Review</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Full Order & Refund Request Detail Modal */}
      {selectedReq && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/70 backdrop-blur-xs overflow-y-auto"
          onClick={() => !isSaving && setSelectedReq(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-2xl w-full border border-slate-200 shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-4 py-3 bg-gradient-to-r from-[#0A2E22] via-[#0B221A] to-[#0A2E22] text-white flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#0B5D44]/60 border border-[#34D399]/30 flex items-center justify-center text-[#6EE7B7]">
                  <Wallet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold tracking-tight">
                    Refund Request — {selectedReq.display_order_id || selectedReq.order_id}
                  </h3>
                  <p className="text-[11px] text-emerald-200/80 font-mono">
                    Request ID: {selectedReq.id} • Order ID: {selectedReq.order_id}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !isSaving && setSelectedReq(null)}
                className="p-1.5 rounded-xl text-white/70 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="p-4 space-y-4 overflow-y-auto">
              {/* Customer & Refund Form Submission Card */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Submitted Form Details */}
                <div className="p-4 rounded-2xl bg-[#F3FAF7] border border-[#0B5D44]/20 space-y-2.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#0B5D44] block">
                    Customer Refund Form
                  </span>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-500 font-semibold">UPI ID</span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-xs sm:text-sm font-extrabold text-[#0A2E22]">
                        {selectedReq.upi_id}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyUpi(selectedReq.upi_id, `modal-${selectedReq.id}`)}
                        className="p-1 rounded-lg bg-white border border-[#0B5D44]/20 text-[#0B5D44] hover:bg-[#E6F4EF] cursor-pointer"
                        title="Copy UPI ID"
                      >
                        {copiedId === `modal-${selectedReq.id}` ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-500 font-semibold">Amount to Refund</span>
                    <span className="text-base font-extrabold text-[#0B5D44]">
                      ₹{Number(selectedReq.paid_amount || 0).toLocaleString("en-IN")}
                    </span>
                  </div>
                  <div className="pt-1 border-t border-[#0B5D44]/15">
                    <span className="text-[11px] text-slate-500 font-semibold block mb-0.5">
                      Cancellation Reason
                    </span>
                    <p className="text-xs text-slate-800">
                      {selectedReq.cancellation_reason?.trim()
                        ? selectedReq.cancellation_reason
                        : "Not specified by customer"}
                    </p>
                  </div>
                </div>

                {/* Complete Customer & Order Details */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/90 space-y-2 text-xs">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                    Complete Order &amp; Customer Details
                  </span>
                  <p className="font-bold text-slate-900 text-sm">{selectedReq.customer_name}</p>
                  {selectedReq.customer_phone && (
                    <p className="flex items-center gap-1.5 text-slate-600">
                      <Phone className="w-3.5 h-3.5 text-slate-400" />
                      <span className="font-mono">{selectedReq.customer_phone}</span>
                    </p>
                  )}
                  {selectedReq.customer_email && (
                    <p className="flex items-center gap-1.5 text-slate-600">
                      <Mail className="w-3.5 h-3.5 text-slate-400" />
                      <span>{selectedReq.customer_email}</span>
                    </p>
                  )}
                  {selectedReq.shipping_address && (
                    <p className="flex items-start gap-1.5 text-slate-600">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                      <span>{selectedReq.shipping_address}</span>
                    </p>
                  )}
                  <div className="pt-1 border-t border-slate-200 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
                    <span>
                      Method: <strong className="text-slate-700">{selectedReq.payment_method}</strong>
                    </span>
                    <span>
                      Order Total: <strong className="text-slate-700">₹{selectedReq.total_amount}</strong>
                    </span>
                    {selectedReq.razorpay_payment_id && (
                      <span className="font-mono">
                        RZP: <strong>{selectedReq.razorpay_payment_id}</strong>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Ordered Items */}
              <div className="space-y-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                  Ordered Items ({(selectedReq.items || []).length})
                </span>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
                  {(selectedReq.items || []).map((it, i) => (
                    <div key={i} className="p-3 bg-white flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0 overflow-hidden">
                          {it.image ? (
                            <img src={it.image} alt={it.name} className="w-full h-full object-cover" />
                          ) : (
                            <Package className="w-4 h-4 text-slate-400" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 truncate">{it.name}</p>
                          <p className="text-[11px] text-slate-500">
                            Qty: {it.quantity} × ₹{Number(it.price || 0).toLocaleString("en-IN")}
                          </p>
                        </div>
                      </div>
                      <span className="font-bold text-slate-900 shrink-0">
                        ₹{(Number(it.price || 0) * Number(it.quantity || 1)).toLocaleString("en-IN")}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Admin Review & Payout Form */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block">
                  Admin Review &amp; Manual Payout Update
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Status</label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as RefundRequestStatus)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800"
                    >
                      <option value="pending">Pending Review</option>
                      <option value="under_review">Under Review</option>
                      <option value="approved">Approved (Ready to Pay)</option>
                      <option value="refunded">Refunded (Completed)</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      UPI Transaction / UTR Reference
                    </label>
                    <input
                      type="text"
                      value={editTxRef}
                      onChange={(e) => setEditTxRef(e.target.value)}
                      placeholder="e.g. UTR 434218923412"
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Admin Notes</label>
                  <textarea
                    rows={2}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Internal notes or reason if declined..."
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 resize-none"
                  />
                </div>
              </div>
            </div>

            {/* Footer Actions */}
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
              {selectedReq.customer_phone ? (
                <a
                  href={`https://wa.me/${selectedReq.customer_phone.replace(/\D/g, "").slice(-10).padStart(12, "91")}?text=${encodeURIComponent(
                    `Hi ${selectedReq.customer_name}, regarding your refund request for order ${selectedReq.display_order_id || selectedReq.order_id} (₹${selectedReq.paid_amount} to ${selectedReq.upi_id}):`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Message Customer</span>
                </a>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSaveUpdate()}
                  disabled={isSaving}
                  className="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? "Saving..." : "Save Status"}
                </button>
                {selectedReq.status !== "refunded" && (
                  <button
                    type="button"
                    onClick={() => handleSaveUpdate("refunded")}
                    disabled={isSaving}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B5D44] hover:bg-[#0A2E22] text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>Mark as Refunded</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed top-5 right-5 z-[9999] max-w-sm w-full">
          <div
            className={`p-3.5 rounded-2xl text-xs sm:text-sm font-semibold flex items-center gap-2.5 shadow-xl text-white ${
              toast.type === "success" ? "bg-emerald-600" : "bg-rose-600"
            }`}
          >
            {toast.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span className="flex-1">{toast.text}</span>
            <button onClick={() => setToast(null)} className="p-0.5 hover:bg-white/20 rounded">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
