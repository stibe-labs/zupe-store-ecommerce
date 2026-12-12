"use client";

import React, { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import AdminSidebar from "@/components/admin/AdminSidebar";
import AdminHeader from "@/components/admin/AdminHeader";
import {
  ShoppingBag,
  Search,
  Filter,
  Download,
  CheckCircle2,
  Clock,
  Truck,
  RotateCcw,
  AlertTriangle,
  RefreshCw,
  ExternalLink,
  ChevronDown,
  Phone,
  Eye,
  X,
  Zap,
  MessageCircle,
  XCircle,
  MoreVertical,
  Tag,
  Package,
  Plus,
  Trash2,
  User,
  Mail,
  CreditCard,
  Check,
  Minus,
  Lock,
  ShieldAlert,
  Copy,
  Hash,
  StickyNote,
} from "lucide-react";
import { ERPOrder } from "@/lib/erpStore";
import { COURIER_PARTNERS } from "@/lib/couriers";
import { formatINR, formatSignedINR, roundCurrency } from "@/lib/currency";
import { getOrderPaymentBreakdown } from "@/lib/payments";

function AdminOrdersContent() {
  const searchParams = useSearchParams();
  const urlSearch = searchParams.get("search") || "";

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [orders, setOrders] = useState<ERPOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Filters
  const [search, setSearch] = useState(urlSearch);
  const [statusFilter, setStatusFilter] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [courierFilter, setCourierFilter] = useState("all");
  const [selectedOrder, setSelectedOrder] = useState<ERPOrder | null>(null);
  const [itemsPreviewOrder, setItemsPreviewOrder] = useState<ERPOrder | null>(null);
  const [copiedCustomerField, setCopiedCustomerField] = useState<
    "all" | "name" | "phone" | "email" | "address" | null
  >(null);

  const handleCopyCustomerField = (
    text: string,
    field: "all" | "name" | "phone" | "email" | "address"
  ) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedCustomerField(field);
    setTimeout(() => {
      setCopiedCustomerField((prev) => (prev === field ? null : prev));
    }, 2000);
  };

  const isFiltered =
    search.trim() !== "" ||
    statusFilter !== "all" ||
    paymentFilter !== "all" ||
    courierFilter !== "all";

  const handleResetFilters = () => {
    setSearch("");
    setStatusFilter("all");
    setPaymentFilter("all");
    setCourierFilter("all");
  };

  // Edit order modal form state
  const [editDeliveryStatus, setEditDeliveryStatus] = useState<string>("Processing");
  const [editCourier, setEditCourier] = useState<string>("");
  const [editAWB, setEditAWB] = useState<string>("");
  const [editPaymentStatus, setEditPaymentStatus] = useState<string>("Completed");
  const [editRemittance, setEditRemittance] = useState<string>("Pending");
  const [editSupplierOrderId, setEditSupplierOrderId] = useState<string>("");
  const [editAdminNote, setEditAdminNote] = useState<string>("");
  const [editPayoutOwner, setEditPayoutOwner] = useState<string>("shiprocket");
  const [editSupplierId, setEditSupplierId] = useState<string>("");
  const [editProductCost, setEditProductCost] = useState<string>("0");
  const [editSupplierQuote, setEditSupplierQuote] = useState<string>("0");
  const [editExtraCost, setEditExtraCost] = useState<string>("0");
  const [editOrderSource, setEditOrderSource] = useState<string>("Website");
  const [suppliersList, setSuppliersList] = useState<Array<{ id: string; name: string; code?: string; cod_collector?: string }>>([]);
  const [pickupLocations, setPickupLocations] = useState<string[]>(["jv ecom", "A2K SUPPLY", "RAPID DEALER"]);
  const [defaultPickupLocation, setDefaultPickupLocation] = useState<string>("jv ecom");
  const [editPickupLocation, setEditPickupLocation] = useState<string>("jv ecom");
  const [isSavingOrder, setIsSavingOrder] = useState<boolean>(false);
  const [isCreditingSupplier, setIsCreditingSupplier] = useState<boolean>(false);
  const [isGeneratingAWB, setIsGeneratingAWB] = useState<boolean>(false);
  const [isSyncingShiprocket, setIsSyncingShiprocket] = useState<boolean>(false);
  const [orderModalMsg, setOrderModalMsg] = useState<{ text: string; type: "success" | "error" } | null>(null);
  const [toastMessage, setToastMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  // Quick WhatsApp / Manual Confirm / Cancel Action states
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [actionType, setActionType] = useState<"resend" | "confirm" | "cancel" | "refund_update" | null>(null);
  const [orderToCancel, setOrderToCancel] = useState<ERPOrder | null>(null);
  const [cancelReason, setCancelReason] = useState<string>("Customer requested via phone call");
  const [cancelNotes, setCancelNotes] = useState<string>("");
  const [openMenuOrderId, setOpenMenuOrderId] = useState<string | null>(null);

  // Clear All Orders Modal State
  const [clearOrdersModalOpen, setClearOrdersModalOpen] = useState(false);
  const [clearWarningConfirmed, setClearWarningConfirmed] = useState(false);
  const [clearConfirmText, setClearConfirmText] = useState("");
  const [isClearingOrders, setIsClearingOrders] = useState(false);
  const [clearOrdersError, setClearOrdersError] = useState<string | null>(null);

  // Individual Order Deletion Modal State
  const [orderToDelete, setOrderToDelete] = useState<ERPOrder | null>(null);
  const [deleteWarningConfirmed, setDeleteWarningConfirmed] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [isDeletingOrder, setIsDeletingOrder] = useState(false);
  const [deleteOrderError, setDeleteOrderError] = useState<string | null>(null);

  // Link Split Orders Modal State
  const [linkOrderTarget, setLinkOrderTarget] = useState<ERPOrder | null>(null);
  const [linkOrderQuery, setLinkOrderQuery] = useState("");
  const [isLinkingOrders, setIsLinkingOrders] = useState(false);

  // Supplier Order ID & Admin Note Modal State
  const [supplierOrderIdTarget, setSupplierOrderIdTarget] = useState<ERPOrder | null>(null);
  const [supplierOrderIdInput, setSupplierOrderIdInput] = useState("");
  const [isSavingSupplierOrderId, setIsSavingSupplierOrderId] = useState(false);

  const [noteModalTarget, setNoteModalTarget] = useState<ERPOrder | null>(null);
  const [noteModalInput, setNoteModalInput] = useState("");
  const [isSavingNote, setIsSavingNote] = useState(false);

  // Manual Create Order Modal State
  const [createOrderModalOpen, setCreateOrderModalOpen] = useState(false);
  const [custName, setCustName] = useState("");
  const [custPhone, setCustPhone] = useState("");
  const [custEmail, setCustEmail] = useState("");
  const [custAddress, setCustAddress] = useState("");
  const [custPincode, setCustPincode] = useState("");
  const [custCity, setCustCity] = useState("");
  const [custState, setCustState] = useState("");
  const [isLookingUpPin, setIsLookingUpPin] = useState(false);
  const [pinVerified, setPinVerified] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState("COD");
  const [paymentStatus, setPaymentStatus] = useState("Pending");
  const [deliveryStatus, setDeliveryStatus] = useState("Processing");
  const [discountAmt, setDiscountAmt] = useState<number | string>(0);
  const [shippingAmt, setShippingAmt] = useState<number | string>(0);
  const [orderSource, setOrderSource] = useState<string>("WhatsApp");
  const [advanceAmt, setAdvanceAmt] = useState<number | string>(0);
  const [advanceMethod, setAdvanceMethod] = useState<string>("UPI to bank");
  const [advanceUtr, setAdvanceUtr] = useState<string>("");
  const [generatedPayLink, setGeneratedPayLink] = useState<string>("");
  const [isSendingPayLink, setIsSendingPayLink] = useState(false);
  const [sendWhatsApp, setSendWhatsApp] = useState(true);
  const [sendEmail, setSendEmail] = useState(true);
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);

  // Products picker state
  const [selectedItems, setSelectedItems] = useState<
    Array<{
      productId: string;
      productName: string;
      posterImage: string;
      unitPrice: number;
      quantity: number;
      stock?: number;
    }>
  >([]);
  const [catalogProducts, setCatalogProducts] = useState<any[]>([]);
  const [isFetchingCatalog, setIsFetchingCatalog] = useState(false);
  const [productSearchQuery, setProductSearchQuery] = useState("");

  // Lock background scroll when modal is open
  useEffect(() => {
    if (createOrderModalOpen || clearOrdersModalOpen) {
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
  }, [createOrderModalOpen, clearOrdersModalOpen]);

  // Pre-load catalog products on mount and when modal opens
  useEffect(() => {
    const loadCatalog = () => {
      setIsFetchingCatalog(true);
      fetch("/api/products")
        .then((res) => res.json())
        .then((data) => {
          if (data.products && Array.isArray(data.products)) {
            setCatalogProducts(data.products);
          }
        })
        .catch((err) => console.warn("Failed to fetch catalog products for order creation:", err))
        .finally(() => setIsFetchingCatalog(false));
    };
    loadCatalog();
    fetch("/api/admin/suppliers")
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.suppliers)) {
          setSuppliersList(data.suppliers);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (createOrderModalOpen && catalogProducts.length === 0) {
      setIsFetchingCatalog(true);
      fetch("/api/products")
        .then((res) => res.json())
        .then((data) => {
          if (data.products && Array.isArray(data.products)) {
            setCatalogProducts(data.products);
          }
        })
        .catch((err) => console.warn("Failed to fetch catalog products for order creation:", err))
        .finally(() => setIsFetchingCatalog(false));
    }
  }, [createOrderModalOpen, catalogProducts.length]);

  // Pincode auto-lookup
  const lookupPincodeAuto = async (pin: string) => {
    if (pin.length !== 6) return;
    setIsLookingUpPin(true);
    try {
      const res = await fetch(`/api/location/pincode?pincode=${encodeURIComponent(pin)}`);
      const data = await res.json();
      if (data.success && data.valid) {
        if (data.city || data.district) setCustCity(data.city || data.district);
        if (data.state) setCustState(data.state);
        setPinVerified(true);
      } else {
        setPinVerified(false);
      }
    } catch {
      setPinVerified(false);
    } finally {
      setIsLookingUpPin(false);
    }
  };

  const handleAddProduct = (prod: any) => {
    setSelectedItems((prev) => {
      const existingIdx = prev.findIndex((it) => it.productId === prod.id);
      if (existingIdx >= 0) {
        const next = [...prev];
        next[existingIdx] = {
          ...next[existingIdx],
          quantity: next[existingIdx].quantity + 1,
        };
        return next;
      }
      return [
        ...prev,
        {
          productId: prod.id,
          productName: prod.name || "Purchased Product",
          posterImage: prod.poster_image || (prod.images && prod.images[0]) || "/products/ripple-lamp.jpg",
          unitPrice: Number(prod.price) || 0,
          quantity: 1,
          stock: prod.in_stock ?? 50,
        },
      ];
    });
  };

  const handleUpdateItemQty = (index: number, newQty: number) => {
    if (newQty <= 0) {
      handleRemoveItem(index);
      return;
    }
    setSelectedItems((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], quantity: newQty };
      return next;
    });
  };

  const handleUpdateItemPrice = (index: number, newPrice: number) => {
    setSelectedItems((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], unitPrice: Math.max(0, newPrice) };
      return next;
    });
  };

  const handleRemoveItem = (index: number) => {
    setSelectedItems((prev) => prev.filter((_, i) => i !== index));
  };

  const resetCreateOrderForm = () => {
    setCustName("");
    setCustPhone("");
    setCustEmail("");
    setCustAddress("");
    setCustPincode("");
    setCustCity("");
    setCustState("");
    setPinVerified(false);
    setSelectedItems([]);
    setPaymentMethod("COD");
    setPaymentStatus("Pending");
    setDeliveryStatus("Processing");
    setDiscountAmt(0);
    setShippingAmt(0);
    setOrderSource("WhatsApp");
    setAdvanceAmt(0);
    setAdvanceMethod("UPI to bank");
    setAdvanceUtr("");
    setGeneratedPayLink("");
    setSendWhatsApp(true);
    setSendEmail(true);
    setProductSearchQuery("");
  };

  const handleSendAdvanceLink = async () => {
    const cleanPhone = custPhone.replace(/\D/g, "");
    const amt = Number(advanceAmt) || 0;
    if (!cleanPhone || cleanPhone.length < 10) {
      showToast("error", "Enter a 10-digit customer phone number first");
      return;
    }
    if (amt <= 0) {
      showToast("error", "Enter a positive advance amount (e.g. 49) first");
      return;
    }
    setIsSendingPayLink(true);
    try {
      const res = await fetch("/api/admin/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send_advance_link",
          customer_name: custName.trim() || "Customer",
          customer_phone: custPhone.trim(),
          customer_email: custEmail.trim() || undefined,
          amount: amt,
          description: `Zupestore Advance Payment (₹${amt})`,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.payment_link?.short_url) {
        setGeneratedPayLink(data.payment_link.short_url);
        setAdvanceMethod("Razorpay link");
        setAdvanceUtr(data.payment_link.id || "");
        showToast("success", `Payment link ready: ${data.payment_link.short_url}`);
      } else {
        showToast("error", data.error || "Failed to create Razorpay link");
      }
    } catch (err: any) {
      showToast("error", err.message || "Error creating payment link");
    } finally {
      setIsSendingPayLink(false);
    }
  };

  const orderSubtotal = selectedItems.reduce(
    (acc, it) => acc + (Number(it.unitPrice) || 0) * (Number(it.quantity) || 1),
    0
  );
  const orderTotal = Math.max(
    0,
    orderSubtotal + (Number(shippingAmt) || 0) - (Number(discountAmt) || 0)
  );

  const filteredCatalogProducts = catalogProducts
    .filter((p) => {
      if (!productSearchQuery.trim()) return true;
      const q = productSearchQuery.toLowerCase();
      return (
        p.name?.toLowerCase().includes(q) ||
        p.category?.toLowerCase().includes(q) ||
        p.id?.toLowerCase().includes(q)
      );
    })
    .slice(0, 8);

  const handleCreateManualOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!custName.trim()) {
      showToast("error", "Customer full name is required");
      return;
    }
    const cleanPhone = custPhone.replace(/\D/g, "");
    if (!cleanPhone || cleanPhone.length < 10) {
      showToast("error", "Valid 10-digit customer phone number is required");
      return;
    }
    if (!custAddress.trim()) {
      showToast("error", "Street / shipping address is required");
      return;
    }
    if (selectedItems.length === 0) {
      showToast("error", "Please add at least 1 product to the order");
      return;
    }

    setIsSubmittingOrder(true);
    try {
      const res = await fetch("/api/admin/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_order",
          customer_name: custName.trim(),
          customer_phone: custPhone.trim(),
          guest_email: custEmail.trim() || `${cleanPhone}@customer.zupestore.com`,
          address: custAddress.trim(),
          city: custCity.trim(),
          state: custState.trim(),
          pincode: custPincode.trim(),
          payment_method: paymentMethod,
          payment_status: paymentStatus,
          delivery_status: deliveryStatus,
          subtotal: orderSubtotal,
          discount_amount: Number(discountAmt) || 0,
          shipping_cost: Number(shippingAmt) || 0,
          total_amount: orderTotal,
          order_source: orderSource,
          advance_paid: Number(advanceAmt) || 0,
          advance_method: Number(advanceAmt) > 0 ? advanceMethod : undefined,
          advance_utr: advanceUtr.trim() || undefined,
          items: selectedItems.map((item) => ({
            product_id: item.productId,
            product_name: item.productName,
            quantity: item.quantity,
            unit_price: item.unitPrice,
            total_price: item.quantity * item.unitPrice,
            poster_image: item.posterImage,
          })),
          send_whatsapp: sendWhatsApp,
          send_email: sendEmail,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success && data.order) {
        setOrders((prev) => [data.order, ...prev]);
        showToast("success", data.message || `Order #${data.order.shopify_order_id || data.order.id} created successfully!`);
        resetCreateOrderForm();
        setCreateOrderModalOpen(false);
      } else {
        showToast("error", data.error || "Failed to create manual order");
      }
    } catch (err: any) {
      showToast("error", err.message || "Network error while creating order");
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  const showToast = (type: "success" | "error", text: string) => {
    setToastMessage({ type, text });
    setTimeout(() => {
      setToastMessage((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  };

  // Close 3-dots action menu on outside click or scroll
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (!(e.target as HTMLElement)?.closest?.(".order-action-menu-container")) {
        setOpenMenuOrderId(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Lock background body scroll when order cancellation modal is open
  useEffect(() => {
    if (orderToCancel) {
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
  }, [orderToCancel]);

  // Lock background body scroll when order modal is open
  useEffect(() => {
    if (selectedOrder) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [selectedOrder]);

  // Lock background body scroll when items preview modal is open
  useEffect(() => {
    if (itemsPreviewOrder) {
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
  }, [itemsPreviewOrder]);

  useEffect(() => {
    if (selectedOrder) {
      setEditDeliveryStatus(selectedOrder.delivery_status || "Processing");
      setEditCourier(selectedOrder.courier_partner || "");
      setEditAWB(selectedOrder.shiprocket_awb || "");
      setEditPaymentStatus(selectedOrder.payment_status || "Pending");
      setEditRemittance(selectedOrder.remittance_status || "Pending");
      setEditSupplierOrderId(selectedOrder.supplier_order_id || "");
      setEditAdminNote(selectedOrder.admin_note || "");
      setEditPayoutOwner(selectedOrder.payout_owner || getOrderPaymentBreakdown(selectedOrder as any).codPayoutOwner);
      setEditSupplierId(selectedOrder.supplier_id || "");
      setEditProductCost(String(Number(selectedOrder.product_cost) || 0));
      setEditSupplierQuote(String(Number(selectedOrder.supplier_quote) || 0));
      setEditExtraCost(String(Number(selectedOrder.extra_cost) || 0));
      setEditOrderSource(selectedOrder.order_source || "Website");
      setEditPickupLocation(defaultPickupLocation);
      setOrderModalMsg(null);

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
  }, [selectedOrder]);

  const handleSaveOrderUpdates = async () => {
    if (!selectedOrder) return;
    setIsSavingOrder(true);
    setOrderModalMsg(null);
    const orderDisplayId = selectedOrder.shopify_order_id || selectedOrder.id;
    try {
      const res = await fetch("/api/admin/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_id: selectedOrder.id,
          delivery_status: editDeliveryStatus,
          courier_partner: editCourier,
          shiprocket_awb: editAWB,
          payment_status: editPaymentStatus,
          remittance_status: editRemittance,
          supplier_order_id: editSupplierOrderId.trim(),
          admin_note: editAdminNote.trim(),
          payout_owner: editPayoutOwner,
          supplier_id: editSupplierId || undefined,
          product_cost: Number(editProductCost) || 0,
          supplier_quote: Number(editSupplierQuote) || 0,
          extra_cost: Number(editExtraCost) || 0,
          order_source: editOrderSource,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.order) {
        setOrders((prev) =>
          prev.map((o) => (o.id === data.order.id ? data.order : o))
        );
        setSelectedOrder(null); // Auto close the form
        showToast("success", `Order #${orderDisplayId} changes saved successfully!`);
      } else {
        const errMsg = data.error || `Update failed (${res.status})`;
        setOrderModalMsg({ text: errMsg, type: "error" });
        showToast("error", errMsg);
      }
    } catch (err: any) {
      const errMsg = err.message || "Failed to update order";
      setOrderModalMsg({ text: errMsg, type: "error" });
      showToast("error", errMsg);
    } finally {
      setIsSavingOrder(false);
    }
  };

  const handleLinkOrdersSubmit = async (targetOrd: ERPOrder) => {
    if (!linkOrderTarget) return;
    setIsLinkingOrders(true);
    try {
      const res = await fetch("/api/admin/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "link_orders",
          primary_order_id: linkOrderTarget.id,
          target_order_id: targetOrd.id,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast("success", data.message || "Orders linked as one group");
        setLinkOrderTarget(null);
        setLinkOrderQuery("");
        await fetchOrders();
      } else {
        showToast("error", data.error || "Failed to link orders");
      }
    } catch (err: any) {
      showToast("error", err.message || "Error linking orders");
    } finally {
      setIsLinkingOrders(false);
    }
  };

  const handleManualWAConfirm = async () => {
    if (!selectedOrder) return;
    try {
      const res = await fetch(`/api/orders/whatsapp-confirm?orderId=${encodeURIComponent(selectedOrder.id)}`);
      const updated = {
        ...selectedOrder,
        whatsapp_confirm_status: "confirmed",
        whatsapp_token_used: true,
      };
      setSelectedOrder(updated);
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      showToast("success", `Order #${selectedOrder.shopify_order_id || selectedOrder.id} manually verified!`);
    } catch (e: any) {
      showToast("error", e.message || "Manual confirmation failed");
    }
  };

  const handleGenerateAWB = async () => {
    if (!selectedOrder) return;
    setIsGeneratingAWB(true);
    setOrderModalMsg(null);
    try {
      const res = await fetch("/api/admin/sync/shiprocket", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate_awb",
          order_id: selectedOrder.id,
          preferredCourier: editCourier,
          pickupLocation: editPickupLocation,
        }),
      });
      const data = await res.json();
      if (data.success && data.awb) {
        setEditAWB(data.awb);
        setEditDeliveryStatus(data.delivery_status || "In Transit");
        if (data.courier) setEditCourier(data.courier);

        const updated = {
          ...selectedOrder,
          shiprocket_awb: data.awb,
          tracking_number: data.awb,
          courier_partner: data.courier || selectedOrder.courier_partner,
          ...(data.shipping_cost !== undefined ? { shipping_cost: data.shipping_cost } : {}),
          delivery_status: data.delivery_status || "In Transit",
          status: data.delivery_status || "In Transit",
        };
        setSelectedOrder(updated);
        setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
        showToast("success", `Generated AWB ${data.awb} via ${data.courier || "Courier"}!`);
        setOrderModalMsg({
          text: data.message || `Generated AWB ${data.awb} via ${data.courier || "Courier"}!`,
          type: "success",
        });
      } else {
        const errMsg = data.error || "Failed to generate Shiprocket AWB";
        setOrderModalMsg({ text: errMsg, type: "error" });
        showToast("error", errMsg);
      }
    } catch (err: any) {
      const errMsg = err.message || "Network error while generating AWB";
      setOrderModalMsg({ text: errMsg, type: "error" });
      showToast("error", errMsg);
    } finally {
      setIsGeneratingAWB(false);
    }
  };

  const handleSyncShiprocketAll = async () => {
    setIsSyncingShiprocket(true);
    try {
      const res = await fetch("/api/admin/sync/shiprocket");
      const data = await res.json();
      if (data.success) {
        showToast("success", data.message || "Shiprocket orders synced successfully!");
        await fetchOrders();
      } else {
        showToast("error", data.error || "Failed to sync with Shiprocket");
      }
    } catch (e: any) {
      showToast("error", e.message || "Error syncing with Shiprocket");
    } finally {
      setIsSyncingShiprocket(false);
    }
  };

  const handleResendWAButtons = async (ord: ERPOrder) => {
    setActionLoadingId(ord.id);
    setActionType("resend");
    try {
      const res = await fetch("/api/admin/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "resend_wa_buttons",
          order_id: ord.id,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const updatedOrder = data.order || ord;
        setOrders((prev) =>
          prev.map((o) => (o.id === ord.id ? { ...o, ...updatedOrder } : o))
        );
        if (selectedOrder && selectedOrder.id === ord.id) {
          setSelectedOrder((prev) => (prev ? { ...prev, ...updatedOrder } : null));
        }
        showToast(
          "success",
          `WhatsApp message with Confirm & Cancel buttons sent to ${updatedOrder.customer_phone || ord.customer_phone}!`
        );
      } else {
        const errMsg = data.error || "Failed to resend WhatsApp buttons";
        showToast("error", errMsg);
      }
    } catch (err: any) {
      showToast("error", err.message || "Network error while resending WhatsApp buttons");
    } finally {
      setActionLoadingId(null);
      setActionType(null);
    }
  };

  const handleManualConfirmOrder = async (ord: ERPOrder) => {
    setActionLoadingId(ord.id);
    setActionType("confirm");
    try {
      const res = await fetch("/api/admin/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "manual_confirm",
          order_id: ord.id,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.order) {
        setOrders((prev) =>
          prev.map((o) => (o.id === data.order.id ? { ...o, ...data.order } : o))
        );
        if (selectedOrder && selectedOrder.id === data.order.id) {
          setSelectedOrder((prev) => (prev ? { ...prev, ...data.order } : null));
          setEditDeliveryStatus(data.order.delivery_status || "Processing");
          if (data.order.shiprocket_awb) setEditAWB(data.order.shiprocket_awb);
          if (data.order.courier_partner) setEditCourier(data.order.courier_partner);
        }
        showToast(
          "success",
          `Order #${data.order.shopify_order_id || ord.id} confirmed! Normal confirmation WhatsApp dispatched.`
        );
      } else {
        const errMsg = data.error || "Failed to manually confirm order";
        showToast("error", errMsg);
      }
    } catch (err: any) {
      showToast("error", err.message || "Network error while confirming order");
    } finally {
      setActionLoadingId(null);
      setActionType(null);
    }
  };

  const handleManualCancelOrder = async () => {
    if (!orderToCancel) return;
    const ord = orderToCancel;
    setActionLoadingId(ord.id);
    setActionType("cancel");
    try {
      const combinedReason = cancelNotes.trim()
        ? `${cancelReason} - ${cancelNotes.trim()}`
        : cancelReason;
      const res = await fetch("/api/admin/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "manual_cancel",
          order_id: ord.id,
          reason: combinedReason,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.order) {
        setOrders((prev) =>
          prev.map((o) => (o.id === data.order.id ? { ...o, ...data.order } : o))
        );
        if (selectedOrder && selectedOrder.id === data.order.id) {
          setSelectedOrder((prev) => (prev ? { ...prev, ...data.order } : null));
          setEditDeliveryStatus("Cancelled");
          if (data.order.payment_status) setEditPaymentStatus(data.order.payment_status);
        }
        const refundMsg = data.refund ? ` (Refund ₹${data.refund.amount} initiated)` : "";
        showToast(
          "success",
          `Order #${data.order.shopify_order_id || ord.id} cancelled successfully${refundMsg}. Customer WhatsApp notification sent.`
        );
        setOrderToCancel(null);
      } else {
        const errMsg = data.error || "Failed to cancel order";
        showToast("error", errMsg);
      }
    } catch (err: any) {
      showToast("error", err.message || "Network error while cancelling order");
    } finally {
      setActionLoadingId(null);
      setActionType(null);
    }
  };

  const handleUpdateRefundStatus = async (
    ord: ERPOrder,
    newStatus: "Refund Pending" | "Refunded" | "Refund Rejected",
    customRefundAmount?: number
  ) => {
    setActionLoadingId(ord.id);
    setActionType("refund_update");

    const bd = getOrderPaymentBreakdown(ord as any);
    const computedAmt = bd.isCod ? bd.onlinePaid : Number(ord.total_amount || 0);
    const finalAmt = customRefundAmount !== undefined ? customRefundAmount : computedAmt;

    try {
      const res = await fetch("/api/admin/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_refund_status",
          order_id: ord.id,
          refund_status: newStatus,
          refund_amount: finalAmt,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setOrders((prev) =>
          prev.map((o) => (o.id === ord.id ? { ...o, payment_status: newStatus } : o))
        );
        if (selectedOrder && selectedOrder.id === ord.id) {
          setSelectedOrder((prev) => (prev ? { ...prev, payment_status: newStatus } : null));
          setEditPaymentStatus(newStatus);
        }
        showToast("success", `Refund status for Order #${ord.shopify_order_id || ord.id} updated to "${newStatus}"!`);
      } else {
        const errMsg = data.error || "Failed to update refund status";
        showToast("error", errMsg);
      }
    } catch (err: any) {
      showToast("error", err.message || "Network error while updating refund status");
    } finally {
      setActionLoadingId(null);
      setActionType(null);
    }
  };

  const handleToggleSentToCustomer = async (ord: ERPOrder) => {
    const prevVal = Boolean(ord.sent_to_customer);
    const nextVal = !prevVal;

    setOrders((prev) =>
      prev.map((o) => (o.id === ord.id ? { ...o, sent_to_customer: nextVal } : o))
    );
    if (selectedOrder && selectedOrder.id === ord.id) {
      setSelectedOrder((prev) => (prev ? { ...prev, sent_to_customer: nextVal } : null));
    }

    try {
      const res = await fetch("/api/admin/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_id: ord.id,
          sent_to_customer: nextVal,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to update status");
      }
      showToast(
        "success",
        `Order ${ord.shopify_order_id || ord.id} ${
          nextVal ? 'marked as "Sent to Customer"' : 'unmarked from "Sent to Customer"'
        }`
      );
    } catch (err: any) {
      // Revert optimistic update on failure
      setOrders((prev) =>
        prev.map((o) => (o.id === ord.id ? { ...o, sent_to_customer: prevVal } : o))
      );
      if (selectedOrder && selectedOrder.id === ord.id) {
        setSelectedOrder((prev) => (prev ? { ...prev, sent_to_customer: prevVal } : null));
      }
      showToast("error", err.message || "Failed to update Sent to Customer status");
    }
  };

  const handleSaveSupplierOrderId = async () => {
    if (!supplierOrderIdTarget) return;
    setIsSavingSupplierOrderId(true);
    const cleaned = supplierOrderIdInput.trim();
    try {
      const res = await fetch("/api/admin/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_id: supplierOrderIdTarget.id,
          supplier_order_id: cleaned,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to save Supplier Order ID");
      }
      setOrders((prev) =>
        prev.map((o) =>
          o.id === supplierOrderIdTarget.id ? { ...o, supplier_order_id: cleaned } : o
        )
      );
      if (selectedOrder && selectedOrder.id === supplierOrderIdTarget.id) {
        setSelectedOrder((prev) => (prev ? { ...prev, supplier_order_id: cleaned } : null));
        setEditSupplierOrderId(cleaned);
      }
      showToast(
        "success",
        cleaned
          ? `Supplier Order ID "${cleaned}" saved for ${supplierOrderIdTarget.shopify_order_id || supplierOrderIdTarget.id}`
          : `Supplier Order ID cleared for ${supplierOrderIdTarget.shopify_order_id || supplierOrderIdTarget.id}`
      );
      setSupplierOrderIdTarget(null);
    } catch (err: any) {
      showToast("error", err.message || "Failed to save Supplier Order ID");
    } finally {
      setIsSavingSupplierOrderId(false);
    }
  };

  const handleSaveAdminNote = async () => {
    if (!noteModalTarget) return;
    setIsSavingNote(true);
    const cleaned = noteModalInput.trim();
    try {
      const res = await fetch("/api/admin/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_id: noteModalTarget.id,
          admin_note: cleaned,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to save order note");
      }
      setOrders((prev) =>
        prev.map((o) => (o.id === noteModalTarget.id ? { ...o, admin_note: cleaned } : o))
      );
      if (selectedOrder && selectedOrder.id === noteModalTarget.id) {
        setSelectedOrder((prev) => (prev ? { ...prev, admin_note: cleaned } : null));
        setEditAdminNote(cleaned);
      }
      showToast(
        "success",
        cleaned
          ? `Note saved for ${noteModalTarget.shopify_order_id || noteModalTarget.id}`
          : `Note cleared for ${noteModalTarget.shopify_order_id || noteModalTarget.id}`
      );
      setNoteModalTarget(null);
    } catch (err: any) {
      showToast("error", err.message || "Failed to save order note");
    } finally {
      setIsSavingNote(false);
    }
  };

  const handleCreditToSupplier = async () => {
    if (!selectedOrder) return;
    setIsCreditingSupplier(true);
    setOrderModalMsg(null);
    try {
      const creditRes = await fetch("/api/admin/rto-ledger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          supplier_id: selectedOrder.supplier_id || "sup-a",
          order_id: selectedOrder.shopify_order_id,
          product_name: selectedOrder.items?.[0]?.product_name || "Returned Product",
          amount: selectedOrder.product_cost || 400,
          status: "Credited",
          notes: `RTO item returned & restocked. Credited ₹${selectedOrder.product_cost} to supplier ledger.`,
        }),
      });
      const creditData = await creditRes.json();
      if (creditData.success) {
        const patchRes = await fetch("/api/admin/orders", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            order_id: selectedOrder.id,
            rto_status: "Supplier Credited",
          }),
        });
        const patchData = await patchRes.json();
        if (patchData.success && patchData.order) {
          setSelectedOrder(patchData.order);
          setOrders((prev) =>
            prev.map((o) => (o.id === patchData.order.id ? patchData.order : o))
          );
        }
        const successMsg = `Successfully credited ₹${selectedOrder.product_cost} to supplier balance!`;
        setOrderModalMsg({
          text: successMsg,
          type: "success",
        });
        showToast("success", successMsg);
      } else {
        const errMsg = creditData.error || "Credit failed";
        setOrderModalMsg({ text: errMsg, type: "error" });
        showToast("error", errMsg);
      }
    } catch (err: any) {
      const errMsg = err.message || "Failed to credit supplier";
      setOrderModalMsg({ text: errMsg, type: "error" });
      showToast("error", errMsg);
    } finally {
      setIsCreditingSupplier(false);
    }
  };

  useEffect(() => {
    const q = searchParams.get("search");
    if (q !== null && q !== undefined) {
      setSearch(q);
    }
  }, [searchParams]);

  const fetchOrders = async () => {
    setIsRefreshing(true);
    try {
      const url = new URL("/api/admin/orders", window.location.origin);
      if (statusFilter !== "all") url.searchParams.set("delivery_status", statusFilter);
      if (paymentFilter !== "all") url.searchParams.set("payment_method", paymentFilter);
      if (courierFilter !== "all") url.searchParams.set("courier_partner", courierFilter);
      if (search.trim()) url.searchParams.set("search", search.trim());

      const res = await fetch(url.toString(), { cache: "no-store" });
      const data = await res.json();
      if (data.success && Array.isArray(data.orders)) {
        setOrders(data.orders);
      }
    } catch (err) {
      console.warn("Error fetching orders:", err);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetch("/api/admin/settings")
      .then((r) => r.json())
      .then((d) => {
        const sr = d?.settings?.shiprocket;
        if (sr) {
          const locs = Array.isArray(sr.pickup_locations) && sr.pickup_locations.length > 0 ? sr.pickup_locations : null;
          if (locs) setPickupLocations(locs);
          const def = sr.pickup_location && sr.pickup_location !== "Primary" ? sr.pickup_location : locs?.[0];
          if (def) {
            setDefaultPickupLocation(def);
            setEditPickupLocation(def);
          }
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetchOrders();
    const interval = setInterval(fetchOrders, 15000);
    const onFocus = () => fetchOrders();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [statusFilter, paymentFilter, courierFilter, search]);

  const handleExportCSV = () => {
    const headers = [
      "Order ID",
      "Supplier Order ID",
      "Date",
      "Customer",
      "Phone",
      "Total Amount",
      "Product Cost",
      "Shipping Cost",
      "Net Profit",
      "Payment Mode",
      "Courier",
      "AWB Number",
      "Delivery Status",
      "NDR Status",
      "RTO Status",
      "Remittance Status",
      "Admin Note",
    ];

    const rows = orders.map((o) => [
      `"${o.shopify_order_id}"`,
      `"${o.supplier_order_id || ""}"`,
      `"${o.created_at}"`,
      `"${o.customer_name}"`,
      `"${o.customer_phone || ""}"`,
      roundCurrency(o.total_amount),
      roundCurrency(o.product_cost),
      roundCurrency(o.shipping_cost),
      roundCurrency(o.net_profit),
      `"${o.payment_method}"`,
      `"${o.courier_partner || ""}"`,
      `"${o.shiprocket_awb || ""}"`,
      `"${o.delivery_status}"`,
      `"${o.ndr_status}"`,
      `"${o.rto_status}"`,
      `"${o.remittance_status}"`,
      `"${(o.admin_note || "").replace(/"/g, '""')}"`,
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `zupe_orders_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleClearAllOrders = async () => {
    if (!clearWarningConfirmed || isClearingOrders) return;
    setIsClearingOrders(true);
    setClearOrdersError(null);

    try {
      const res = await fetch("/api/admin/orders", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clear_all: true }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to clear orders from database");
      }

      setOrders([]);
      setClearOrdersModalOpen(false);
      setClearWarningConfirmed(false);
      setToastMessage({
        text: "All orders have been permanently cleared from database.",
        type: "success",
      });
      setTimeout(() => setToastMessage(null), 4000);
    } catch (err: any) {
      setClearOrdersError(err.message || "Failed to clear orders from database");
    } finally {
      setIsClearingOrders(false);
    }
  };

  const handleDeleteSingleOrder = async () => {
    if (!orderToDelete || !deleteWarningConfirmed || isDeletingOrder) return;
    setIsDeletingOrder(true);
    setDeleteOrderError(null);

    const target = orderToDelete;
    const displayId = target.shopify_order_id || target.id;

    try {
      const res = await fetch("/api/admin/orders", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order_id: target.id }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || `Failed to delete order ${displayId}`);
      }

      setOrders((prev) => prev.filter((o) => o.id !== target.id));
      if (selectedOrder?.id === target.id) {
        setSelectedOrder(null);
      }
      setOrderToDelete(null);
      setDeleteWarningConfirmed(false);
      showToast("success", `Order ${displayId} permanently deleted from database.`);
    } catch (err: any) {
      setDeleteOrderError(err.message || `Failed to delete order ${displayId}`);
    } finally {
      setIsDeletingOrder(false);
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
          onRefresh={fetchOrders}
          isRefreshing={isRefreshing}
        />

        <main className="flex-1 p-2.5 sm:p-4 lg:p-5 max-w-[1520px] w-full mx-auto space-y-3 sm:space-y-4">
          {/* Header */}
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 sm:gap-3">
            <div className="min-w-0">
              <h1 className="text-base sm:text-xl font-bold text-slate-900 tracking-tight">
                Orders & Logistics Tracking
              </h1>
              <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                Complete order lifecycle, courier AWB tracking, NDR management, and net profit per order.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5 shrink-0">
              <button
                onClick={() => setCreateOrderModalOpen(true)}
                className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-4 py-1.5 sm:py-2 bg-[#FF7A00] hover:bg-[#E66E00] text-white text-[11px] sm:text-sm font-bold rounded-xl transition-all shadow-sm shadow-orange-500/20 active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
                title="Create a new manual order"
              >
                <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white stroke-[2.5]" />
                <span>Create Order</span>
              </button>
              <button
                onClick={handleSyncShiprocketAll}
                disabled={isSyncingShiprocket}
                className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 bg-orange-50 border border-orange-200 hover:bg-orange-100 text-[#FF7A00] text-[11px] sm:text-sm font-semibold rounded-xl transition-all shadow-sm cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                title="Sync AWB, couriers, and live tracking status directly from Shiprocket"
              >
                <RefreshCw className={`w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#FF7A00] ${isSyncingShiprocket ? "animate-spin" : ""}`} />
                <span>{isSyncingShiprocket ? "Syncing..." : "Sync Shiprocket"}</span>
              </button>
              <button
                onClick={handleExportCSV}
                className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-[11px] sm:text-sm font-semibold rounded-xl transition-all shadow-sm whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-500" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setClearWarningConfirmed(false);
                  setClearOrdersError(null);
                  setClearOrdersModalOpen(true);
                }}
                className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 bg-rose-50 border border-rose-200 hover:bg-rose-100 hover:border-rose-300 text-rose-700 text-[11px] sm:text-sm font-semibold rounded-xl transition-all shadow-sm cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
                title="Permanently clear test or all orders from database"
              >
                <Trash2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-rose-600" />
                <span>Clear Orders</span>
              </button>
            </div>
          </div>

          {/* Filters Bar */}
          <div className="bg-white rounded-2xl p-3 sm:p-4 border border-slate-200/90 shadow-sm flex flex-col md:flex-row items-center justify-between gap-2 sm:gap-3">
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search ID, Supplier, Customer, AWB..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-8 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5 rounded-full hover:bg-slate-200/60"
                  aria-label="Clear order search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-2.5 w-full md:w-auto">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full sm:w-auto px-2.5 sm:px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-[11px] sm:text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
              >
                <option value="all">All Delivery Statuses</option>
                <option value="Pending WhatsApp">⏳ Awaiting WhatsApp Confirmation</option>
                <option value="Processing">Processing</option>
                <option value="Pickup Exception">⚠️ Pickup Exception</option>
                <option value="In Transit">In Transit</option>
                <option value="Out for Delivery">Out for Delivery</option>
                <option value="Delivered">Delivered</option>
                <option value="NDR">⚠️ NDR (Non-Delivery)</option>
                <option value="RTO Delivered">RTO Delivered</option>
                <option value="Cancelled">❌ Cancelled</option>
              </select>

              <select
                value={courierFilter}
                onChange={(e) => setCourierFilter(e.target.value)}
                className="w-full sm:w-auto px-2.5 sm:px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-[11px] sm:text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
              >
                <option value="all">All Courier Partners</option>
                {COURIER_PARTNERS.map((partner) => (
                  <option key={partner} value={partner}>
                    {partner}
                  </option>
                ))}
              </select>

              <select
                value={paymentFilter}
                onChange={(e) => setPaymentFilter(e.target.value)}
                className="w-full sm:w-auto px-2.5 sm:px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-[11px] sm:text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
              >
                <option value="all">All Payment Methods</option>
                <option value="COD">Cash on Delivery (COD)</option>
                <option value="Prepaid">Prepaid / UPI</option>
                <option value="Refunded">Refunded (Razorpay)</option>
              </select>

              <button
                type="button"
                onClick={handleResetFilters}
                disabled={!isFiltered}
                className={`w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-sm font-semibold transition-all ${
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

          {/* Table */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
            <div className="overflow-x-auto min-h-[480px] pb-28">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 border-b border-slate-200/80 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  <tr>
                    <th className="py-2.5 px-2 sm:px-2.5">Order ID</th>
                    <th className="py-2.5 px-2">Supplier ID</th>
                    <th className="py-2.5 px-2">Date</th>
                    <th className="py-2.5 px-2">Customer</th>
                    <th className="py-2.5 px-2">Payment</th>
                    <th className="py-2.5 px-2">Selling Price</th>
                    <th className="py-2.5 px-2">COGS & Ship</th>
                    <th className="py-2.5 px-2">Courier & AWB</th>
                    <th className="py-2.5 px-2">Delivery Status</th>
                    <th className="py-2.5 px-2">Net Profit</th>
                    <th className="py-2.5 px-2 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {orders.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="py-12 text-center text-slate-500">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <AlertTriangle className="w-7 h-7 text-slate-300" />
                          <p className="font-semibold text-slate-800 text-sm">
                            No orders match your filter criteria
                          </p>
                          <p className="text-xs text-slate-400">
                            Try changing the delivery status, courier, payment method, or clearing the search box.
                          </p>
                          <div className="flex flex-wrap items-center justify-center gap-2 mt-2">
                            <button
                              type="button"
                              onClick={() => setCreateOrderModalOpen(true)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#FF7A00] hover:bg-[#E66E00] text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                              <span>+ Create New Order</span>
                            </button>
                            {isFiltered && (
                              <button
                                type="button"
                                onClick={handleResetFilters}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold rounded-xl shadow-xs transition-all"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Reset Filters</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    orders.map((ord, idx) => (
                      <tr key={ord.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-2.5 px-2 sm:px-2.5 font-bold text-[#FF7A00] whitespace-nowrap">
                          {ord.shopify_order_id}
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setSupplierOrderIdTarget(ord);
                              setSupplierOrderIdInput(ord.supplier_order_id || "");
                            }}
                            className="text-left cursor-pointer group"
                            title={
                              ord.supplier_order_id
                                ? `Supplier Order ID: ${ord.supplier_order_id} (Click to edit)`
                                : "Click to set Supplier Order ID"
                            }
                          >
                            {ord.supplier_order_id ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-mono text-[10px] font-bold transition-colors">
                                {ord.supplier_order_id}
                              </span>
                            ) : (
                              <span className="text-[11px] text-slate-400 group-hover:text-indigo-600 transition-colors">
                                —
                              </span>
                            )}
                          </button>
                        </td>
                        <td className="py-2.5 px-2 text-slate-500 whitespace-nowrap text-[11px]">
                          {ord.created_at.split(/[T ]/)[0]}
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap">
                          <p className="font-semibold text-slate-900">{ord.customer_name}</p>
                          <a
                            href={`tel:${ord.customer_phone}`}
                            className="text-[11px] text-slate-500 hover:text-[#FF7A00] hover:underline flex items-center gap-1"
                          >
                            <Phone className="w-3 h-3" />
                            <span>{ord.customer_phone}</span>
                          </a>
                          {(() => {
                            let rawItems: any[] = [];
                            if (Array.isArray(ord.items)) rawItems = ord.items;
                            else if (typeof ord.items === "string") {
                              try { rawItems = JSON.parse(ord.items); } catch { rawItems = []; }
                            }
                            const totalQty = rawItems.reduce((acc, it) => acc + Number(it.quantity || 1), 0);
                            const firstName = rawItems[0]?.name || rawItems[0]?.product_name;
                            if (!firstName) return null;
                            const bundleItem = rawItems.find((it) => (it.bundle_tier && Number(it.bundle_tier) > 1) || it.offer_label);

                            return (
                              <div className="space-y-1">
                                <button
                                  type="button"
                                  onClick={() => setItemsPreviewOrder(ord)}
                                  className="group flex items-center gap-1.5 text-left text-[11px] font-bold text-[#FF7A00] hover:text-[#E65100] bg-orange-50/90 hover:bg-orange-100/90 px-2 py-1 rounded-md border border-orange-200 transition-all cursor-pointer mt-1 shadow-2xs"
                                  title="Click to view all purchased products, images & quantities"
                                >
                                  <Package className="w-3.5 h-3.5 text-[#FF7A00] shrink-0 group-hover:scale-110 transition-transform" />
                                  <span className="truncate max-w-[130px]">
                                    {totalQty > 1 ? `${totalQty}× ` : ""}{firstName}
                                    {rawItems.length > 1 ? ` +${rawItems.length - 1} more` : ""}
                                  </span>
                                  <Eye className="w-3 h-3 text-orange-400 group-hover:text-[#E65100] shrink-0 ml-0.5" />
                                </button>
                                {bundleItem && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] font-extrabold bg-gradient-to-r from-orange-100 to-amber-100 text-[#E65100] border border-orange-200">
                                    <span>✨</span>
                                    <span>{bundleItem.offer_label || `Buy ${bundleItem.bundle_tier || totalQty} Save More`}</span>
                                  </span>
                                )}
                                {ord.promo_code && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                                    <Tag className="w-2.5 h-2.5 text-purple-600" />
                                    <span>Promo: {ord.promo_code}</span>
                                    {ord.discount_amount ? <span className="text-purple-600 font-extrabold">(-₹{ord.discount_amount})</span> : null}
                                  </span>
                                )}
                              </div>
                            );
                          })()}
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              ord.payment_method === "COD" || (ord.payment_method && ord.payment_method.toLowerCase().includes("cash on delivery"))
                                ? "bg-amber-50 text-amber-700 border border-amber-200"
                                : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            }`}
                          >
                            {ord.payment_method}
                          </span>
                          <span className="block text-[10px] font-semibold mt-0.5">
                            {ord.payment_status?.toLowerCase() === "refunded" ? (
                              <span className="inline-flex items-center gap-1 text-emerald-700 font-extrabold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Refunded
                              </span>
                            ) : ord.payment_status?.toLowerCase().includes("reject") ? (
                              <span className="inline-flex items-center gap-1 text-rose-700 font-extrabold bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200">
                                <XCircle className="w-3 h-3 text-rose-600" /> Refund Rejected
                              </span>
                            ) : ord.payment_status === "Refund Pending" || ord.payment_status === "refund_pending" ? (
                              <span className="inline-flex items-center gap-1 text-amber-700 font-extrabold bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                                <Clock className="w-3 h-3 text-amber-600" /> Refund Processing
                              </span>
                            ) : ord.payment_status === "Completed" || ord.payment_status === "paid" ? (
                              <span className="text-emerald-600 font-bold">✓ Paid</span>
                            ) : (
                              <span className="text-amber-600 font-medium">Pending</span>
                            )}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap">
                          <span className="font-bold text-slate-900">₹{formatINR(ord.total_amount)}</span>
                          {(() => {
                            const bd = getOrderPaymentBreakdown(ord as any);
                            if (!bd.isCod || bd.onlinePaid <= 0) return null;
                            return (
                              <span className="block text-[10px] text-amber-700 font-medium">
                                (₹{formatINR(bd.onlinePaid)} COD Advance)
                              </span>
                            );
                          })()}
                        </td>
                        <td className="py-2.5 px-2 text-[11px] text-slate-500 whitespace-nowrap">
                          <span>Cost: ₹{formatINR(ord.product_cost)}</span>
                          <span className="block text-[11px] text-slate-400">
                            {Boolean(
                              ord.shiprocket_awb &&
                                !ord.shiprocket_awb.includes("PENDING") &&
                                !ord.shiprocket_awb.startsWith("SR-AWB-")
                            ) || (Boolean(ord.delivery_status) && ord.delivery_status !== "Processing")
                              ? `Ship: ₹${formatINR(ord.shipping_cost || 0)}`
                              : "Ship: Pending"}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap">
                          {ord.whatsapp_confirm_status === "pending_whatsapp" ? (
                            <div>
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200/80">
                                <Clock className="w-3 h-3 text-amber-600" /> Awaiting Confirmation
                              </span>
                              <span className="block text-[10px] text-slate-400 mt-0.5">AWB generated on verify</span>
                            </div>
                          ) : (
                            <>
                              <p className="font-semibold text-slate-800">
                                {ord.courier_partner || (ord.shiprocket_awb && !ord.shiprocket_awb.startsWith("SR-AWB-") ? "Assigned" : "Awaiting Dispatch")}
                              </p>
                              <span className="font-mono text-[11px] text-slate-600">
                                {ord.shiprocket_awb && !ord.shiprocket_awb.startsWith("SR-AWB-") ? ord.shiprocket_awb : "Pending AWB"}
                              </span>
                            </>
                          )}
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap">
                          {ord.whatsapp_confirm_status === "pending_whatsapp" ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300 animate-pulse">
                              <Clock className="w-3.5 h-3.5 text-amber-600" /> Awaiting WA
                            </span>
                          ) : (ord.whatsapp_confirm_status === "cancelled" || ord.delivery_status === "Cancelled" || ord.status === "Cancelled") ? (
                            <div>
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700 border border-rose-200">
                                <X className="w-3.5 h-3.5" /> Cancelled
                              </span>
                              {ord.payment_status === "Refunded" ? (
                                <span className="block text-[9.5px] font-bold text-emerald-700 mt-0.5">
                                  ✓ Refunded
                                </span>
                              ) : ord.payment_status === "Refund Rejected" ? (
                                <span className="block text-[9.5px] font-bold text-rose-600 mt-0.5">
                                  ✕ Refund Rejected
                                </span>
                              ) : (
                                <span className="block text-[9.5px] font-bold text-amber-600 mt-0.5">
                                  ⏳ Refund Pending
                                </span>
                              )}
                            </div>
                          ) : ord.delivery_status === "Delivered" ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Delivered
                            </span>
                          ) : ord.delivery_status === "Pickup Exception" ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                              <AlertTriangle className="w-3.5 h-3.5" /> Pickup Exception
                            </span>
                          ) : ord.delivery_status === "In Transit" ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-100 text-sky-700">
                              <Truck className="w-3.5 h-3.5" /> In Transit
                            </span>
                          ) : ord.delivery_status === "NDR" ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-700">
                              <AlertTriangle className="w-3.5 h-3.5" /> NDR
                            </span>
                          ) : ord.delivery_status === "RTO Delivered" ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700">
                              <RotateCcw className="w-3.5 h-3.5" /> RTO
                            </span>
                          ) : ord.delivery_status === "Out for Delivery" ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-100 text-purple-700">
                              <Clock className="w-3.5 h-3.5" /> Out for Delivery
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700">
                              <Clock className="w-3.5 h-3.5 text-slate-500" /> Processing
                            </span>
                          )}

                          {ord.whatsapp_confirm_status === "confirmed" && (
                            <span className="block text-[10px] text-emerald-600 font-bold mt-0.5">
                              ✓ WA Confirmed
                            </span>
                          )}
                          {Boolean(ord.sent_to_customer) && (
                            <span className="block text-[10px] text-sky-600 font-bold mt-0.5">
                              ✓ Sent to Customer
                            </span>
                          )}
                          {ord.admin_note && (
                            <button
                              type="button"
                              onClick={() => {
                                setNoteModalTarget(ord);
                                setNoteModalInput(ord.admin_note || "");
                              }}
                              title={ord.admin_note}
                              className="mt-0.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/90 text-[9.5px] font-semibold max-w-[130px] cursor-pointer transition-colors"
                            >
                              <StickyNote className="w-2.5 h-2.5 text-amber-600 shrink-0" />
                              <span className="truncate">{ord.admin_note}</span>
                            </button>
                          )}
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap">
                          {(() => {
                            const isCancelled =
                              ord.delivery_status === "Cancelled" ||
                              ord.status === "Cancelled" ||
                              ord.whatsapp_confirm_status === "cancelled";
                            const profit = isCancelled ? 0 : roundCurrency(ord.net_profit || 0);
                            return (
                              <span
                                className={`font-bold ${
                                  profit >= 0 ? "text-emerald-600" : "text-rose-600"
                                }`}
                              >
                                {formatSignedINR(profit)}
                              </span>
                            );
                          })()}
                        </td>
                        <td className="py-2.5 px-2 text-center whitespace-nowrap">
                          <div className="relative inline-block text-left order-action-menu-container">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenMenuOrderId(openMenuOrderId === ord.id ? null : ord.id);
                              }}
                              className={`w-8 h-8 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 border transition-all cursor-pointer ${
                                openMenuOrderId === ord.id
                                  ? "bg-slate-100 text-slate-900 border-slate-300 shadow-inner"
                                  : "border-transparent"
                              }`}
                              title="Order actions"
                              aria-label="Order actions"
                            >
                              <MoreVertical className="w-4 h-4" />
                            </button>

                            {openMenuOrderId === ord.id && (() => {
                              const isOrdCancelled =
                                ord.delivery_status === "Cancelled" ||
                                ord.status === "Cancelled" ||
                                ord.whatsapp_confirm_status === "cancelled";
                              const isOrdDelivered =
                                ord.delivery_status === "Delivered" ||
                                ord.delivery_status === "RTO Delivered";
                              const canResend = !isOrdCancelled && !isOrdDelivered && ord.whatsapp_confirm_status !== "confirmed";
                              const canConfirm = !isOrdCancelled && !isOrdDelivered && ord.whatsapp_confirm_status !== "confirmed";
                              const canCancel = !isOrdCancelled && !isOrdDelivered;
                              const hasActionButtons = canResend || canConfirm || canCancel;

                              return (
                                <div
                                  className={`absolute right-0 w-56 bg-white rounded-2xl shadow-2xl border border-slate-200/90 py-1.5 z-50 animate-in fade-in zoom-in-95 duration-100 text-left ${
                                    idx >= orders.length - 2 && orders.length > 2
                                      ? "bottom-full mb-1.5 origin-bottom-right"
                                      : "top-full mt-1.5 origin-top-right"
                                  }`}
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  {/* 1. Resend WhatsApp Interactive Buttons */}
                                  {canResend && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuOrderId(null);
                                        handleResendWAButtons(ord);
                                      }}
                                      disabled={actionLoadingId === ord.id}
                                      className="w-full px-3.5 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 flex items-center gap-2.5 transition-colors cursor-pointer text-left disabled:opacity-50"
                                    >
                                      {actionLoadingId === ord.id && actionType === "resend" ? (
                                        <RefreshCw className="w-4 h-4 animate-spin text-emerald-600 shrink-0" />
                                      ) : (
                                        <MessageCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                                      )}
                                      <div>
                                        <p className="font-bold text-slate-800">Resend WA Buttons</p>
                                        <p className="text-[10px] text-slate-400 font-normal">Confirm & Cancel prompt</p>
                                      </div>
                                    </button>
                                  )}

                                  {/* 2. Manually Confirm Order */}
                                  {canConfirm && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuOrderId(null);
                                        handleManualConfirmOrder(ord);
                                      }}
                                      disabled={actionLoadingId === ord.id}
                                      className="w-full px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50 flex items-center gap-2.5 transition-colors cursor-pointer text-left disabled:opacity-50"
                                    >
                                      {actionLoadingId === ord.id && actionType === "confirm" ? (
                                        <RefreshCw className="w-4 h-4 animate-spin text-blue-600 shrink-0" />
                                      ) : (
                                        <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                                      )}
                                      <div>
                                        <p className="font-bold text-slate-800">Confirm Order</p>
                                        <p className="text-[10px] text-slate-400 font-normal">Manual verify & notify</p>
                                      </div>
                                    </button>
                                  )}

                                  {/* 3. Cancel Order */}
                                  {canCancel && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuOrderId(null);
                                        setOrderToCancel(ord);
                                        setCancelReason("Customer requested cancellation");
                                        setCancelNotes("");
                                      }}
                                      disabled={actionLoadingId === ord.id}
                                      className="w-full px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 flex items-center gap-2.5 transition-colors cursor-pointer text-left disabled:opacity-50"
                                    >
                                      <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                                      <div>
                                        <p className="font-bold text-slate-800">Cancel Order</p>
                                        <p className="text-[10px] text-slate-400 font-normal">Restock & refund if paid</p>
                                      </div>
                                    </button>
                                  )}

                                  {/* Manual Refund Status Actions (Only for Cancelled Orders) */}
                                  {isOrdCancelled && (
                                    <div className="border-b border-slate-100 pb-1 mb-1">
                                      <div className="px-3.5 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-between">
                                        <span>Refund Status</span>
                                        <span className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded ${
                                          ord.payment_status === "Refunded"
                                            ? "bg-emerald-100 text-emerald-800"
                                            : ord.payment_status === "Refund Rejected"
                                            ? "bg-rose-100 text-rose-800"
                                            : "bg-amber-100 text-amber-800"
                                        }`}>
                                          {ord.payment_status || "Pending"}
                                        </span>
                                      </div>

                                      {ord.payment_status !== "Refunded" && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setOpenMenuOrderId(null);
                                            handleUpdateRefundStatus(ord, "Refunded");
                                          }}
                                          disabled={actionLoadingId === ord.id}
                                          className="w-full px-3.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 flex items-center gap-2 transition-colors cursor-pointer text-left"
                                        >
                                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                          <div>
                                            <p className="font-bold text-slate-800">Mark as Refunded</p>
                                            <p className="text-[9.5px] text-slate-400 font-normal">Customer sees "Refunded"</p>
                                          </div>
                                        </button>
                                      )}

                                      {ord.payment_status !== "Refund Pending" && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setOpenMenuOrderId(null);
                                            handleUpdateRefundStatus(ord, "Refund Pending");
                                          }}
                                          disabled={actionLoadingId === ord.id}
                                          className="w-full px-3.5 py-1.5 text-xs font-semibold text-amber-700 hover:bg-amber-50 flex items-center gap-2 transition-colors cursor-pointer text-left"
                                        >
                                          <RotateCcw className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                          <div>
                                            <p className="font-bold text-slate-800">Set Refund Processing</p>
                                            <p className="text-[9.5px] text-slate-400 font-normal">Customer sees "Processing"</p>
                                          </div>
                                        </button>
                                      )}

                                      {ord.payment_status !== "Refund Rejected" && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setOpenMenuOrderId(null);
                                            handleUpdateRefundStatus(ord, "Refund Rejected");
                                          }}
                                          disabled={actionLoadingId === ord.id}
                                          className="w-full px-3.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 flex items-center gap-2 transition-colors cursor-pointer text-left"
                                        >
                                          <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                                          <div>
                                            <p className="font-bold text-slate-800">Reject Refund</p>
                                            <p className="text-[9.5px] text-slate-400 font-normal">Mark refund ineligible</p>
                                          </div>
                                        </button>
                                      )}
                                    </div>
                                  )}

                                  {hasActionButtons && <div className="my-1 border-t border-slate-100" />}

                                  {/* Sent to Customer Admin Marker Checkbox */}
                                  <label className="w-full px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors cursor-pointer select-none">
                                    <input
                                      type="checkbox"
                                      checked={Boolean(ord.sent_to_customer)}
                                      onChange={() => handleToggleSentToCustomer(ord)}
                                      className="w-4 h-4 rounded border-slate-300 text-[#FF7A00] focus:ring-[#FF7A00] cursor-pointer shrink-0 accent-[#FF7A00]"
                                    />
                                    <div>
                                      <p className="font-bold text-slate-800">Sent to Customer</p>
                                      <p className="text-[10px] text-slate-400 font-normal">Internal admin marker</p>
                                    </div>
                                  </label>

                                  {/* Supplier Order ID */}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuOrderId(null);
                                      setSupplierOrderIdTarget(ord);
                                      setSupplierOrderIdInput(ord.supplier_order_id || "");
                                    }}
                                    className="w-full px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 flex items-center gap-2.5 transition-colors cursor-pointer text-left"
                                  >
                                    <Hash className="w-4 h-4 text-indigo-600 shrink-0" />
                                    <div className="min-w-0">
                                      <p className="font-bold text-slate-800">Supplier Order ID</p>
                                      <p className="text-[10px] text-slate-400 font-normal truncate max-w-[155px]">
                                        {ord.supplier_order_id ? `ID: ${ord.supplier_order_id}` : "Set supplier order ID"}
                                      </p>
                                    </div>
                                  </button>

                                  {/* Admin Note */}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuOrderId(null);
                                      setNoteModalTarget(ord);
                                      setNoteModalInput(ord.admin_note || "");
                                    }}
                                    className="w-full px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-amber-50 hover:text-amber-700 flex items-center gap-2.5 transition-colors cursor-pointer text-left"
                                  >
                                    <StickyNote className="w-4 h-4 text-amber-600 shrink-0" />
                                    <div className="min-w-0">
                                      <p className="font-bold text-slate-800">Note</p>
                                      <p className="text-[10px] text-slate-400 font-normal truncate max-w-[155px]">
                                        {ord.admin_note ? ord.admin_note : "Add note about this order"}
                                      </p>
                                    </div>
                                  </button>

                                  {/* Link Split Order */}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuOrderId(null);
                                      setLinkOrderTarget(ord);
                                      setLinkOrderQuery("");
                                    }}
                                    className="w-full px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-sky-50 hover:text-sky-700 flex items-center gap-2.5 transition-colors cursor-pointer text-left"
                                  >
                                    <Tag className="w-4 h-4 text-sky-600 shrink-0" />
                                    <div className="min-w-0">
                                      <p className="font-bold text-slate-800">Link to Order</p>
                                      <p className="text-[10px] text-slate-400 font-normal truncate max-w-[155px]">
                                        {ord.order_group_id ? `Group: ${ord.order_group_id}` : "Group split supplier orders"}
                                      </p>
                                    </div>
                                  </button>

                                  <div className="my-1 border-t border-slate-100" />

                                  {/* 4. Details Option */}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuOrderId(null);
                                      setSelectedOrder(ord);
                                    }}
                                    className="w-full px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-orange-50 hover:text-[#FF7A00] flex items-center gap-2.5 transition-colors cursor-pointer text-left"
                                  >
                                    <Eye className="w-4 h-4 text-[#FF7A00] shrink-0" />
                                    <div>
                                      <p className="font-bold text-slate-800">Order 360° Details</p>
                                      <p className="text-[10px] text-slate-400 font-normal">View items & logistics</p>
                                    </div>
                                  </button>

                                  <div className="my-1 border-t border-slate-100" />

                                  {/* 5. Permanent Individual Order Deletion */}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuOrderId(null);
                                      setDeleteWarningConfirmed(false);
                                      setDeleteOrderError(null);
                                      setOrderToDelete(ord);
                                    }}
                                    className="w-full px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 flex items-center gap-2.5 transition-colors cursor-pointer text-left"
                                  >
                                    <Trash2 className="w-4 h-4 text-rose-600 shrink-0" />
                                    <div>
                                      <p className="font-bold text-rose-700">Delete Order</p>
                                      <p className="text-[10px] text-slate-400 font-normal">Permanently remove from DB</p>
                                    </div>
                                  </button>
                                </div>
                              );
                            })()}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </main>
      </div>

      {/* Order Detail Modal */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm overflow-hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedOrder(null);
          }}
        >
          <div
            className="bg-white rounded-2xl max-w-xl w-full shadow-2xl border border-slate-200 flex flex-col min-h-0 max-h-[92vh] sm:max-h-[88vh] overflow-hidden animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header (fixed at top) */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 shrink-0 bg-white">
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-slate-900 text-base">
                  Order 360° Management: {selectedOrder.shopify_order_id}
                </h3>
                <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-slate-100 text-slate-700 font-mono">
                  {selectedOrder.id}
                </span>
              </div>
              <button
                onClick={() => setSelectedOrder(null)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
                title="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Form Body */}
            <div
              className="p-6 overflow-y-auto overscroll-contain flex-1 min-h-0 space-y-4"
              style={{ WebkitOverflowScrolling: "touch" }}
            >
              {orderModalMsg && (
                <div
                  className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                    orderModalMsg.type === "success"
                      ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                      : "bg-rose-50 text-rose-800 border border-rose-200"
                  }`}
                >
                  {orderModalMsg.type === "success" ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
                  )}
                  <span>{orderModalMsg.text}</span>
                </div>
              )}

              {/* Customer details card */}
              <div className="bg-slate-50/70 p-3.5 rounded-xl border border-slate-200/80 space-y-2">
                <div className="flex items-center justify-between pb-1.5 border-b border-slate-200/70">
                  <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-[#FF7A00]" />
                    Customer Details
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const lines = [
                        `Name: ${selectedOrder.customer_name || ""}`,
                        `Phone: ${selectedOrder.customer_phone || ""}`,
                        selectedOrder.guest_email ? `Email: ${selectedOrder.guest_email}` : "",
                        `Address: ${selectedOrder.shipping_address || ""}`,
                      ].filter(Boolean);
                      handleCopyCustomerField(lines.join("\n"), "all");
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-orange-50 border border-slate-200 hover:border-orange-200 text-[11px] font-bold text-slate-700 hover:text-[#FF7A00] transition-colors cursor-pointer shadow-2xs"
                    title="Copy customer name, phone, email & address"
                  >
                    {copiedCustomerField === "all" ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-600" />
                        <span className="text-emerald-700">Copied All!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copy All</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 font-medium shrink-0">Customer:</span>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-bold text-slate-900 truncate">{selectedOrder.customer_name}</span>
                    {selectedOrder.customer_name && (
                      <button
                        type="button"
                        onClick={() => handleCopyCustomerField(selectedOrder.customer_name, "name")}
                        className="p-1 rounded-md text-slate-400 hover:text-[#FF7A00] hover:bg-white transition-colors cursor-pointer shrink-0"
                        title="Copy customer name"
                        aria-label="Copy customer name"
                      >
                        {copiedCustomerField === "name" ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 font-medium shrink-0">Phone:</span>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <a href={`tel:${selectedOrder.customer_phone}`} className="font-bold text-[#FF7A00] hover:underline">
                      {selectedOrder.customer_phone}
                    </a>
                    {selectedOrder.customer_phone && (
                      <button
                        type="button"
                        onClick={() => handleCopyCustomerField(selectedOrder.customer_phone || "", "phone")}
                        className="p-1 rounded-md text-slate-400 hover:text-[#FF7A00] hover:bg-white transition-colors cursor-pointer shrink-0"
                        title="Copy phone number"
                        aria-label="Copy phone number"
                      >
                        {copiedCustomerField === "phone" ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {selectedOrder.guest_email && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 font-medium shrink-0">Email:</span>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-slate-700 truncate">{selectedOrder.guest_email}</span>
                      <button
                        type="button"
                        onClick={() => handleCopyCustomerField(selectedOrder.guest_email || "", "email")}
                        className="p-1 rounded-md text-slate-400 hover:text-[#FF7A00] hover:bg-white transition-colors cursor-pointer shrink-0"
                        title="Copy email"
                        aria-label="Copy email"
                      >
                        {copiedCustomerField === "email" ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex items-start justify-between gap-2">
                  <span className="text-slate-500 font-medium shrink-0 pt-0.5">Address:</span>
                  <div className="flex items-start gap-1.5 min-w-0">
                    <span className="text-slate-700 text-right max-w-xs">{selectedOrder.shipping_address}</span>
                    {selectedOrder.shipping_address && (
                      <button
                        type="button"
                        onClick={() => handleCopyCustomerField(selectedOrder.shipping_address || "", "address")}
                        className="p-1 rounded-md text-slate-400 hover:text-[#FF7A00] hover:bg-white transition-colors cursor-pointer shrink-0"
                        title="Copy address"
                        aria-label="Copy address"
                      >
                        {copiedCustomerField === "address" ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Purchased Items & Quantity Breakdown Card */}
              {(() => {
                let parsedItems: any[] = [];
                if (Array.isArray(selectedOrder.items)) {
                  parsedItems = selectedOrder.items;
                } else if (typeof selectedOrder.items === "string") {
                  try {
                    parsedItems = JSON.parse(selectedOrder.items);
                  } catch (e) {
                    parsedItems = [];
                  }
                }
                if (!parsedItems || parsedItems.length === 0) return null;

                const totalUnits = parsedItems.reduce((acc, it) => acc + Number(it.quantity || 1), 0);

                return (
                  <div className="bg-slate-50/70 p-3.5 rounded-xl border border-slate-200/80 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                        <ShoppingBag className="w-3.5 h-3.5 text-[#FF7A00]" />
                        Purchased Items ({parsedItems.length})
                      </span>
                      <span className="text-[11px] font-extrabold text-[#FF7A00] bg-orange-100 px-2 py-0.5 rounded-full">
                        Total Quantity: {totalUnits} unit{totalUnits === 1 ? "" : "s"}
                      </span>
                    </div>

                    <div className="space-y-2">
                      {parsedItems.map((item, idx) => {
                        const itemName = item.name || item.product_name || "Purchased Product";
                        const itemQty = Number(item.quantity || 1);
                        const itemPrice = Number(item.price || item.unit_price || 0);
                        const itemImg = item.image || item.poster_image || "";
                        const isBundle = Boolean((item.bundle_tier && Number(item.bundle_tier) > 1) || item.offer_label);
                        const itemTotal = Number(item.bundle_total || (itemPrice * itemQty));

                        return (
                          <div
                            key={idx}
                            className={`p-3 rounded-xl border text-xs shadow-2xs ${
                              isBundle
                                ? "bg-gradient-to-r from-orange-50/50 via-amber-50/30 to-white border-orange-200"
                                : "bg-white border-slate-200/70"
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2.5 min-w-0">
                                {itemImg ? (
                                  <img
                                    src={itemImg}
                                    alt={itemName}
                                    className="w-11 h-11 object-cover rounded-lg border border-slate-100 shrink-0"
                                  />
                                ) : (
                                  <div className="w-11 h-11 rounded-lg bg-orange-50 text-[#FF7A00] flex items-center justify-center font-bold text-xs shrink-0">
                                    ZP
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <p className="font-bold text-slate-900 truncate max-w-[240px]">
                                    {itemName}
                                  </p>
                                  <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#FF7A00] text-white">
                                      Qty: {itemQty}
                                    </span>
                                    <span className="text-slate-600 text-[11px] font-semibold">
                                      ₹{itemPrice.toLocaleString()} each
                                    </span>
                                    {item.original_price && Number(item.original_price) > itemPrice && (
                                      <span className="text-slate-400 text-[10px] line-through">
                                        ₹{Number(item.original_price).toLocaleString()}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <span className="font-extrabold text-slate-900 block text-xs sm:text-sm">
                                  ₹{itemTotal.toLocaleString()}
                                </span>
                                {item.bundle_savings && Number(item.bundle_savings) > 0 && (
                                  <span className="text-[10px] font-bold text-emerald-600 block">
                                    Saved ₹{Number(item.bundle_savings).toLocaleString()}
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Buy More Save More Badge & Savings Highlight */}
                            {isBundle && (
                              <div className="mt-2 pt-2 border-t border-orange-200/60 flex items-center justify-between flex-wrap gap-2">
                                <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-gradient-to-r from-orange-100 to-amber-100 text-[#E65100] border border-orange-300">
                                  <span>✨</span>
                                  <span>
                                    {item.offer_label || `Buy More Save More: ${itemQty} Units Offer`}
                                  </span>
                                </div>
                                {item.bundle_savings && Number(item.bundle_savings) > 0 && (
                                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                                    🎉 Bundle Discount: ₹{Number(item.bundle_savings).toLocaleString()} OFF
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    {selectedOrder.promo_code && (
                      <div className="mt-3 p-3 rounded-xl bg-purple-50/90 border border-purple-200 flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
                          <Tag className="w-4 h-4 text-purple-600" />
                          <span className="font-bold text-purple-900">
                            Promo Code Applied:{" "}
                            <span className="font-mono bg-purple-100 px-2 py-0.5 rounded text-purple-800 tracking-wider">
                              {selectedOrder.promo_code}
                            </span>
                          </span>
                        </div>
                        {selectedOrder.discount_amount && selectedOrder.discount_amount > 0 && (
                          <span className="font-extrabold text-purple-800 bg-purple-100 px-2.5 py-1 rounded-md border border-purple-200">
                            🎉 -₹{Number(selectedOrder.discount_amount).toLocaleString()} Discount
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Manual Refund Status & Payment Coordination Card (Only for Cancelled Orders) */}
              {(selectedOrder.delivery_status === "Cancelled" ||
                selectedOrder.status === "Cancelled" ||
                selectedOrder.whatsapp_confirm_status === "cancelled" ||
                selectedOrder.payment_status?.toLowerCase().includes("refund")) && (() => {
                const bd = getOrderPaymentBreakdown(selectedOrder as any);
                const isCod = bd.isCod;
                const codAdvance = bd.onlinePaid;
                const refundAmount = isCod ? codAdvance : Number(selectedOrder.total_amount || 0);
                const isStatusRefunded = selectedOrder.payment_status === "Refunded";
                const isStatusRejected = selectedOrder.payment_status === "Refund Rejected";
                const isStatusPending = !isStatusRefunded && !isStatusRejected;

                return (
                  <div className="bg-slate-50 border border-slate-200/90 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-xs">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-200/80 gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                          isStatusRefunded
                            ? "bg-emerald-100 text-emerald-700"
                            : isStatusRejected
                            ? "bg-rose-100 text-rose-700"
                            : "bg-amber-100 text-amber-700"
                        }`}>
                          {isStatusRefunded ? (
                            <CheckCircle2 className="w-4 h-4 stroke-[2.2]" />
                          ) : isStatusRejected ? (
                            <XCircle className="w-4 h-4 stroke-[2.2]" />
                          ) : (
                            <RotateCcw className="w-4 h-4 stroke-[2.2]" />
                          )}
                        </div>
                        <div>
                          <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                            Customer Refund Management
                          </h4>
                          <p className="text-[11px] text-slate-500">
                            {isCod ? `COD Handling Fee (₹${codAdvance} 100% Refundable before dispatch)` : "Prepaid Online Order Refund"}
                          </p>
                        </div>
                      </div>

                      {/* Current Status Pill */}
                      <span className={`px-2.5 py-1 rounded-full text-xs font-extrabold ${
                        isStatusRefunded
                          ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                          : isStatusRejected
                          ? "bg-rose-100 text-rose-800 border border-rose-300"
                          : "bg-amber-100 text-amber-800 border border-amber-300 animate-pulse"
                      }`}>
                        {isStatusRefunded ? "✓ Refund Completed" : isStatusRejected ? "✕ Refund Rejected" : "⏳ Refund Processing"}
                      </span>
                    </div>

                    {/* Payment & Refund Financial Details */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                      <div className="p-2.5 rounded-xl bg-white border border-slate-200/80">
                        <span className="text-[10px] text-slate-400 font-semibold block uppercase">Refundable Amount</span>
                        <span className="font-bold text-slate-900 text-sm">
                          ₹{refundAmount}
                          {isCod && <span className="text-[10px] text-amber-700 font-medium block">(₹{codAdvance} COD Advance)</span>}
                        </span>
                      </div>

                      <div className="p-2.5 rounded-xl bg-white border border-slate-200/80">
                        <span className="text-[10px] text-slate-400 font-semibold block uppercase">Payment ID</span>
                        <span className="font-mono font-bold text-slate-800 text-[11px] truncate block" title={selectedOrder.razorpay_payment_id || "N/A"}>
                          {selectedOrder.razorpay_payment_id || "Recorded at Checkout"}
                        </span>
                      </div>

                      <div className="p-2.5 rounded-xl bg-white border border-slate-200/80 col-span-2 sm:col-span-1">
                        <span className="text-[10px] text-slate-400 font-semibold block uppercase">Customer Phone</span>
                        <span className="font-bold text-slate-800 text-xs">
                          {selectedOrder.customer_phone || "N/A"}
                        </span>
                      </div>
                    </div>

                    <div className="text-[11px] text-slate-600 bg-white/70 p-2.5 rounded-xl border border-slate-200/60 leading-relaxed">
                      💡 <strong>Customer Visibility:</strong> The customer storefront shows <strong>"{isStatusRefunded ? "Refunded" : isStatusRejected ? "Refund Ineligible" : "Refund Processing"}"</strong>. Update status below after manually completing payment or review.
                    </div>

                    {/* Status Updater Buttons */}
                    <div className="pt-1 flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => handleUpdateRefundStatus(selectedOrder, "Refunded", refundAmount)}
                        disabled={actionLoadingId === selectedOrder.id}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          isStatusRefunded
                            ? "bg-emerald-600 text-white shadow-xs"
                            : "bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-300"
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Mark as Refunded</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleUpdateRefundStatus(selectedOrder, "Refund Pending", refundAmount)}
                        disabled={actionLoadingId === selectedOrder.id}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          isStatusPending
                            ? "bg-amber-500 text-white shadow-xs"
                            : "bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-300"
                        }`}
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Set to Refund Processing</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleUpdateRefundStatus(selectedOrder, "Refund Rejected", refundAmount)}
                        disabled={actionLoadingId === selectedOrder.id}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          isStatusRejected
                            ? "bg-rose-600 text-white shadow-xs"
                            : "bg-rose-50 text-rose-800 hover:bg-rose-100 border border-rose-300"
                        }`}
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject Refund</span>
                      </button>

                      {selectedOrder.customer_phone && (
                        <a
                          href={`https://wa.me/${selectedOrder.customer_phone.replace(/[^0-9]/g, "")}?text=${encodeURIComponent(
                            `Hello ${selectedOrder.customer_name},\nRegarding your canceled order ${selectedOrder.shopify_order_id || selectedOrder.id}:\nYour refund of ₹${refundAmount} has been verified.`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold bg-[#25D366] hover:bg-[#1EBE5D] text-white ml-auto transition shadow-xs"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>WhatsApp Customer</span>
                        </a>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* WhatsApp Order Verification Status Card */}
              <div
                className={`p-4 rounded-xl border flex flex-col gap-3.5 ${
                  selectedOrder.whatsapp_confirm_status === "pending_whatsapp"
                    ? "bg-amber-50/80 border-amber-300"
                    : (selectedOrder.whatsapp_confirm_status === "cancelled" || selectedOrder.delivery_status === "Cancelled")
                    ? "bg-rose-50/80 border-rose-300"
                    : "bg-emerald-50/80 border-emerald-300"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                        selectedOrder.whatsapp_confirm_status === "pending_whatsapp"
                          ? "bg-amber-100 text-amber-700"
                          : (selectedOrder.whatsapp_confirm_status === "cancelled" || selectedOrder.delivery_status === "Cancelled")
                          ? "bg-rose-100 text-rose-700"
                          : "bg-emerald-100 text-emerald-700"
                      }`}
                    >
                      {selectedOrder.whatsapp_confirm_status === "pending_whatsapp" ? (
                        <Clock className="w-5 h-5 stroke-[2.2]" />
                      ) : (selectedOrder.whatsapp_confirm_status === "cancelled" || selectedOrder.delivery_status === "Cancelled") ? (
                        <X className="w-5 h-5 stroke-[2.2]" />
                      ) : (
                        <CheckCircle2 className="w-5 h-5 stroke-[2.2]" />
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                          WhatsApp Status:
                        </span>
                        {selectedOrder.whatsapp_confirm_status === "pending_whatsapp" ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-200 text-amber-900 animate-pulse">
                            Awaiting Customer Confirmation
                          </span>
                        ) : (selectedOrder.whatsapp_confirm_status === "cancelled" || selectedOrder.delivery_status === "Cancelled") ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-rose-200 text-rose-900">
                            Order Cancelled
                          </span>
                        ) : (
                          <>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                                selectedOrder.whatsapp_confirmation_sent
                                  ? "bg-emerald-200 text-emerald-900"
                                  : "bg-slate-200 text-slate-800"
                              }`}
                            >
                              {selectedOrder.whatsapp_confirmation_sent ? "Confirmation Sent" : "Not sent"}
                            </span>
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-white/80 text-slate-700 border border-slate-200">
                              Stage: {selectedOrder.delivery_status || selectedOrder.status || "Processing"}
                            </span>
                          </>
                        )}
                      </div>
                      <p className="text-[12px] text-slate-600 mt-1">
                        {selectedOrder.whatsapp_confirm_status === "pending_whatsapp"
                          ? `Interactive message with Confirm & Cancel buttons was sent to ${selectedOrder.customer_phone || "customer"}. Awaiting customer button tap.`
                          : (selectedOrder.whatsapp_confirm_status === "cancelled" || selectedOrder.delivery_status === "Cancelled")
                          ? "Order is cancelled. Customer received standard cancellation notice."
                          : selectedOrder.whatsapp_confirmation_sent
                          ? `Confirmation template sent via WhatsApp API. Current stage: ${selectedOrder.delivery_status || selectedOrder.status || "Processing"}.`
                          : `Current stage is ${selectedOrder.delivery_status || selectedOrder.status || "Processing"}. No WhatsApp confirmation template was sent for this order.`}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Interactive Action Bar inside WhatsApp Card */}
                {(() => {
                  const isModalCancelled =
                    selectedOrder.delivery_status === "Cancelled" ||
                    selectedOrder.status === "Cancelled" ||
                    selectedOrder.whatsapp_confirm_status === "cancelled";
                  const isModalDelivered =
                    selectedOrder.delivery_status === "Delivered" ||
                    selectedOrder.delivery_status === "RTO Delivered";

                  if (isModalCancelled || isModalDelivered) return null;

                  if (selectedOrder.whatsapp_confirm_status === "pending_whatsapp") {
                    return (
                      <div className="pt-2.5 border-t border-amber-200/80 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleResendWAButtons(selectedOrder)}
                          disabled={actionLoadingId === selectedOrder.id}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          title="Resend WhatsApp message with interactive Confirm & Cancel buttons attached"
                        >
                          {actionLoadingId === selectedOrder.id && actionType === "resend" ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <MessageCircle className="w-3.5 h-3.5" />
                          )}
                          <span>Resend WA Buttons</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleManualConfirmOrder(selectedOrder)}
                          disabled={actionLoadingId === selectedOrder.id}
                          className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          title="Manually confirm order (sends normal WhatsApp confirmation to customer)"
                        >
                          {actionLoadingId === selectedOrder.id && actionType === "confirm" ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          <span>Manually Confirm Order</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setOrderToCancel(selectedOrder);
                            setCancelReason("Customer requested cancellation");
                            setCancelNotes("");
                          }}
                          disabled={actionLoadingId === selectedOrder.id}
                          className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          title="Cancel order, restock inventory, process refund if prepaid, and send cancellation notification"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Cancel Order</span>
                        </button>
                      </div>
                    );
                  }

                  if (selectedOrder.whatsapp_confirm_status === "confirmed") {
                    return (
                      <div className="pt-2 border-t border-emerald-200/80 flex items-center justify-between">
                        <span className="text-[11px] text-emerald-800 font-medium">✓ Order confirmed and ready for fulfillment.</span>
                        <button
                          type="button"
                          onClick={() => {
                            setOrderToCancel(selectedOrder);
                            setCancelReason("Customer requested cancellation");
                            setCancelNotes("");
                          }}
                          disabled={actionLoadingId === selectedOrder.id}
                          className="px-2.5 py-1 text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Cancel Order</span>
                        </button>
                      </div>
                    );
                  }

                  return null;
                })()}
              </div>

              {/* Order Group & Source Banner */}
              {(selectedOrder.order_group_id || selectedOrder.order_source) && (
                <div className="bg-slate-50 px-3.5 py-2.5 rounded-xl border border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span>
                    Source: <strong>{selectedOrder.order_source || "Website"}</strong>
                  </span>
                  {selectedOrder.order_group_id && (
                    <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200 font-mono text-[11px] font-bold">
                      Linked Group: {selectedOrder.order_group_id}
                    </span>
                  )}
                </div>
              )}

              {/* Editable Operational Controls */}
              <div className="p-4 rounded-xl border border-orange-100 bg-orange-50/30 space-y-3">
                <h4 className="font-bold text-xs uppercase tracking-wider text-slate-800">
                  Update Logistics & Delivery Status
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Delivery Status
                    </label>
                    <select
                      value={editDeliveryStatus}
                      onChange={(e) => setEditDeliveryStatus(e.target.value)}
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
                    >
                      <option value="Processing">Processing</option>
                      <option value="Pickup Exception">Pickup Exception</option>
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
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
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
                        onClick={handleGenerateAWB}
                        disabled={isGeneratingAWB}
                        className="text-[11px] font-bold text-[#FF7A00] hover:text-[#E66E00] flex items-center gap-1 disabled:opacity-50"
                      >
                        {isGeneratingAWB ? (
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
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      COD Remittance Status
                    </label>
                    <select
                      value={editRemittance}
                      onChange={(e) => setEditRemittance(e.target.value)}
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
                    >
                      <option value="Pending">Pending</option>
                      <option value="Remitted">Remitted</option>
                      <option value="Settled">Settled</option>
                      <option value="N/A">N/A (Prepaid)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Payment Status
                    </label>
                    <select
                      value={editPaymentStatus}
                      onChange={(e) => setEditPaymentStatus(e.target.value)}
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
                    >
                      <option value="Pending">Pending</option>
                      <option value="Completed">Completed / Paid</option>
                      <option value="Refunded">Refunded (Razorpay / Instant)</option>
                      <option value="Failed">Failed</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Pickup Location (Shiprocket Dispatch)
                    </label>
                    <select
                      value={editPickupLocation}
                      onChange={(e) => setEditPickupLocation(e.target.value)}
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
                    >
                      {pickupLocations.map((loc) => (
                        <option key={loc} value={loc}>
                          {loc}
                        </option>
                      ))}
                      {editPickupLocation && !pickupLocations.includes(editPickupLocation) && (
                        <option value={editPickupLocation}>{editPickupLocation}</option>
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Supplier Order ID
                    </label>
                    <input
                      type="text"
                      value={editSupplierOrderId}
                      onChange={(e) => setEditSupplierOrderId(e.target.value)}
                      placeholder="e.g. SUP-98421"
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
                    />
                  </div>

                  <div className="sm:col-span-2 grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-2 border-t border-orange-100">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Supplier
                      </label>
                      <select
                        value={editSupplierId}
                        onChange={(e) => {
                          const nextSupId = e.target.value;
                          setEditSupplierId(nextSupId);
                          const sup = suppliersList.find((s) => s.id === nextSupId);
                          if (sup?.cod_collector) {
                            setEditPayoutOwner(
                              sup.cod_collector === "direct_upi"
                                ? "direct_to_me"
                                : sup.cod_collector === "supplier_courier"
                                  ? "supplier"
                                  : "shiprocket"
                            );
                          }
                        }}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800"
                      >
                        {!editSupplierId && <option value="">Select Supplier</option>}
                        {suppliersList.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Payout Owner
                      </label>
                      <select
                        value={editPayoutOwner}
                        onChange={(e) => setEditPayoutOwner(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800"
                      >
                        <option value="shiprocket">Shiprocket</option>
                        <option value="supplier">Supplier (Direct)</option>
                        <option value="direct_to_me">Direct to me</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Product Cost (COGS) (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={editProductCost}
                        onChange={(e) => setEditProductCost(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Supplier Quote (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={editSupplierQuote}
                        onChange={(e) => setEditSupplierQuote(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Extra Cost (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={editExtraCost}
                        onChange={(e) => setEditExtraCost(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Order Source
                      </label>
                      <select
                        value={editOrderSource}
                        onChange={(e) => setEditOrderSource(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800"
                      >
                        <option value="Website">Website</option>
                        <option value="WhatsApp">WhatsApp</option>
                        <option value="Instagram">Instagram</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Admin Note
                    </label>
                    <textarea
                      rows={2}
                      value={editAdminNote}
                      onChange={(e) => setEditAdminNote(e.target.value)}
                      placeholder="Add any internal note about this order..."
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00] resize-none"
                    />
                  </div>
                </div>

                {/* RTO Supplier Credit Button */}
                {(editDeliveryStatus === "RTO Delivered" || selectedOrder.status === "Returned") && (
                  <div className="pt-2 border-t border-orange-100 flex items-center justify-between">
                    <div>
                      <span className="text-[11px] font-bold text-slate-600 block">Supplier Credit Memo</span>
                      <span className="text-xs text-slate-500">
                        {selectedOrder.rto_status === "Supplier Credited"
                          ? "✓ Supplier ledger has been credited"
                          : `Claim ₹${selectedOrder.product_cost} back from supplier`}
                      </span>
                    </div>

                    {selectedOrder.rto_status === "Supplier Credited" ? (
                      <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                        ✓ Supplier Credited (₹{selectedOrder.product_cost})
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={handleCreditToSupplier}
                        disabled={isCreditingSupplier}
                        className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{isCreditingSupplier ? "Crediting..." : `Credit ₹${selectedOrder.product_cost} to Supplier`}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Financial Profitability Breakdown */}
              <div className="space-y-1.5 pt-1 text-xs">
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Selling Price (Revenue):</span>
                  <span className="font-bold text-slate-900">₹{formatINR(selectedOrder.total_amount)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Product Supplier Cost (COGS):</span>
                  <span className="font-semibold text-slate-700">₹{formatINR(selectedOrder.product_cost)}</span>
                </div>
                {Number(selectedOrder.extra_cost || 0) > 0 && (
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500">Extra Cost:</span>
                    <span className="font-semibold text-slate-700">₹{formatINR(selectedOrder.extra_cost)}</span>
                  </div>
                )}
                {Number(selectedOrder.razorpay_fee || 0) > 0 && (
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500">Razorpay Gateway Fee:</span>
                    <span className="font-semibold text-slate-700">₹{formatINR(selectedOrder.razorpay_fee)}</span>
                  </div>
                )}
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">
                    Forward Shipping (Shiprocket):
                    {Number((selectedOrder as any).cod_charge) > 0 &&
                      Number(selectedOrder.shipping_cost) >= Number((selectedOrder as any).cod_charge) && (
                        <span className="block text-[10px] text-slate-400">
                          Freight ₹{formatINR(Number(selectedOrder.shipping_cost) - Number((selectedOrder as any).cod_charge))} + COD ₹{formatINR((selectedOrder as any).cod_charge)}
                        </span>
                      )}
                  </span>
                  <span className="font-semibold text-slate-700">₹{formatINR(selectedOrder.shipping_cost)}</span>
                </div>
                {selectedOrder.rto_shipping_charge > 0 && (
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500">Reverse RTO Freight:</span>
                    <span className="font-semibold text-rose-600">₹{formatINR(selectedOrder.rto_shipping_charge)}</span>
                  </div>
                )}
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Attributed Ad Spend (Meta):</span>
                  <span className="font-semibold text-purple-600">₹{formatINR(selectedOrder.ad_spend_attributed)}</span>
                </div>
                <div className="flex justify-between py-1.5 border-t border-slate-200">
                  <span className="font-bold text-slate-900">Net Profit:</span>
                  {(() => {
                    const isCancelled =
                      selectedOrder.delivery_status === "Cancelled" ||
                      selectedOrder.status === "Cancelled" ||
                      selectedOrder.whatsapp_confirm_status === "cancelled";
                    const profit = isCancelled ? 0 : roundCurrency(selectedOrder.net_profit || 0);
                    return (
                      <span className={`font-black text-base ${profit >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                        {formatSignedINR(profit)}
                      </span>
                    );
                  })()}
                </div>
              </div>
            </div>

            {/* Modal Footer (fixed at bottom) */}
            <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50/80 shrink-0 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="px-4 py-2 bg-white hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl font-semibold text-xs transition-all shadow-sm"
              >
                Close
              </button>

              <button
                type="button"
                onClick={handleSaveOrderUpdates}
                disabled={isSavingOrder}
                className="px-5 py-2 bg-[#FF7A00] hover:bg-[#E66E00] text-white rounded-xl font-semibold text-xs transition-all shadow-sm shadow-orange-500/25 flex items-center gap-1.5 disabled:opacity-50"
              >
                {isSavingOrder ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving Changes...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Save Order Changes</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Order Confirmation Modal */}
      {orderToCancel && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 bg-slate-900/70 backdrop-blur-sm overflow-y-auto animate-in fade-in duration-150"
          onClick={(e) => {
            if (e.target === e.currentTarget && actionLoadingId !== orderToCancel.id) {
              setOrderToCancel(null);
            }
          }}
        >
          <div
            className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 bg-rose-50/80 border-b border-rose-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-rose-100 text-rose-600 flex items-center justify-center">
                  <XCircle className="w-5 h-5 stroke-[2.2]" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">
                    Cancel Order #{orderToCancel.shopify_order_id || orderToCancel.id}
                  </h3>
                  <p className="text-xs text-rose-600 font-semibold">
                    Order Cancellation & Customer Notification
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOrderToCancel(null)}
                disabled={actionLoadingId === orderToCancel.id}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-white/80 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-4">
              {/* Order Quick Summary */}
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/80 space-y-2 text-xs">
                <div className="flex justify-between items-center text-slate-600">
                  <span className="font-medium">Customer:</span>
                  <span className="font-bold text-slate-900">{orderToCancel.customer_name} ({orderToCancel.customer_phone})</span>
                </div>
                <div className="flex justify-between items-center text-slate-600">
                  <span className="font-medium">Order Total:</span>
                  <span className="font-bold text-slate-900 font-mono">₹{orderToCancel.total_amount}</span>
                </div>
                <div className="flex justify-between items-center text-slate-600">
                  <span className="font-medium">Payment Method:</span>
                  <span className="font-bold uppercase text-slate-900">{orderToCancel.payment_method}</span>
                </div>
              </div>

              {/* Prepaid / COD Context Banner */}
              {orderToCancel.payment_method !== "COD" &&
               !orderToCancel.payment_method?.toLowerCase().includes("cash on delivery") ? (
                <div className="p-3.5 bg-purple-50 rounded-xl border border-purple-200 flex items-start gap-2.5">
                  <RotateCcw className="w-4 h-4 text-purple-700 mt-0.5 shrink-0" />
                  <div className="text-xs text-purple-900">
                    <p className="font-bold">Refund Coordination (₹{orderToCancel.total_amount})</p>
                    <p className="mt-0.5 text-purple-700 text-[11px] leading-relaxed">
                      This is a prepaid order. Cancelling will mark the order as Cancelled, restock product inventory, and retrieve customer payment details for refund processing.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 bg-amber-50 rounded-xl border border-amber-200 flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
                  <div className="text-xs text-amber-900">
                    <p className="font-bold">Cash on Delivery Order</p>
                    <p className="mt-0.5 text-amber-700 text-[11px] leading-relaxed">
                      No customer payment was captured. Cancelling will restock product inventory and release reserved units.
                    </p>
                  </div>
                </div>
              )}

              {/* Cancellation Reason Selector */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Cancellation Reason
                </label>
                <select
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                >
                  <option value="Customer requested via phone call">Customer requested via phone call</option>
                  <option value="Customer requested cancellation via WhatsApp / Chat">Customer requested cancellation via WhatsApp / Chat</option>
                  <option value="Customer unresponsive to WhatsApp verification">Customer unresponsive to WhatsApp verification</option>
                  <option value="Customer address incomplete or unreachable">Customer address incomplete or unreachable</option>
                  <option value="Duplicate order / Customer changed mind">Duplicate order / Customer changed mind</option>
                  <option value="Item temporarily out of stock">Item temporarily out of stock</option>
                  <option value="Fraud check / Operational reason">Fraud check / Operational reason</option>
                </select>
              </div>

              {/* Optional Custom Note */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Internal Note (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Spoke with customer at 11:30 AM"
                  value={cancelNotes}
                  onChange={(e) => setCancelNotes(e.target.value)}
                  className="w-full text-xs border border-slate-300 rounded-xl px-3 py-2 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                />
              </div>

              {/* Customer Experience Notice */}
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-[11px] text-slate-500 leading-relaxed">
                ℹ️ <strong>Customer Experience:</strong> Customer will receive standard order cancellation WhatsApp & email templates, and their order on &quot;My Orders&quot; will show Cancelled seamlessly without mentioning admin action.
              </div>
            </div>

            {/* Modal Actions */}
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setOrderToCancel(null)}
                disabled={actionLoadingId === orderToCancel.id}
                className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-bold text-slate-700 hover:bg-white transition-colors cursor-pointer disabled:opacity-50"
              >
                Keep Order
              </button>
              <button
                type="button"
                onClick={handleManualCancelOrder}
                disabled={actionLoadingId === orderToCancel.id}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {actionLoadingId === orderToCancel.id && actionType === "cancel" ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Processing Cancellation...</span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Confirm Order Cancellation</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Purchased Products Preview Popup Modal */}
      {itemsPreviewOrder && (() => {
        let previewItems: any[] = [];
        if (Array.isArray(itemsPreviewOrder.items)) {
          previewItems = itemsPreviewOrder.items;
        } else if (typeof itemsPreviewOrder.items === "string") {
          try {
            previewItems = JSON.parse(itemsPreviewOrder.items);
          } catch {
            previewItems = [];
          }
        }
        if (previewItems.length === 0 && (itemsPreviewOrder as any).product_name) {
          previewItems = [
            {
              product_name: (itemsPreviewOrder as any).product_name,
              quantity: 1,
              unit_price: itemsPreviewOrder.total_amount,
              image: (itemsPreviewOrder as any).image || "",
            },
          ];
        }
        const totalUnits = previewItems.reduce((acc, it) => acc + Number(it.quantity || 1), 0);

        return (
          <div
            className="fixed inset-0 z-[999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs transition-opacity animate-in fade-in duration-200"
            onClick={(e) => {
              if (e.target === e.currentTarget) setItemsPreviewOrder(null);
            }}
          >
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full max-h-[85vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
              {/* Header */}
              <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between bg-white">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#FF7A00]/10 border border-[#FF7A00]/20 flex items-center justify-center text-[#FF7A00] shrink-0">
                    <ShoppingBag className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-bold text-slate-900">Purchased Products</h3>
                      <span className="text-xs font-mono font-bold text-[#FF7A00] bg-orange-100/80 px-2 py-0.5 rounded-md shrink-0">
                        {itemsPreviewOrder.shopify_order_id || itemsPreviewOrder.id}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      Customer: <strong className="text-slate-800">{itemsPreviewOrder.customer_name}</strong>
                      {itemsPreviewOrder.customer_phone ? ` (${itemsPreviewOrder.customer_phone})` : ""}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setItemsPreviewOrder(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0 ml-2"
                  title="Close popup"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Items List */}
              <div className="p-4 sm:p-5 overflow-y-auto space-y-3.5 divide-y divide-slate-100 flex-1">
                {previewItems.length === 0 ? (
                  <div className="py-8 text-center text-slate-400 text-sm">
                    <Package className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                    No products recorded for this order.
                  </div>
                ) : (
                  previewItems.map((it: any, i: number) => {
                    const name = it.product_name || it.name || `Item #${i + 1}`;
                    const qty = Number(it.quantity || 1);
                    const unitPrice = Number(it.unit_price || it.price || 0);
                    const subtotal = it.bundle_total || (unitPrice * qty);
                    const img = it.image || it.poster_image || it.img || it.product_image || "";
                    const offerLabel =
                      it.offer_label ||
                      (it.bundle_tier && Number(it.bundle_tier) > 1
                        ? `Buy ${it.bundle_tier} Save More`
                        : null);

                    return (
                      <div key={i} className={`flex items-start gap-3.5 ${i > 0 ? "pt-3.5" : ""}`}>
                        {/* Product Image Thumbnail */}
                        <div className="w-16 h-16 rounded-xl bg-slate-100 border border-slate-200/90 overflow-hidden shrink-0 flex items-center justify-center relative shadow-2xs">
                          {img ? (
                            <img
                              src={img}
                              alt={name}
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                (e.target as HTMLElement).style.display = "none";
                              }}
                            />
                          ) : null}
                          <Package className="w-6 h-6 text-slate-400 absolute -z-0" />
                        </div>

                        {/* Product Details */}
                        <div className="flex-1 min-w-0">
                          <h4 className="text-sm font-bold text-slate-900 leading-snug break-words">
                            {name}
                          </h4>
                          {offerLabel && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-gradient-to-r from-orange-100 to-amber-100 text-[#E65100] border border-orange-200 mt-1">
                              <span>✨</span>
                              <span>{offerLabel}</span>
                            </span>
                          )}
                          <div className="flex items-center gap-2.5 mt-1.5 text-xs text-slate-500">
                            <span>
                              Unit Price: <strong className="text-slate-800">₹{unitPrice.toLocaleString("en-IN")}</strong>
                            </span>
                            {it.bundle_savings ? (
                              <span className="text-emerald-600 font-semibold text-[11px]">
                                (Saved ₹{it.bundle_savings})
                              </span>
                            ) : null}
                          </div>
                        </div>

                        {/* Quantity Pill & Price Subtotal */}
                        <div className="text-right shrink-0">
                          <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-lg text-xs font-black bg-orange-100 text-[#E65100] border border-orange-200/80 shadow-2xs">
                            Qty: {qty}
                          </span>
                          <p className="text-sm font-black text-slate-900 mt-1.5">
                            ₹{subtotal.toLocaleString("en-IN")}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Modal Footer */}
              <div className="p-4 sm:p-5 bg-slate-50 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-start">
                  <span className="text-xs text-slate-500">
                    Total: <strong className="text-slate-800">{previewItems.length} items</strong> ({totalUnits} units)
                  </span>
                  <span className="text-xs text-slate-300">•</span>
                  <span className="text-sm font-black text-[#FF7A00]">
                    ₹{Number(itemsPreviewOrder.total_amount || 0).toLocaleString("en-IN")}
                  </span>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold ${
                      itemsPreviewOrder.payment_method === "COD" ||
                      (itemsPreviewOrder.payment_method &&
                        itemsPreviewOrder.payment_method.toLowerCase().includes("cash"))
                        ? "bg-amber-100 text-amber-800 border border-amber-200"
                        : "bg-emerald-100 text-emerald-800 border border-emerald-200"
                    }`}
                  >
                    {itemsPreviewOrder.payment_method}
                  </span>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => {
                      const target = itemsPreviewOrder;
                      setItemsPreviewOrder(null);
                      setSelectedOrder(target);
                    }}
                    className="flex-1 sm:flex-none px-3.5 py-2 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-2xs"
                  >
                    <span>Manage 360°</span>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setItemsPreviewOrder(null)}
                    className="flex-1 sm:flex-none px-4 py-2 bg-[#FF7A00] hover:bg-[#E66E00] text-white text-xs font-bold rounded-xl transition-all cursor-pointer shadow-sm shadow-orange-500/25"
                  >
                    Done
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Create Manual Order Modal */}
      {createOrderModalOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 bg-slate-900/70 backdrop-blur-sm overflow-y-auto animate-in fade-in duration-150"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSubmittingOrder) {
              setCreateOrderModalOpen(false);
            }
          }}
        >
          <div
            className="bg-white rounded-2xl max-w-4xl w-full shadow-2xl border border-slate-200 overflow-hidden my-auto animate-in zoom-in-95 duration-150 flex flex-col max-h-[92vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 bg-white border-b border-slate-200 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#FF7A00]/10 text-[#FF7A00] flex items-center justify-center border border-orange-200">
                  <Package className="w-5 h-5 stroke-[2.2]" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base sm:text-lg flex items-center gap-2">
                    Create Manual Order
                    <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-md bg-orange-100 text-[#FF7A00]">
                      Admin ERP
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    Enter customer delivery details, select products, and instantly create order
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCreateOrderModalOpen(false)}
                disabled={isSubmittingOrder}
                className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body - Scrollable */}
            <form onSubmit={handleCreateManualOrder} className="flex flex-col flex-1 overflow-hidden">
              <div className="p-5 sm:p-6 space-y-6 overflow-y-auto flex-1">
                {/* Section 1: Customer Details */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-1.5">
                    <User className="w-3.5 h-3.5 text-[#FF7A00]" />
                    <span>1. Customer & Shipping Details</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Full Name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={custName}
                        onChange={(e) => setCustName(e.target.value)}
                        placeholder="e.g. Rahul Sharma"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[#FF7A00] text-sm text-slate-800"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Phone Number <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="tel"
                          required
                          value={custPhone}
                          onChange={(e) => setCustPhone(e.target.value)}
                          placeholder="10-digit mobile number"
                          className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[#FF7A00] text-sm text-slate-800"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Email Address <span className="text-slate-400 font-normal">(Optional for order tracking email)</span>
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="email"
                        value={custEmail}
                        onChange={(e) => setCustEmail(e.target.value)}
                        placeholder="e.g. rahul@example.com"
                        className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[#FF7A00] text-sm text-slate-800"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Street Address / House / Flat / Landmark <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={custAddress}
                      onChange={(e) => setCustAddress(e.target.value)}
                      placeholder="e.g. Flat 302, Green Valley Apts, MG Road"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[#FF7A00] text-sm text-slate-800"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-semibold text-slate-700">
                          Pincode <span className="text-rose-500">*</span>
                        </label>
                        {isLookingUpPin && (
                          <span className="text-[10px] text-orange-600 font-medium animate-pulse">
                            Checking...
                          </span>
                        )}
                        {pinVerified && !isLookingUpPin && (
                          <span className="inline-flex items-center gap-1 text-[10px] text-emerald-600 font-bold">
                            <Check className="w-3 h-3" /> Auto-filled
                          </span>
                        )}
                      </div>
                      <input
                        type="text"
                        required
                        maxLength={6}
                        value={custPincode}
                        onChange={(e) => {
                          const val = e.target.value.replace(/\D/g, "").slice(0, 6);
                          setCustPincode(val);
                          if (val.length === 6) {
                            lookupPincodeAuto(val);
                          } else {
                            setPinVerified(false);
                          }
                        }}
                        placeholder="6-digit PIN"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[#FF7A00] text-sm font-mono text-slate-800"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        City <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={custCity}
                        onChange={(e) => setCustCity(e.target.value)}
                        placeholder="City / District"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[#FF7A00] text-sm text-slate-800"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        State <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={custState}
                        onChange={(e) => setCustState(e.target.value)}
                        placeholder="State"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[#FF7A00] text-sm text-slate-800"
                      />
                    </div>
                  </div>
                </div>

                {/* Section 2: Order Items & Products */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-1.5">
                    <div className="flex items-center gap-2">
                      <ShoppingBag className="w-3.5 h-3.5 text-[#FF7A00]" />
                      <span>2. Order Products ({selectedItems.length})</span>
                    </div>
                    {catalogProducts.length > 0 && (
                      <span className="text-[11px] font-semibold text-slate-400">
                        {catalogProducts.length} store products available
                      </span>
                    )}
                  </div>

                  {/* Pick from existing catalog products */}
                  <div className="space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {/* Catalog Dropdown Picker */}
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Select from Store Products:
                        </label>
                        <select
                          value=""
                          onChange={(e) => {
                            const prodId = e.target.value;
                            if (!prodId) return;
                            const found = catalogProducts.find((p) => p.id === prodId);
                            if (found) {
                              handleAddProduct(found);
                              e.target.value = "";
                            }
                          }}
                          className="w-full px-3 py-2 bg-slate-50 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[#FF7A00] cursor-pointer"
                        >
                          <option value="">-- Choose a product to add --</option>
                          {catalogProducts.map((prod) => (
                            <option key={prod.id} value={prod.id}>
                              {prod.name} — ₹{prod.price} ({prod.in_stock ?? 50} in stock)
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Fast Search Input */}
                      <div className="relative">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Or Search Products:
                        </label>
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={productSearchQuery}
                            onChange={(e) => setProductSearchQuery(e.target.value)}
                            placeholder="Type product name (e.g. Shoe Dryer, Iron...)"
                            className="w-full pl-8 pr-3.5 py-2 bg-slate-50 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-[#FF7A00] text-xs text-slate-800"
                          />
                        </div>

                        {/* Search Results Dropdown */}
                        {productSearchQuery.trim().length > 0 && (
                          <div className="absolute left-0 right-0 top-full mt-1.5 z-20 bg-white rounded-xl border border-slate-200 shadow-xl max-h-60 overflow-y-auto divide-y divide-slate-100">
                            {filteredCatalogProducts.length === 0 ? (
                              <div className="p-3 text-center text-xs text-slate-400">
                                No products found matching &quot;{productSearchQuery}&quot;
                              </div>
                            ) : (
                              filteredCatalogProducts.map((prod) => (
                                <div
                                  key={prod.id}
                                  onClick={() => {
                                    handleAddProduct(prod);
                                    setProductSearchQuery("");
                                  }}
                                  className="p-2.5 flex items-center justify-between hover:bg-orange-50/50 cursor-pointer transition-colors"
                                >
                                  <div className="flex items-center gap-2.5">
                                    <img
                                      src={prod.poster_image || (prod.images && prod.images[0]) || "/products/ripple-lamp.jpg"}
                                      alt={prod.name}
                                      className="w-9 h-9 rounded-lg object-cover bg-slate-100 border border-slate-200 shrink-0"
                                    />
                                    <div>
                                      <div className="text-xs font-bold text-slate-800 line-clamp-1">{prod.name}</div>
                                      <div className="text-[11px] text-slate-500">
                                        Stock: <span className="font-semibold text-slate-700">{prod.in_stock ?? 50}</span> • ₹{prod.price}
                                      </div>
                                    </div>
                                  </div>
                                  <span className="text-xs font-bold text-[#FF7A00] bg-orange-100/60 px-2 py-1 rounded-md">
                                    + Add
                                  </span>
                                </div>
                              ))
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Selected Items List */}
                  {selectedItems.length === 0 ? (
                    <div className="p-5 text-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/60 text-slate-400 text-xs">
                      No products added yet. Select a product from the dropdown above or search your catalog to add items.
                    </div>
                  ) : (
                    <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
                      {selectedItems.map((item, idx) => (
                        <div key={idx} className="p-3 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-center gap-3 flex-1 min-w-0">
                            <img
                              src={item.posterImage || "/products/ripple-lamp.jpg"}
                              alt={item.productName}
                              className="w-11 h-11 rounded-lg object-cover bg-slate-100 border border-slate-200 shrink-0"
                            />
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-bold text-slate-900 line-clamp-1">
                                {item.productName}
                              </p>
                              <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                                <span>Catalog Product</span>
                                <span>•</span>
                                <span>Stock: <strong className="text-slate-700">{item.stock ?? 50}</strong></span>
                                <span>•</span>
                                <span>Total: <strong className="text-slate-800">₹{(item.unitPrice * item.quantity).toLocaleString("en-IN")}</strong></span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 self-end sm:self-auto">
                            {/* Unit Price */}
                            <div className="flex items-center gap-1">
                              <span className="text-xs text-slate-400 font-medium">₹</span>
                              <input
                                type="number"
                                min={0}
                                value={item.unitPrice}
                                onChange={(e) => handleUpdateItemPrice(idx, Number(e.target.value))}
                                className="w-20 px-2 py-1 border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 text-right focus:outline-none focus:border-[#FF7A00]"
                                title="Unit Price"
                              />
                            </div>

                            {/* Quantity Controls */}
                            <div className="flex items-center border border-slate-200 rounded-lg overflow-hidden bg-slate-50">
                              <button
                                type="button"
                                onClick={() => handleUpdateItemQty(idx, item.quantity - 1)}
                                className="p-1 hover:bg-slate-200 text-slate-600 transition-colors cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-8 text-center text-xs font-bold text-slate-800">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleUpdateItemQty(idx, item.quantity + 1)}
                                className="p-1 hover:bg-slate-200 text-slate-600 transition-colors cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            {/* Remove Item */}
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(idx)}
                              className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                              title="Remove product"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Section 3: Payment & Fulfillment Settings */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-1.5">
                    <CreditCard className="w-3.5 h-3.5 text-[#FF7A00]" />
                    <span>3. Payment & Delivery Options</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Payment Method
                      </label>
                      <select
                        value={paymentMethod}
                        onChange={(e) => {
                          const method = e.target.value;
                          setPaymentMethod(method);
                          if (method === "COD") {
                            setPaymentStatus("Pending");
                          } else {
                            setPaymentStatus("Completed");
                          }
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#FF7A00]"
                      >
                        <option value="COD">Cash on Delivery (COD)</option>
                        <option value="Prepaid">Prepaid (UPI / Cards / NetBanking)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Payment Status
                      </label>
                      <select
                        value={paymentStatus}
                        onChange={(e) => setPaymentStatus(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#FF7A00]"
                      >
                        <option value="Pending">Pending</option>
                        <option value="Completed">Completed (Paid)</option>
                        <option value="Failed">Failed</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Order Initial Status
                      </label>
                      <select
                        value={deliveryStatus}
                        onChange={(e) => setDeliveryStatus(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#FF7A00]"
                      >
                        <option value="Processing">Processing</option>
                        <option value="Confirmed">Confirmed</option>
                        <option value="In Transit">In Transit</option>
                        <option value="Delivered">Delivered</option>
                      </select>
                    </div>
                  </div>

                  {/* Order Source & Advance Collection (WhatsApp / Manual Orders) */}
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-1">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Order Source
                      </label>
                      <select
                        value={orderSource}
                        onChange={(e) => setOrderSource(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#FF7A00]"
                      >
                        <option value="WhatsApp">WhatsApp</option>
                        <option value="Website">Website</option>
                        <option value="Instagram">Instagram</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Advance Amount (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={advanceAmt}
                        onChange={(e) => setAdvanceAmt(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#FF7A00]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Advance Received Via
                      </label>
                      <select
                        value={advanceMethod}
                        onChange={(e) => setAdvanceMethod(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#FF7A00]"
                      >
                        <option value="UPI to bank">UPI to bank</option>
                        <option value="Razorpay link">Razorpay link</option>
                        <option value="Cash">Cash</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        UTR / Reference
                      </label>
                      <input
                        type="text"
                        placeholder="UPI Ref / Plink ID"
                        value={advanceUtr}
                        onChange={(e) => setAdvanceUtr(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono text-slate-800 focus:outline-none focus:border-[#FF7A00]"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleSendAdvanceLink}
                      disabled={isSendingPayLink}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>{isSendingPayLink ? "Creating Link..." : "Send Razorpay payment link"}</span>
                    </button>
                    {generatedPayLink && (
                      <a
                        href={generatedPayLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-mono text-emerald-700 underline truncate max-w-xs"
                      >
                        {generatedPayLink}
                      </a>
                    )}
                  </div>

                  {/* Financial calculation: Shipping & Discount */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Shipping Charge (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={shippingAmt}
                        onChange={(e) => setShippingAmt(Number(e.target.value) || 0)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#FF7A00]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Discount Amount (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={discountAmt}
                        onChange={(e) => setDiscountAmt(Number(e.target.value) || 0)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#FF7A00]"
                      />
                    </div>
                  </div>

                  {/* Notification Checkboxes */}
                  <div className="p-3 bg-amber-50/60 rounded-xl border border-amber-200/60 space-y-2 pt-2.5">
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sendWhatsApp}
                        onChange={(e) => setSendWhatsApp(e.target.checked)}
                        className="w-4 h-4 text-[#FF7A00] rounded border-slate-300 focus:ring-[#FF7A00]"
                      />
                      <span className="text-xs font-medium text-slate-700">
                        Send instant WhatsApp confirmation alert to customer
                      </span>
                    </label>

                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sendEmail}
                        onChange={(e) => setSendEmail(e.target.checked)}
                        className="w-4 h-4 text-[#FF7A00] rounded border-slate-300 focus:ring-[#FF7A00]"
                      />
                      <span className="text-xs font-medium text-slate-700">
                        Send order confirmation email (if email address provided)
                      </span>
                    </label>
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="p-4 sm:px-6 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-4 text-xs">
                  <div>
                    <span className="text-slate-400">Subtotal:</span>{" "}
                    <span className="font-semibold text-slate-700">₹{orderSubtotal.toLocaleString("en-IN")}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Grand Total:</span>{" "}
                    <span className="font-bold text-base text-slate-900 font-mono">
                      ₹{orderTotal.toLocaleString("en-IN")}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCreateOrderModalOpen(false)}
                    disabled={isSubmittingOrder}
                    className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl font-semibold text-xs transition-all shadow-sm cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingOrder || selectedItems.length === 0}
                    className="px-5 py-2 bg-[#FF7A00] hover:bg-[#E66E00] text-white rounded-xl font-bold text-xs transition-all shadow-sm shadow-orange-500/25 flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    {isSubmittingOrder ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Creating Order...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Create & Submit Order</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Individual Order Deletion Security Warning Modal */}
      {orderToDelete && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-4 bg-slate-900/75 backdrop-blur-sm overflow-y-auto animate-in fade-in duration-150"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isDeletingOrder) {
              setOrderToDelete(null);
            }
          }}
        >
          <div className="bg-white rounded-3xl shadow-2xl border border-rose-100 max-w-lg w-full overflow-hidden animate-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="p-5 sm:p-6 bg-white border-b border-rose-200/80 flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-rose-100/90 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0 shadow-sm">
                  <AlertTriangle className="w-6 h-6 stroke-[2.5]" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                    Delete Order {orderToDelete.shopify_order_id || orderToDelete.id}
                  </h3>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 bg-rose-100/80 px-2 py-0.5 rounded-md uppercase tracking-wider">
                      <ShieldAlert className="w-3 h-3" />
                      Irreversible Action
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !isDeletingOrder && setOrderToDelete(null)}
                disabled={isDeletingOrder}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-white/80 border border-transparent hover:border-slate-200 transition-colors cursor-pointer shrink-0 disabled:opacity-40"
                title="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 sm:p-6 space-y-4">
              {/* Detailed Warning Notice */}
              <div className="bg-rose-50/80 border border-rose-200/90 rounded-2xl p-4 text-xs sm:text-sm text-rose-950 space-y-2">
                <p className="font-semibold flex items-center gap-1.5 text-rose-900">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  Warning: You are about to permanently delete this order.
                </p>
                <p className="text-slate-700 leading-relaxed text-xs sm:text-sm">
                  Order <strong>{orderToDelete.shopify_order_id || orderToDelete.id}</strong> ({orderToDelete.customer_name} •{" "}
                  <strong>₹{formatINR(orderToDelete.total_amount)}</strong> • {orderToDelete.payment_method}) — including its line items,
                  influencer attribution records, and customer tracking data — will be permanently removed from Cloudflare D1 and dashboard analytics.
                </p>
                <p className="text-slate-600 text-xs leading-relaxed">
                  <strong>Note:</strong> Deleting an order does <strong>not</strong> cancel Shiprocket courier pickups, restock inventory, or refund payments
                  (use <em>Cancel Order</em> first if needed). Once executed, <strong>this cannot be undone or recovered</strong>.
                </p>
              </div>

              {/* Error Message if any */}
              {deleteOrderError && (
                <div className="p-3 bg-red-100/80 border border-red-300 rounded-xl text-xs font-semibold text-red-800 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
                  <span>{deleteOrderError}</span>
                </div>
              )}

              {/* Mandatory Security Confirmation (type DELETE) */}
              <div className="pt-2 space-y-2.5">
                <label className="flex items-start gap-3 p-3.5 bg-slate-50 hover:bg-slate-100/80 border border-slate-200 hover:border-rose-300 rounded-2xl cursor-pointer transition-all select-none">
                  <input
                    type="checkbox"
                    checked={deleteWarningConfirmed}
                    onChange={(e) => setDeleteWarningConfirmed(e.target.checked)}
                    disabled={isDeletingOrder}
                    className="mt-0.5 w-4 h-4 text-rose-600 rounded border-slate-300 focus:ring-rose-500 cursor-pointer disabled:opacity-50"
                  />
                  <div className="text-xs sm:text-sm text-slate-700 leading-snug">
                    <span className="font-bold text-slate-900 block mb-0.5">
                      Security Confirmation Check:
                    </span>
                    I understand what I am doing and confirm that I want to permanently delete order{" "}
                    <strong>{orderToDelete.shopify_order_id || orderToDelete.id}</strong> from the database.
                  </div>
                </label>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Type <span className="font-mono font-bold text-rose-600">DELETE</span> to unlock
                  </label>
                  <input
                    type="text"
                    value={deleteConfirmText}
                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                    placeholder="DELETE"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold"
                  />
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 sm:p-5 bg-slate-50 border-t border-slate-100 flex flex-col-reverse sm:flex-row items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setOrderToDelete(null);
                  setDeleteConfirmText("");
                }}
                disabled={isDeletingOrder}
                className="w-full sm:w-auto px-4 py-2.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl font-semibold text-xs sm:text-sm transition-all shadow-sm cursor-pointer disabled:opacity-50"
              >
                Cancel / Keep Order
              </button>

              {/* Proceed Delete Button Only Visible Once Ticked + Typed DELETE */}
              {deleteWarningConfirmed && deleteConfirmText.trim() === "DELETE" ? (
                <button
                  type="button"
                  onClick={handleDeleteSingleOrder}
                  disabled={isDeletingOrder}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-rose-600 hover:bg-rose-700 active:scale-95 text-white rounded-xl text-xs sm:text-sm font-bold shadow-lg shadow-rose-600/30 transition-all cursor-pointer disabled:opacity-50 animate-in fade-in zoom-in-95 duration-150"
                >
                  {isDeletingOrder ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin text-white" />
                      <span>Deleting Order...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-4 h-4 text-white stroke-[2.5]" />
                      <span>Permanently Delete Order</span>
                    </>
                  )}
                </button>
              ) : (
                <div className="flex items-center gap-1.5 text-xs text-slate-400 font-medium">
                  <Lock className="w-3.5 h-3.5 text-slate-400" />
                  <span>Tick the box above to reveal delete button</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Clear All Orders Security Warning Modal */}
      {clearOrdersModalOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-4 bg-slate-900/75 backdrop-blur-sm overflow-y-auto animate-in fade-in duration-150"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isClearingOrders) {
              setClearOrdersModalOpen(false);
            }
          }}
        >
          <div className="bg-white rounded-3xl shadow-2xl border border-rose-100 max-w-lg w-full overflow-hidden animate-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="p-5 sm:p-6 bg-white border-b border-rose-200/80 flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-rose-100/90 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0 shadow-sm">
                  <AlertTriangle className="w-6 h-6 stroke-[2.5]" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                    Clear All Orders from Database
                  </h3>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 bg-rose-100/80 px-2 py-0.5 rounded-md uppercase tracking-wider">
                      <ShieldAlert className="w-3 h-3" />
                      Irreversible Action
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !isClearingOrders && setClearOrdersModalOpen(false)}
                disabled={isClearingOrders}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-white/80 border border-transparent hover:border-slate-200 transition-colors cursor-pointer shrink-0 disabled:opacity-40"
                title="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 sm:p-6 space-y-4">
              {/* Detailed Warning Notice */}
              <div className="bg-rose-50/80 border border-rose-200/90 rounded-2xl p-4 text-xs sm:text-sm text-rose-950 space-y-2">
                <p className="font-semibold flex items-center gap-1.5 text-rose-900">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  Warning: You are about to wipe the orders database.
                </p>
                <p className="text-slate-700 leading-relaxed text-xs sm:text-sm">
                  This will permanently delete <strong>all {orders.length} order(s)</strong>, customer order tracking records, and line items from Cloudflare D1.
                </p>
                <p className="text-slate-600 text-xs leading-relaxed">
                  Use this to wipe test orders and reset the orders ledger. Once executed, <strong>this cannot be undone or recovered</strong>.
                </p>
              </div>

              {/* Error Message if any */}
              {clearOrdersError && (
                <div className="p-3 bg-red-100/80 border border-red-300 rounded-xl text-xs font-semibold text-red-800 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
                  <span>{clearOrdersError}</span>
                </div>
              )}

              {/* Mandatory Security Confirmation (type DELETE) */}
              <div className="pt-2 space-y-2.5">
                <label className="flex items-start gap-3 p-3.5 bg-slate-50 hover:bg-slate-100/80 border border-slate-200 hover:border-rose-300 rounded-2xl cursor-pointer transition-all select-none">
                  <input
                    type="checkbox"
                    checked={clearWarningConfirmed}
                    onChange={(e) => setClearWarningConfirmed(e.target.checked)}
                    disabled={isClearingOrders}
                    className="mt-0.5 w-4 h-4 text-rose-600 rounded border-slate-300 focus:ring-rose-500 cursor-pointer disabled:opacity-50"
                  />
                  <div className="text-xs sm:text-sm text-slate-700 leading-snug">
                    <span className="font-bold text-slate-900 block mb-0.5">
                      Security Confirmation Check:
                    </span>
                    I understand what I am doing and confirm that I want to permanently delete all {orders.length} order(s) from the database.
                  </div>
                </label>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Type <span className="font-mono font-bold text-rose-600">DELETE</span> to unlock
                  </label>
                  <input
                    type="text"
                    value={clearConfirmText}
                    onChange={(e) => setClearConfirmText(e.target.value)}
                    placeholder="DELETE"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold"
                  />
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 sm:p-5 bg-slate-50 border-t border-slate-100 flex flex-col-reverse sm:flex-row items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setClearOrdersModalOpen(false);
                  setClearConfirmText("");
                }}
                disabled={isClearingOrders}
                className="w-full sm:w-auto px-4 py-2.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl font-semibold text-xs sm:text-sm transition-all shadow-sm cursor-pointer disabled:opacity-50"
              >
                Cancel / Keep Orders
              </button>

              {/* Proceed Delete Button Only Visible Once Ticked + Typed DELETE */}
              {clearWarningConfirmed && clearConfirmText.trim() === "DELETE" ? (
                <button
                  type="button"
                  onClick={handleClearAllOrders}
                  disabled={isClearingOrders}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-rose-600 hover:bg-rose-700 active:scale-95 text-white rounded-xl text-xs sm:text-sm font-bold shadow-lg shadow-rose-600/30 transition-all cursor-pointer disabled:opacity-50 animate-in fade-in zoom-in-95 duration-150"
                >
                  {isClearingOrders ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin text-white" />
                      <span>Clearing Database...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-4 h-4 text-white stroke-[2.5]" />
                      <span>Permanently Delete All Orders</span>
                    </>
                  )}
                </button>
              ) : (
                <div className="flex items-center gap-1.5 text-xs text-slate-400 font-medium">
                  <Lock className="w-3.5 h-3.5 text-slate-400" />
                  <span>Tick the box above to reveal delete button</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Supplier Order ID Modal */}
      {supplierOrderIdTarget && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSavingSupplierOrderId) {
              setSupplierOrderIdTarget(null);
            }
          }}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 bg-indigo-50/70 border-b border-indigo-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                  <Hash className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Supplier Order ID</h3>
                  <p className="text-[11px] text-slate-500">
                    Order {supplierOrderIdTarget.shopify_order_id || supplierOrderIdTarget.id} · {supplierOrderIdTarget.customer_name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSupplierOrderIdTarget(null)}
                disabled={isSavingSupplierOrderId}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-white transition-colors"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Supplier Order ID
                </label>
                <input
                  type="text"
                  autoFocus
                  value={supplierOrderIdInput}
                  onChange={(e) => setSupplierOrderIdInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !isSavingSupplierOrderId) {
                      handleSaveSupplierOrderId();
                    }
                  }}
                  placeholder="Enter supplier order ID (e.g. SUP-10428)"
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm font-mono font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
                <p className="text-[11px] text-slate-400 mt-1.5">
                  Shown in the Supplier ID column so admins can quickly track this order with the supplier.
                </p>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2">
              {supplierOrderIdTarget.supplier_order_id ? (
                <button
                  type="button"
                  onClick={() => setSupplierOrderIdInput("")}
                  disabled={isSavingSupplierOrderId}
                  className="text-xs font-semibold text-rose-600 hover:text-rose-700 px-2.5 py-1.5 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                >
                  Clear ID
                </button>
              ) : (
                <div />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSupplierOrderIdTarget(null)}
                  disabled={isSavingSupplierOrderId}
                  className="px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl font-semibold text-xs transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveSupplierOrderId}
                  disabled={isSavingSupplierOrderId}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs shadow-sm transition-all cursor-pointer disabled:opacity-50"
                >
                  {isSavingSupplierOrderId ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Save Supplier ID</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Order Admin Note Modal */}
      {noteModalTarget && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSavingNote) {
              setNoteModalTarget(null);
            }
          }}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 bg-amber-50/80 border-b border-amber-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                  <StickyNote className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Order Note</h3>
                  <p className="text-[11px] text-slate-500">
                    Order {noteModalTarget.shopify_order_id || noteModalTarget.id} · {noteModalTarget.customer_name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setNoteModalTarget(null)}
                disabled={isSavingNote}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-white transition-colors"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Admin Note
                </label>
                <textarea
                  rows={4}
                  autoFocus
                  value={noteModalInput}
                  onChange={(e) => setNoteModalInput(e.target.value)}
                  placeholder="Write any internal note about this order (customer request, supplier follow-up, courier issue, etc.)..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs sm:text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 resize-y"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2">
              {noteModalTarget.admin_note ? (
                <button
                  type="button"
                  onClick={() => setNoteModalInput("")}
                  disabled={isSavingNote}
                  className="text-xs font-semibold text-rose-600 hover:text-rose-700 px-2.5 py-1.5 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                >
                  Clear Note
                </button>
              ) : (
                <div />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setNoteModalTarget(null)}
                  disabled={isSavingNote}
                  className="px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl font-semibold text-xs transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveAdminNote}
                  disabled={isSavingNote}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#FF7A00] hover:bg-[#E66E00] text-white rounded-xl font-bold text-xs shadow-sm transition-all cursor-pointer disabled:opacity-50"
                >
                  {isSavingNote ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Save Note</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Link Split Orders Modal */}
      {linkOrderTarget && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm"
          onClick={() => setLinkOrderTarget(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-slate-900 text-base">
                  Link Order {linkOrderTarget.shopify_order_id || linkOrderTarget.id}
                </h3>
                <p className="text-xs text-slate-500">
                  Group split supplier orders so they share one advance &amp; count as 1 purchase.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLinkOrderTarget(null)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              value={linkOrderQuery}
              onChange={(e) => setLinkOrderQuery(e.target.value)}
              placeholder="Search order # or customer name..."
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
            />
            <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
              {orders
                .filter(
                  (o) =>
                    o.id !== linkOrderTarget.id &&
                    (!linkOrderQuery.trim() ||
                      (o.shopify_order_id || o.id).toLowerCase().includes(linkOrderQuery.toLowerCase()) ||
                      (o.customer_name || "").toLowerCase().includes(linkOrderQuery.toLowerCase()))
                )
                .slice(0, 12)
                .map((cand) => (
                  <button
                    key={cand.id}
                    type="button"
                    disabled={isLinkingOrders}
                    onClick={() => handleLinkOrdersSubmit(cand)}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-sky-50 flex items-center justify-between text-xs cursor-pointer"
                  >
                    <div>
                      <span className="font-bold text-[#FF7A00]">{cand.shopify_order_id || cand.id}</span>
                      <span className="ml-2 font-semibold text-slate-800">{cand.customer_name}</span>
                    </div>
                    <span className="font-bold text-slate-700">₹{formatINR(cand.total_amount)}</span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Floating Toast Notification Alert */}
      {toastMessage && (
        <div className="fixed top-5 right-5 sm:right-6 z-[9999] max-w-sm sm:max-w-md w-full shadow-2xl transition-all animate-in fade-in slide-in-from-top-4 duration-300">
          <div
            className={`p-4 rounded-2xl text-xs sm:text-sm font-semibold flex items-center gap-3 border shadow-xl ${
              toastMessage.type === "success"
                ? "bg-emerald-600 text-white border-emerald-500 shadow-emerald-600/30 ring-4 ring-emerald-500/20"
                : "bg-rose-600 text-white border-rose-500 shadow-rose-600/30 ring-4 ring-rose-500/20"
            }`}
          >
            {toastMessage.type === "success" ? (
              <CheckCircle2 className="w-5 h-5 text-white shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-white shrink-0" />
            )}
            <div className="flex-1 leading-snug">{toastMessage.text}</div>
            <button
              onClick={() => setToastMessage(null)}
              className="text-white/80 hover:text-white p-1 rounded-lg hover:bg-white/20 transition-colors"
              aria-label="Dismiss notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminOrdersPage() {
  return (
    <React.Suspense
      fallback={
        <div className="min-h-screen bg-[#F4F6FA] flex items-center justify-center">
          <div className="text-center">
            <div className="w-8 h-8 border-4 border-[#FF7A00] border-t-transparent rounded-full animate-spin mx-auto mb-2" />
            <p className="text-xs font-semibold text-slate-500">Loading orders...</p>
          </div>
        </div>
      }
    >
      <AdminOrdersContent />
    </React.Suspense>
  );
}
