"use client";

import React, { useState, useEffect, useCallback } from "react";
import AdminSidebar from "@/components/admin/AdminSidebar";
import AdminHeader from "@/components/admin/AdminHeader";
import {
  RotateCcw,
  Clock,
  CheckCircle2,
  XCircle,
  Wallet,
  Search,
  Copy,
  Check,
  MessageCircle,
  X,
  FileCheck2,
  User,
  Phone,
  Mail,
  MapPin,
  Package,
  CreditCard,
  AlertCircle,
} from "lucide-react";

type RefundStatus =
  | "pending"
  | "under_review"
  | "approved"
  | "refunded"
  | "rejected";

interface RefundItem {
  product_id?: string;
  name: string;
  quantity: number;
  price: number;
  image?: string;
}

interface AdminRefundRequest {
  id: string;
  order_id: string;
  display_order_id: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  customer_email: string | null;
  shipping_address: string | null;
  payment_method: string | null;
  payment_status: string | null;
  total_amount: number;
  paid_amount: number;
  razorpay_payment_id: string | null;
  razorpay_order_id: string | null;
  items: RefundItem[];
  upi_id: string;
  cancellation_reason: string | null;
  status: RefundStatus;
  admin_notes: string | null;
  transaction_ref: string | null;
  created_at: string;
  reviewed_at: string | null;
}

interface RefundSummary {
  pendingCount: number;
  underReviewCount: number;
  approvedCount: number;
  refundedCount: number;
  rejectedCount: number;
  totalCount: number;
  pendingAmount: number;
  refundedAmount: number;
}

const STATUS_BADGE_MAP: Record<
  RefundStatus,
  { label: string; classes: string }
> = {
  pending: {
    label: "Pending",
    classes: "bg-amber-50 text-amber-800 border-amber-200",
  },
  under_review: {
    label: "Under Review",
    classes: "bg-sky-50 text-sky-800 border-sky-200",
  },
  approved: {
    label: "Approved",
    classes: "bg-indigo-50 text-indigo-800 border-indigo-200",
  },
  refunded: {
    label: "Refunded",
    classes: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  rejected: {
    label: "Rejected",
    classes: "bg-rose-50 text-rose-800 border-rose-200",
  },
};

const FILTER_TABS: Array<{ key: "all" | RefundStatus; label: string }> = [
  { key: "all", label: "All" },
  { key: "pending", label: "Pending" },
  { key: "under_review", label: "Under Review" },
  { key: "approved", label: "Approved" },
  { key: "refunded", label: "Refunded" },
  { key: "rejected", label: "Rejected" },
];

function formatWhatsAppDigits(phone: string | null): string {
  const digits = (phone || "").replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.startsWith("91") && digits.length === 12) return digits;
  return digits;
}

export default function AdminRefundRequestsPage() {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [requests, setRequests] = useState<AdminRefundRequest[]>([]);
  const [summary, setSummary] = useState<RefundSummary>({
    pendingCount: 0,
    underReviewCount: 0,
    approvedCount: 0,
    refundedCount: 0,
    rejectedCount: 0,
    totalCount: 0,
    pendingAmount: 0,
    refundedAmount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [statusFilter, setStatusFilter] = useState<"all" | RefundStatus>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Modal state
  const [selectedRequest, setSelectedRequest] =
    useState<AdminRefundRequest | null>(null);
  const [formStatus, setFormStatus] = useState<RefundStatus>("pending");
  const [formTxRef, setFormTxRef] = useState("");
  const [formNotes, setFormNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const fetchRequests = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const url = new URL("/api/admin/refund-requests", window.location.origin);
      if (statusFilter !== "all") url.searchParams.set("status", statusFilter);
      if (searchQuery.trim()) url.searchParams.set("search", searchQuery.trim());

      const res = await fetch(url.toString(), { cache: "no-store" });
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
  }, [statusFilter, searchQuery]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  useEffect(() => {
    if (selectedRequest) {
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
  }, [selectedRequest]);

  const handleCopy = (text: string, key: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  const openModal = (reqItem: AdminRefundRequest) => {
    setSelectedRequest(reqItem);
    setFormStatus(reqItem.status);
    setFormTxRef(reqItem.transaction_ref || "");
    setFormNotes(reqItem.admin_notes || "");
    setModalError(null);
  };

  const handleSave = async (overrideStatus?: RefundStatus) => {
    if (!selectedRequest) return;
    const targetStatus = overrideStatus || formStatus;

    setSaving(true);
    setModalError(null);
    try {
      const res = await fetch("/api/admin/refund-requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedRequest.id,
          status: targetStatus,
          transaction_ref: formTxRef.trim(),
          admin_notes: formNotes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setModalError(data.error || "Failed to update refund request.");
        return;
      }

      setSelectedRequest(null);
      await fetchRequests();
    } catch (err: any) {
      setModalError(err.message || "Network error updating refund request.");
    } finally {
      setSaving(false);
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
          onRefresh={fetchRequests}
          isRefreshing={isRefreshing}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {/* Page Intro */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-[#061B2B] tracking-tight">
                Customer UPI Refund Requests
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Inspect cancelled prepaid orders, copy customer UPI IDs, transfer payouts manually, and enter UTR references.
              </p>
            </div>
          </div>

          {/* 4 KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Pending Review
                </span>
                <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                  <Clock className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3 text-2xl font-bold text-[#061B2B]">
                {summary.pendingCount}
              </div>
              <div className="mt-1 text-xs font-semibold text-amber-700">
                ₹{Number(summary.pendingAmount || 0).toLocaleString("en-IN")} awaiting payout
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Approved
                </span>
                <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3 text-2xl font-bold text-[#061B2B]">
                {summary.approvedCount}
              </div>
              <div className="mt-1 text-xs font-medium text-slate-500">
                Ready for UPI payout
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Refunded
                </span>
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <Wallet className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3 text-2xl font-bold text-[#061B2B]">
                {summary.refundedCount}
              </div>
              <div className="mt-1 text-xs font-semibold text-emerald-700">
                ₹{Number(summary.refundedAmount || 0).toLocaleString("en-IN")} transferred
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Total Requests
                </span>
                <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center">
                  <RotateCcw className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3 text-2xl font-bold text-[#061B2B]">
                {summary.totalCount}
              </div>
              <div className="mt-1 text-xs font-medium text-rose-600">
                {summary.rejectedCount} rejected
              </div>
            </div>
          </div>

          {/* Search & Status Filter Bar */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {FILTER_TABS.map((tab) => {
                const active = statusFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setStatusFilter(tab.key)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? "bg-[#061B2B] text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full lg:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Order ID, Name, Phone, UPI, UTR..."
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:border-[#27AAE1] focus:bg-white"
              />
            </div>
          </div>

          {/* Requests Table */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
            {loading ? (
              <div className="p-12 text-center text-sm text-slate-500">
                Loading refund requests...
              </div>
            ) : requests.length === 0 ? (
              <div className="p-12 text-center">
                <RotateCcw className="w-8 h-8 text-slate-300 mx-auto mb-3" />
                <p className="text-sm font-semibold text-slate-700">
                  No refund requests found
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Customer UPI refund submissions for cancelled prepaid orders will appear here.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-3.5 px-4">Order</th>
                      <th className="py-3.5 px-4">Customer</th>
                      <th className="py-3.5 px-4">UPI ID</th>
                      <th className="py-3.5 px-4">Paid Amount</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4">UTR / Ref</th>
                      <th className="py-3.5 px-4">Submitted</th>
                      <th className="py-3.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {requests.map((reqItem) => {
                      const badge = STATUS_BADGE_MAP[reqItem.status];
                      const displayId = reqItem.display_order_id || reqItem.order_id;
                      return (
                        <tr
                          key={reqItem.id}
                          className="hover:bg-slate-50/70 transition-colors"
                        >
                          <td className="py-3.5 px-4">
                            <div className="font-mono font-semibold text-[#061B2B]">
                              {displayId}
                            </div>
                            {reqItem.items?.[0]?.name && (
                              <div className="text-[11px] text-slate-500 truncate max-w-[180px]">
                                {reqItem.items[0].name}
                                {reqItem.items.length > 1
                                  ? ` +${reqItem.items.length - 1} more`
                                  : ""}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-slate-800">
                              {reqItem.customer_name || "Customer"}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {reqItem.customer_phone || reqItem.customer_email || "-"}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="inline-flex items-center gap-1.5 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200">
                              <span className="font-mono font-semibold text-slate-800">
                                {reqItem.upi_id}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopy(reqItem.upi_id, `row_${reqItem.id}`)}
                                className="text-slate-500 hover:text-[#27AAE1] cursor-pointer"
                                title="Copy UPI ID"
                              >
                                {copiedKey === `row_${reqItem.id}` ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-semibold text-[#061B2B]">
                            ₹{Number(reqItem.paid_amount || 0).toLocaleString("en-IN")}
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold border ${badge.classes}`}
                            >
                              {badge.label}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 font-mono text-[11px] text-slate-600">
                            {reqItem.transaction_ref || "—"}
                          </td>
                          <td className="py-3.5 px-4 text-[11px] text-slate-500 whitespace-nowrap">
                            {new Date(reqItem.created_at).toLocaleDateString("en-IN", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => openModal(reqItem)}
                              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#061B2B] hover:bg-[#0D2C44] text-white transition-colors cursor-pointer"
                            >
                              Review & Payout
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

      {/* Review & Payout Modal */}
      {selectedRequest && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-slate-900/60 backdrop-blur-xs"
          onClick={() => !saving && setSelectedRequest(null)}
        >
          <div className="flex min-h-full items-center justify-center p-4">
            <div
              className="bg-white rounded-3xl w-full max-w-2xl shadow-2xl border border-slate-200 overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="bg-[#061B2B] px-6 py-4 flex items-center justify-between text-white">
                <div>
                  <h3 className="text-base font-semibold tracking-tight">
                    Refund Review & UPI Payout
                  </h3>
                  <p className="text-xs text-slate-300 font-mono">
                    Order: {selectedRequest.display_order_id || selectedRequest.order_id}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setSelectedRequest(null)}
                  className="p-1.5 rounded-full hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
                {/* Payout Highlight */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-4 rounded-2xl bg-sky-50 border border-sky-200">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-sky-700 block">
                      Customer UPI ID
                    </span>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-semibold text-[#061B2B] break-all">
                        {selectedRequest.upi_id}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(selectedRequest.upi_id, "modal_upi")}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-sky-200 text-xs font-semibold text-sky-800 hover:bg-sky-100 cursor-pointer shrink-0"
                      >
                        {copiedKey === "modal_upi" ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700 block">
                      Amount to Refund
                    </span>
                    <div className="mt-1 text-2xl font-bold text-emerald-950">
                      ₹{Number(selectedRequest.paid_amount || 0).toLocaleString("en-IN")}
                    </div>
                    <span className="text-[11px] font-medium text-emerald-800">
                      {selectedRequest.payment_method || "Prepaid"} •{" "}
                      {selectedRequest.payment_status || "Paid"}
                    </span>
                  </div>
                </div>

                {/* Cancellation Reason */}
                {selectedRequest.cancellation_reason && (
                  <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-950">
                    <span className="font-semibold uppercase text-[10px] text-amber-800 block mb-0.5">
                      Cancellation / Refund Reason
                    </span>
                    {selectedRequest.cancellation_reason}
                  </div>
                )}

                {/* Customer Contact & Payment IDs */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-200/80 text-xs">
                  <div className="space-y-1.5">
                    <div className="font-semibold text-slate-700 uppercase text-[10px] tracking-wider">
                      Customer Details
                    </div>
                    <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                      <User className="w-3.5 h-3.5 text-slate-400" />
                      <span>{selectedRequest.customer_name || "Customer"}</span>
                    </div>
                    {selectedRequest.customer_phone && (
                      <div className="flex items-center gap-1.5 text-slate-600">
                        <Phone className="w-3.5 h-3.5 text-slate-400" />
                        <span>{selectedRequest.customer_phone}</span>
                      </div>
                    )}
                    {selectedRequest.customer_email && (
                      <div className="flex items-center gap-1.5 text-slate-600">
                        <Mail className="w-3.5 h-3.5 text-slate-400" />
                        <span className="break-all">{selectedRequest.customer_email}</span>
                      </div>
                    )}
                    {selectedRequest.shipping_address && (
                      <div className="flex items-start gap-1.5 text-slate-600 pt-1">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                        <span>{selectedRequest.shipping_address}</span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="font-semibold text-slate-700 uppercase text-[10px] tracking-wider">
                      Gateway & Items
                    </div>
                    {selectedRequest.razorpay_payment_id && (
                      <div className="flex items-center gap-1.5 text-slate-700">
                        <CreditCard className="w-3.5 h-3.5 text-slate-400" />
                        <span className="font-mono text-[11px]">
                          {selectedRequest.razorpay_payment_id}
                        </span>
                      </div>
                    )}
                    <div className="space-y-1.5 pt-1">
                      {selectedRequest.items.map((it, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between gap-2 bg-white p-2 rounded-xl border border-slate-200/70"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Package className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="font-semibold text-slate-800 truncate">
                              {it.name}
                            </span>
                          </div>
                          <span className="text-[11px] font-semibold text-slate-600 shrink-0">
                            {it.quantity} × ₹{Number(it.price || 0).toLocaleString("en-IN")}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Admin Form */}
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Request Status
                      </label>
                      <select
                        value={formStatus}
                        onChange={(e) => setFormStatus(e.target.value as RefundStatus)}
                        className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#27AAE1]"
                      >
                        <option value="pending">Pending</option>
                        <option value="under_review">Under Review</option>
                        <option value="approved">Approved</option>
                        <option value="refunded">Refunded</option>
                        <option value="rejected">Rejected</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        UPI Transaction / UTR Reference
                      </label>
                      <input
                        type="text"
                        value={formTxRef}
                        onChange={(e) => setFormTxRef(e.target.value)}
                        placeholder="e.g. 432819045612"
                        className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-semibold text-slate-800 focus:outline-none focus:border-[#27AAE1]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Admin Notes{" "}
                      <span className="font-normal text-slate-400">
                        (Visible to customer on /orders if rejected)
                      </span>
                    </label>
                    <textarea
                      rows={2}
                      value={formNotes}
                      onChange={(e) => setFormNotes(e.target.value)}
                      placeholder="Optional note (e.g. Invalid UPI ID, please re-submit, or payout batch ref)"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-[#27AAE1] resize-none"
                    />
                  </div>
                </div>

                {modalError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{modalError}</span>
                  </div>
                )}

                {/* Modal Footer Actions */}
                <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  {selectedRequest.customer_phone ? (
                    <a
                      href={`https://wa.me/${formatWhatsAppDigits(
                        selectedRequest.customer_phone
                      )}?text=${encodeURIComponent(
                        `Hi ${selectedRequest.customer_name || "there"}, regarding your refund request for order ${
                          selectedRequest.display_order_id || selectedRequest.order_id
                        } (₹${Number(selectedRequest.paid_amount || 0).toLocaleString(
                          "en-IN"
                        )}) to UPI ID ${selectedRequest.upi_id}:`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#1EBE5D] text-white text-xs font-semibold transition-colors"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Message Customer</span>
                    </a>
                  ) : (
                    <div />
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleSave()}
                      className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 transition-colors cursor-pointer"
                    >
                      {saving ? "Saving..." : "Save Status"}
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleSave("refunded")}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors cursor-pointer"
                    >
                      <FileCheck2 className="w-4 h-4" />
                      <span>Mark as Refunded</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
