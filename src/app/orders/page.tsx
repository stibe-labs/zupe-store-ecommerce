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
  FileCheck2,
  Zap,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { useAuth } from "@/context/AuthContext";
import { OrderRecord, OrderItem } from "@/lib/orderStore";
import { siteConfig } from "@/config/siteConfig";

interface CustomerRefundRequest {
  id: string;
  order_id: string;
  display_order_id: string | null;
  paid_amount: number;
  upi_id: string;
  cancellation_reason: string | null;
  status: "pending" | "under_review" | "approved" | "refunded" | "rejected";
  admin_notes: string | null;
  transaction_ref: string | null;
  created_at: string;
  reviewed_at: string | null;
}

const UPI_ID_REGEX = /^[\w.\-]{2,}@[a-zA-Z]{2,}$/;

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
        if (targetOrd.order_status === "cancelled" || targetOrd.whatsapp_confirm_status === "cancelled") {
          // If the target order is already cancelled, clear the parameter from URL so it doesn't linger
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

  // Refund Request State
  const [refundRequestsMap, setRefundRequestsMap] = useState<Record<string, CustomerRefundRequest>>({});
  const [refundModalOrder, setRefundModalOrder] = useState<{
    order: OrderRecord;
    refundableAmount: number;
  } | null>(null);
  const [refundUpiId, setRefundUpiId] = useState<string>("");
  const [refundReason, setRefundReason] = useState<string>("");
  const [refundSubmitting, setRefundSubmitting] = useState<boolean>(false);
  const [refundError, setRefundError] = useState<string | null>(null);
  const [switchingOrderId, setSwitchingOrderId] = useState<string | null>(null);

  // Lock background body and HTML scroll when review or refund modal is open
  useEffect(() => {
    if (reviewModalItem || refundModalOrder) {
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
  }, [reviewModalItem, refundModalOrder]);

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
                (newOrd.whatsapp_confirm_status === "confirmed" ||
                  newOrd.order_status === "processing" ||
                  (newOrd as any).status === "Processing") &&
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

          // Also refresh refund requests for fetched orders
          try {
            const idsToQuery = Array.from(
              new Set(
                data.orders.flatMap((o: any) =>
                  [o.id, o.shopify_order_id].filter(Boolean)
                )
              )
            );
            if (idsToQuery.length > 0) {
              const rrRes = await fetch(
                `/api/refund-requests?orderIds=${encodeURIComponent(idsToQuery.join(","))}`,
                { cache: "no-store" }
              );
              const rrData = await rrRes.json();
              if (rrData.success && Array.isArray(rrData.requests)) {
                const nextMap: Record<string, CustomerRefundRequest> = {};
                for (const reqItem of rrData.requests as CustomerRefundRequest[]) {
                  if (reqItem.order_id && !nextMap[reqItem.order_id]) {
                    nextMap[reqItem.order_id] = reqItem;
                  }
                  if (reqItem.display_order_id && !nextMap[reqItem.display_order_id]) {
                    nextMap[reqItem.display_order_id] = reqItem;
                  }
                }
                setRefundRequestsMap(nextMap);
              }
            }
          } catch (rrErr) {
            console.warn("Failed to fetch refund requests:", rrErr);
          }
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
        alert(data.error || "Failed to cancel order.");
      }
    } catch (e: any) {
      alert(e.message || "Network error while cancelling order.");
    } finally {
      setCancellingOrderId(null);
    }
  };

  const loadRazorpayScript = (): Promise<boolean> => {
    return new Promise((resolve) => {
      if (typeof window !== "undefined" && (window as any).Razorpay) {
        resolve(true);
        return;
      }
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  const handleSwitchToPrepaid = async (ord: OrderRecord) => {
    setSwitchingOrderId(ord.id);
    try {
      const isScriptLoaded = await loadRazorpayScript();
      if (!isScriptLoaded) {
        alert("Could not load Razorpay checkout. Please check your internet connection.");
        setSwitchingOrderId(null);
        return;
      }

      const res = await fetch("/api/orders/switch-to-prepaid", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: ord.id }),
      });
      const data = await res.json();

      if (!res.ok || !data.success || !data.razorpay_order_id) {
        alert(data.error || "Failed to initialize online payment.");
        setSwitchingOrderId(null);
        return;
      }

      const payableAmount = Number(data.amount || 0);

      const options = {
        key: data.key_id,
        amount: Math.round(payableAmount * 100),
        currency: "INR",
        name: siteConfig.name,
        description: `Order ${ord.id} - Switch to Prepaid (Save ₹49)`,
        image: siteConfig.logoUrl,
        order_id: data.razorpay_order_id,
        prefill: {
          name: ord.customer_name || user?.name || "",
          email: ord.customer_email || user?.email || "",
          contact: (ord.customer_phone || user?.phone || "").replace(/\D/g, "").slice(-10),
          method: "upi",
        },
        theme: {
          color: "#061B2B",
          backdrop_color: "rgba(17, 17, 17, 0.7)",
        },
        modal: {
          ondismiss: () => {
            setSwitchingOrderId(null);
          },
        },
        handler: async (response: any) => {
          try {
            const verifyRes = await fetch("/api/razorpay/verify-payment", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                order_payload: {
                  is_cod_switch: true,
                  existing_order_id: ord.id,
                  discounted_amount: payableAmount,
                  advance_paid: Number((ord as any).advance_paid ?? (ord as any).advance_amount ?? 0),
                  customer_name: ord.customer_name,
                  customer_phone: ord.customer_phone,
                  items: ord.items,
                },
              }),
            });
            const verifyData = await verifyRes.json();
            if (verifyRes.ok && verifyData.success) {
              setOrders((prev) =>
                prev.map((o) =>
                  o.id === ord.id
                    ? {
                        ...o,
                        payment_method: "Prepaid",
                        payment_status: "paid",
                        total_amount: payableAmount,
                        discount_amount: Number(o.discount_amount || 0) + 49,
                        whatsapp_confirm_status: "confirmed",
                      }
                    : o
                )
              );
              setCancelSuccessMsg(
                `Order ${ord.id} switched to Prepaid! Paid ₹${payableAmount.toLocaleString("en-IN")} online and saved ₹49 COD fee.`
              );
              fetchOrders(true);
            } else {
              alert(verifyData.error || "Payment verification failed. Please contact support.");
            }
          } catch (vErr: any) {
            alert(vErr?.message || "Network error while verifying payment.");
          } finally {
            setSwitchingOrderId(null);
          }
        },
      };

      const rzp = new (window as any).Razorpay(options);
      rzp.on("payment.failed", (resp: any) => {
        setSwitchingOrderId(null);
        alert(resp?.error?.description || "Payment failed. Please try again.");
      });
      rzp.open();
    } catch (err: any) {
      alert(err?.message || "Failed to start online payment.");
      setSwitchingOrderId(null);
    }
  };

  const handleOpenRefundModal = (order: OrderRecord, refundableAmount: number) => {
    setRefundModalOrder({ order, refundableAmount });
    setRefundUpiId("");
    setRefundReason("");
    setRefundError(null);
  };

  const handleSubmitRefundRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundModalOrder) return;

    const cleanUpi = refundUpiId.trim();
    if (!cleanUpi) {
      setRefundError("Please enter your UPI ID to receive your refund.");
      return;
    }
    if (!UPI_ID_REGEX.test(cleanUpi)) {
      setRefundError("Invalid UPI ID format. Example: name@okaxis or 9876543210@ybl");
      return;
    }

    setRefundSubmitting(true);
    setRefundError(null);
    try {
      const res = await fetch("/api/refund-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: refundModalOrder.order.id,
          upiId: cleanUpi,
          reason: refundReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setRefundError(data.error || "Failed to submit refund request.");
        if (data.request) {
          setRefundRequestsMap((prev) => ({
            ...prev,
            [refundModalOrder.order.id]: data.request,
            ...(data.request.display_order_id
              ? { [data.request.display_order_id]: data.request }
              : {}),
          }));
        }
        return;
      }

      const createdReq: CustomerRefundRequest = data.request;
      setRefundRequestsMap((prev) => ({
        ...prev,
        [refundModalOrder.order.id]: createdReq,
        ...((refundModalOrder.order as any).shopify_order_id
          ? { [(refundModalOrder.order as any).shopify_order_id]: createdReq }
          : {}),
        [createdReq.order_id]: createdReq,
        ...(createdReq.display_order_id
          ? { [createdReq.display_order_id]: createdReq }
          : {}),
      }));

      // Build complete WhatsApp refund message and open WhatsApp in parallel
      const targetOrd = refundModalOrder.order;
      const ordItems: any[] = Array.isArray(targetOrd.items) ? targetOrd.items : [];
      const itemsText = ordItems
        .map(
          (it: any) =>
            `• ${it.name || it.product_name || "Product"} (Qty: ${it.quantity || 1}) - ₹${Number(
              it.price ?? it.unit_price ?? 0
            ).toLocaleString("en-IN")}`
        )
        .join("\n");
      const reasonText = refundReason.trim();
      const waMessage = [
        `*Refund Request — ${siteConfig.name}*`,
        ``,
        `*Order ID:* ${createdReq.display_order_id || createdReq.order_id}`,
        `*Customer:* ${targetOrd.customer_name || user?.name || "Customer"}`,
        `*Phone:* ${targetOrd.customer_phone || user?.phone || "N/A"}`,
        `*Payment Mode:* ${targetOrd.payment_method || "Prepaid"}`,
        `*Refund Amount:* ₹${Number(
          createdReq.paid_amount || refundModalOrder.refundableAmount || 0
        ).toLocaleString("en-IN")}`,
        `*UPI ID:* ${cleanUpi}`,
        reasonText ? `*Cancellation Reason:* ${reasonText}` : null,
        itemsText ? `\n*Order Items:*\n${itemsText}` : null,
        ``,
        `Please process this refund request. Thank you!`,
      ]
        .filter((line) => line !== null)
        .join("\n");

      try {
        window.open(
          `https://wa.me/${siteConfig.whatsappNumber}?text=${encodeURIComponent(waMessage)}`,
          "_blank",
          "noopener,noreferrer"
        );
      } catch {}

      setRefundModalOrder(null);
      setCancelSuccessMsg(
        `Refund request submitted for ${createdReq.display_order_id || createdReq.order_id}. Our team will transfer ₹${Number(createdReq.paid_amount || 0).toLocaleString("en-IN")} to ${createdReq.upi_id} within 1–2 business days.`
      );
    } catch (err: any) {
      setRefundError(err.message || "Network error while submitting refund request.");
    } finally {
      setRefundSubmitting(false);
    }
  };

  const getStatusBadge = (status: OrderRecord["order_status"], waStatus?: string) => {
    if (waStatus === "cancelled" || status === "cancelled") {
      return (
        <span className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 min-h-[34px] sm:min-h-[36px] rounded-lg text-[10.5px] sm:text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200/80 whitespace-nowrap w-full sm:w-auto tracking-tight select-none">
          <XCircle className="w-3.5 h-3.5 shrink-0" />
          <span>Cancelled</span>
        </span>
      );
    }

    if (waStatus === "pending_whatsapp") {
      return (
        <span
          className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 min-h-[34px] sm:min-h-[36px] rounded-lg text-[10px] sm:text-[11px] font-semibold bg-amber-50 text-amber-900 border border-amber-300/80 w-full sm:w-auto tracking-tight transition-all duration-200 hover:border-amber-400 select-none cursor-default leading-tight text-center"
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
          <span className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 min-h-[42px] sm:min-h-[44px] rounded-xl text-[10px] sm:text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/80 whitespace-nowrap w-full sm:w-auto tracking-tight select-none">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>Delivered</span>
          </span>
        );
      case "shipped":
        return (
          <span className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 min-h-[42px] sm:min-h-[44px] rounded-xl text-[10px] sm:text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200/80 whitespace-nowrap w-full sm:w-auto tracking-tight select-none">
            <Truck className="w-3.5 h-3.5 shrink-0" />
            <span>In Transit</span>
          </span>
        );
      case "processing":
      default:
        return (
          <span className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 min-h-[42px] sm:min-h-[44px] rounded-xl text-[10px] sm:text-[11px] font-semibold bg-[#CFEAF9]/55 text-[#061B2B] border border-[#27AAE1]/30 whitespace-nowrap w-full sm:w-auto tracking-tight select-none">
            <Clock className="w-3.5 h-3.5 shrink-0 text-[#27AAE1]" />
            <span>Processing</span>
          </span>
        );
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7FA] text-[#171C24] flex flex-col justify-between font-sans">
      <Navbar />

      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 pt-5 sm:pt-7 pb-12 flex-1 w-full">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-200">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold font-display text-[#061B2B] tracking-tight whitespace-nowrap">
              My Orders
            </h1>
            <p className="text-[11px] sm:text-xs text-slate-600 mt-0.5">
              Track packages, check shipping updates, rate &amp; review delivered purchases
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => fetchOrders(false)}
              disabled={loading || isSilentSyncing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#061B2B] bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition shadow-xs disabled:opacity-60 cursor-pointer"
              title="Refresh order statuses"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  loading || isSilentSyncing ? "animate-spin text-[#27AAE1]" : "text-slate-700"
                }`}
              />
              <span>{isSilentSyncing ? "Syncing..." : "Refresh"}</span>
            </button>

            {!isAuthenticated && (
              <Link
                href="/signin?redirect=/orders&notice=Please sign in to view and track your orders"
                className="text-xs font-semibold text-[#27AAE1] hover:underline ml-1"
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
            className="mb-4 py-2.5 px-3 sm:px-4 rounded-xl bg-emerald-50 border border-emerald-200/90 text-emerald-950 flex items-start justify-between gap-2.5 shadow-xs animate-in fade-in slide-in-from-top-1 duration-200 cursor-pointer hover:bg-emerald-100/40 transition-colors"
            role="button"
            tabIndex={0}
            title="Click to expand/collapse message"
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-semibold text-xs text-emerald-950">🎉 Order Confirmed via WhatsApp!</span>
                  <span className="text-[10px] font-mono font-semibold text-emerald-800 bg-emerald-100/90 px-1.5 py-0.5 rounded break-all">
                    #{activeConfirmBannerId}
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-emerald-700 bg-emerald-100/70 hover:bg-emerald-200/70 px-1.5 py-0.5 rounded ml-auto sm:ml-0 transition-colors">
                    {isConfirmBannerExpanded ? (
                      <>Less <ChevronUp className="w-3 h-3" /></>
                    ) : (
                      <>Details <ChevronDown className="w-3 h-3" /></>
                    )}
                  </span>
                </div>
                <p className={`text-[11px] text-emerald-800 mt-1 leading-relaxed ${isConfirmBannerExpanded ? "line-clamp-none" : "line-clamp-1 sm:line-clamp-none"}`}>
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
              className="text-emerald-700 hover:text-emerald-950 p-1 rounded-lg hover:bg-emerald-100/80 transition shrink-0 cursor-pointer ml-1"
              aria-label="Dismiss banner"
              title="Close notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Banner: Order Cancelled via WhatsApp Link */}
        {cancelledOrderId && (
          <div className="mb-6 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 flex items-start gap-3 shadow-xs">
            <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-semibold text-sm">Order Cancelled as Requested</p>
              <p className="text-xs text-rose-700 mt-0.5">
                Order <strong>#{cancelledOrderId}</strong> has been cancelled. All reserved items have been restocked, and no further charges or dispatch will occur.
              </p>
            </div>
          </div>
        )}

        {/* Banner: Notice / Link Already Processed */}
        {noticeCode === "already_processed" && (
          <div className="mb-6 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-3 shadow-xs">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-semibold text-sm">Notice: Verification Link Already Used</p>
              <p className="text-xs text-amber-700 mt-0.5">
                This WhatsApp action link was already processed. The status of your order below reflects the recorded decision.
              </p>
            </div>
          </div>
        )}

        {/* Banner: Direct cancellation success message */}
        {cancelSuccessMsg && (
          <div className="mb-6 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 flex items-start justify-between gap-3 shadow-xs">
            <div className="flex items-start gap-3">
              <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-sm">Order Cancelled</p>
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
          <div className="py-20 text-center text-sm text-gray-500">
            Loading your orders...
          </div>
        ) : orders.length === 0 ? (
          <div className="max-w-md mx-auto py-16 text-center">
            <div className="bg-white rounded-3xl p-8 border border-slate-200 shadow-sm">
              <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-[#CFEAF9] border border-[#27AAE1]/30 flex items-center justify-center text-[#061B2B]">
                <Package className="w-8 h-8" />
              </div>
              <h3 className="text-xl font-semibold font-display text-[#061B2B] mb-2">
                No orders placed yet
              </h3>
              <p className="text-xs text-slate-600 mb-6 leading-relaxed">
                When you place an order, its details, tracking, and product reviews will appear here.
              </p>
              <Link
                href="/#shop"
                className="inline-flex items-center justify-center px-6 py-3 rounded-xl bg-[#27AAE1] hover:bg-[#1D96CA] text-white text-xs font-semibold shadow-sm transition-all"
              >
                Start Shopping
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map((ord) => {
              const isDelivered =
                (ord.order_status || "").toLowerCase() === "delivered" ||
                ((ord as any).delivery_status || "").toLowerCase() === "delivered";

              const isShipped =
                ["shipped", "in transit", "out for delivery"].includes((ord.order_status || "").toLowerCase()) ||
                ["shipped", "in transit", "out for delivery"].includes(((ord as any).delivery_status || "").toLowerCase());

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
                    product_id: "vittal-digital",
                    name: "Vittal Digital - Authentic Electronics",
                    price: ord.total_amount || 1499,
                    quantity: 1,
                    image: "/vittal-digital-logo.png",
                  },
                ];
              }

              const isCancelled =
                (ord.order_status || "").toLowerCase() === "cancelled" ||
                (ord.whatsapp_confirm_status || "").toLowerCase() === "cancelled" ||
                ((ord as any).status || "").toLowerCase() === "cancelled" ||
                ((ord as any).delivery_status || "").toLowerCase() === "cancelled";

              const advancePaid = Number((ord as any).advance_paid ?? (ord as any).advance_amount ?? 0);

              const isRefunded =
                ord.payment_status === "refunded" ||
                (ord as any).payment_status === "Refunded";

              const isPaid =
                !isRefunded &&
                (ord.payment_status === "paid" ||
                 (ord as any).payment_status === "Completed" ||
                 Boolean(ord.payment_method && (ord.payment_method.toLowerCase().includes("prepaid") || ord.payment_method.toLowerCase().includes("online") || ord.payment_method.toLowerCase().includes("razorpay"))) ||
                 advancePaid > 0);

              const isCod =
                !isPaid &&
                !isRefunded &&
                (Boolean(ord.payment_method?.toLowerCase().includes("cash on delivery")) ||
                 Boolean(ord.payment_method?.toUpperCase() === "COD"));

              const productSubtotal = rawItems.reduce(
                (sum: number, it: any) => sum + (Number(it.price || it.unit_price) || 0) * (Number(it.quantity) || 1),
                0
              );

              // Authoritative total amount: trust persisted total_amount (already includes shipping & discounts)
              let displayedTotal = Number(ord.total_amount) || 0;
              if (isCod && displayedTotal <= 0 && productSubtotal > 0) {
                displayedTotal = productSubtotal + 49;
              } else if ((isPaid || isRefunded) && displayedTotal <= 0 && productSubtotal > 0) {
                displayedTotal = productSubtotal;
              }

              const refundReq =
                refundRequestsMap[ord.id] ||
                ((ord as any).shopify_order_id ? refundRequestsMap[(ord as any).shopify_order_id] : undefined);
              const refundableAmount =
                (ord.payment_method?.toLowerCase().includes("cod") ||
                  ord.payment_method?.toLowerCase().includes("cash on delivery")) &&
                advancePaid > 0
                  ? advancePaid
                  : displayedTotal;

              return (
                <div
                  key={ord.id}
                  className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-4 sm:p-5"
                >
                  {/* Header row */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-stone-200 mb-3.5">
                    <div>
                      <span className="text-[10px] text-stone-500 uppercase font-semibold block">Order Reference</span>
                      <span className="font-mono text-sm font-semibold text-stone-900">{ord.id}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-stone-500 uppercase font-semibold block">Date Placed</span>
                      <span className="text-xs text-stone-700 font-medium">
                        {new Date(ord.created_at).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-stone-500 uppercase font-semibold block">Total Amount</span>
                      <span className="text-base font-semibold text-[#061B2B]">
                        ₹{displayedTotal.toLocaleString()}
                      </span>
                      {isRefunded || refundReq?.status === "refunded" ? (
                        <span className="text-[10px] text-purple-700 font-semibold block">
                          Refund Completed
                        </span>
                      ) : isCod ? (
                        <span className="text-[10px] text-stone-500 font-medium block">
                          (₹{productSubtotal.toLocaleString()} + ₹49 COD)
                        </span>
                      ) : isPaid ? (
                        <span className="text-[10px] text-emerald-600 font-semibold block">
                          Prepaid Online
                        </span>
                      ) : null}
                    </div>
                    {/* Status Badges & Action Buttons */}
                    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                      {/* Status Badge (e.g. Processing, In Transit, Delivered) */}
                      {getStatusBadge(isDelivered ? "delivered" : ord.order_status, ord.whatsapp_confirm_status)}

                      {/* Payment Method Badge */}
                      <span className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 min-h-[34px] sm:min-h-[36px] rounded-lg text-[10.5px] sm:text-xs font-semibold bg-stone-100 text-stone-800 border border-stone-300 whitespace-nowrap tracking-tight select-none">
                        <ShoppingBag className="w-3.5 h-3.5 text-stone-600 shrink-0" />
                        <span>{isCod ? "Cash on Delivery" : (ord.payment_method || "Prepaid Online")}</span>
                      </span>

                      {/* Track Package Button */}
                      {ord.order_status !== "cancelled" && (
                        <Link
                          href={`/order-tracking?query=${encodeURIComponent(ord.id)}`}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 min-h-[34px] sm:min-h-[36px] rounded-lg text-[10.5px] sm:text-xs font-semibold tracking-tight bg-white hover:bg-slate-50 text-[#061B2B] border border-slate-300 shadow-2xs transition-all duration-200 whitespace-nowrap"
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
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 min-h-[34px] sm:min-h-[36px] rounded-lg text-[10.5px] sm:text-xs font-semibold tracking-tight bg-[#27AAE1] hover:bg-[#1D96CA] text-white shadow-2xs transition-all duration-200 cursor-pointer whitespace-nowrap"
                        >
                          <Star className="w-3.5 h-3.5 fill-current shrink-0" />
                          <span>Rate &amp; Review</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Refund Status Banners for Cancelled Prepaid/Paid Orders */}
                  {isCancelled && (isRefunded || isPaid || Boolean(refundReq)) && (
                    <>
                      {/* 1. Refund Completed */}
                      {(isRefunded || refundReq?.status === "refunded") ? (
                        <div className="mb-6 p-4 rounded-2xl bg-purple-50 border border-purple-200 text-purple-950 flex items-start gap-3 shadow-xs">
                          <div className="w-9 h-9 rounded-full bg-purple-100 border border-purple-200 text-purple-700 flex items-center justify-center shrink-0">
                            <FileCheck2 className="w-4 h-4" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-semibold text-purple-900">
                                Refund Completed (₹{Number(refundReq?.paid_amount || refundableAmount || displayedTotal).toLocaleString("en-IN")})
                              </span>
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-purple-200 text-purple-900">
                                Transferred via UPI
                              </span>
                            </div>
                            <p className="text-[11px] text-purple-800 mt-1 leading-relaxed">
                              Your refund of <strong>₹{Number(refundReq?.paid_amount || refundableAmount || displayedTotal).toLocaleString("en-IN")}</strong> has been transferred
                              {refundReq?.upi_id ? (
                                <> to UPI ID <strong className="font-mono">{refundReq.upi_id}</strong></>
                              ) : null}
                              .
                            </p>
                            {refundReq?.transaction_ref && (
                              <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-purple-200 text-[11px] text-purple-900">
                                <span className="font-semibold">UTR / Ref:</span>
                                <span className="font-mono font-semibold">{refundReq.transaction_ref}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      ) : refundReq && ["pending", "under_review", "approved"].includes(refundReq.status) ? (() => {
                        const createdMs = new Date(refundReq.created_at).getTime();
                        const elapsedMs = Number.isNaN(createdMs) ? 0 : Date.now() - createdMs;
                        const cooldownMs = 24 * 60 * 60 * 1000;
                        const isCooldownActive = elapsedMs < cooldownMs;
                        const hoursLeft = Math.max(1, Math.ceil((cooldownMs - elapsedMs) / (60 * 60 * 1000)));

                        return (
                        /* 2. Active Refund Request (24h Cooldown -> Re-requestable if unmarked refunded) */
                        <div className="mb-6 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                          <div className="flex items-start gap-3 flex-1 min-w-0">
                            <div className="w-9 h-9 rounded-full bg-emerald-100 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                              <Clock className="w-4 h-4" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-semibold text-emerald-900">
                                  {refundReq.status === "approved"
                                    ? "Refund Approved — Transferring Shortly"
                                    : "Refund Request Under Review"}
                                </span>
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-200/80 text-emerald-900 capitalize">
                                  {refundReq.status.replace("_", " ")}
                                </span>
                              </div>
                              <p className="text-[11px] text-emerald-800 mt-1 leading-relaxed">
                                Refund of <strong>₹{Number(refundReq.paid_amount || refundableAmount).toLocaleString("en-IN")}</strong> requested to UPI ID{" "}
                                <strong className="font-mono">{refundReq.upi_id}</strong>. Transfers are completed within{" "}
                                <strong>1–2 business days</strong>.{" "}
                                <Link href="/returns" className="underline font-semibold hover:text-emerald-950">
                                  View Refund Policy
                                </Link>
                              </p>
                              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                                <a
                                  href={`https://wa.me/${siteConfig.whatsappNumber}?text=${encodeURIComponent(
                                    [
                                      `*Refund Request — ${siteConfig.name}*`,
                                      ``,
                                      `*Order ID:* ${ord.id}`,
                                      `*Customer:* ${ord.customer_name || user?.name || "Customer"}`,
                                      `*Phone:* ${ord.customer_phone || user?.phone || "N/A"}`,
                                      `*Payment Mode:* ${ord.payment_method || (isPaid ? "Prepaid" : "Cash on Delivery")}`,
                                      `*Refund Amount:* ₹${Number(refundReq.paid_amount || refundableAmount || displayedTotal).toLocaleString("en-IN")}`,
                                      `*UPI ID:* ${refundReq.upi_id}`,
                                      refundReq.cancellation_reason ? `*Cancellation Reason:* ${refundReq.cancellation_reason}` : null,
                                      rawItems.length > 0
                                        ? `\n*Order Items:*\n${rawItems
                                            .map(
                                              (it: any) =>
                                                `• ${it.name || it.product_name || "Product"} (Qty: ${it.quantity || 1}) - ₹${Number(
                                                  it.price ?? it.unit_price ?? 0
                                                ).toLocaleString("en-IN")}`
                                            )
                                            .join("\n")}`
                                        : null,
                                    ]
                                      .filter((l) => l !== null)
                                      .join("\n")
                                  )}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#25D366] hover:bg-[#1EBE5D] text-white text-[11px] font-semibold shadow-2xs transition-colors"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                  <span>Share on WhatsApp</span>
                                </a>
                              </div>
                            </div>
                          </div>
                          <div className="shrink-0 flex flex-col items-end gap-1">
                            {isCooldownActive ? (
                              <>
                                <button
                                  type="button"
                                  disabled
                                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-200 text-slate-500 text-xs font-semibold cursor-not-allowed opacity-80 whitespace-nowrap"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Requested</span>
                                </button>
                                <span className="text-[10px] text-emerald-700/80 font-medium">
                                  Re-request in ~{hoursLeft}h if not refunded
                                </span>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleOpenRefundModal(ord, refundableAmount || displayedTotal)}
                                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#061B2B] hover:bg-[#0D2C44] text-white text-xs font-semibold shadow-xs transition-all cursor-pointer whitespace-nowrap"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Refund Request</span>
                              </button>
                            )}
                          </div>
                        </div>
                        );
                      })() : (
                        /* 3. No Request Yet (or Previously Rejected) */
                        <div className="mb-6 p-4 rounded-2xl bg-sky-50 border border-sky-200 text-sky-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                          <div className="flex items-start gap-3">
                            <div className="w-9 h-9 rounded-full bg-sky-100 border border-sky-200 text-sky-700 flex items-center justify-center shrink-0">
                              <Wallet className="w-4 h-4" />
                            </div>
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-semibold text-sky-950">
                                  Eligible for Refund (₹{Number(refundableAmount || displayedTotal).toLocaleString("en-IN")})
                                </span>
                                {refundReq?.status === "rejected" && (
                                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200">
                                    Previous Request Declined
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-sky-800 mt-0.5 leading-relaxed">
                                {refundReq?.status === "rejected" && refundReq.admin_notes
                                  ? `Note from team: ${refundReq.admin_notes}. You can submit a corrected UPI ID below.`
                                  : isPaid
                                  ? "Your prepaid order was cancelled before dispatch. Submit your UPI ID to receive your manual refund within 1–2 business days."
                                  : "Your order was cancelled. Submit your UPI ID below if you need a refund (processed within 1–2 business days)."}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleOpenRefundModal(ord, refundableAmount || displayedTotal)}
                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#061B2B] hover:bg-[#0D2C44] text-white text-xs font-semibold shadow-xs transition-all cursor-pointer shrink-0 whitespace-nowrap"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Refund Request</span>
                          </button>
                        </div>
                      )}
                    </>
                  )}

                  {/* WhatsApp Verification Alert Banner on Card (Slim, Tap to Expand/Collapse) */}
                  {ord.whatsapp_confirm_status === "pending_whatsapp" && (() => {
                    const isExpanded = Boolean(expandedWarningCards[ord.id]);
                    return (
                      <div
                        onClick={() => {
                          setExpandedWarningCards((prev) => ({
                            ...prev,
                            [ord.id]: !prev[ord.id],
                          }));
                        }}
                        className="mb-4 py-2 px-3 sm:px-3.5 rounded-xl bg-amber-50/90 border border-amber-200/90 text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-2xs cursor-pointer hover:bg-amber-100/50 transition-colors"
                        role="button"
                        tabIndex={0}
                        title="Click to view full instructions"
                      >
                        <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
                          <div className="w-6 h-6 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
                            <AlertTriangle className="w-3.5 h-3.5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-semibold text-amber-950">
                                Please confirm your order in WhatsApp
                              </span>
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-200/80 text-amber-900">
                                Action Required
                              </span>
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-amber-800 bg-amber-200/50 hover:bg-amber-300/50 px-1.5 py-0.5 rounded ml-auto sm:ml-0 transition-colors">
                                {isExpanded ? (
                                  <>Less <ChevronUp className="w-3 h-3" /></>
                                ) : (
                                  <>Read full <ChevronDown className="w-3 h-3" /></>
                                )}
                              </span>
                            </div>
                            <p className={`text-[11px] text-amber-800 leading-snug mt-1 ${isExpanded ? "leading-relaxed" : "line-clamp-1 sm:line-clamp-none"}`}>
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
                            <div className="flex flex-col items-end gap-1.5 bg-rose-50/95 p-2 sm:p-2.5 rounded-xl border border-rose-200 shadow-xs">
                              <div className="text-[11px] text-rose-900 text-right leading-tight max-w-[240px] sm:max-w-xs">
                                <span className="font-semibold text-rose-950">Cancel Order? </span>
                                {isCod ? (
                                  <span className="text-amber-800 font-medium">
                                    Doorstep delivery and payment cancelled.
                                  </span>
                                ) : (
                                  <span className="text-emerald-800 font-medium">
                                    After cancelling, click &quot;Refund Request&quot; on this order to submit your UPI ID for a ₹{refundableAmount} manual refund (1–2 business days).
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleCancelOrder(ord.id)}
                                  disabled={cancellingOrderId === ord.id}
                                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-white bg-rose-600 hover:bg-rose-700 transition cursor-pointer shadow-xs"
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
                                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-gray-700 bg-white hover:bg-gray-100 border border-gray-200 transition cursor-pointer"
                                >
                                  Keep
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setCancelPromptId(ord.id)}
                              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-rose-600 hover:text-white bg-rose-50 hover:bg-rose-600 border border-rose-200 hover:border-rose-600 transition-all cursor-pointer"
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
                      <div className="mb-4 flex items-center justify-end">
                        {cancelPromptId === ord.id ? (
                          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 bg-rose-50/95 p-3 rounded-xl border border-rose-200 w-full shadow-xs">
                            <div className="text-xs text-rose-900 leading-relaxed">
                              <span className="font-semibold text-rose-950">Are you sure you want to cancel this order? </span>
                              {isCod ? (
                                <span className="block text-amber-900 font-medium text-[11px] mt-0.5">
                                  ⚠️ Doorstep parcel delivery will be cancelled. No payment will be collected.
                                </span>
                              ) : (
                                <span className="block text-emerald-900 font-medium text-[11px] mt-0.5">
                                  ✓ Paid online? After cancelling, click <strong>Refund Request</strong> on this order to submit your UPI ID for your ₹{refundableAmount} refund (1–2 business days).
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                              <button
                                type="button"
                                onClick={() => handleCancelOrder(ord.id)}
                                disabled={cancellingOrderId === ord.id}
                                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 transition-colors cursor-pointer shadow-xs"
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
                                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-gray-700 bg-white hover:bg-gray-100 border border-gray-200 transition-colors cursor-pointer"
                              >
                                Keep Order
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setCancelPromptId(ord.id)}
                            className="text-xs font-semibold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer"
                          >
                            Need to cancel? Click here
                          </button>
                        )}
                      </div>
                    )}

                  {/* Items list */}
                  <div className="space-y-2.5">
                    {rawItems.map((it: any, idx: number) => {
                      const itemKey = `${ord.id}_${it.product_id || it.name}`;
                      const hasReviewed = reviewedItems[itemKey];
                      const productTargetLink = `/products/${encodeURIComponent(it.product_id || it.name)}`;
                      const itemUnitPrice = Number(it.price || it.unit_price) || (productSubtotal > 0 ? 0 : Math.max(0, displayedTotal - (isCod ? 49 : 0)));
                      const itemQty = Number(it.quantity || 1);
                      const itemTotal = itemUnitPrice * itemQty;

                      return (
                        <div
                          key={idx}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-2.5 rounded-xl bg-gray-50/80 border border-gray-100"
                        >
                          <div className="flex items-center gap-3 flex-1 min-w-0">
                            {it.image ? (
                              <Link
                                href={productTargetLink}
                                className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-lg bg-white border border-gray-200 overflow-hidden shrink-0 group"
                              >
                                <Image
                                  src={it.image}
                                  alt={it.name}
                                  fill
                                  className="object-cover group-hover:scale-105 transition-transform"
                                />
                              </Link>
                            ) : (
                              <div className="w-16 h-16 rounded-xl bg-gray-200 flex items-center justify-center shrink-0">
                                <Package className="w-6 h-6 text-gray-400" />
                              </div>
                            )}
                            <div className="flex-1 min-w-0">
                              <Link
                                href={productTargetLink}
                                className="text-sm font-semibold text-gray-900 hover:text-[#FF7A00] transition-colors truncate block"
                              >
                                {it.name}
                              </Link>
                              <p className="text-xs text-gray-500 mt-0.5">
                                Qty: {itemQty} × ₹{itemUnitPrice.toLocaleString()}
                              </p>
                              {((it as any).bundle_tier > 1 || (it as any).offer_label) && (
                                <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-orange-50 text-[#FF5722] border border-orange-200">
                                  <span>✨</span>
                                  <span>{(it as any).offer_label || `Buy ${itemQty} Save More`}</span>
                                </span>
                              )}

                              {/* Review & Rating Trigger on Delivered Product */}
                              {isDelivered ? (
                                <div className="flex items-center gap-2.5 mt-2 flex-wrap">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenReviewModal(ord, it)}
                                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all shadow-xs cursor-pointer ${
                                      hasReviewed
                                        ? "bg-emerald-50 text-emerald-700 border border-emerald-300 hover:bg-emerald-100"
                                        : "bg-amber-500 text-white hover:bg-amber-600 hover:scale-105"
                                    }`}
                                  >
                                    <Star className={`w-3.5 h-3.5 fill-current ${hasReviewed ? "text-emerald-600" : "text-white"}`} />
                                    <span>
                                      {hasReviewed
                                        ? `✓ Reviewed (${hasReviewed.rating}★)`
                                        : "⭐ Rate & Review Product"}
                                    </span>
                                  </button>

                                  <Link
                                    href={`${productTargetLink}#reviews`}
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-500 hover:text-[#FF7A00] transition-colors"
                                  >
                                    <span>View on Product Page</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </Link>
                                </div>
                              ) : (
                                <span className="text-[11px] text-gray-400 italic block mt-1.5">
                                  Review & rating option unlocks upon delivery
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="sm:text-right shrink-0">
                            <span className="font-semibold text-sm text-gray-900 block">
                              ₹{itemTotal.toLocaleString()}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Order Summary Breakdown matching Checkout */}
                  <div className="mt-3 pt-2.5 border-t border-dashed border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between text-xs text-gray-600 gap-2 bg-gray-50/70 px-3.5 py-2.5 rounded-xl">
                    <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-gray-500">
                      <span>Items Subtotal: <strong className="text-gray-900">₹{productSubtotal.toLocaleString()}</strong></span>
                      <span>•</span>
                      {isCod ? (
                        <span className="text-amber-700 font-semibold">
                          COD Delivery Fee: <strong>+₹49</strong>
                        </span>
                      ) : (
                        <span className="text-emerald-700 font-semibold">
                          Delivery: <strong>FREE (Saved ₹49)</strong>
                        </span>
                      )}
                      {ord.discount_amount && ord.discount_amount > 0 ? (
                        <>
                          <span>•</span>
                          <span className="text-emerald-600 font-semibold">
                            Prepaid Discount: <strong>-₹{ord.discount_amount}</strong>
                          </span>
                        </>
                      ) : null}
                    </div>
                    <div className="text-left sm:text-right font-semibold text-gray-900">
                      {isCod ? "Payable on Delivery:" : "Total Paid:"}{" "}
                      <span className={`text-sm font-semibold ${isPaid ? "text-emerald-700" : "text-[#FF7A00]"}`}>
                        ₹{displayedTotal.toLocaleString()}
                      </span>
                    </div>
                  </div>

                  {/* Switch COD Order to Prepaid & Save ₹49 Banner */}
                  {isCod && !isCancelled && !isDelivered && (
                    <div className="mt-2.5 p-3 rounded-xl bg-emerald-50/90 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="flex items-start sm:items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-emerald-100 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                          <Zap className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-semibold text-emerald-950">
                              Switch to Prepaid &amp; Save ₹49 COD Fee
                            </span>
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-200/80 text-emerald-900">
                              Instant Confirm
                            </span>
                          </div>
                          <p className="text-[11px] text-emerald-800 mt-0.5">
                            Pay{" "}
                            <strong>
                              ₹{Math.max(1, Math.max(0, displayedTotal - advancePaid) - 49).toLocaleString("en-IN")}
                            </strong>{" "}
                            online via UPI / Card now instead of ₹{displayedTotal.toLocaleString("en-IN")} at doorstep.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={switchingOrderId === ord.id}
                        onClick={() => handleSwitchToPrepaid(ord)}
                        className="btn-shimmer inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold shadow-xs transition-all cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        <Zap className="w-3.5 h-3.5" />
                        <span>
                          {switchingOrderId === ord.id
                            ? "Opening Razorpay..."
                            : "Switch to Prepaid"}
                        </span>
                      </button>
                    </div>
                  )}

                  {/* Shipping address footer */}
                  <div className="mt-3 pt-2.5 border-t border-gray-100 flex flex-col sm:flex-row justify-between text-[11px] text-gray-500 gap-1.5">
                    <span>
                      Ship to: {ord.shipping_address}
                      {ord.city ? `, ${ord.city}` : ""}
                    </span>
                    <span>Payment: {isPaid ? "Prepaid (Paid Online)" : (ord.payment_method || "Cash on Delivery")}</span>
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
                <h3 className="text-base sm:text-lg font-semibold text-gray-900">Ratings & Reviews</h3>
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
                  <h4 className="text-sm font-semibold text-gray-900 tracking-tight">
                    What makes a good review
                  </h4>
                  <div className="w-8 h-0.5 bg-[#FF7A00] rounded-full mt-2" />
                </div>

                <div className="space-y-6 text-xs">
                  {/* Section 1 */}
                  <div className="space-y-1.5">
                    <h5 className="font-semibold text-gray-900 text-xs">
                      Have you used this product?
                    </h5>
                    <p className="text-gray-500 leading-relaxed text-[11px]">
                      Your review should be about your experience with the product.
                    </p>
                  </div>

                  <div className="border-t border-gray-100" />

                  {/* Section 2 */}
                  <div className="space-y-1.5">
                    <h5 className="font-semibold text-gray-900 text-xs">
                      Why review a product?
                    </h5>
                    <p className="text-gray-500 leading-relaxed text-[11px]">
                      Your valuable feedback will help fellow shoppers decide!
                    </p>
                  </div>

                  <div className="border-t border-gray-100" />

                  {/* Section 3 */}
                  <div className="space-y-1.5">
                    <h5 className="font-semibold text-gray-900 text-xs">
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
                    <span className="text-[10px] font-semibold text-emerald-700 uppercase tracking-wider flex items-center gap-1">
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
                        <h4 className="text-lg font-semibold text-gray-900">Thank You! Review Published</h4>
                        <p className="text-xs text-gray-500 mt-1 max-w-xs mx-auto">
                          Your rating and photos are now live on this product's individual page.
                        </p>
                      </div>

                      <div className="pt-3 flex flex-col sm:flex-row items-center justify-center gap-2">
                        <Link
                          href={`/products/${encodeURIComponent(reviewModalItem.product_id)}#reviews`}
                          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#111111] text-white text-xs font-semibold hover:bg-[#FF7A00] transition-colors"
                        >
                          <span>View on Product Page</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => setReviewModalItem(null)}
                          className="w-full sm:w-auto px-5 py-2.5 rounded-full text-xs font-semibold text-gray-600 hover:bg-gray-100 cursor-pointer"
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
                          <p className="text-xs font-semibold text-gray-900 truncate">
                            {reviewModalItem.product_name}
                          </p>
                          <span className="text-[10px] text-emerald-600 font-semibold flex items-center gap-1 mt-0.5">
                            <CheckCircle2 className="w-3 h-3" /> Verified Purchase Delivered
                          </span>
                        </div>
                      </div>

                      {/* 5-Star Rating Selector */}
                      <div className="text-center py-3 bg-amber-50/60 rounded-2xl border border-amber-200/80">
                        <label className="block text-xs font-semibold text-gray-800 mb-1.5">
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
                        <span className="text-[11px] font-semibold text-amber-800 mt-1 block">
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
                        <label className="block text-xs font-semibold text-gray-700 mb-1">
                          Headline / Title
                        </label>
                        <input
                          type="text"
                          value={reviewTitle}
                          onChange={(e) => setReviewTitle(e.target.value)}
                          placeholder="e.g. Excellent build quality, exactly as described!"
                          className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 focus:outline-none focus:border-[#FF7A00]"
                        />
                      </div>

                      {/* Detailed Comment */}
                      <div>
                        <label className="block text-xs font-semibold text-gray-700 mb-1">
                          Your Honest Review *
                        </label>
                        <textarea
                          required
                          rows={3}
                          value={reviewComment}
                          onChange={(e) => setReviewComment(e.target.value)}
                          placeholder="Tell future buyers what you liked about this item (quality, packaging, delivery speed, usefulness)..."
                          className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 focus:outline-none focus:border-[#FF7A00]"
                        />
                      </div>

                      {/* Upload Customer Photos */}
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-xs font-semibold text-gray-700">
                            Upload Photos & Images (Optional)
                          </label>
                          <span className="text-[10px] text-gray-400">Multiple files allowed</span>
                        </div>

                        <label className="cursor-pointer border-2 border-dashed border-gray-200 hover:border-[#FF7A00] bg-gray-50 hover:bg-orange-50/50 rounded-2xl p-4 flex flex-col items-center justify-center transition-all">
                          <Camera className="w-6 h-6 text-gray-400 mb-1" />
                          <span className="text-xs font-semibold text-gray-700">Click to upload product pictures</span>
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
                        <label className="block text-xs font-semibold text-gray-700 mb-1">
                          Display Name on Review
                        </label>
                        <input
                          type="text"
                          value={reviewerName}
                          onChange={(e) => setReviewerName(e.target.value)}
                          placeholder="e.g. Rahul M."
                          className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 focus:outline-none focus:border-[#FF7A00]"
                        />
                      </div>

                      {/* Actions */}
                      <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setReviewModalItem(null)}
                          className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-600 hover:bg-gray-100 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={submittingReview || !reviewComment.trim()}
                          className="px-6 py-2.5 rounded-full text-xs font-semibold text-white bg-[#FF7A00] hover:bg-[#E66E00] disabled:opacity-50 transition-all cursor-pointer shadow-sm"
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

      {/* Refund Request Modal */}
      {refundModalOrder && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-black/50 backdrop-blur-xs"
          onClick={() => !refundSubmitting && setRefundModalOrder(null)}
        >
          <div className="flex min-h-full items-center justify-center p-4">
            <div
              className="bg-white rounded-3xl w-full max-w-md shadow-2xl border border-gray-100 overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="bg-[#061B2B] px-6 py-4 flex items-center justify-between text-white">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-white/10 flex items-center justify-center">
                    <Wallet className="w-4 h-4 text-[#FED000]" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold tracking-tight">Submit Refund Request</h3>
                    <p className="text-[11px] text-slate-300 font-mono">
                      {refundModalOrder.order.id}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => !refundSubmitting && setRefundModalOrder(null)}
                  className="p-1.5 rounded-full hover:bg-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer"
                  aria-label="Close modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSubmitRefundRequest} className="p-6 space-y-4">
                <div className="p-3.5 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-sky-700 block">
                      Refundable Amount
                    </span>
                    <span className="text-lg font-semibold text-[#061B2B]">
                      ₹{Number(refundModalOrder.refundableAmount || 0).toLocaleString("en-IN")}
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-white border border-sky-200 text-sky-800">
                    1–2 Business Days
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-800 mb-1.5">
                    Your UPI ID <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={refundUpiId}
                    onChange={(e) => {
                      setRefundUpiId(e.target.value);
                      if (refundError) setRefundError(null);
                    }}
                    placeholder="e.g. name@okaxis or 9876543210@ybl"
                    className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-semibold text-gray-900 focus:outline-none focus:border-[#27AAE1] focus:bg-white transition-colors"
                  />
                  <p className="text-[11px] text-gray-500 mt-1">
                    Please double-check your UPI ID. Our finance team will transfer the refund directly to this UPI handle.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-800 mb-1.5">
                    Cancellation / Refund Reason <span className="text-gray-400 font-normal">(Optional)</span>
                  </label>
                  <textarea
                    rows={3}
                    value={refundReason}
                    onChange={(e) => setRefundReason(e.target.value)}
                    placeholder="e.g. Ordered by mistake, changed delivery plan, etc."
                    className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium text-gray-900 focus:outline-none focus:border-[#27AAE1] focus:bg-white transition-colors resize-none"
                  />
                </div>

                {refundError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                    <span>{refundError}</span>
                  </div>
                )}

                <div className="pt-2 border-t border-gray-100 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={refundSubmitting}
                    onClick={() => setRefundModalOrder(null)}
                    className="px-4 py-2.5 rounded-xl text-xs font-semibold text-gray-600 hover:bg-gray-100 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={refundSubmitting || !refundUpiId.trim()}
                    className="px-5 py-2.5 rounded-xl text-xs font-semibold text-white bg-[#061B2B] hover:bg-[#0D2C44] disabled:opacity-50 transition-all cursor-pointer shadow-xs"
                  >
                    {refundSubmitting ? "Submitting..." : "Submit Refund Request"}
                  </button>
                </div>
              </form>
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
        <div className="min-h-screen bg-[#F3F4F6] text-[#111111]">
          <Navbar />
          <div className="max-w-[1600px] mx-auto px-4 sm:px-6 pt-24 pb-16 text-center text-sm text-gray-500">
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
