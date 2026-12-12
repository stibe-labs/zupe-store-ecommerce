"use client";

import React, { useState, useEffect, useRef } from "react";
import AdminSidebar from "@/components/admin/AdminSidebar";
import AdminHeader from "@/components/admin/AdminHeader";
import {
  Truck,
  Search,
  CheckCircle2,
  Clock,
  AlertTriangle,
  RotateCcw,
  ExternalLink,
  Phone,
  X,
  RefreshCw,
  Zap,
  Send,
} from "lucide-react";
import { ERPOrder } from "@/lib/erpStore";
import { COURIER_PARTNERS, isIndiaPostShipment, matchesCourierFilter } from "@/lib/couriers";
import { formatINR } from "@/lib/currency";

export default function AdminShipmentsPage() {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [orders, setOrders] = useState<ERPOrder[]>([]);
  const [search, setSearch] = useState("");
  const [courierFilter, setCourierFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSyncingShiprocket, setIsSyncingShiprocket] = useState(false);
  const [isPushingShiprocket, setIsPushingShiprocket] = useState<string | null>(null);
  const hasAutoSyncedRef = useRef(false);
  const [isGeneratingAWB, setIsGeneratingAWB] = useState<string | null>(null);
  const [pageNotice, setPageNotice] = useState<{ text: string; type: "success" | "error" } | null>(null);
  const [selectedShipment, setSelectedShipment] = useState<ERPOrder | null>(null);
  const [editDeliveryStatus, setEditDeliveryStatus] = useState("In Transit");
  const [editCourier, setEditCourier] = useState("Delhivery");
  const [editAWB, setEditAWB] = useState("");
  const [editNDR, setEditNDR] = useState("None");
  const [editShippingCost, setEditShippingCost] = useState("0");
  const [isSaving, setIsSaving] = useState(false);
  const [modalMsg, setModalMsg] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const fetchOrders = async () => {
    setIsRefreshing(true);
    try {
      const res = await fetch("/api/admin/orders");
      const data = await res.json();
      if (data.success && Array.isArray(data.orders)) {
        setOrders(data.orders);
        return data.orders as ERPOrder[];
      }
    } catch (e) {
      console.warn(e);
    } finally {
      setIsRefreshing(false);
    }
    return null;
  };

  const handleSyncShiprocket = async (silent = false) => {
    setIsSyncingShiprocket(true);
    if (!silent) setPageNotice(null);
    try {
      const res = await fetch("/api/admin/sync/shiprocket");
      const data = await res.json();
      if (data.success) {
        if (data.updatedCount > 0 || !silent) {
          await fetchOrders();
        }
        if (!silent) {
          setPageNotice({
            text: data.message || "Shiprocket shipments & freight fees synced!",
            type: "success",
          });
        }
      } else if (!silent) {
        setPageNotice({
          text: data.error || data.message || "Failed to sync with Shiprocket",
          type: "error",
        });
      }
    } catch (err: any) {
      if (!silent) {
        setPageNotice({
          text: err.message || "Network error while syncing Shiprocket",
          type: "error",
        });
      }
    } finally {
      setIsSyncingShiprocket(false);
    }
  };

  useEffect(() => {
    (async () => {
      const loaded = await fetchOrders();
      if (!loaded || hasAutoSyncedRef.current) return;
      const needsSync = loaded.some((o) => {
        const isAwaitingWA =
          o.whatsapp_confirm_status === "pending_whatsapp" ||
          (o as any).whatsapp_status === "pending_whatsapp" ||
          o.status === "Awaiting Confirmation";
        const isCancelled =
          o.status === "Cancelled" ||
          o.delivery_status === "Cancelled" ||
          o.whatsapp_confirm_status === "cancelled";
        if (isAwaitingWA || isCancelled) return false;

        const awb = (o.shiprocket_awb || "").trim();
        const hasValidAwb = Boolean(awb) && !awb.includes("PENDING") && !awb.startsWith("SR-AWB-");
        if (o.shiprocket_shipment_id && !hasValidAwb) return true;
        if (hasValidAwb && !isIndiaPostShipment(o.courier_partner, awb)) {
          return !o.shipping_cost || Number(o.shipping_cost) <= 0;
        }
        return false;
      });
      if (needsSync) {
        hasAutoSyncedRef.current = true;
        handleSyncShiprocket(true);
      }
    })();
  }, []);

  useEffect(() => {
    if (selectedShipment) {
      setEditDeliveryStatus(selectedShipment.delivery_status || "In Transit");
      setEditCourier(selectedShipment.courier_partner || "Delhivery");
      setEditAWB(selectedShipment.shiprocket_awb || "");
      setEditNDR(selectedShipment.ndr_status || "None");
      setEditShippingCost(String(Number(selectedShipment.shipping_cost) || 0));
      setModalMsg(null);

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
  }, [selectedShipment]);

  const handleSaveShipment = async () => {
    if (!selectedShipment) return;
    setIsSaving(true);
    setModalMsg(null);
    try {
      const res = await fetch("/api/admin/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_id: selectedShipment.id,
          delivery_status: editDeliveryStatus,
          courier_partner: editCourier,
          shiprocket_awb: editAWB,
          ndr_status: editNDR,
          shipping_cost: Math.max(0, Number(editShippingCost) || 0),
        }),
      });
      const data = await res.json();
      if (data.success && data.order) {
        setSelectedShipment(data.order);
        setOrders((prev) =>
          prev.map((o) => (o.id === data.order.id ? data.order : o))
        );
        setModalMsg({ text: "Shipment status updated!", type: "success" });
      } else {
        setModalMsg({ text: data.error || "Update failed", type: "error" });
      }
    } catch (err: any) {
      setModalMsg({ text: err.message || "Network error", type: "error" });
    } finally {
      setIsSaving(false);
    }
  };

  const handlePushToShiprocket = async (orderId: string) => {
    setIsPushingShiprocket(orderId);
    setPageNotice(null);
    try {
      const res = await fetch("/api/admin/sync/shiprocket", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "push_order",
          order_id: orderId,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setOrders((prev) =>
          prev.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  ...(data.shipmentId ? { shiprocket_shipment_id: String(data.shipmentId) } : {}),
                  ...(data.awb ? { shiprocket_awb: data.awb, tracking_number: data.awb } : {}),
                  ...(data.courier ? { courier_partner: data.courier } : {}),
                  ...(data.shipping_cost !== undefined ? { shipping_cost: data.shipping_cost } : {}),
                }
              : o
          )
        );
        setPageNotice({
          text: data.message || "Order pushed to Shiprocket successfully!",
          type: "success",
        });
      } else {
        setPageNotice({
          text: data.error || data.message || "Failed to push order to Shiprocket",
          type: "error",
        });
      }
    } catch (err: any) {
      setPageNotice({
        text: err.message || "Network error while pushing to Shiprocket",
        type: "error",
      });
    } finally {
      setIsPushingShiprocket(null);
    }
  };

  const handleGenerateAWB = async (orderId: string, preferredCourier?: string) => {
    setIsGeneratingAWB(orderId);
    setModalMsg(null);
    try {
      const res = await fetch("/api/admin/sync/shiprocket", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate_awb",
          order_id: orderId,
          preferredCourier: preferredCourier || editCourier,
        }),
      });
      const data = await res.json();
      if (data.success && data.awb) {
        setEditAWB(data.awb);
        setEditDeliveryStatus(data.delivery_status || "In Transit");
        if (data.courier) setEditCourier(data.courier);
        if (data.shipping_cost !== undefined) setEditShippingCost(String(data.shipping_cost));

        // Update in orders list
        setOrders((prev) =>
          prev.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  shiprocket_awb: data.awb,
                  tracking_number: data.awb,
                  courier_partner: data.courier || o.courier_partner,
                  ...(data.shipping_cost !== undefined ? { shipping_cost: data.shipping_cost } : {}),
                  delivery_status: data.delivery_status || "In Transit",
                  status: data.delivery_status || "In Transit",
                }
              : o
          )
        );

        if (selectedShipment && selectedShipment.id === orderId) {
          setSelectedShipment((prev) =>
            prev
              ? {
                  ...prev,
                  shiprocket_awb: data.awb,
                  tracking_number: data.awb,
                  courier_partner: data.courier || prev.courier_partner,
                  ...(data.shipping_cost !== undefined ? { shipping_cost: data.shipping_cost } : {}),
                  delivery_status: data.delivery_status || "In Transit",
                  status: data.delivery_status || "In Transit",
                }
              : null
          );
        }

        setModalMsg({
          text: data.message || `Generated AWB ${data.awb} via ${data.courier || "Courier"}!`,
          type: "success",
        });
      } else {
        setModalMsg({
          text: data.error || "Failed to generate Shiprocket AWB",
          type: "error",
        });
      }
    } catch (err: any) {
      setModalMsg({ text: err.message || "Network error", type: "error" });
    } finally {
      setIsGeneratingAWB(null);
    }
  };

  const isFiltered = search.trim() !== "" || courierFilter !== "all" || statusFilter !== "all";

  const handleResetFilters = () => {
    setSearch("");
    setCourierFilter("all");
    setStatusFilter("all");
  };

  const filtered = orders.filter((o) => {
    // 1. CRITICAL: Shipments must ONLY include confirmed orders ready for dispatch!
    // Orders still awaiting WhatsApp confirmation must remain on hold and not appear in Shipments.
    const isAwaitingWhatsApp =
      o.whatsapp_confirm_status === "pending_whatsapp" ||
      (o as any).whatsapp_status === "pending_whatsapp" ||
      o.status === "Awaiting Confirmation";
    if (isAwaitingWhatsApp) return false;

    // 2. Exclude cancelled orders from active shipments queue
    const isCancelled =
      o.status === "Cancelled" ||
      o.delivery_status === "Cancelled" ||
      o.whatsapp_confirm_status === "cancelled";
    if (isCancelled) return false;

    if (!matchesCourierFilter(o.courier_partner, courierFilter)) {
      return false;
    }
    if (statusFilter !== "all") {
      if (statusFilter === "NDR") {
        const isNdr = o.delivery_status === "NDR" || o.status === "NDR";
        if (!isNdr) return false;
      } else if (statusFilter === "RTO Delivered" || statusFilter === "RTO") {
        const isRto =
          o.delivery_status?.toLowerCase().includes("rto") ||
          o.status?.toLowerCase().includes("rto") ||
          (Boolean(o.rto_status) && o.rto_status !== "None" && o.rto_status !== "-");
        if (!isRto) return false;
      } else {
        if (o.delivery_status !== statusFilter && o.status !== statusFilter) {
          return false;
        }
      }
    }
    if (search.trim()) {
      const s = search.toLowerCase();
      return (
        o.shopify_order_id.toLowerCase().includes(s) ||
        o.customer_name.toLowerCase().includes(s) ||
        (o.customer_phone && o.customer_phone.toLowerCase().includes(s)) ||
        (o.shiprocket_awb && o.shiprocket_awb.toLowerCase().includes(s)) ||
        (o.shipping_address && o.shipping_address.toLowerCase().includes(s))
      );
    }
    return true;
  });

  return (
    <div className="min-h-screen bg-[#F4F6FA] text-slate-800 font-sans">
      <AdminSidebar
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="lg:pl-56 flex flex-col min-h-screen">
        <AdminHeader
          onOpenMobile={() => setMobileSidebarOpen(true)}
          onRefresh={fetchOrders}
          isRefreshing={isRefreshing}
        />

        <main className="flex-1 p-2.5 sm:p-4 lg:p-5 max-w-[1520px] w-full mx-auto space-y-3 sm:space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
            <div>
              <h1 className="text-base sm:text-xl font-bold text-slate-900 tracking-tight">
                Shiprocket Logistics & Consignments
              </h1>
              <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                Real-time tracking of packages across Delhivery, Bluedart, Xpressbees, Shadowfax, and India Post.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleSyncShiprocket(false)}
              disabled={isSyncingShiprocket}
              className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 sm:py-2 bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 rounded-xl text-[11px] sm:text-sm font-semibold shadow-xs transition-all cursor-pointer disabled:opacity-50 self-start sm:self-auto"
              title="Sync live tracking statuses, AWBs, and courier freight fees from Shiprocket"
            >
              <RefreshCw className={`w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#FF7A00] ${isSyncingShiprocket ? "animate-spin" : ""}`} />
              <span>{isSyncingShiprocket ? "Syncing Shiprocket..." : "Sync Shiprocket"}</span>
            </button>
          </div>

          {/* Filters Bar */}
          {pageNotice && (
            <div
              className={`p-3.5 rounded-2xl border text-xs sm:text-sm font-semibold flex items-center justify-between gap-3 ${
                pageNotice.type === "success"
                  ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                  : "bg-rose-50 text-rose-800 border-rose-200"
              }`}
            >
              <div className="flex items-center gap-2">
                {pageNotice.type === "success" ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                <span>{pageNotice.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setPageNotice(null)}
                className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
                aria-label="Dismiss notice"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="bg-white rounded-2xl p-3 sm:p-4 border border-slate-200/90 shadow-sm flex flex-col md:flex-row items-center justify-between gap-2 sm:gap-3">
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search AWB, Customer, Order..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-8 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5 rounded-full hover:bg-slate-200/60"
                  aria-label="Clear shipments search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-2.5 w-full md:w-auto">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full sm:w-auto px-2.5 sm:px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-[11px] sm:text-sm text-slate-700 focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00] focus:outline-none"
              >
                <option value="all">All Delivery Statuses</option>
                <option value="NDR">⚠️ NDR Shipments</option>
                <option value="In Transit">In Transit</option>
                <option value="Out for Delivery">Out for Delivery</option>
                <option value="Delivered">Delivered</option>
                <option value="RTO Delivered">RTO Delivered</option>
                <option value="Processing">Processing</option>
              </select>

              <select
                value={courierFilter}
                onChange={(e) => setCourierFilter(e.target.value)}
                className="w-full sm:w-auto px-2.5 sm:px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-[11px] sm:text-sm text-slate-700 focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00] focus:outline-none"
              >
                <option value="all">All Courier Partners</option>
                {COURIER_PARTNERS.map((partner) => (
                  <option key={partner} value={partner}>
                    {partner}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleResetFilters}
                disabled={!isFiltered}
                className={`col-span-2 sm:col-span-1 w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-sm font-semibold transition-all ${
                  isFiltered
                    ? "bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer shadow-xs"
                    : "bg-slate-100 text-slate-400 border border-slate-200/60 cursor-not-allowed opacity-60"
                }`}
                title="Reset all filters"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Filters</span>
              </button>
            </div>
          </div>

          {/* Shipments List */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm text-slate-700">
                <thead className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <tr>
                    <th className="py-3.5 px-5">AWB Tracking #</th>
                    <th className="py-3.5 px-4">Order ID</th>
                    <th className="py-3.5 px-4">Courier</th>
                    <th className="py-3.5 px-4">Recipient</th>
                    <th className="py-3.5 px-4">Destination</th>
                    <th className="py-3.5 px-4">Delivery Status</th>
                    <th className="py-3.5 px-4">NDR Reason</th>
                    <th className="py-3.5 px-4">Freight Fee</th>
                    <th className="py-3.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-slate-500">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <AlertTriangle className="w-7 h-7 text-slate-300" />
                          <p className="font-semibold text-slate-800 text-sm">
                            No shipments match the selected filters
                          </p>
                          <p className="text-xs text-slate-400">
                            Try switching delivery status, courier partner, or clearing search keywords.
                          </p>
                          {isFiltered && (
                            <button
                              type="button"
                              onClick={handleResetFilters}
                              className="mt-2 inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold rounded-xl shadow-xs transition-all"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Reset Filters</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filtered.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-5 font-mono font-bold text-[#FF7A00] whitespace-nowrap">
                        {item.shiprocket_awb || "AWB-PENDING"}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                        {item.shopify_order_id}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-800 whitespace-nowrap">
                        {item.courier_partner || "Awaiting Dispatch"}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <p className="font-semibold text-slate-900">{item.customer_name}</p>
                        <p className="text-[11px] text-slate-400">{item.customer_phone}</p>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 max-w-xs truncate">
                        {item.shipping_address}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {item.delivery_status === "Delivered" && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Delivered
                          </span>
                        )}
                        {item.delivery_status === "In Transit" && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-100 text-sky-700">
                            <Truck className="w-3.5 h-3.5" /> In Transit
                          </span>
                        )}
                        {item.delivery_status === "NDR" && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-700">
                            <AlertTriangle className="w-3.5 h-3.5" /> NDR
                          </span>
                        )}
                        {item.delivery_status === "RTO Delivered" && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700">
                            <RotateCcw className="w-3.5 h-3.5" /> RTO Delivered
                          </span>
                        )}
                        {item.delivery_status === "Out for Delivery" && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-100 text-purple-700">
                            <Clock className="w-3.5 h-3.5" /> Out for Delivery
                          </span>
                        )}
                        {item.delivery_status === "Processing" && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700">
                            <Clock className="w-3.5 h-3.5" /> Processing
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 text-xs">
                        {item.ndr_status !== "None" ? (
                          <span className="text-amber-700 font-semibold">{item.ndr_status}</span>
                        ) : (
                          "-"
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-slate-900 whitespace-nowrap">
                        {(() => {
                          const hasValidAwb = Boolean(
                            item.shiprocket_awb &&
                              !item.shiprocket_awb.includes("PENDING") &&
                              !item.shiprocket_awb.startsWith("SR-AWB-")
                          );
                          const isDispatched =
                            hasValidAwb ||
                            (Boolean(item.delivery_status) && item.delivery_status !== "Processing");

                          if (!isDispatched) {
                            return (
                              <span
                                className="text-slate-400 font-medium text-xs"
                                title="Freight fee updates once shipped / AWB is assigned in Shiprocket"
                              >
                                Pending
                              </span>
                            );
                          }
                          if (!item.shipping_cost || Number(item.shipping_cost) <= 0) {
                            return <span className="text-slate-400 font-medium">—</span>;
                          }
                          return `₹${formatINR(item.shipping_cost)}`;
                        })()}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          {(!item.shiprocket_awb || item.shiprocket_awb.includes("PENDING") || item.shiprocket_awb.startsWith("SR-AWB-")) && (
                            <>
                              {!item.shiprocket_shipment_id ? (
                                <button
                                  type="button"
                                  onClick={() => handlePushToShiprocket(item.id)}
                                  disabled={isPushingShiprocket === item.id || isGeneratingAWB === item.id}
                                  className="px-2.5 py-1 bg-orange-50 hover:bg-orange-100 text-[#FF7A00] border border-orange-200 text-xs font-semibold rounded-lg transition-all flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                                  title="Push order to Shiprocket dashboard (manual courier selection)"
                                >
                                  {isPushingShiprocket === item.id ? (
                                    <RefreshCw className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <Send className="w-3 h-3" />
                                  )}
                                  <span>{isPushingShiprocket === item.id ? "Pushing..." : "Push to Shiprocket"}</span>
                                </button>
                              ) : (
                                <span
                                  className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold inline-flex items-center gap-1"
                                  title={`Shiprocket Shipment ID: ${item.shiprocket_shipment_id}`}
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>Pushed</span>
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => handleGenerateAWB(item.id, item.courier_partner)}
                                disabled={isGeneratingAWB === item.id || isPushingShiprocket === item.id}
                                className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 text-xs font-semibold rounded-lg transition-all flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                                title="Generate Shiprocket AWB"
                              >
                                {isGeneratingAWB === item.id ? (
                                  <RefreshCw className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Zap className="w-3 h-3 text-amber-600" />
                                )}
                                <span>AWB</span>
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => setSelectedShipment(item)}
                            className="px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-lg transition-all cursor-pointer"
                          >
                            Update
                          </button>
                        </div>
                      </td>
                    </tr>
                  )))}
                </tbody>
              </table>
            </div>
          </div>
        </main>
      </div>

      {/* Shipment Update Modal */}
      {selectedShipment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[92vh] overflow-y-auto overscroll-contain">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-slate-900 text-base">
                  Update Shipment: {selectedShipment.shopify_order_id}
                </h3>
                <p className="text-xs text-slate-500 font-mono mt-0.5">
                  AWB: {selectedShipment.shiprocket_awb || "Pending"}
                </p>
              </div>
              <button
                onClick={() => setSelectedShipment(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalMsg && (
              <div
                className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                  modalMsg.type === "success"
                    ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                    : "bg-rose-50 text-rose-800 border border-rose-200"
                }`}
              >
                {modalMsg.type === "success" ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-600" />
                )}
                <span>{modalMsg.text}</span>
              </div>
            )}

            <div className="space-y-3 text-xs sm:text-sm">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Delivery Status
                </label>
                <select
                  value={editDeliveryStatus}
                  onChange={(e) => setEditDeliveryStatus(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
                >
                  <option value="Processing">Processing</option>
                  <option value="In Transit">In Transit</option>
                  <option value="Out for Delivery">Out for Delivery</option>
                  <option value="Delivered">Delivered</option>
                  <option value="NDR">NDR (Non-Delivery)</option>
                  <option value="RTO Delivered">RTO Delivered</option>
                  <option value="Cancelled">Cancelled</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Courier Partner
                </label>
                <select
                  value={editCourier}
                  onChange={(e) => setEditCourier(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
                >
                  {COURIER_PARTNERS.map((partner) => (
                    <option key={partner} value={partner}>
                      {partner}
                    </option>
                  ))}
                  {editCourier &&
                    !(COURIER_PARTNERS as readonly string[]).includes(editCourier) && (
                      <option value={editCourier}>{editCourier}</option>
                    )}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] font-bold text-slate-600">
                    AWB Tracking Number
                  </label>
                  <button
                    type="button"
                    onClick={() => handleGenerateAWB(selectedShipment.id, editCourier)}
                    disabled={isGeneratingAWB === selectedShipment.id}
                    className="text-[11px] font-bold text-[#FF7A00] hover:text-[#E66E00] flex items-center gap-1 disabled:opacity-50"
                  >
                    {isGeneratingAWB === selectedShipment.id ? (
                      <>
                        <RefreshCw className="w-3 h-3 animate-spin" />
                        <span>Generating...</span>
                      </>
                    ) : (
                      <>
                        <Zap className="w-3 h-3 text-[#FF7A00]" />
                        <span>Auto-Generate AWB</span>
                      </>
                    )}
                  </button>
                </div>
                <input
                  type="text"
                  value={editAWB}
                  onChange={(e) => setEditAWB(e.target.value)}
                  placeholder="e.g. DEL-82910384"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Freight Fee (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={editShippingCost}
                  onChange={(e) => setEditShippingCost(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  NDR / Exception Note
                </label>
                <input
                  type="text"
                  value={editNDR}
                  onChange={(e) => setEditNDR(e.target.value)}
                  placeholder="e.g. Customer Unavailable / None"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setSelectedShipment(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold text-xs transition-all"
              >
                Close
              </button>

              <button
                type="button"
                onClick={handleSaveShipment}
                disabled={isSaving}
                className="px-5 py-2 bg-[#FF7A00] hover:bg-[#E66E00] text-white rounded-xl font-semibold text-xs transition-all shadow-sm shadow-orange-500/25 flex items-center gap-1.5 disabled:opacity-50"
              >
                {isSaving ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Save Shipment</span>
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
