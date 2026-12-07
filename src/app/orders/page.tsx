"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef, Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Package,
  Truck,
  CheckCircle2,
  Clock,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  ShoppingBag,
  Star,
  Camera,
  X,
  Upload,
  ExternalLink,
  Sparkles,
  HelpCircle,
  ShieldCheck,
  AlertTriangle,
  XCircle,
  RotateCcw,
  RefreshCw,
  Check,
  Wallet,
  MessageCircle,
  Send,
  FileText,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { useAuth } from "@/context/AuthContext";
import { OrderRecord, OrderItem } from "@/lib/orderStore";
import { siteConfig } from "@/config/siteConfig";
import type { RefundRequestRecord } from "@/lib/refundRequestStore";

function OrdersPageContent() {
  const { user, isAuthenticated, openAuthModal } = useAuth();
  const searchParams = useSearchParams();
  const confirmedOrderId = searchParams.get("confirmed");
  const cancelledOrderId = searchParams.get("cancelled");
  const noticeCode = searchParams.get("notice");
  const rawCancelPrompt = searchParams.get("cancelPrompt") || searchParams.get("cancel") || "";
  const cancelPromptParam = rawCancelPrompt.startsWith("cancelPrompt=")
    ? rawCancelPrompt.replace(/^cancelPrompt=/, "")
    : rawCancelPrompt;
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const [cancelPromptId, setCancelPromptId] = useState<string | null>(null);
  const [cancelSuccessMsg, setCancelSuccessMsg] = useState<string | null>(null);
  const [orderAlert, setOrderAlert] = useState<{
    title: string;
    message: string;
    orderId?: string;
    type: "dispatched" | "error";
  } | null>(null);

  // Manual Refund Request Modal & Status State
  const [refundRequestMap, setRefundRequestMap] = useState<Record<string, RefundRequestRecord>>({});
  const [refundModalOrder, setRefundModalOrder] = useState<{
    ord: OrderRecord;
    items: any[];
    refundableAmount: number;
    displayOrderId: string;
  } | null>(null);
  const [refundUpiId, setRefundUpiId] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [refundError, setRefundError] = useState<string | null>(null);
  const [submittingRefund, setSubmittingRefund] = useState(false);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [autoConfirmedOrderId, setAutoConfirmedOrderId] = useState<string | null>(null);
  const [isSilentSyncing, setIsSilentSyncing] = useState<boolean>(false);
  const prevOrdersRef = useRef<OrderRecord[]>([]);

  // Track dismissed confirmation banners in local state + sessionStorage so they never reappear
  const [dismissedConfirmBannerIds, setDismissedConfirmBannerIds] = useState<Set<string>>(() => {
    if (typeof window === "undefined") return new Set();
    try {
      const saved = sessionStorage.getItem("zupe_dismissed_wa_confirmations");
      return saved ? new Set(JSON.parse(saved)) : new Set();
    } catch {
      return new Set();
    }
  });
  const dismissedConfirmBannerIdsRef = useRef<Set<string>>(dismissedConfirmBannerIds);
  useEffect(() => {
    dismissedConfirmBannerIdsRef.current = dismissedConfirmBannerIds;
  }, [dismissedConfirmBannerIds]);

  // Click-to-expand states for alert banners
  const [isConfirmBannerExpanded, setIsConfirmBannerExpanded] = useState<boolean>(false);
  const [expandedWarningCards, setExpandedWarningCards] = useState<Record<string, boolean>>({});

  const handleDismissConfirmBanner = useCallback((ordId: string) => {
    setDismissedConfirmBannerIds((prev) => {
      const next = new Set(prev);
      next.add(ordId);
      try {
        sessionStorage.setItem("zupe_dismissed_wa_confirmations", JSON.stringify(Array.from(next)));
      } catch {}
      return next;
    });
    setAutoConfirmedOrderId(null);
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has("confirmed")) {
        url.searchParams.delete("confirmed");
        window.history.replaceState({}, "", url.pathname + (url.search ? url.search : ""));
      }
    } catch {}
  }, []);

  const activeConfirmBannerId = useMemo(() => {
    if (confirmedOrderId && !dismissedConfirmBannerIds.has(confirmedOrderId)) {
      return confirmedOrderId;
    }
    if (autoConfirmedOrderId && !dismissedConfirmBannerIds.has(autoConfirmedOrderId)) {
      return autoConfirmedOrderId;
    }
    return null;
  }, [confirmedOrderId, autoConfirmedOrderId, dismissedConfirmBannerIds]);

  const cancelPromptHandledRef = useRef<string | null>(null);

  useEffect(() => {
    if (!cancelPromptParam) return;
    if (cancelPromptHandledRef.current === cancelPromptParam) return;

    if (orders.length > 0) {
      const cleanParam = cancelPromptParam.replace(/^#/, "");
      const targetOrd = orders.find(
        (o) =>
          o.id === cancelPromptParam ||
          (o as any).shopify_order_id === cancelPromptParam ||
          (o as any).shopify_order_id === `#${cleanParam}` ||
          o.id.replace(/^ord_/, "") === cleanParam
      );
      if (targetOrd) {
        cancelPromptHandledRef.current = cancelPromptParam;
        const stList = [
          targetOrd.order_status,
          (targetOrd as any).delivery_status,
          (targetOrd as any).status,
        ].map((s) => String(s || "").trim().toLowerCase());
        const isAlreadyCancelled =
          stList.includes("cancelled") || targetOrd.whatsapp_confirm_status === "cancelled";
        const isAlreadyDispatched = stList.some((s) =>
          [
            "shipped",
            "dispatched",
            "in transit",
            "out for delivery",
            "picked up",
            "delivered",
            "rto initiated",
            "rto in transit",
            "rto delivered",
            "returned",
            "ndr",
          ].includes(s)
        );

        if (isAlreadyCancelled) {
          // If the target order is already cancelled, clear the parameter from URL so it doesn't linger
          try {
            const url = new URL(window.location.href);
            url.searchParams.delete("cancelPrompt");
            url.searchParams.delete("cancel");
            window.history.replaceState({}, "", url.pathname + (url.search ? url.search : ""));
          } catch {}
        } else if (isAlreadyDispatched) {
          setOrderAlert({
            title: "Order Already Dispatched",
            message:
              "This order has already been dispatched with our courier partner and can no longer be cancelled online.",
            orderId: targetOrd.id,
            type: "dispatched",
          });
          try {
            const url = new URL(window.location.href);
            url.searchParams.delete("cancelPrompt");
            url.searchParams.delete("cancel");
            window.history.replaceState({}, "", url.pathname + (url.search ? url.search : ""));
          } catch {}
        } else {
          setCancelPromptId(targetOrd.id);
        }
      }
    }
  }, [cancelPromptParam, orders]);

  // Review & Rating Modal State
  const [reviewModalItem, setReviewModalItem] = useState<{
    orderId: string;
    product_id: string;
    product_name: string;
    product_image?: string;
    customer_name: string;
  } | null>(null);

  const [reviewRating, setReviewRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [reviewTitle, setReviewTitle] = useState<string>("");
  const [reviewComment, setReviewComment] = useState<string>("");
  const [reviewPhotos, setReviewPhotos] = useState<string[]>([]);
  const [reviewerName, setReviewerName] = useState<string>("");
  const [submittingReview, setSubmittingReview] = useState<boolean>(false);
  const [reviewSuccess, setReviewSuccess] = useState<boolean>(false);
  const [reviewedItems, setReviewedItems] = useState<Record<string, { rating: number; title?: string }>>({});

  // Lock background body and HTML scroll when review modal is open
  useEffect(() => {
    if (reviewModalItem) {
      const origBody = document.body.style.overflow;
      const origHtml = document.documentElement.style.overflow;
      document.body.style.overflow = "hidden";
      document.documentElement.style.overflow = "hidden";
      document.body.classList.add("modal-open");
      document.documentElement.classList.add("modal-open");
      return () => {
        document.body.style.overflow = origBody;
        document.documentElement.style.overflow = origHtml;
        document.body.classList.remove("modal-open");
        document.documentElement.classList.remove("modal-open");
      };
    }
  }, [reviewModalItem]);

  // Reusable order fetching with silent background sync option
  const fetchOrders = useCallback(
    async (isSilent = false) => {
      if (!isSilent) {
        setLoading(true);
      } else {
        setIsSilentSyncing(true);
      }
      try {
        const params = new URLSearchParams();
        if (user?.email) params.set("email", user.email);
        if (user?.phone) params.set("phone", user.phone);
        if (cancelPromptParam) params.set("orderId", cancelPromptParam);

        // Also check if user recently placed an order as guest / phone
        try {
          const lastPhone =
            localStorage.getItem("zupe_last_cod_phone") ||
            localStorage.getItem("zupe_checkout_phone");
          if (lastPhone && !params.has("phone")) {
            params.set("phone", lastPhone);
          }
        } catch {}

        const queryString = params.toString() ? `?${params.toString()}` : "";
        const res = await fetch(`/api/orders${queryString}`, { cache: "no-store" });
        const data = await res.json();
        if (data.success && Array.isArray(data.orders)) {
          // Detect if an order was awaiting WhatsApp confirmation and just transitioned to confirmed
          if (prevOrdersRef.current.length > 0) {
            for (const newOrd of data.orders) {
              const oldOrd = prevOrdersRef.current.find((o) => o.id === newOrd.id);
              if (
                oldOrd &&
                oldOrd.whatsapp_confirm_status === "pending_whatsapp" &&
                newOrd.whatsapp_confirm_status === "confirmed" &&
                !dismissedConfirmBannerIdsRef.current.has(newOrd.id)
              ) {
                setAutoConfirmedOrderId(newOrd.id);
              }
            }
          }

          // Smart Diffing: Only trigger React state updates if orders or statuses actually changed!
          const hasOrdersChanged = () => {
            if (prevOrdersRef.current.length !== data.orders.length) return true;
            for (let i = 0; i < data.orders.length; i++) {
              const prev = prevOrdersRef.current[i];
              const curr = data.orders[i];
              if (!prev || !curr) return true;
              if (
                prev.id !== curr.id ||
                prev.whatsapp_confirm_status !== curr.whatsapp_confirm_status ||
                prev.order_status !== curr.order_status ||
                prev.payment_status !== curr.payment_status ||
                (prev as any).status !== (curr as any).status ||
                (prev as any).delivery_status !== (curr as any).delivery_status ||
                (prev as any).shiprocket_awb !== (curr as any).shiprocket_awb
              ) {
                return true;
              }
            }
            return false;
          };

          if (hasOrdersChanged() || prevOrdersRef.current.length === 0) {
            prevOrdersRef.current = data.orders;
            setOrders(data.orders);
          }

          // Fetch existing manual refund requests for loaded orders
          try {
            const ids = data.orders
              .flatMap((o: any) => [o.id, o.shopify_order_id])
              .filter(Boolean);
            if (ids.length > 0) {
              const refRes = await fetch(
                `/api/refund-requests?orderIds=${encodeURIComponent(ids.join(","))}`,
                { cache: "no-store" }
              );
              const refData = await refRes.json();
              if (refData.success && Array.isArray(refData.requests)) {
                const map: Record<string, RefundRequestRecord> = {};
                for (const r of refData.requests) {
                  if (r.order_id && !map[r.order_id]) map[r.order_id] = r;
                  if (r.display_order_id && !map[r.display_order_id]) map[r.display_order_id] = r;
                }
                setRefundRequestMap(map);
              }
            }
          } catch {}
        }
      } catch (err) {
        console.warn("Failed to fetch orders:", err);
      } finally {
        if (!isSilent) setLoading(false);
        setIsSilentSyncing(false);
      }
    },
    [user]
  );

  // Check if any active order is awaiting WhatsApp confirmation
  const hasPendingWhatsApp = useMemo(() => {
    return orders.some(
      (o) =>
        o.whatsapp_confirm_status === "pending_whatsapp" &&
        o.order_status !== "cancelled" &&
        (o as any).status !== "Cancelled"
    );
  }, [orders]);

  // Initial load
  useEffect(() => {
    // Load local reviewed items cache
    try {
      const saved = localStorage.getItem("zupe_reviewed_items");
      if (saved) {
        setReviewedItems(JSON.parse(saved));
      }
    } catch {}

    fetchOrders(false);
  }, [fetchOrders]);

  // Fast auto-polling: Polls every 2.5s while any order is awaiting WhatsApp confirmation!
  // The moment customer taps 'Confirm Order' on WhatsApp, this page updates automatically
  // in front of their eyes without requiring a browser refresh.
  useEffect(() => {
    const pollInterval = hasPendingWhatsApp ? 2500 : 30000;
    const intervalId = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        fetchOrders(true);
      }
    }, pollInterval);

    return () => clearInterval(intervalId);
  }, [hasPendingWhatsApp, fetchOrders]);

  // Tab switch & focus auto-refresh:
  // When the user switches back from WhatsApp to this browser tab, refresh immediately.
  useEffect(() => {
    const handleFocusOrVisible = () => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        fetchOrders(true);
      }
    };

    window.addEventListener("focus", handleFocusOrVisible);
    document.addEventListener("visibilitychange", handleFocusOrVisible);

    return () => {
      window.removeEventListener("focus", handleFocusOrVisible);
      document.removeEventListener("visibilitychange", handleFocusOrVisible);
    };
  }, [fetchOrders]);

  const handleOpenReviewModal = (ord: OrderRecord, item: OrderItem) => {
    const itemKey = `${ord.id}_${item.product_id || item.name}`;
    const existing = reviewedItems[itemKey];

    setReviewModalItem({
      orderId: ord.id,
      product_id: item.product_id || item.name,
      product_name: item.name,
      product_image: item.image,
      customer_name: ord.customer_name || user?.name || "Customer",
    });

    setReviewRating(existing ? existing.rating : 5);
    setHoverRating(0);
    setReviewTitle(existing?.title || "");
    setReviewComment("");
    setReviewPhotos([]);
    setReviewerName(ord.customer_name || user?.name || "");
    setReviewSuccess(false);
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    Array.from(files).forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (reader.result) {
          setReviewPhotos((prev) => [...prev, reader.result as string]);
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const removePhoto = (idx: number) => {
    setReviewPhotos((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewModalItem || !reviewComment.trim()) return;

    setSubmittingReview(true);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: reviewModalItem.product_id,
          orderId: reviewModalItem.orderId,
          userName: reviewerName.trim() || reviewModalItem.customer_name,
          userEmail: user?.email || undefined,
          rating: reviewRating,
          title: reviewTitle.trim(),
          comment: reviewComment.trim(),
          images: reviewPhotos,
          verifiedPurchase: true,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setReviewSuccess(true);
        const itemKey = `${reviewModalItem.orderId}_${reviewModalItem.product_id}`;
        const updated = {
          ...reviewedItems,
          [itemKey]: { rating: reviewRating, title: reviewTitle.trim() },
        };
        setReviewedItems(updated);
        try {
          localStorage.setItem("zupe_reviewed_items", JSON.stringify(updated));
        } catch {}
      }
    } catch (err) {
      console.error("Failed to submit review from orders page:", err);
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    setCancellingOrderId(orderId);
    try {
      const res = await fetch("/api/orders/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId }),
      });
      const data = await res.json();
      if (data.success) {
        setOrders((prev) =>
          prev.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  order_status: "cancelled",
                  whatsapp_confirm_status: "cancelled",
                  payment_status: data.refund ? ("refunded" as any) : o.payment_status,
                }
              : o
          )
        );
        setCancelSuccessMsg(
          data.message || `Order #${orderId} was successfully cancelled.`
        );
        setCancelPromptId(null);
        try {
          const url = new URL(window.location.href);
          url.searchParams.delete("cancelPrompt");
          url.searchParams.delete("cancel");
          window.history.replaceState({}, "", url.pathname + (url.search ? url.search : ""));
        } catch {}
      } else {
        setCancelPromptId(null);
        const isDispatchedErr =
          data.code === "ALREADY_DISPATCHED" ||
          (data.error || "").toLowerCase().includes("dispatch");
        setOrderAlert({
          title: isDispatchedErr ? "Order Already Dispatched" : "Unable to Cancel Order",
          message: data.error || "Failed to cancel order.",
          orderId,
          type: isDispatchedErr ? "dispatched" : "error",
        });
      }
    } catch (e: any) {
      setOrderAlert({
        title: "Connection Issue",
        message: e.message || "Network error while cancelling order. Please try again.",
        orderId,
        type: "error",
      });
    } finally {
      setCancellingOrderId(null);
    }
  };

  const buildRefundWhatsAppUrl = (params: {
    displayOrderId: string;
    productNames: string;
    customerName: string;
    cancellationReason?: string;
    upiId: string;
    amount: number;
  }) => {
    const lines = [
      `Hi ${siteConfig.name} Support Team,`,
      `I have submitted a Refund Request for my cancelled order:`,
      "",
      `• Order ID: ${params.displayOrderId}`,
      `• Product: ${params.productNames}`,
      `• Customer Name: ${params.customerName}`,
      ...(params.cancellationReason?.trim()
        ? [`• Cancellation Reason: ${params.cancellationReason.trim()}`]
        : []),
      `• UPI ID: ${params.upiId}`,
      `• Refund Amount: Rs ${params.amount.toLocaleString("en-IN")}`,
    ];
    return `https://wa.me/${siteConfig.whatsappNumber}?text=${encodeURIComponent(lines.join("\n"))}`;
  };

  const handleOpenRefundModal = (
    ord: OrderRecord,
    items: any[],
    refundableAmount: number,
    displayOrderId: string
  ) => {
    setRefundModalOrder({ ord, items, refundableAmount, displayOrderId });
    setRefundUpiId("");
    setRefundReason("");
    setRefundError(null);
  };

  const handleSubmitRefundRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundModalOrder || submittingRefund) return;

    const cleanUpi = refundUpiId.trim();
    if (!cleanUpi) {
      setRefundError("Please enter your UPI ID to receive the refund.");
      return;
    }
    if (!/^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(cleanUpi)) {
      setRefundError("Please enter a valid UPI ID (e.g. yourname@okaxis or 9876543210@ybl).");
      return;
    }

    setSubmittingRefund(true);
    setRefundError(null);

    const { ord, items, refundableAmount, displayOrderId } = refundModalOrder;
    const productNames =
      items.map((it) => `${it.name || "Product"}${Number(it.quantity) > 1 ? ` (x${it.quantity})` : ""}`).join(", ") ||
      "Order Item";

    try {
      const res = await fetch("/api/refund-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: ord.id,
          upiId: cleanUpi,
          cancellationReason: refundReason.trim(),
          customerName: ord.customer_name,
          customerPhone: ord.customer_phone,
          customerEmail: ord.customer_email,
          paidAmount: refundableAmount,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setRefundError(data.error || "Failed to submit refund request.");
        setSubmittingRefund(false);
        return;
      }

      const savedReq: RefundRequestRecord = data.request;
      setRefundRequestMap((prev) => ({
        ...prev,
        [ord.id]: savedReq,
        ...(displayOrderId ? { [displayOrderId]: savedReq } : {}),
      }));

      // Parallel WhatsApp redirect with order ID, product name, customer name, optional reason, and UPI ID
      const waUrl = buildRefundWhatsAppUrl({
        displayOrderId: savedReq.display_order_id || displayOrderId,
        productNames,
        customerName: ord.customer_name || "Customer",
        cancellationReason: refundReason.trim(),
        upiId: cleanUpi,
        amount: Number(savedReq.paid_amount || refundableAmount),
      });
      window.open(waUrl, "_blank", "noopener,noreferrer");

      setRefundModalOrder(null);
    } catch (err: any) {
      setRefundError(err.message || "Network error while submitting refund request.");
    } finally {
      setSubmittingRefund(false);
    }
  };

  const getStatusBadge = (status: OrderRecord["order_status"], waStatus?: string) => {
    if (waStatus === "cancelled" || status === "cancelled") {
      return (
        <span className="inline-flex items-center justify-center gap-1.5 px-3 py-1 min-h-[34px] rounded-full text-[11px] sm:text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200/80 whitespace-nowrap w-full sm:w-auto tracking-tight select-none">
          <XCircle className="w-3.5 h-3.5 shrink-0" />
          <span>Cancelled</span>
        </span>
      );
    }

    if (waStatus === "pending_whatsapp") {
      return (
        <span
          className="inline-flex items-center justify-center gap-1.5 px-3 py-1 min-h-[34px] rounded-full text-[11px] sm:text-xs font-semibold bg-amber-50 text-amber-900 border border-amber-300/80 w-full sm:w-auto tracking-tight transition-all duration-300 hover:scale-[1.02] hover:-translate-y-0.5 hover:shadow-xs hover:border-amber-400 select-none cursor-default leading-tight text-center"
          title="Awaiting customer confirmation on WhatsApp"
        >
          {/* Pulsing live amber ping dot */}
          <span className="relative flex h-2 w-2 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
          </span>
          <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          <span className="leading-tight text-center">Awaiting WhatsApp Confirmation</span>
        </span>
      );
    }

    switch (status) {
      case "delivered":
        return (
          <span className="inline-flex items-center justify-center gap-1.5 px-3 py-1 min-h-[34px] rounded-full text-[11px] sm:text-xs font-semibold bg-[#F0F8E6] text-[#0C1412] border border-[#78B928]/40 whitespace-nowrap w-full sm:w-auto tracking-tight select-none">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#0B5D44] shrink-0" />
            <span>Delivered</span>
          </span>
        );
      case "shipped":
        return (
          <span className="inline-flex items-center justify-center gap-1.5 px-3 py-1 min-h-[34px] rounded-full text-[11px] sm:text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200/80 whitespace-nowrap w-full sm:w-auto tracking-tight select-none">
            <Truck className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span>In Transit</span>
          </span>
        );
      case "processing":
      default:
        return (
          <span className="inline-flex items-center justify-center gap-1.5 px-3 py-1 min-h-[34px] rounded-full text-[11px] sm:text-xs font-semibold bg-neutral-100 text-neutral-800 border border-neutral-200/80 whitespace-nowrap w-full sm:w-auto tracking-tight select-none">
            <Clock className="w-3.5 h-3.5 text-neutral-600 shrink-0" />
            <span>Processing</span>
          </span>
        );
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-neutral-900 font-mograph flex flex-col justify-between selection:bg-[#E6F4EF] selection:text-[#0C1412]">
      <Navbar />

      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 pt-3 sm:pt-5 pb-12 flex-1 w-full">
        <div className="flex items-center justify-between gap-3 mb-3 sm:mb-4 pb-2.5 sm:pb-3 border-b border-neutral-200/80">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-extrabold text-neutral-900 tracking-tight">
              My Orders
            </h1>
            <p className="text-xs text-neutral-500 mt-0.5 line-clamp-1 sm:line-clamp-none">
              Track packages, check shipping updates, rate & review delivered purchases
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => fetchOrders(false)}
              disabled={loading || isSilentSyncing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-neutral-800 bg-white border border-neutral-200/90 rounded-full hover:bg-neutral-50 hover:border-neutral-300 transition-all shadow-xs disabled:opacity-60 cursor-pointer"
              title="Refresh order statuses"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  loading || isSilentSyncing ? "animate-spin text-[#0B5D44]" : "text-neutral-600"
                }`}
              />
              <span>{isSilentSyncing ? "Syncing..." : "Refresh"}</span>
            </button>

            {!isAuthenticated && (
              <Link
                href="/signin?redirect=/orders&notice=Please sign in to view and track your orders"
                className="text-xs font-bold text-[#0B5D44] hover:text-[#0B5D44] hover:underline ml-1"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>

        {/* Banner: Order Confirmed via WhatsApp Link or Real-time Sync (Reduced Height, Tap to Expand/Collapse, One-time Dismissal) */}
        {activeConfirmBannerId && (
          <div
            onClick={() => setIsConfirmBannerExpanded((prev) => !prev)}
            className="mb-3.5 py-2 px-3.5 sm:px-4 rounded-xl sm:rounded-2xl bg-[#F0F8E6] border border-[#78B928]/30 text-[#0C1412] flex items-start justify-between gap-3 shadow-xs animate-in fade-in slide-in-from-top-1 duration-200 cursor-pointer hover:bg-[#E8F4DA] transition-colors"
            role="button"
            tabIndex={0}
            title="Click to expand/collapse message"
          >
            <div className="flex items-start gap-3 min-w-0 flex-1">
              <CheckCircle2 className="w-4 h-4 text-[#0B5D44] shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-bold text-xs text-[#0C1412]">🎉 Order Confirmed via WhatsApp!</span>
                  <span className="text-[10px] font-mono font-bold text-[#0C1412] bg-[#E6F4EF] px-2 py-0.5 rounded-full break-all border border-[#78B928]/20">
                    #{activeConfirmBannerId}
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[#0C1412] bg-white/70 hover:bg-white px-2 py-0.5 rounded-full ml-auto sm:ml-0 transition-colors border border-[#78B928]/20">
                    {isConfirmBannerExpanded ? (
                      <>Less <ChevronUp className="w-3 h-3" /></>
                    ) : (
                      <>Details <ChevronDown className="w-3 h-3" /></>
                    )}
                  </span>
                </div>
                <p className={`text-[11px] text-[#2b4414] mt-1 leading-relaxed ${isConfirmBannerExpanded ? "line-clamp-none" : "line-clamp-1 sm:line-clamp-none"}`}>
                  {isConfirmBannerExpanded
                    ? `Thank you! Your order #${activeConfirmBannerId} has been confirmed via WhatsApp. We have dispatched our full confirmation message with tracking and discount details to your WhatsApp, and your package is being prepared for dispatch.`
                    : "Thank you! Tracking details dispatched to your WhatsApp. Package is being prepared for dispatch."
                  }
                </p>
              </div>
            </div>
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleDismissConfirmBanner(activeConfirmBannerId);
              }}
              className="text-[#0B5D44] hover:text-[#0C1412] p-1 rounded-lg hover:bg-[#E6F4EF] transition shrink-0 cursor-pointer ml-1"
              aria-label="Dismiss banner"
              title="Close notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Banner: Order Cancelled via WhatsApp Link */}
        {cancelledOrderId && (
          <div className="mb-6 p-4 rounded-2xl bg-rose-50 border border-rose-200/80 text-rose-950 flex items-start gap-3 shadow-xs">
            <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-bold text-sm">Order Cancelled as Requested</p>
              <p className="text-xs text-rose-700 mt-0.5">
                Order <strong>#{cancelledOrderId}</strong> has been cancelled. All reserved items have been restocked, and no further charges or dispatch will occur.
              </p>
            </div>
          </div>
        )}

        {/* Banner: Notice / Link Already Processed */}
        {noticeCode === "already_processed" && (
          <div className="mb-6 p-4 rounded-2xl bg-amber-50/80 border border-amber-200/80 text-amber-950 flex items-start gap-3 shadow-xs">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-bold text-sm">Notice: Verification Link Already Used</p>
              <p className="text-xs text-amber-700 mt-0.5">
                This WhatsApp action link was already processed. The status of your order below reflects the recorded decision.
              </p>
            </div>
          </div>
        )}

        {/* Banner: Direct cancellation success message */}
        {cancelSuccessMsg && (
          <div className="mb-6 p-4 rounded-2xl bg-rose-50 border border-rose-200/80 text-rose-950 flex items-start justify-between gap-3 shadow-xs">
            <div className="flex items-start gap-3">
              <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-sm">Order Cancelled</p>
                <p className="text-xs text-rose-700 mt-0.5">{cancelSuccessMsg}</p>
              </div>
            </div>
            <button
              onClick={() => setCancelSuccessMsg(null)}
              className="text-rose-400 hover:text-rose-700 p-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {loading ? (
          <div className="py-20 text-center text-sm text-neutral-500">
            Loading your orders...
          </div>
        ) : orders.length === 0 ? (
          <div className="max-w-md mx-auto py-16 text-center">
            <div className="bg-white rounded-3xl p-8 sm:p-10 border border-neutral-200/80 shadow-[0_4px_24px_rgba(0,0,0,0.03)]">
              <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-[#E6F4EF] text-[#0C1412] flex items-center justify-center">
                <Package className="w-8 h-8" />
              </div>
              <h3 className="text-xl font-bold text-neutral-900 mb-2">
                No orders placed yet
              </h3>
              <p className="text-xs sm:text-sm text-neutral-500 mb-6 leading-relaxed">
                When you place an order, its details, tracking, and product reviews will appear here.
              </p>
              <Link
                href="/products"
                className="inline-flex items-center justify-center px-8 py-3.5 rounded-full bg-[#111111] hover:bg-black text-white text-xs font-bold transition-all shadow-md hover:scale-105"
              >
                Start Shopping
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {orders.map((ord) => {
              const isDelivered =
                (ord.order_status || "").toLowerCase() === "delivered" ||
                ((ord as any).delivery_status || "").toLowerCase() === "delivered";

              const isShipped =
                ["shipped", "dispatched", "in transit", "out for delivery", "picked up", "rto initiated", "rto in transit", "rto delivered", "returned", "ndr"].includes((ord.order_status || "").toLowerCase()) ||
                ["shipped", "dispatched", "in transit", "out for delivery", "picked up", "rto initiated", "rto in transit", "rto delivered", "returned", "ndr"].includes(((ord as any).delivery_status || "").toLowerCase());

              // Safely extract items whether array or string
              let rawItems: any[] = [];
              if (Array.isArray(ord.items)) {
                rawItems = ord.items;
              } else if (typeof ord.items === "string" && (ord.items as string).trim()) {
                try {
                  rawItems = JSON.parse(ord.items);
                } catch {
                  rawItems = [];
                }
              }

              // Fallback if no items array exists so card is never blank
              if (!rawItems || rawItems.length === 0) {
                rawItems = [
                  {
                    product_id: "vittal-lifestyle",
                    name: "Vittal Lifestyle Order Item",
                    price: ord.total_amount || 1499,
                    quantity: 1,
                    image: "/vittal/product-whey-protein-jar.png",
                  },
                ];
              }

              const isRefunded =
                ord.payment_status === "refunded" ||
                (ord as any).payment_status === "Refunded";

              const isPaid =
                !isRefunded &&
                (ord.payment_status === "paid" ||
                 Boolean(ord.payment_method && ord.payment_method.toLowerCase().includes("prepaid")));

              const isCod =
                !isPaid &&
                !isRefunded &&
                (Boolean(ord.payment_method?.toLowerCase().includes("cash on delivery")) ||
                 Boolean(ord.payment_method?.toUpperCase() === "COD"));

              const isCancelled =
                ord.order_status === "cancelled" ||
                ord.whatsapp_confirm_status === "cancelled" ||
                (ord as any).status === "Cancelled" ||
                (ord as any).delivery_status === "Cancelled";

              const advancePaid = Number((ord as any).advance_paid || 0);
              const hasRefundablePayment = isPaid || advancePaid > 0;
              const displayOrdId = (ord as any).shopify_order_id || ord.id;
              const existingRefundReq = refundRequestMap[ord.id] || refundRequestMap[displayOrdId];

              const productSubtotal = rawItems.reduce(
                (sum: number, it: any) => sum + (Number(it.price || it.unit_price) || 0) * (Number(it.quantity) || 1),
                0
              );

              // Authoritative total amount:
              // For Cash on Delivery orders: product amount + 49 (matching checkout order summary)
              // When switched to prepaid: reflects the online prepaid amount
              let displayedTotal = Number(ord.total_amount) || 0;
              if (isCod) {
                if (productSubtotal > 0 && displayedTotal <= productSubtotal) {
                  displayedTotal = productSubtotal + 49;
                } else if (displayedTotal <= 0 && productSubtotal > 0) {
                  displayedTotal = productSubtotal + 49;
                }
              } else if ((isPaid || isRefunded) && displayedTotal <= 0 && productSubtotal > 0) {
                displayedTotal = productSubtotal;
              }

              const refundableAmount = isPaid ? displayedTotal : advancePaid;

              return (
                <div
                  key={ord.id}
                  className="bg-white rounded-3xl border border-neutral-200/80 shadow-[0_4px_20px_rgba(0,0,0,0.03)] hover:shadow-[0_8px_30px_rgba(0,0,0,0.05)] transition-all p-4 sm:p-5 lg:p-6"
                >
                  {/* Header row */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-neutral-100 mb-3.5">
                    <div>
                      <span className="text-[10px] text-neutral-400 uppercase font-bold tracking-wider block">Order Reference</span>
                      <span className="font-mono text-xs sm:text-sm font-bold text-neutral-900">{ord.id}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-neutral-400 uppercase font-bold tracking-wider block">Date Placed</span>
                      <span className="text-xs text-neutral-600 font-medium">
                        {new Date(ord.created_at).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-neutral-400 uppercase font-bold tracking-wider block">Total Amount</span>
                      <span className="text-sm sm:text-base font-extrabold text-neutral-900">
                        ₹{displayedTotal.toLocaleString()}
                      </span>
                      {isRefunded ? (
                        <span className="text-[10px] text-purple-700 font-bold block">
                          Refunded to Source
                        </span>
                      ) : isCod ? (
                        <span className="text-[10px] text-neutral-500 font-medium block">
                          (₹{productSubtotal.toLocaleString()} + ₹49 COD)
                        </span>
                      ) : isPaid ? (
                        <span className="text-[10px] text-[#0B5D44] font-semibold block">
                          Prepaid Online
                        </span>
                      ) : null}
                    </div>
                    {/* Status Badges & Action Buttons */}
                    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                      {/* Status Badge */}
                      {getStatusBadge(isDelivered ? "delivered" : ord.order_status, ord.whatsapp_confirm_status)}

                      {/* Payment Method Badge */}
                      {isPaid ? (
                        <span className="inline-flex items-center justify-center gap-1.5 px-3 py-1 min-h-[34px] rounded-full text-[11px] sm:text-xs font-semibold bg-emerald-50 text-[#0B5D44] border border-emerald-200 whitespace-nowrap tracking-tight select-none">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#0B5D44] shrink-0" />
                          <span>Prepaid (Paid Online)</span>
                        </span>
                      ) : isRefunded ? (
                        <span className="inline-flex items-center justify-center gap-1.5 px-3 py-1 min-h-[34px] rounded-full text-[11px] sm:text-xs font-semibold bg-purple-50 text-purple-800 border border-purple-200 whitespace-nowrap tracking-tight select-none">
                          <span>Refunded</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center justify-center gap-1.5 px-3 py-1 min-h-[34px] rounded-full text-[11px] sm:text-xs font-semibold bg-neutral-100 text-neutral-800 border border-neutral-200/80 whitespace-nowrap tracking-tight select-none">
                          <ShoppingBag className="w-3.5 h-3.5 text-neutral-600 shrink-0" />
                          <span>Cash on Delivery</span>
                        </span>
                      )}

                      {/* Track Package Button */}
                      {ord.order_status !== "cancelled" && (
                        <Link
                          href={`/order-tracking?query=${encodeURIComponent(ord.id)}`}
                          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1 min-h-[34px] rounded-full text-[11px] sm:text-xs font-bold tracking-tight bg-white hover:bg-neutral-50 text-neutral-900 border border-neutral-300 shadow-2xs hover:border-neutral-400 transition-all hover:scale-[1.02] whitespace-nowrap"
                        >
                          <Truck className="w-3.5 h-3.5 shrink-0" />
                          <span>Track Package</span>
                        </Link>
                      )}

                      {/* Rate & Review Button (Delivered) */}
                      {isDelivered && (
                        <button
                          type="button"
                          onClick={() => handleOpenReviewModal(ord, rawItems[0])}
                          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1 min-h-[34px] rounded-full text-[11px] sm:text-xs font-bold tracking-tight bg-[#0B5D44] hover:bg-[#0B5D44] text-white shadow-xs transition-all hover:scale-[1.02] cursor-pointer whitespace-nowrap"
                        >
                          <Star className="w-3.5 h-3.5 fill-current shrink-0" />
                          <span>Rate & Review</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Completed Manual Refund Banner on Card */}
                  {isRefunded && (
                    <div className="mb-3.5 p-3 sm:p-3.5 rounded-2xl bg-purple-50 border border-purple-200 text-purple-950 flex items-start gap-2.5 shadow-xs">
                      <div className="w-8 h-8 rounded-full bg-purple-100 border border-purple-200 text-purple-700 flex items-center justify-center shrink-0">
                        <RotateCcw className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-extrabold text-purple-900">
                            Refund Completed (₹{Number(existingRefundReq?.paid_amount || displayedTotal).toLocaleString()})
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-200 text-purple-900">
                            {existingRefundReq?.upi_id ? `UPI: ${existingRefundReq.upi_id}` : "Transferred"}
                          </span>
                        </div>
                        <p className="text-[11px] text-purple-800 mt-0.5 leading-relaxed">
                          Your refund has been reviewed and transferred{existingRefundReq?.upi_id ? <> to <strong>{existingRefundReq.upi_id}</strong></> : ""}.
                          {existingRefundReq?.transaction_ref ? <> Reference: <strong className="font-mono">{existingRefundReq.transaction_ref}</strong>.</> : ""}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Manual Refund Request Section for Cancelled Paid Orders */}
                  {isCancelled && !isRefunded && hasRefundablePayment && (() => {
                    const productNames = rawItems
                      .map((it: any) => `${it.name || "Product"}${Number(it.quantity) > 1 ? ` (x${it.quantity})` : ""}`)
                      .join(", ");

                    if (existingRefundReq && existingRefundReq.status !== "rejected") {
                      const waShareUrl = buildRefundWhatsAppUrl({
                        displayOrderId: existingRefundReq.display_order_id || displayOrdId,
                        productNames,
                        customerName: ord.customer_name || "Customer",
                        cancellationReason: existingRefundReq.cancellation_reason,
                        upiId: existingRefundReq.upi_id,
                        amount: Number(existingRefundReq.paid_amount || refundableAmount),
                      });

                      return (
                        <div className="mb-3.5 p-3.5 sm:p-4 rounded-2xl bg-[#F3FAF7] border border-[#0B5D44]/25 text-[#0A2E22] shadow-xs">
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                            <div className="flex items-start gap-2.5 min-w-0">
                              <div className="w-8 h-8 rounded-full bg-[#E6F4EF] border border-[#0B5D44]/20 text-[#0B5D44] flex items-center justify-center shrink-0 mt-0.5">
                                <Clock className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-xs font-extrabold text-[#0A2E22]">
                                    {existingRefundReq.status === "approved"
                                      ? "Refund Approved — Transferring Shortly"
                                      : "Refund Request Under Review"}
                                  </span>
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E6F4EF] text-[#0B5D44] border border-[#0B5D44]/20">
                                    UPI: {existingRefundReq.upi_id}
                                  </span>
                                </div>
                                <p className="text-[11px] sm:text-xs text-neutral-700 mt-1 leading-relaxed">
                                  We have received your refund request for <strong>₹{Number(existingRefundReq.paid_amount || refundableAmount).toLocaleString()}</strong>. After verification and review, you will receive your refund within <strong>1–2 business days</strong>.
                                </p>
                                <div className="flex flex-wrap items-center gap-3 mt-2">
                                  <Link
                                    href="/return"
                                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0B5D44] hover:text-[#0A2E22] hover:underline"
                                  >
                                    <FileText className="w-3 h-3" />
                                    <span>View Refund Policy →</span>
                                  </Link>
                                  <a
                                    href={waShareUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-600 hover:text-[#0B5D44] hover:underline"
                                  >
                                    <MessageCircle className="w-3 h-3" />
                                    <span>Share on WhatsApp</span>
                                  </a>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div className="mb-3.5 p-3 sm:p-3.5 rounded-2xl bg-neutral-50 border border-neutral-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="text-xs text-neutral-700 leading-relaxed">
                          <span className="font-bold text-neutral-900 block">
                            Eligible for Refund (₹{refundableAmount.toLocaleString()})
                          </span>
                          {existingRefundReq?.status === "rejected" ? (
                            <span className="text-[11px] text-rose-700 font-medium block mt-0.5">
                              Previous request declined{existingRefundReq.admin_notes ? `: ${existingRefundReq.admin_notes}` : ""}. Please verify your UPI ID and submit again.
                            </span>
                          ) : (
                            <span className="text-[11px] text-neutral-500 block mt-0.5">
                              Submit your UPI ID to receive your refund after review within 1–2 business days.{" "}
                              <Link href="/return" className="text-[#0B5D44] font-semibold hover:underline">
                                Refund Policy
                              </Link>
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleOpenRefundModal(ord, rawItems, refundableAmount, displayOrdId)}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-[#0B5D44] hover:bg-[#0A2E22] text-white text-xs font-bold shadow-xs transition-all cursor-pointer shrink-0"
                        >
                          <Wallet className="w-3.5 h-3.5" />
                          <span>Refund Request</span>
                        </button>
                      </div>
                    );
                  })()}

                  {/* WhatsApp Verification Alert Banner on Card (Slim, Tap to Expand/Collapse) */}
                  {ord.whatsapp_confirm_status === "pending_whatsapp" && (() => {
                    const isExpanded = Boolean(expandedWarningCards[ord.id]);
                    const refundableAmount = isPaid ? displayedTotal : advancePaid;

              return (
                      <div
                        onClick={() => {
                          setExpandedWarningCards((prev) => ({
                            ...prev,
                            [ord.id]: !prev[ord.id],
                          }));
                        }}
                        className="mb-3 py-2 px-3 sm:px-3.5 rounded-xl sm:rounded-2xl bg-amber-50/70 border border-amber-200/80 text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-2xs cursor-pointer hover:bg-amber-100/40 transition-colors"
                        role="button"
                        tabIndex={0}
                        title="Click to view full instructions"
                      >
                        <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
                          <div className="w-6 h-6 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
                            <AlertTriangle className="w-3.5 h-3.5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-extrabold text-amber-950">
                                Please confirm your order in WhatsApp
                              </span>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-200/80 text-amber-900">
                                Action Required
                              </span>
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-900 bg-amber-100 hover:bg-amber-200 px-2 py-0.5 rounded-full ml-auto sm:ml-0 transition-colors">
                                {isExpanded ? (
                                  <>Less <ChevronUp className="w-3 h-3" /></>
                                ) : (
                                  <>Read full <ChevronDown className="w-3 h-3" /></>
                                )}
                              </span>
                            </div>
                            <p className={`text-[11px] text-amber-800 leading-snug mt-0.5 ${isExpanded ? "leading-relaxed" : "line-clamp-1 sm:line-clamp-none"}`}>
                              {isExpanded ? (
                                <>
                                  We sent a verification message to <strong>{ord.customer_phone || "your WhatsApp"}</strong> with interactive <strong>[Confirm Order]</strong> and <strong>[Cancel]</strong> buttons. Please tap <strong>Confirm Order</strong> in WhatsApp so our logistics team can generate your Delhivery courier tracking and dispatch your package immediately.
                                </>
                              ) : (
                                <>
                                  Tap <strong>Confirm Order</strong> sent to <strong>{ord.customer_phone || "your WhatsApp"}</strong> to dispatch.
                                </>
                              )}
                            </p>
                          </div>
                        </div>

                        <div
                          className="flex items-center gap-2 shrink-0 self-end sm:self-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {cancelPromptId === ord.id ? (
                            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 bg-white/95 p-1.5 sm:p-2 rounded-xl border border-rose-200 shadow-xs">
                              <div className="text-[11px] text-rose-900 text-left sm:text-right leading-tight max-w-[240px] sm:max-w-xs">
                                <span className="font-bold text-rose-950">Cancel Order? </span>
                                {isCod ? (
                                  <span className="text-amber-800 font-medium">
                                    Doorstep delivery and payment cancelled.
                                  </span>
                                ) : (
                                  <span className="text-emerald-800 font-medium">
                                    After cancelling, submit a Refund Request with your UPI ID (refunded in 1–2 business days after review).
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleCancelOrder(ord.id)}
                                  disabled={cancellingOrderId === ord.id}
                                  className="px-3 py-1 rounded-full text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 transition cursor-pointer shadow-xs"
                                >
                                  {cancellingOrderId === ord.id ? "Cancelling..." : "Confirm"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCancelPromptId(null);
                                    try {
                                      const url = new URL(window.location.href);
                                      url.searchParams.delete("cancelPrompt");
                                      url.searchParams.delete("cancel");
                                      window.history.replaceState({}, "", url.pathname + (url.search ? url.search : ""));
                                    } catch {}
                                  }}
                                  className="px-3 py-1 rounded-full text-xs font-semibold text-neutral-700 bg-white hover:bg-neutral-100 border border-neutral-200 transition cursor-pointer"
                                >
                                  Keep
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setCancelPromptId(ord.id)}
                              className="px-2.5 py-1 rounded-full text-[11px] sm:text-xs font-semibold text-rose-600 hover:text-white bg-rose-50 hover:bg-rose-600 border border-rose-200/80 hover:border-rose-600 transition-all cursor-pointer"
                            >
                              Cancel Order
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Direct customer cancellation banner for processing orders that are not pending WhatsApp */}
                  {ord.whatsapp_confirm_status !== "pending_whatsapp" &&
                    ord.whatsapp_confirm_status !== "cancelled" &&
                    ord.order_status !== "cancelled" &&
                    !isDelivered &&
                    !isShipped && (
                      <div className="mb-3 flex items-center justify-end">
                        {cancelPromptId === ord.id ? (
                          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 bg-rose-50/95 p-3 rounded-2xl border border-rose-200/80 w-full shadow-xs">
                            <div className="text-xs text-rose-900 leading-relaxed">
                              <span className="font-bold text-rose-950">Are you sure you want to cancel this order? </span>
                              {isCod ? (
                                <span className="block text-amber-900 font-medium text-[11px] mt-0.5">
                                  ⚠️ Doorstep parcel delivery will be cancelled. No payment will be collected.
                                </span>
                              ) : (
                                <span className="block text-emerald-900 font-medium text-[11px] mt-0.5">
                                  ✓ After cancellation, click Refund Request with your UPI ID to receive your refund within 1–2 business days after review.
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                              <button
                                type="button"
                                onClick={() => handleCancelOrder(ord.id)}
                                disabled={cancellingOrderId === ord.id}
                                className="px-3.5 py-1.5 rounded-full text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 transition-colors cursor-pointer shadow-xs"
                              >
                                {cancellingOrderId === ord.id ? "Cancelling..." : "Confirm Cancel"}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setCancelPromptId(null);
                                  try {
                                    const url = new URL(window.location.href);
                                    url.searchParams.delete("cancelPrompt");
                                    url.searchParams.delete("cancel");
                                    window.history.replaceState({}, "", url.pathname + (url.search ? url.search : ""));
                                  } catch {}
                                }}
                                className="px-3.5 py-1.5 rounded-full text-xs font-semibold text-neutral-700 bg-white hover:bg-neutral-100 border border-neutral-200 transition-colors cursor-pointer"
                              >
                                Keep Order
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center justify-end gap-3 w-full">
                            {isCod && !isPaid && (
                              <Link
                                href={`/checkout?mode=switch&orderId=${encodeURIComponent(ord.id)}`}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold bg-[#0B5D44] hover:bg-[#0A2E22] text-white shadow-xs transition-colors"
                              >
                                <span>Pay Now &amp; Save ₹49 →</span>
                              </Link>
                            )}
                            <button
                              type="button"
                              onClick={() => setCancelPromptId(ord.id)}
                              className="text-xs font-semibold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer"
                            >
                              Need to cancel? Click here
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                  {/* Pay Now button for shipped (not yet delivered) confirmed COD orders */}
                  {ord.whatsapp_confirm_status !== "pending_whatsapp" &&
                    ord.whatsapp_confirm_status !== "cancelled" &&
                    ord.order_status !== "cancelled" &&
                    !isDelivered &&
                    isShipped &&
                    isCod &&
                    !isPaid && (
                      <div className="mb-3 flex items-center justify-end">
                        <Link
                          href={`/checkout?mode=switch&orderId=${encodeURIComponent(ord.id)}`}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold bg-[#0B5D44] hover:bg-[#0A2E22] text-white shadow-xs transition-colors"
                        >
                          <span>Pay Now &amp; Save ₹49 →</span>
                        </Link>
                      </div>
                    )}

                  {/* Items list - 2 items per row in desktop view, 1 item per row if only 1 item */}
                  <div className={`grid gap-2.5 sm:gap-3 ${rawItems.length > 1 ? "grid-cols-1 md:grid-cols-2" : "grid-cols-1"}`}>
                    {rawItems.map((it: any, idx: number) => {
                      const itemKey = `${ord.id}_${it.product_id || it.name}`;
                      const hasReviewed = reviewedItems[itemKey];
                      const productTargetLink = `/products/${encodeURIComponent(it.product_id || it.name)}`;
                      const itemUnitPrice = Number(it.price || it.unit_price) || (productSubtotal > 0 ? 0 : Math.max(0, displayedTotal - (isCod ? 49 : 0)));
                      const itemQty = Number(it.quantity || 1);
                      const itemTotal = itemUnitPrice * itemQty;

                      const refundableAmount = isPaid ? displayedTotal : advancePaid;

              return (
                        <div
                          key={idx}
                          className="flex items-center justify-between gap-3 p-2.5 sm:p-3 rounded-2xl bg-neutral-50/70 border border-neutral-100/90 hover:bg-neutral-100/50 transition-colors"
                        >
                          <div className="flex items-center gap-3 flex-1 min-w-0">
                            {it.image ? (
                              <Link
                                href={productTargetLink}
                                className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-white border border-neutral-200/80 overflow-hidden shrink-0 group"
                              >
                                <Image
                                  src={it.image}
                                  alt={it.name}
                                  fill
                                  className="object-cover group-hover:scale-105 transition-transform"
                                />
                              </Link>
                            ) : (
                              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-neutral-200 flex items-center justify-center shrink-0">
                                <Package className="w-5 h-5 text-neutral-400" />
                              </div>
                            )}
                            <div className="flex-1 min-w-0">
                              <Link
                                href={productTargetLink}
                                className="text-xs sm:text-sm font-bold text-neutral-900 hover:text-[#0B5D44] transition-colors truncate block"
                                title={it.name}
                              >
                                {it.name}
                              </Link>
                              <p className="text-[11px] sm:text-xs text-neutral-500 mt-0.5">
                                Qty: {itemQty} × ₹{itemUnitPrice.toLocaleString()}
                              </p>
                              {((it as any).bundle_tier > 1 || (it as any).offer_label) && (
                                <span className="inline-flex items-center gap-1 mt-0.5 px-2 py-0.5 rounded-full text-[9px] sm:text-[10px] font-bold bg-[#E6F4EF] text-[#0C1412] border border-[#78B928]/30">
                                  <span>✨</span>
                                  <span>{(it as any).offer_label || `Buy ${itemQty} Save More`}</span>
                                </span>
                              )}

                              {/* Review & Rating Trigger on Delivered Product */}
                              {isDelivered ? (
                                <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenReviewModal(ord, it)}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] sm:text-[11px] font-bold transition-all shadow-xs cursor-pointer ${
                                      hasReviewed
                                        ? "bg-[#F0F8E6] text-[#0C1412] border border-[#78B928]/40 hover:bg-[#E8F4DA]"
                                        : "bg-[#0B5D44] text-white hover:bg-[#0B5D44] hover:scale-105"
                                    }`}
                                  >
                                    <Star className={`w-3 h-3 fill-current ${hasReviewed ? "text-[#0B5D44]" : "text-white"}`} />
                                    <span>
                                      {hasReviewed
                                        ? `✓ Reviewed (${hasReviewed.rating}★)`
                                        : "⭐ Review"}
                                    </span>
                                  </button>

                                  <Link
                                    href={`${productTargetLink}#reviews`}
                                    className="inline-flex items-center gap-0.5 text-[10px] font-bold text-neutral-500 hover:text-[#0B5D44] transition-colors"
                                  >
                                    <span>View</span>
                                    <ExternalLink className="w-2.5 h-2.5" />
                                  </Link>
                                </div>
                              ) : (
                                <span className="text-[10px] text-neutral-400 italic block mt-0.5">
                                  Review & rating option unlocks upon delivery
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="text-right shrink-0 pl-2">
                            <span className="font-extrabold text-xs sm:text-sm text-neutral-900 block">
                              ₹{itemTotal.toLocaleString()}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Order Summary Breakdown matching Checkout */}
                  <div className="mt-3.5 pt-2.5 border-t border-neutral-100 flex flex-col sm:flex-row sm:items-center justify-between text-xs text-neutral-600 gap-2 bg-neutral-50/80 px-3.5 py-2.5 rounded-xl border border-neutral-100/80">
                    <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-neutral-500 text-[11px] sm:text-xs">
                      <span>Items Subtotal: <strong className="text-neutral-900">₹{productSubtotal.toLocaleString()}</strong></span>
                      <span>•</span>
                      {isCod ? (
                        <span className="text-amber-800 font-semibold">
                          COD Delivery Fee: <strong>+₹49</strong>
                        </span>
                      ) : (
                        <span className="text-[#0B5D44] font-semibold">
                          Delivery: <strong>FREE (Saved ₹49)</strong>
                        </span>
                      )}
                      {isCod && Number((ord as any).advance_paid || 0) > 0 && (
                        <>
                          <span>•</span>
                          <span className="text-[#0B5D44] font-semibold">
                            Advance Paid: <strong>₹{Number((ord as any).advance_paid).toLocaleString()}</strong>
                          </span>
                        </>
                      )}
                      {ord.discount_amount && ord.discount_amount > 0 ? (
                        <>
                          <span>•</span>
                          <span className="text-[#0B5D44] font-semibold">
                            Prepaid Discount: <strong>-₹{ord.discount_amount}</strong>
                          </span>
                        </>
                      ) : null}
                    </div>
                    <div className="text-left sm:text-right font-bold text-neutral-900 text-xs sm:text-sm">
                      {isCod ? "Payable on Delivery:" : "Total Paid:"}{" "}
                      <span className={`text-sm sm:text-base font-extrabold ${isPaid ? "text-[#0B5D44]" : "text-neutral-900"}`}>
                        ₹{(isCod
                          ? Math.max(0, displayedTotal - Number((ord as any).advance_paid || 0))
                          : displayedTotal
                        ).toLocaleString()}
                      </span>
                    </div>
                  </div>

                  {/* Shipping address footer */}
                  <div className="mt-2.5 pt-2 border-t border-neutral-100 flex flex-col sm:flex-row justify-between text-[11px] text-neutral-500 gap-1">
                    <span className="truncate max-w-xl">
                      Ship to: {ord.shipping_address}
                      {ord.city ? `, ${ord.city}` : ""}
                    </span>
                    <span className="shrink-0">Payment: {isPaid ? "Prepaid (Paid Online)" : (ord.payment_method || "Cash on Delivery")}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ========================================================
          MODAL: RATE & REVIEW DELIVERED PRODUCT
         ======================================================== */}
      {reviewModalItem && (
        <div 
          data-lenis-prevent
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 md:p-6 bg-slate-900/60 backdrop-blur-xs overflow-hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setReviewModalItem(null);
          }}
        >
          <div 
            data-lenis-prevent
            className="bg-white rounded-3xl max-w-lg md:max-w-4xl w-full max-h-[92vh] sm:max-h-[88vh] flex flex-col min-h-0 overflow-hidden shadow-2xl animate-scaleIn border border-gray-100"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between shrink-0 bg-white">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-gray-900">Ratings & Reviews</h3>
                <p className="text-xs text-gray-500">Order #{reviewModalItem.orderId} • Verified Delivery</p>
              </div>
              <button
                onClick={() => setReviewModalItem(null)}
                className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
                title="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body: Split into Left Guidelines (Desktop Only) and Right Form */}
            <div className="flex flex-col md:flex-row flex-1 min-h-0 overflow-hidden">
              {/* Left Column: Flipkart-style "What makes a good review" (DESKTOP ONLY) */}
              <aside 
                data-lenis-prevent
                className="hidden md:flex flex-col w-72 lg:w-80 shrink-0 border-r border-gray-100 bg-[#FAFBFD] p-6 overflow-y-auto min-h-0 overscroll-contain space-y-6 text-left select-none"
              >
                <div>
                  <h4 className="text-sm font-bold text-gray-900 tracking-tight">
                    What makes a good review
                  </h4>
                  <div className="w-8 h-0.5 bg-[#0B5D44] rounded-full mt-2" />
                </div>

                <div className="space-y-6 text-xs">
                  {/* Section 1 */}
                  <div className="space-y-1.5">
                    <h5 className="font-bold text-gray-900 text-xs">
                      Have you used this product?
                    </h5>
                    <p className="text-gray-500 leading-relaxed text-[11px]">
                      Your review should be about your experience with the product.
                    </p>
                  </div>

                  <div className="border-t border-gray-100" />

                  {/* Section 2 */}
                  <div className="space-y-1.5">
                    <h5 className="font-bold text-gray-900 text-xs">
                      Why review a product?
                    </h5>
                    <p className="text-gray-500 leading-relaxed text-[11px]">
                      Your valuable feedback will help fellow shoppers decide!
                    </p>
                  </div>

                  <div className="border-t border-gray-100" />

                  {/* Section 3 */}
                  <div className="space-y-1.5">
                    <h5 className="font-bold text-gray-900 text-xs">
                      How to review a product?
                    </h5>
                    <p className="text-gray-500 leading-relaxed text-[11px]">
                      Your review should include facts. An honest opinion is always appreciated. If you have an issue with the product or service please contact us from the help centre.
                    </p>
                  </div>
                </div>

                {/* Verified Buyer Note */}
                <div className="mt-auto pt-4 border-t border-gray-100">
                  <div className="p-3 bg-white rounded-xl border border-gray-200/80 shadow-2xs space-y-1">
                    <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Verified Buyer Badge
                    </span>
                    <p className="text-[10px] text-gray-500 leading-normal">
                      Your review will appear with a Verified Buyer badge on this product's page.
                    </p>
                  </div>
                </div>
              </aside>

              {/* Right Column: Review Submission Form */}
              <div 
                data-lenis-prevent
                className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-white"
                style={{ WebkitOverflowScrolling: "touch" }}
              >
                <form onSubmit={handleSubmitReview} className="p-6 space-y-4">
                  {reviewSuccess ? (
                    <div className="py-10 text-center space-y-4">
                      <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-inner">
                        <CheckCircle2 className="w-8 h-8" />
                      </div>
                      <div>
                        <h4 className="text-lg font-bold text-gray-900">Thank You! Review Published</h4>
                        <p className="text-xs text-gray-500 mt-1 max-w-xs mx-auto">
                          Your rating and photos are now live on this product's individual page.
                        </p>
                      </div>

                      <div className="pt-3 flex flex-col sm:flex-row items-center justify-center gap-2">
                        <Link
                          href={`/products/${encodeURIComponent(reviewModalItem.product_id)}#reviews`}
                          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#111111] text-white text-xs font-bold hover:bg-[#0B5D44] transition-colors"
                        >
                          <span>View on Product Page</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => setReviewModalItem(null)}
                          className="w-full sm:w-auto px-5 py-2.5 rounded-full text-xs font-bold text-gray-600 hover:bg-gray-100 cursor-pointer"
                        >
                          Close
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* Product Overview Card */}
                      <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-2xl border border-gray-100">
                        {reviewModalItem.product_image && (
                          <div className="relative w-14 h-14 rounded-xl overflow-hidden bg-white border border-gray-200 shrink-0">
                            <Image
                              src={reviewModalItem.product_image}
                              alt={reviewModalItem.product_name}
                              fill
                              className="object-cover"
                            />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-gray-900 truncate">
                            {reviewModalItem.product_name}
                          </p>
                          <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-1 mt-0.5">
                            <CheckCircle2 className="w-3 h-3" /> Verified Purchase Delivered
                          </span>
                        </div>
                      </div>

                      {/* 5-Star Rating Selector */}
                      <div className="text-center py-3 bg-amber-50/60 rounded-2xl border border-amber-200/80">
                        <label className="block text-xs font-bold text-gray-800 mb-1.5">
                          How was your experience? *
                        </label>
                        <div className="flex items-center justify-center gap-2">
                          {[1, 2, 3, 4, 5].map((star) => {
                            const activeStar = (hoverRating || reviewRating) >= star;
                            return (
                              <button
                                key={star}
                                type="button"
                                onMouseEnter={() => setHoverRating(star)}
                                onMouseLeave={() => setHoverRating(0)}
                                onClick={() => setReviewRating(star)}
                                className="p-1 cursor-pointer transition-transform hover:scale-125 focus:outline-none"
                              >
                                <Star
                                  className={`w-8 h-8 ${
                                    activeStar ? "text-amber-400 fill-current" : "text-gray-300"
                                  }`}
                                />
                              </button>
                            );
                          })}
                        </div>
                        <span className="text-[11px] font-bold text-amber-800 mt-1 block">
                          {reviewRating === 5
                            ? "5 - Excellent / Loved it! ⭐⭐⭐⭐⭐"
                            : reviewRating === 4
                            ? "4 - Very Good / High Quality ⭐⭐⭐⭐"
                            : reviewRating === 3
                            ? "3 - Average ⭐⭐⭐"
                            : reviewRating === 2
                            ? "2 - Below Average ⭐⭐"
                            : "1 - Poor ⭐"}
                        </span>
                      </div>

                      {/* Review Title */}
                      <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1">
                          Headline / Title
                        </label>
                        <input
                          type="text"
                          value={reviewTitle}
                          onChange={(e) => setReviewTitle(e.target.value)}
                          placeholder="e.g. Excellent build quality, exactly as described!"
                          className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-900 focus:outline-none focus:border-[#0B5D44]"
                        />
                      </div>

                      {/* Detailed Comment */}
                      <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1">
                          Your Honest Review *
                        </label>
                        <textarea
                          required
                          rows={3}
                          value={reviewComment}
                          onChange={(e) => setReviewComment(e.target.value)}
                          placeholder="Tell future buyers what you liked about this item (quality, packaging, delivery speed, usefulness)..."
                          className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 focus:outline-none focus:border-[#0B5D44]"
                        />
                      </div>

                      {/* Upload Customer Photos */}
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-xs font-bold text-gray-700">
                            Upload Photos & Images (Optional)
                          </label>
                          <span className="text-[10px] text-gray-400">Multiple files allowed</span>
                        </div>

                        <label className="cursor-pointer border-2 border-dashed border-gray-200 hover:border-[#0B5D44] bg-gray-50 hover:bg-[#F0F8E6]/50 rounded-2xl p-4 flex flex-col items-center justify-center transition-all">
                          <Camera className="w-6 h-6 text-gray-400 mb-1" />
                          <span className="text-xs font-bold text-gray-700">Click to upload product pictures</span>
                          <span className="text-[10px] text-gray-400">PNG, JPG, WebP formats</span>
                          <input
                            type="file"
                            multiple
                            accept="image/*"
                            className="hidden"
                            onChange={handlePhotoUpload}
                          />
                        </label>

                        {/* Previews with remove X button */}
                        {reviewPhotos.length > 0 && (
                          <div className="flex flex-wrap gap-2 mt-2.5">
                            {reviewPhotos.map((photo, i) => (
                              <div
                                key={i}
                                className="relative w-16 h-16 rounded-xl overflow-hidden border border-gray-200 group shadow-xs"
                              >
                                <img src={photo} alt="Upload preview" className="w-full h-full object-cover" />
                                <button
                                  type="button"
                                  onClick={() => removePhoto(i)}
                                  className="absolute top-1 right-1 p-0.5 rounded-full bg-black/60 text-white hover:bg-rose-600 transition-colors cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Reviewer Display Name */}
                      <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1">
                          Display Name on Review
                        </label>
                        <input
                          type="text"
                          value={reviewerName}
                          onChange={(e) => setReviewerName(e.target.value)}
                          placeholder="e.g. Rahul M."
                          className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-900 focus:outline-none focus:border-[#0B5D44]"
                        />
                      </div>

                      {/* Actions */}
                      <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setReviewModalItem(null)}
                          className="px-4 py-2 rounded-xl text-xs font-bold text-gray-600 hover:bg-gray-100 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={submittingReview || !reviewComment.trim()}
                          className="px-6 py-2.5 rounded-full text-xs font-bold text-white bg-[#111111] hover:bg-black disabled:opacity-50 transition-all cursor-pointer shadow-sm hover:scale-105"
                        >
                          {submittingReview ? "Submitting Review..." : "Submit Verified Review"}
                        </button>
                      </div>
                    </>
                  )}
                </form>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Manual Refund Request Popup Modal */}
      {refundModalOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => !submittingRefund && setRefundModalOrder(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="vittal-refund-modal-title"
        >
          <div
            className="bg-white rounded-3xl max-w-md w-full border border-neutral-200/90 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="bg-gradient-to-r from-[#0A2E22] via-[#0B221A] to-[#0A2E22] px-6 py-5 text-white relative overflow-hidden">
              <div className="absolute -right-6 -top-6 w-28 h-28 rounded-full bg-[#0B5D44]/40 blur-xl pointer-events-none" />
              <div className="flex items-start justify-between gap-3 relative z-10">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#0B5D44]/60 border border-[#34D399]/35 flex items-center justify-center text-[#6EE7B7] shrink-0 shadow-inner">
                    <Wallet className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/10 text-[#A7F3D0] border border-white/15 mb-1">
                      Manual UPI Refund
                    </span>
                    <h3 id="vittal-refund-modal-title" className="text-base sm:text-lg font-bold tracking-tight text-white">
                      Request Order Refund
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => !submittingRefund && setRefundModalOrder(null)}
                  className="p-1.5 rounded-full text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  aria-label="Close modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <form onSubmit={handleSubmitRefundRequest} className="p-6 space-y-4">
              {/* Order Summary Pill */}
              <div className="p-3.5 rounded-2xl bg-neutral-50 border border-neutral-200/80 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-neutral-500 font-semibold">Order ID</span>
                  <span className="font-mono font-bold text-neutral-900">
                    {refundModalOrder.displayOrderId}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-neutral-500 font-semibold shrink-0">Product</span>
                  <span className="font-semibold text-neutral-800 truncate text-right">
                    {refundModalOrder.items
                      .map((it) => `${it.name || "Product"}${Number(it.quantity) > 1 ? ` ×${it.quantity}` : ""}`)
                      .join(", ")}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-neutral-200/70">
                  <span className="text-neutral-500 font-semibold">Refund Amount</span>
                  <span className="font-extrabold text-[#0B5D44] text-sm">
                    ₹{refundModalOrder.refundableAmount.toLocaleString("en-IN")}
                  </span>
                </div>
              </div>

              {refundError && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                  <span>{refundError}</span>
                </div>
              )}

              {/* UPI ID (Required) */}
              <div>
                <label className="block text-xs font-bold text-neutral-800 mb-1.5">
                  UPI ID <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={refundUpiId}
                  onChange={(e) => setRefundUpiId(e.target.value)}
                  placeholder="e.g. yourname@okaxis or 9876543210@ybl"
                  className="w-full px-3.5 py-2.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs sm:text-sm font-semibold text-neutral-900 focus:outline-none focus:border-[#0B5D44] focus:ring-2 focus:ring-[#0B5D44]/20"
                />
                <p className="text-[11px] text-neutral-500 mt-1">
                  Enter the active UPI ID where you want to receive the refund.
                </p>
              </div>

              {/* Cancellation Reason (Optional) */}
              <div>
                <label className="block text-xs font-bold text-neutral-800 mb-1.5">
                  Cancellation Reason <span className="text-neutral-400 font-medium">(Optional)</span>
                </label>
                <textarea
                  rows={2}
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  placeholder="Optional: Share your reason for cancellation..."
                  className="w-full px-3.5 py-2.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs sm:text-sm text-neutral-800 focus:outline-none focus:border-[#0B5D44] focus:ring-2 focus:ring-[#0B5D44]/20 resize-none"
                />
              </div>

              <div className="p-3 rounded-2xl bg-[#F0F8E6] border border-[#78B928]/30 text-[11px] text-[#0C1412] leading-relaxed">
                After submitting, you&apos;ll also be redirected to WhatsApp with your details attached. Refunds are reviewed and transferred within <strong>1–2 business days</strong>.{" "}
                <Link href="/return" className="font-bold text-[#0B5D44] underline">
                  Refund Policy
                </Link>
              </div>

              <div className="pt-1 flex flex-col-reverse sm:flex-row items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setRefundModalOrder(null)}
                  disabled={submittingRefund}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-full text-xs font-bold text-neutral-700 bg-neutral-100 hover:bg-neutral-200 transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingRefund}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-6 py-2.5 rounded-full text-xs font-bold text-white bg-[#0B5D44] hover:bg-[#0A2E22] shadow-sm transition-all cursor-pointer disabled:opacity-60"
                >
                  {submittingRefund ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Submitting...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>Send Request</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Custom Vittal Lifestyle Branded Alert Notification Modal */}
      {orderAlert && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => setOrderAlert(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="vittal-order-alert-title"
        >
          <div
            className="bg-white rounded-3xl max-w-md w-full border border-neutral-200/90 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {orderAlert.type === "dispatched" ? (
              <div className="bg-gradient-to-r from-[#0A2E22] via-[#0B221A] to-[#0A2E22] px-6 py-5 text-white relative overflow-hidden">
                <div className="absolute -right-6 -top-6 w-28 h-28 rounded-full bg-[#0B5D44]/40 blur-xl pointer-events-none" />
                <div className="flex items-start justify-between gap-3 relative z-10">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-[#0B5D44]/60 border border-[#34D399]/35 flex items-center justify-center text-[#6EE7B7] shrink-0 shadow-inner">
                      <Truck className="w-5 h-5" />
                    </div>
                    <div>
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/10 text-[#A7F3D0] border border-white/15 mb-1">
                        Shipment In Progress
                      </span>
                      <h3 id="vittal-order-alert-title" className="text-base sm:text-lg font-bold tracking-tight text-white">
                        {orderAlert.title}
                      </h3>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOrderAlert(null)}
                    className="p-1.5 rounded-full text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                    aria-label="Close alert"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-rose-50/90 border-b border-rose-100 px-6 py-5 relative">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-rose-100 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
                      <AlertTriangle className="w-5 h-5" />
                    </div>
                    <div>
                      <span className="inline-flex items-center text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200 mb-1">
                        Order Notice
                      </span>
                      <h3 id="vittal-order-alert-title" className="text-base sm:text-lg font-bold tracking-tight text-rose-950">
                        {orderAlert.title}
                      </h3>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOrderAlert(null)}
                    className="p-1.5 rounded-full text-rose-500 hover:text-rose-800 hover:bg-rose-100 transition-colors cursor-pointer"
                    aria-label="Close alert"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            <div className="p-6 space-y-4">
              {orderAlert.orderId && (
                <div className="flex items-center justify-between px-3.5 py-2.5 rounded-2xl bg-neutral-50 border border-neutral-200/80">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                    Order Reference
                  </span>
                  <span className="font-mono text-xs font-bold text-neutral-900">
                    {orderAlert.orderId}
                  </span>
                </div>
              )}

              <p className="text-sm text-neutral-700 leading-relaxed font-medium">
                {orderAlert.message}
              </p>

              {orderAlert.type === "dispatched" && (
                <div className="p-3.5 rounded-2xl bg-[#F0F8E6] border border-[#78B928]/30 text-[12px] text-[#0C1412] leading-relaxed">
                  Once your package is handed over to our courier partner, online cancellation is locked. You can track real-time transit updates below.
                </div>
              )}

              <div className="pt-2 flex flex-col-reverse sm:flex-row items-center justify-end gap-2.5">
                {orderAlert.type === "dispatched" && orderAlert.orderId && (
                  <Link
                    href={`/order-tracking?query=${encodeURIComponent(orderAlert.orderId)}`}
                    onClick={() => setOrderAlert(null)}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full text-xs font-bold text-[#0B5D44] bg-[#E6F4EF] hover:bg-[#d5ece4] border border-[#0B5D44]/20 transition-colors"
                  >
                    <Truck className="w-3.5 h-3.5" />
                    <span>Track Package</span>
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => setOrderAlert(null)}
                  className="w-full sm:w-auto inline-flex items-center justify-center px-6 py-2.5 rounded-full text-xs font-bold text-white bg-[#0B5D44] hover:bg-[#0A2E22] shadow-sm transition-all cursor-pointer"
                >
                  Got It
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}

export default function OrdersPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8F9FA] text-neutral-900 font-mograph">
          <Navbar />
          <div className="max-w-[1600px] mx-auto px-4 sm:px-6 pt-24 pb-16 text-center text-sm text-neutral-500">
            Loading your orders...
          </div>
          <Footer />
        </div>
      }
    >
      <OrdersPageContent />
    </Suspense>
  );
}
