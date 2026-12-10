"use client";

import React, { useState, useEffect } from "react";
import AdminSidebar from "@/components/admin/AdminSidebar";
import AdminHeader from "@/components/admin/AdminHeader";
import Link from "next/link";
import {
  Users,
  Plus,
  Phone,
  Mail,
  MapPin,
  RotateCcw,
  Wallet,
  ArrowRight,
  ShieldCheck,
  Search,
  Edit2,
  X,
  RefreshCw,
  Building2,
  CreditCard,
  CheckCircle,
  MoreVertical,
  Trash2,
  AlertCircle,
  Download,
  FileText,
} from "lucide-react";
import type { Supplier } from "@/lib/erpStore";

export default function AdminSuppliersPage() {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [balanceFilter, setBalanceFilter] = useState("all");
  const [refreshing, setRefreshing] = useState(false);

  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null);
  const [openSupMenu, setOpenSupMenu] = useState<{
    id: string;
    top: number;
    right: number;
  } | null>(null);
  const [balanceSupplier, setBalanceSupplier] = useState<Supplier | null>(null);
  const [balAvailable, setBalAvailable] = useState("");
  const [balAdded, setBalAdded] = useState("");
  const [balUsed, setBalUsed] = useState("");
  const [balPending, setBalPending] = useState("");
  const [deletingSupplier, setDeletingSupplier] = useState<Supplier | null>(null);
  const [supActionError, setSupActionError] = useState("");

  // Supplier Statement Download Modal (Feature 15)
  const [statementSupplier, setStatementSupplier] = useState<Supplier | null>(null);
  const [stmtRange, setStmtRange] = useState<"this_month" | "last_month" | "all" | "custom">("this_month");
  const [stmtStart, setStmtStart] = useState(() => `${new Date().toISOString().slice(0, 7)}-01`);
  const [stmtEnd, setStmtEnd] = useState(() => new Date().toISOString().split("T")[0]);
  const [stmtLoading, setStmtLoading] = useState(false);
  const [stmtData, setStmtData] = useState<{
    orders: any[];
    ledger: any[];
    expenses: any[];
  }>({ orders: [], ledger: [], expenses: [] });

  const loadSupplierStatement = async (sup: Supplier) => {
    setStatementSupplier(sup);
    setStmtLoading(true);
    try {
      const [ordRes, ledRes, expRes] = await Promise.all([
        fetch("/api/admin/orders?limit=500", { cache: "no-store" }),
        fetch(`/api/admin/rto-ledger?supplierId=${encodeURIComponent(sup.id)}`, { cache: "no-store" }),
        fetch("/api/admin/expenses", { cache: "no-store" }),
      ]);
      const ordData = await ordRes.json();
      const ledData = await ledRes.json();
      const expData = await expRes.json();

      const supOrders = (Array.isArray(ordData?.orders) ? ordData.orders : []).filter(
        (o: any) => o.supplier_id === sup.id || o.supplier_name === sup.name
      );
      const supLedger = Array.isArray(ledData?.ledger) ? ledData.ledger : [];
      const supExpenses = (Array.isArray(expData?.expenses) ? expData.expenses : []).filter(
        (e: any) => (e.vendor || "").toLowerCase().trim() === sup.name.toLowerCase().trim()
      );
      setStmtData({ orders: supOrders, ledger: supLedger, expenses: supExpenses });
    } catch (err) {
      console.warn("Failed to load supplier statement:", err);
    } finally {
      setStmtLoading(false);
    }
  };

  const getStmtBounds = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth() + 1;
    if (stmtRange === "this_month") {
      const mm = String(m).padStart(2, "0");
      const last = String(new Date(y, m, 0).getDate()).padStart(2, "0");
      return { start: `${y}-${mm}-01`, end: `${y}-${mm}-${last}` };
    }
    if (stmtRange === "last_month") {
      const py = m === 1 ? y - 1 : y;
      const pm = m === 1 ? 12 : m - 1;
      const pmm = String(pm).padStart(2, "0");
      const last = String(new Date(py, pm, 0).getDate()).padStart(2, "0");
      return { start: `${py}-${pmm}-01`, end: `${py}-${pmm}-${last}` };
    }
    if (stmtRange === "custom") {
      return { start: stmtStart, end: stmtEnd };
    }
    return { start: "", end: "" };
  };

  const handleDownloadSupplierStatementCSV = () => {
    if (!statementSupplier) return;
    const { start, end } = getStmtBounds();
    const inRange = (d?: string) => {
      if (!start && !end) return true;
      const dateOnly = String(d || "").slice(0, 10);
      if (!dateOnly) return false;
      if (start && dateOnly < start) return false;
      if (end && dateOnly > end) return false;
      return true;
    };

    const filteredOrders = stmtData.orders.filter((o) => inRange(o.created_at));
    const filteredLedger = stmtData.ledger.filter((l) => inRange(l.created_at || l.date));
    const filteredExpenses = stmtData.expenses.filter((e) => inRange(e.date || e.created_at));

    const lines: string[][] = [
      [`Supplier Statement: ${statementSupplier.name} (${statementSupplier.code})`],
      [`Period: ${start || "All Time"} to ${end || "Present"}`],
      [],
      ["Type", "Date", "Order / Ref ID", "Status / Entry", "Order Value (INR)", "Supplier Quote / Paid (INR)", "RTO Credit / Payout (INR)"],
    ];

    for (const o of filteredOrders) {
      lines.push([
        "Order",
        String(o.created_at || "").slice(0, 10),
        String(o.shopify_order_id || o.id),
        `${o.delivery_status || o.status || ""} (${o.payment_method || ""})`,
        String(Number(o.total_amount) || 0),
        String(Number(o.supplier_quote || o.product_cost) || 0),
        String(Number(o.remittance_status === "Remitted" ? o.total_amount : 0)),
      ]);
    }
    for (const l of filteredLedger) {
      lines.push([
        "RTO Ledger",
        String(l.created_at || l.date || "").slice(0, 10),
        String(l.order_id || l.reference_id || l.id),
        String(l.entry_type || l.type || ""),
        "0",
        "0",
        String(Number(l.amount) || 0),
      ]);
    }
    for (const e of filteredExpenses) {
      lines.push([
        "Payment / Expense",
        String(e.date || e.created_at || "").slice(0, 10),
        String(e.reference_no || e.id),
        String(e.category || ""),
        "0",
        String(Number(e.amount) || 0),
        "0",
      ]);
    }

    const csv = lines
      .map((row) => row.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `statement_${statementSupplier.code}_${start || "all"}_${end || "now"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Form states for Add Supplier
  const [newName, setNewName] = useState("");
  const [newCode, setNewCode] = useState("");
  const [newContact, setNewContact] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newAddress, setNewAddress] = useState("");
  const [newInitialBalance, setNewInitialBalance] = useState("0");
  const [newCodCollector, setNewCodCollector] = useState<"shiprocket" | "supplier_courier" | "direct_upi">("shiprocket");
  const [newPayoutModel, setNewPayoutModel] = useState<"full_cod" | "cod_minus_quote" | "nothing">("full_cod");
  const [newCodAdvance, setNewCodAdvance] = useState("0");
  const [newCodAdvanceRefundable, setNewCodAdvanceRefundable] = useState(false);
  const [newPayoutDays, setNewPayoutDays] = useState("7");
  const [newRtoPolicy, setNewRtoPolicy] = useState<"credit_balance" | "refund_to_bank" | "swap_next_order" | "none">("credit_balance");
  const [formSubmitting, setFormSubmitting] = useState(false);

  // Form states for Edit Supplier
  const [editContact, setEditContact] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editAvailableBalance, setEditAvailableBalance] = useState("0");
  const [editCodCollector, setEditCodCollector] = useState<"shiprocket" | "supplier_courier" | "direct_upi">("shiprocket");
  const [editPayoutModel, setEditPayoutModel] = useState<"full_cod" | "cod_minus_quote" | "nothing">("full_cod");
  const [editCodAdvance, setEditCodAdvance] = useState("0");
  const [editCodAdvanceRefundable, setEditCodAdvanceRefundable] = useState(false);
  const [editPayoutDays, setEditPayoutDays] = useState("7");
  const [editRtoPolicy, setEditRtoPolicy] = useState<"credit_balance" | "refund_to_bank" | "swap_next_order" | "none">("credit_balance");

  const fetchSuppliers = async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);

    try {
      const res = await fetch("/api/admin/suppliers");
      const data = await res.json();
      if (data.success && Array.isArray(data.suppliers)) {
        setSuppliers(data.suppliers);
      }
    } catch (err) {
      console.warn("Error fetching suppliers:", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchSuppliers();
  }, []);

  useEffect(() => {
    if (!openSupMenu) return;
    const closeMenu = () => setOpenSupMenu(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeMenu();
    };
    window.addEventListener("click", closeMenu);
    window.addEventListener("scroll", closeMenu, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("click", closeMenu);
      window.removeEventListener("scroll", closeMenu, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [openSupMenu]);

  // Lock background scroll when modals are open
  useEffect(() => {
    if (showAddModal || showEditModal || Boolean(balanceSupplier) || Boolean(deletingSupplier)) {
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
  }, [showAddModal, showEditModal, balanceSupplier, deletingSupplier]);

  const handleAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newCode.trim()) return;

    setFormSubmitting(true);
    try {
      const res = await fetch("/api/admin/suppliers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          code: newCode.trim(),
          contact_person: newContact.trim(),
          phone: newPhone.trim(),
          email: newEmail.trim(),
          address: newAddress.trim(),
          initial_rto_balance: Number(newInitialBalance) || 0,
          cod_collector: newCodCollector,
          payout_model: newPayoutModel,
          cod_advance_amount: Number(newCodAdvance) || 0,
          cod_advance_refundable: newCodAdvanceRefundable,
          payout_days: Number(newPayoutDays) || 7,
          rto_policy: newRtoPolicy,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setShowAddModal(false);
        setNewName("");
        setNewCode("");
        setNewContact("");
        setNewPhone("");
        setNewEmail("");
        setNewAddress("");
        setNewInitialBalance("0");
        setNewCodCollector("shiprocket");
        setNewPayoutModel("full_cod");
        setNewCodAdvance("0");
        setNewCodAdvanceRefundable(false);
        setNewPayoutDays("7");
        setNewRtoPolicy("credit_balance");
        fetchSuppliers();
      }
    } catch (err) {
      console.error("Failed to add supplier:", err);
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleOpenEdit = (sup: Supplier) => {
    setSelectedSupplier(sup);
    setEditContact(sup.contact_person || "");
    setEditPhone(sup.phone || "");
    setEditEmail(sup.email || "");
    setEditAddress(sup.address || "");
    setEditAvailableBalance(String(Number(sup.available_rto_balance) || 0));
    setEditCodCollector(sup.cod_collector || "shiprocket");
    setEditPayoutModel(sup.payout_model || "full_cod");
    setEditCodAdvance(String(Number(sup.cod_advance_amount) || 0));
    setEditCodAdvanceRefundable(Boolean(sup.cod_advance_refundable));
    setEditPayoutDays(String(Number(sup.payout_days) || 7));
    setEditRtoPolicy(sup.rto_policy || "credit_balance");
    setShowEditModal(true);
  };

  const handleUpdateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSupplier) return;

    setFormSubmitting(true);
    try {
      const prevAvail = Number(selectedSupplier.available_rto_balance) || 0;
      const nextAvail = Math.max(0, Number(editAvailableBalance) || 0);
      const delta = nextAvail - prevAvail;
      const nextAdded = Math.max(0, (Number(selectedSupplier.total_credits_added) || 0) + delta);

      const res = await fetch("/api/admin/suppliers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedSupplier.id,
          contact_person: editContact.trim(),
          phone: editPhone.trim(),
          email: editEmail.trim(),
          address: editAddress.trim(),
          ...(delta !== 0
            ? {
                available_rto_balance: nextAvail,
                total_credits_added: nextAdded,
              }
            : {}),
          cod_collector: editCodCollector,
          payout_model: editPayoutModel,
          cod_advance_amount: Number(editCodAdvance) || 0,
          cod_advance_refundable: editCodAdvanceRefundable,
          payout_days: Number(editPayoutDays) || 7,
          rto_policy: editRtoPolicy,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setShowEditModal(false);
        setSelectedSupplier(null);
        fetchSuppliers();
      }
    } catch (err) {
      console.error("Failed to update supplier:", err);
    } finally {
      setFormSubmitting(false);
    }
  };

  const toggleSupActionMenu = (e: React.MouseEvent<HTMLButtonElement>, supId: string) => {
    e.stopPropagation();
    if (openSupMenu && openSupMenu.id === supId) {
      setOpenSupMenu(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const menuHeight = 132;
    const openUpward = rect.bottom + menuHeight > window.innerHeight - 12;
    setOpenSupMenu({
      id: supId,
      top: openUpward ? Math.max(8, rect.top - menuHeight - 6) : rect.bottom + 6,
      right: Math.max(8, window.innerWidth - rect.right),
    });
  };

  const openEditBalanceModal = (sup: Supplier) => {
    setSupActionError("");
    setBalanceSupplier(sup);
    setBalAvailable(String(Number(sup.available_rto_balance) || 0));
    setBalAdded(String(Number(sup.total_credits_added) || 0));
    setBalUsed(String(Number(sup.total_credits_used) || 0));
    setBalPending(String(Number(sup.pending_credits) || 0));
  };

  const handleSaveBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!balanceSupplier) return;
    setFormSubmitting(true);
    setSupActionError("");
    try {
      const res = await fetch("/api/admin/suppliers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: balanceSupplier.id,
          available_rto_balance: Number(balAvailable || 0),
          total_credits_added: Number(balAdded || 0),
          total_credits_used: Number(balUsed || 0),
          pending_credits: Number(balPending || 0),
        }),
      });
      const data = await res.json();
      if (data.success) {
        setBalanceSupplier(null);
        fetchSuppliers();
      } else {
        setSupActionError(data.error || "Failed to update balance.");
      }
    } catch (err: any) {
      setSupActionError(err.message || "Network error while updating balance.");
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleConfirmDeleteSupplier = async () => {
    if (!deletingSupplier) return;
    setFormSubmitting(true);
    setSupActionError("");
    try {
      const res = await fetch(
        `/api/admin/suppliers?id=${encodeURIComponent(deletingSupplier.id)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (data.success) {
        setDeletingSupplier(null);
        fetchSuppliers();
      } else {
        setSupActionError(data.error || "Failed to delete supplier.");
      }
    } catch (err: any) {
      setSupActionError(err.message || "Network error while deleting supplier.");
    } finally {
      setFormSubmitting(false);
    }
  };

  const isFiltered = searchQuery.trim() !== "" || balanceFilter !== "all";

  const handleResetFilters = () => {
    setSearchQuery("");
    setBalanceFilter("all");
  };

  const filteredSuppliers = suppliers.filter((s) => {
    if (balanceFilter === "has_credit" && (s.available_rto_balance || 0) <= 0) return false;
    if (balanceFilter === "zero_credit" && (s.available_rto_balance || 0) > 0) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      s.name.toLowerCase().includes(q) ||
      s.code.toLowerCase().includes(q) ||
      (s.contact_person && s.contact_person.toLowerCase().includes(q)) ||
      (s.phone && s.phone.includes(q))
    );
  });

  const totalAvailableBalance = suppliers.reduce((acc, s) => acc + (Number(s.available_rto_balance) || 0), 0);
  const totalCreditsClaimed = suppliers.reduce((acc, s) => acc + (Number(s.total_credits_added) || 0), 0);
  const totalCreditsUsed = suppliers.reduce((acc, s) => acc + (Number(s.total_credits_used) || 0), 0);

  return (
    <div className="min-h-screen bg-[#F4F6FA] text-slate-800 font-sans">
      <AdminSidebar
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="lg:pl-64 flex flex-col min-h-screen">
        <AdminHeader onOpenMobile={() => setMobileSidebarOpen(true)} />

        <main className="flex-1 p-3 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto space-y-4 sm:space-y-6">
          {/* Top Title & Actions */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <h1 className="text-lg sm:text-2xl font-bold text-slate-900 tracking-tight">
                  Suppliers & Credit Balances
                </h1>
                <span className="px-2 sm:px-2.5 py-0.5 rounded-full text-[10px] sm:text-xs font-semibold bg-orange-50 text-[#FF7A00] border border-orange-200">
                  {suppliers.length} Vendors Active
                </span>
              </div>
              <p className="text-[11px] sm:text-sm text-slate-500 mt-0.5">
                Directory of product suppliers, procurement partners, and isolated RTO reimbursement balances.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5">
              <button
                onClick={() => fetchSuppliers(true)}
                disabled={refreshing || loading}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-[11px] sm:text-sm font-semibold rounded-xl transition-all shadow-sm disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${refreshing ? "animate-spin text-[#FF7A00]" : ""}`} />
                <span>Sync</span>
              </button>

              <button
                onClick={() => setShowAddModal(true)}
                className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 sm:py-2 bg-[#FF7A00] hover:bg-[#E66E00] text-white text-[11px] sm:text-sm font-semibold rounded-xl transition-all shadow-sm shadow-orange-500/25"
              >
                <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.5]" />
                <span>Add Supplier</span>
              </button>

              <Link
                href="/admin/rto-refund-balance"
                className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-1.5 sm:py-2 bg-slate-900 hover:bg-slate-800 text-white text-[11px] sm:text-sm font-semibold rounded-xl transition-all shadow-sm"
              >
                <RotateCcw className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-400" />
                <span>Open RTO Ledger</span>
              </Link>
            </div>
          </div>

          {/* KPI Cards Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-4">
            <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200/90 shadow-sm relative overflow-hidden group hover:border-orange-300 transition-all flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider truncate">
                  Active Vendors
                </span>
                <div className="w-6 h-6 sm:w-8 sm:h-8 rounded-lg bg-orange-50 text-[#FF7A00] flex items-center justify-center font-bold shrink-0">
                  <Building2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </div>
              </div>
              <div className="mt-2 sm:mt-3">
                <p className="text-base sm:text-2xl font-black text-slate-900 truncate">
                  {suppliers.length}
                </p>
                <span className="text-[10px] sm:text-xs text-slate-500 truncate block">Verified suppliers</span>
              </div>
            </div>

            <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200/90 shadow-sm relative overflow-hidden group hover:border-emerald-400 transition-all flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider truncate">
                  Available Balance
                </span>
                <div className="w-6 h-6 sm:w-8 sm:h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                  <Wallet className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </div>
              </div>
              <div className="mt-2 sm:mt-3">
                <p className="text-base sm:text-2xl font-black text-emerald-600 truncate">
                  ₹{totalAvailableBalance.toLocaleString("en-IN")}
                </p>
                <span className="text-[10px] sm:text-xs text-emerald-600 font-medium truncate block">Ready to offset POs</span>
              </div>
            </div>

            <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200/90 shadow-sm relative overflow-hidden group hover:border-purple-400 transition-all flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider truncate">
                  Credits Added
                </span>
                <div className="w-6 h-6 sm:w-8 sm:h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
                  <RotateCcw className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </div>
              </div>
              <div className="mt-2 sm:mt-3">
                <p className="text-base sm:text-2xl font-black text-purple-700 truncate">
                  ₹{totalCreditsClaimed.toLocaleString("en-IN")}
                </p>
                <span className="text-[10px] sm:text-xs text-slate-500 truncate block">From return restocks</span>
              </div>
            </div>

            <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200/90 shadow-sm relative overflow-hidden group hover:border-rose-400 transition-all flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider truncate">
                  Credits Used
                </span>
                <div className="w-6 h-6 sm:w-8 sm:h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                  <CreditCard className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </div>
              </div>
              <div className="mt-2 sm:mt-3">
                <p className="text-base sm:text-2xl font-black text-slate-900 truncate">
                  ₹{totalCreditsUsed.toLocaleString("en-IN")}
                </p>
                <span className="text-[10px] sm:text-xs text-slate-500 truncate block">Deducted on invoices</span>
              </div>
            </div>
          </div>

          {/* Search Filter Bar */}
          <div className="bg-white p-3.5 rounded-2xl border border-slate-200/90 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-3 w-full sm:w-96">
              <Search className="w-4 h-4 text-slate-400 ml-1.5" />
              <input
                type="text"
                placeholder="Search suppliers by name, code, contact person, or phone..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full text-xs sm:text-sm bg-transparent outline-none placeholder:text-slate-400 text-slate-800"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="text-xs font-semibold text-slate-400 hover:text-slate-600 px-2 py-1"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5 w-full sm:w-auto">
              <select
                value={balanceFilter}
                onChange={(e) => setBalanceFilter(e.target.value)}
                className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-700 font-medium focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00] focus:outline-none"
              >
                <option value="all">All Balance Status</option>
                <option value="has_credit">Has Available Credit</option>
                <option value="zero_credit">Zero Balance (₹0)</option>
              </select>

              <button
                type="button"
                onClick={handleResetFilters}
                disabled={!isFiltered}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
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

          {/* Supplier Grid */}
          {loading ? (
            <div className="bg-white rounded-2xl p-12 border border-slate-200/90 flex flex-col items-center justify-center gap-3">
              <RefreshCw className="w-8 h-8 text-[#FF7A00] animate-spin" />
              <p className="text-sm font-semibold text-slate-600">Loading supplier profiles & balances...</p>
            </div>
          ) : filteredSuppliers.length === 0 ? (
            <div className="bg-white rounded-2xl p-12 border border-slate-200/90 text-center space-y-3">
              <Users className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-700">No suppliers found</p>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                No vendors matched your search. Click "Add Supplier" above to register a new supplier partner.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {filteredSuppliers.map((sup) => (
                <div
                  key={sup.id}
                  className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm hover:border-orange-300 transition-all space-y-4"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-slate-100 text-slate-700 font-mono">
                          {sup.code}
                        </span>
                        <h3 className="font-bold text-slate-900 text-base">
                          {sup.name}
                        </h3>
                      </div>
                      <p className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-slate-400" />
                        <span>{sup.contact_person || "Contact Representative"}</span>
                      </p>
                    </div>

                    <div className="text-right">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                        Available Balance
                      </span>
                      <span className="text-xl font-black text-emerald-600">
                        ₹{(sup.available_rto_balance || 0).toLocaleString("en-IN")}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5 pt-2 border-t border-slate-100 text-xs">
                    <div className="p-2.5 bg-emerald-50/60 rounded-xl border border-emerald-100/60">
                      <span className="text-emerald-700 block text-[11px]">Total Credited</span>
                      <span className="font-bold text-emerald-900 text-sm mt-0.5 block">
                        ₹{(sup.total_credits_added || 0).toLocaleString("en-IN")}
                      </span>
                    </div>

                    <div className="p-2.5 bg-rose-50/60 rounded-xl border border-rose-100/60">
                      <span className="text-rose-700 block text-[11px]">Credits Used</span>
                      <span className="font-bold text-rose-900 text-sm mt-0.5 block">
                        ₹{(sup.total_credits_used || 0).toLocaleString("en-IN")}
                      </span>
                    </div>

                    <div className="p-2.5 bg-amber-50/60 rounded-xl border border-amber-100/60">
                      <span className="text-amber-700 block text-[11px]">Pending Verify</span>
                      <span className="font-bold text-amber-900 text-sm mt-0.5 block">
                        ₹{(sup.pending_credits || 0).toLocaleString("en-IN")}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5 pt-1 text-xs text-slate-500">
                    <div className="flex items-center gap-4 flex-wrap">
                      {sup.phone && (
                        <span className="flex items-center gap-1 text-slate-600">
                          <Phone className="w-3.5 h-3.5 text-slate-400" /> {sup.phone}
                        </span>
                      )}
                      {sup.email && (
                        <span className="flex items-center gap-1 text-slate-600">
                          <Mail className="w-3.5 h-3.5 text-slate-400" /> {sup.email}
                        </span>
                      )}
                    </div>
                    {sup.address && (
                      <span className="flex items-center gap-1 text-slate-500 text-[11px]">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" /> {sup.address}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                    <button
                      onClick={() => handleOpenEdit(sup)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>Edit Details</span>
                    </button>

                    <div className="flex items-center gap-2">
                      <Link
                        href={`/admin/rto-refund-balance?supplier_id=${sup.id}`}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#FF7A00] hover:text-[#E66E00] hover:underline"
                      >
                        <span>Open RTO Ledger</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                      <button
                        type="button"
                        onClick={(e) => toggleSupActionMenu(e, sup.id)}
                        aria-label={`More actions for ${sup.name}`}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </main>
      </div>

      {/* Add Supplier Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto overscroll-contain">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-[#FF7A00]" />
                <h3 className="font-bold text-slate-900 text-base">
                  Register New Supplier Partner
                </h3>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddSupplier} className="mt-4 space-y-4 text-xs sm:text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Supplier Name *
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Apex Electronics"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Supplier Code *
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. SUP-E"
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl uppercase font-mono focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Contact Person
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Deepak Kumar"
                    value={newContact}
                    onChange={(e) => setNewContact(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Contact Phone
                  </label>
                  <input
                    type="text"
                    placeholder="+91 98765 00000"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Contact Email
                  </label>
                  <input
                    type="email"
                    placeholder="orders@supplier.com"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Opening RTO Balance (₹)
                  </label>
                  <input
                    type="number"
                    placeholder="0"
                    value={newInitialBalance}
                    onChange={(e) => setNewInitialBalance(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Warehouse / Business Address
                </label>
                <textarea
                  rows={2}
                  placeholder="Plot 45, Okhla Phase 3, New Delhi"
                  value={newAddress}
                  onChange={(e) => setNewAddress(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
                />
              </div>

              {/* Supplier Payout Profile */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
                <p className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                  Supplier Payout & RTO Profile
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Who collects COD</label>
                    <select
                      value={newCodCollector}
                      onChange={(e) => setNewCodCollector(e.target.value as any)}
                      className="w-full px-2.5 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                    >
                      <option value="shiprocket">Shiprocket</option>
                      <option value="supplier_courier">Supplier&apos;s courier</option>
                      <option value="direct_upi">Customer pays me directly</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">What we receive back</label>
                    <select
                      value={newPayoutModel}
                      onChange={(e) => setNewPayoutModel(e.target.value as any)}
                      className="w-full px-2.5 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                    >
                      <option value="full_cod">Full COD amount</option>
                      <option value="cod_minus_quote">COD amount − supplier quote</option>
                      <option value="nothing">Nothing (prepaid upfront)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">COD advance paid (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={newCodAdvance}
                      onChange={(e) => setNewCodAdvance(e.target.value)}
                      className="w-full px-2.5 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Payout days after delivery</label>
                    <input
                      type="number"
                      min="0"
                      value={newPayoutDays}
                      onChange={(e) => setNewPayoutDays(e.target.value)}
                      className="w-full px-2.5 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">On RTO</label>
                    <select
                      value={newRtoPolicy}
                      onChange={(e) => setNewRtoPolicy(e.target.value as any)}
                      className="w-full px-2.5 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                    >
                      <option value="credit_balance">Credit balance</option>
                      <option value="refund_to_bank">Refund to bank</option>
                      <option value="swap_next_order">Product swapped into next order</option>
                      <option value="none">Nothing (no RTO credit)</option>
                    </select>
                  </div>
                  <div className="flex items-end pb-1.5">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newCodAdvanceRefundable}
                        onChange={(e) => setNewCodAdvanceRefundable(e.target.checked)}
                        className="rounded border-slate-300 text-[#FF7A00] focus:ring-[#FF7A00]"
                      />
                      <span>Advance refundable on RTO</span>
                    </label>
                  </div>
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2.5 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formSubmitting}
                  className="px-5 py-2 bg-[#FF7A00] text-white rounded-xl hover:bg-[#E66E00] font-semibold shadow-sm shadow-orange-500/25 disabled:opacity-60"
                >
                  {formSubmitting ? "Creating..." : "Create Supplier"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Supplier Modal */}
      {showEditModal && selectedSupplier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto overscroll-contain">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-slate-900 text-base">
                  Edit Supplier: {selectedSupplier.name} ({selectedSupplier.code})
                </h3>
                <p className="text-xs text-slate-500">Update contact representative and address details</p>
              </div>
              <button
                onClick={() => setShowEditModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateSupplier} className="mt-4 space-y-4 text-xs sm:text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Contact Person
                  </label>
                  <input
                    type="text"
                    value={editContact}
                    onChange={(e) => setEditContact(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Contact Phone
                  </label>
                  <input
                    type="text"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Contact Email
                </label>
                <input
                  type="email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Warehouse / Business Address
                </label>
                <textarea
                  rows={2}
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Opening / Available RTO Balance (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={editAvailableBalance}
                  onChange={(e) => setEditAvailableBalance(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Supplier credit/opening balance available for upcoming orders and RTO adjustments.
                </p>
              </div>

              {/* Supplier Payout Profile */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
                <p className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                  Supplier Payout & RTO Profile
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Who collects COD</label>
                    <select
                      value={editCodCollector}
                      onChange={(e) => setEditCodCollector(e.target.value as any)}
                      className="w-full px-2.5 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                    >
                      <option value="shiprocket">Shiprocket</option>
                      <option value="supplier_courier">Supplier&apos;s courier</option>
                      <option value="direct_upi">Customer pays me directly</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">What we receive back</label>
                    <select
                      value={editPayoutModel}
                      onChange={(e) => setEditPayoutModel(e.target.value as any)}
                      className="w-full px-2.5 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                    >
                      <option value="full_cod">Full COD amount</option>
                      <option value="cod_minus_quote">COD amount − supplier quote</option>
                      <option value="nothing">Nothing (prepaid upfront)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">COD advance paid (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={editCodAdvance}
                      onChange={(e) => setEditCodAdvance(e.target.value)}
                      className="w-full px-2.5 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Payout days after delivery</label>
                    <input
                      type="number"
                      min="0"
                      value={editPayoutDays}
                      onChange={(e) => setEditPayoutDays(e.target.value)}
                      className="w-full px-2.5 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">On RTO</label>
                    <select
                      value={editRtoPolicy}
                      onChange={(e) => setEditRtoPolicy(e.target.value as any)}
                      className="w-full px-2.5 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                    >
                      <option value="credit_balance">Credit balance</option>
                      <option value="refund_to_bank">Refund to bank</option>
                      <option value="swap_next_order">Product swapped into next order</option>
                      <option value="none">Nothing (no RTO credit)</option>
                    </select>
                  </div>
                  <div className="flex items-end pb-1.5">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editCodAdvanceRefundable}
                        onChange={(e) => setEditCodAdvanceRefundable(e.target.checked)}
                        className="rounded border-slate-300 text-[#FF7A00] focus:ring-[#FF7A00]"
                      />
                      <span>Advance refundable on RTO</span>
                    </label>
                  </div>
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2.5 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formSubmitting}
                  className="px-5 py-2 bg-[#FF7A00] text-white rounded-xl hover:bg-[#E66E00] font-semibold shadow-sm shadow-orange-500/25 disabled:opacity-60"
                >
                  {formSubmitting ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Floating 3-dots Supplier Menu */}
      {openSupMenu && (() => {
        const target = suppliers.find((s) => s.id === openSupMenu.id);
        if (!target) return null;
        return (
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ top: openSupMenu.top, right: openSupMenu.right }}
            className="fixed z-50 w-44 rounded-xl bg-white border border-slate-200 shadow-xl py-1.5 text-xs font-semibold text-slate-700 animate-in fade-in zoom-in-95 duration-150"
          >
            <button
              type="button"
              onClick={() => {
                setOpenSupMenu(null);
                handleOpenEdit(target);
              }}
              className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
            >
              <Edit2 className="w-3.5 h-3.5 text-slate-500" />
              <span>Edit Details</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOpenSupMenu(null);
                openEditBalanceModal(target);
              }}
              className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
            >
              <Wallet className="w-3.5 h-3.5 text-[#FF7A00]" />
              <span>Edit Balance</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOpenSupMenu(null);
                loadSupplierStatement(target);
              }}
              className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-emerald-600" />
              <span>Download Statement</span>
            </button>
            <div className="my-1 border-t border-slate-100" />
            <button
              type="button"
              onClick={() => {
                setOpenSupMenu(null);
                setSupActionError("");
                setDeletingSupplier(target);
              }}
              className="w-full px-3.5 py-2 text-left hover:bg-rose-50 flex items-center gap-2 text-rose-600 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Supplier</span>
            </button>
          </div>
        );
      })()}

      {/* Edit Balance Modal */}
      {balanceSupplier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto overscroll-contain">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Wallet className="w-5 h-5 text-[#FF7A00]" />
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Edit Opening &amp; RTO Balance</h3>
                  <p className="text-xs text-slate-500">
                    {balanceSupplier.name} ({balanceSupplier.code})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBalanceSupplier(null)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveBalance} className="mt-4 space-y-3.5 text-xs sm:text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Opening / Available Balance (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={balAvailable}
                    onChange={(e) => setBalAvailable(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00] font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Total Credits Added (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={balAdded}
                    onChange={(e) => setBalAdded(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00] font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Credits Used (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={balUsed}
                    onChange={(e) => setBalUsed(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00] font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Pending Verify (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={balPending}
                    onChange={(e) => setBalPending(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00] font-bold"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] text-slate-600">
                <span>Clear all RTO balances for {balanceSupplier.name}?</span>
                <button
                  type="button"
                  onClick={() => {
                    setBalAvailable("0");
                    setBalAdded("0");
                    setBalUsed("0");
                    setBalPending("0");
                  }}
                  className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold border border-rose-200 cursor-pointer"
                >
                  Reset to ₹0
                </button>
              </div>

              {supActionError && (
                <div className="p-2.5 rounded-xl bg-rose-100 border border-rose-300 text-xs text-rose-800 font-semibold">
                  {supActionError}
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setBalanceSupplier(null)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formSubmitting}
                  className="px-5 py-2 bg-[#FF7A00] text-white rounded-xl hover:bg-[#E66E00] font-semibold shadow-sm disabled:opacity-60 cursor-pointer"
                >
                  {formSubmitting ? "Saving..." : "Save Balance"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Supplier Confirmation Modal */}
      {deletingSupplier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-rose-200 space-y-4">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                  <Trash2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Delete Supplier?</h3>
                  <p className="text-[11px] text-slate-500">
                    {deletingSupplier.name} ({deletingSupplier.code})
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={formSubmitting}
                onClick={() => setDeletingSupplier(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200/80 space-y-2 text-xs text-slate-700">
              <p className="font-bold text-rose-900 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>What clicking &quot;Delete Supplier&quot; will do:</span>
              </p>
              <ul className="space-y-1.5 pl-5 list-disc text-[11px] leading-relaxed">
                <li>
                  <strong>Permanently deletes {deletingSupplier.name}</strong> and removes all its
                  RTO ledger entries.
                </li>
                <li>
                  <strong>Deducts ₹{(Number(deletingSupplier.available_rto_balance) || 0).toLocaleString("en-IN")}</strong>{" "}
                  available RTO balance from the totals.
                </li>
                <li>
                  <strong>Customer orders stay safe:</strong> Existing orders in{" "}
                  <strong>Admin → Orders</strong> are NOT affected.
                </li>
              </ul>
            </div>

            {supActionError && (
              <div className="p-2.5 rounded-xl bg-rose-100 border border-rose-300 text-xs text-rose-800 font-semibold">
                {supActionError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={formSubmitting}
                onClick={() => setDeletingSupplier(null)}
                className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={formSubmitting}
                onClick={handleConfirmDeleteSupplier}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-sm disabled:opacity-60 cursor-pointer flex items-center gap-1.5"
              >
                {formSubmitting ? "Deleting..." : "Delete Supplier"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Supplier Statement Modal */}
      {statementSupplier && (() => {
        const { start, end } = getStmtBounds();
        const inRange = (d?: string) => {
          if (!start && !end) return true;
          const dateOnly = String(d || "").slice(0, 10);
          if (!dateOnly) return false;
          if (start && dateOnly < start) return false;
          if (end && dateOnly > end) return false;
          return true;
        };
        const periodOrders = stmtData.orders.filter((o) => inRange(o.created_at));
        const periodLedger = stmtData.ledger.filter((l) => inRange(l.created_at || l.date));
        const periodExpenses = stmtData.expenses.filter((e) => inRange(e.date || e.created_at));
        const ordersValue = periodOrders.reduce((s, o) => s + (Number(o.total_amount) || 0), 0);
        const totalPaid =
          periodOrders.reduce((s, o) => s + (Number(o.product_cost) || 0), 0) +
          periodExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
        const rtoAdded = periodLedger
          .filter((l) => (l.entry_type || l.type) === "Credit Added" || (l.entry_type || l.type) === "Opening Balance")
          .reduce((s, l) => s + (Number(l.amount) || 0), 0);
        const rtoUsed = periodLedger
          .filter((l) => (l.entry_type || l.type) === "Credit Used" || (l.entry_type || l.type) === "Settlement Payout")
          .reduce((s, l) => s + (Number(l.amount) || 0), 0);

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto overscroll-contain space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="font-bold text-slate-900 text-base">
                    Supplier Statement: {statementSupplier.name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Code: {statementSupplier.code} • Available RTO Balance: ₹
                    {(Number(statementSupplier.available_rto_balance) || 0).toLocaleString("en-IN")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStatementSupplier(null)}
                  className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {[
                  { id: "this_month", label: "This Month" },
                  { id: "last_month", label: "Last Month" },
                  { id: "all", label: "All Time" },
                  { id: "custom", label: "Custom" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStmtRange(opt.id as any)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                      stmtRange === opt.id
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-slate-50 text-slate-700 border-slate-200"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {stmtRange === "custom" && (
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="date"
                    value={stmtStart}
                    onChange={(e) => setStmtStart(e.target.value)}
                    className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                  />
                  <input
                    type="date"
                    value={stmtEnd}
                    onChange={(e) => setStmtEnd(e.target.value)}
                    className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
              )}

              {stmtLoading ? (
                <div className="py-8 text-center text-xs text-slate-500">Loading statement data...</div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-[11px] text-slate-500 block">Orders Placed</span>
                    <strong className="text-sm text-slate-900">{periodOrders.length}</strong>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-[11px] text-slate-500 block">Order Value</span>
                    <strong className="text-sm text-slate-900">₹{ordersValue.toLocaleString("en-IN")}</strong>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-[11px] text-slate-500 block">Costs / Payments Logged</span>
                    <strong className="text-sm text-slate-900">₹{totalPaid.toLocaleString("en-IN")}</strong>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                    <span className="text-[11px] text-emerald-700 block">RTO Credits Added</span>
                    <strong className="text-sm text-emerald-900">₹{rtoAdded.toLocaleString("en-IN")}</strong>
                  </div>
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                    <span className="text-[11px] text-amber-700 block">RTO Credits Used</span>
                    <strong className="text-sm text-amber-900">₹{rtoUsed.toLocaleString("en-IN")}</strong>
                  </div>
                  <div className="p-3 rounded-xl bg-orange-50 border border-orange-200">
                    <span className="text-[11px] text-[#FF7A00] block">Closing RTO Balance</span>
                    <strong className="text-sm text-slate-900">
                      ₹{(Number(statementSupplier.available_rto_balance) || 0).toLocaleString("en-IN")}
                    </strong>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setStatementSupplier(null)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold text-xs cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={handleDownloadSupplierStatementCSV}
                  disabled={stmtLoading}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FF7A00] hover:bg-[#E66E00] text-white font-bold text-xs shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Statement CSV</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
