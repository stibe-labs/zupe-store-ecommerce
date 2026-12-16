"use client";

import React, { useState, useEffect } from "react";
import AdminSidebar from "@/components/admin/AdminSidebar";
import AdminHeader from "@/components/admin/AdminHeader";
import {
  DollarSign,
  Plus,
  Filter,
  Download,
  Calendar,
  Tag,
  Receipt,
  FileText,
  X,
  TrendingDown,
  Trash2,
  Search,
  RefreshCw,
  AlertCircle,
  RotateCcw,
} from "lucide-react";
import { ExpenseRecord, isExpenseExcludedFromPL } from "@/lib/erpStore";

const STANDARD_VENDORS = [
  "In-House Inventory",
  "Shiprocket",
  "Meta Ads",
  "Razorpay",
  "Owner",
  "Software / SaaS",
  "Packaging & Logistics",
  "Other",
];

export default function AdminExpensesPage() {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [monthFilter, setMonthFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [totalExpense, setTotalExpense] = useState(0);
  const [categoryTotals, setCategoryTotals] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Add Expense Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [category, setCategory] = useState<ExpenseRecord["category"]>("Meta Ads");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [vendor, setVendor] = useState("Meta Ads");
  const [customVendor, setCustomVendor] = useState("");
  const [referenceNo, setReferenceNo] = useState("");
  const [notes, setNotes] = useState("");
  const [productId, setProductId] = useState("");
  const [paidFrom, setPaidFrom] = useState<"Bank / UPI" | "Ad Account / Wallet">("Ad Account / Wallet");
  const [productsList, setProductsList] = useState<{ id: string; name: string; sku?: string }[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Delete Expense Confirmation Modal
  const [expenseToDelete, setExpenseToDelete] = useState<ExpenseRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchExpenses = async (isManual = false) => {
    if (isManual) setIsRefreshing(true);
    else setLoading(true);

    try {
      const url = new URL("/api/admin/expenses", window.location.origin);
      if (categoryFilter !== "all") url.searchParams.set("category", categoryFilter);
      if (monthFilter) url.searchParams.set("month", monthFilter);

      const res = await fetch(url.toString());
      const data = await res.json();
      if (data.success) {
        setExpenses(data.expenses || []);
        setTotalExpense(data.totalExpense || 0);
        setCategoryTotals(data.categoryTotals || {});
      }
    } catch (err) {
      console.warn("Failed to fetch expenses:", err);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchExpenses();
  }, [categoryFilter, monthFilter]);

  useEffect(() => {
    fetch("/api/products")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.products)) setProductsList(d.products);
        else if (Array.isArray(d)) setProductsList(d);
      })
      .catch(() => {});
  }, []);

  // Lock background scroll when modals are open
  useEffect(() => {
    if (showAddModal || Boolean(expenseToDelete)) {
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
  }, [showAddModal, expenseToDelete]);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount || !date) return;

    const resolvedVendor = vendor === "Other" && customVendor.trim() ? customVendor.trim() : vendor.trim();

    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          amount: Number(amount),
          date,
          vendor: resolvedVendor,
          reference_no: referenceNo.trim(),
          notes: notes.trim(),
          product_id: category === "Meta Ads" && productId ? productId : undefined,
          paid_from: paidFrom,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setShowAddModal(false);
        setAmount("");
        setCustomVendor("");
        setReferenceNo("");
        setNotes("");
        setProductId("");
        fetchExpenses();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteExpense = async () => {
    if (!expenseToDelete) return;

    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/expenses?id=${encodeURIComponent(expenseToDelete.id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (data.success) {
        setExpenseToDelete(null);
        fetchExpenses();
      }
    } catch (err) {
      console.error("Failed to delete expense:", err);
    } finally {
      setDeleting(false);
    }
  };

  const handleExportCSV = () => {
    const headers = ["Date", "Category", "Amount (INR)", "Vendor", "Reference / Invoice #", "Notes"];
    const rows = filteredExpenses.map((e) => [
      `"${e.date}"`,
      `"${e.category}"`,
      e.amount,
      `"${e.vendor || ""}"`,
      `"${e.reference_no || ""}"`,
      `"${e.notes || ""}"`,
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `vittaldigital_expenses_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const filteredExpenses = expenses.filter((e) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (e.vendor && e.vendor.toLowerCase().includes(q)) ||
      (e.reference_no && e.reference_no.toLowerCase().includes(q)) ||
      (e.notes && e.notes.toLowerCase().includes(q)) ||
      e.category.toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen bg-[#F4F7FA] text-slate-800 font-sans">
      <AdminSidebar
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="lg:pl-56 flex flex-col min-h-screen">
        <AdminHeader
          onOpenMobile={() => setMobileSidebarOpen(true)}
          onRefresh={() => fetchExpenses(true)}
          isRefreshing={isRefreshing}
        />

        <main className="flex-1 px-2 sm:px-3 py-2.5 sm:py-3 w-full space-y-3 sm:space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                  Operating Expenses & Ad Spend
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-orange-50 text-[#061B2B] border border-orange-200">
                  Total: ₹{totalExpense.toLocaleString("en-IN")}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Record and audit Meta Ads, courier fees, subscriptions, and overhead costs with live P&L impact.
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                onClick={() => fetchExpenses(true)}
                disabled={isRefreshing || loading}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold rounded-xl transition-all shadow-sm disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 ${isRefreshing ? "animate-spin text-[#061B2B]" : ""}`} />
                <span>Sync</span>
              </button>

              <button
                onClick={handleExportCSV}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold rounded-xl transition-all shadow-sm"
              >
                <Download className="w-4 h-4 text-slate-500" />
                <span>Export CSV</span>
              </button>

              <button
                onClick={() => setShowAddModal(true)}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#27AAE1] hover:bg-[#1D96CA] text-white font-semibold text-xs sm:text-sm font-semibold rounded-xl transition-all shadow-sm shadow-[#27AAE1]/20"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>Add Expense</span>
              </button>
            </div>
          </div>

          {/* Category Metric Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
            {[
              { cat: "Meta Ads", label: "Meta Ads", color: "text-purple-600", cashOnly: false },
              { cat: "Shiprocket/shipping", label: "Shipping Extra", color: "text-[#061B2B]", cashOnly: false },
              { cat: "RTO charges", label: "RTO Charges", color: "text-rose-600", cashOnly: false },
              { cat: "Software/subscriptions", label: "Software", color: "text-amber-600", cashOnly: false },
              { cat: "Other", label: "Other Overhead", color: "text-slate-600", cashOnly: false },
              { cat: "Inventory Purchase", label: "Inventory Buy", color: "text-emerald-600", cashOnly: true },
              { cat: "Transfer (Wallet / Ad-Account Top-Up)", label: "Wallet Top-Up", color: "text-sky-600", cashOnly: true },
              { cat: "Owner withdrawal", label: "Owner Draw", color: "text-indigo-600", cashOnly: true },
            ].map((item) => {
              const totalVal =
                item.cat === "Inventory Purchase"
                  ? (categoryTotals["Inventory Purchase"] || 0) + (categoryTotals["Product cost"] || 0)
                  : categoryTotals[item.cat] || 0;
              return (
                <div
                  key={item.cat}
                  onClick={() => setCategoryFilter(categoryFilter === item.cat ? "all" : item.cat)}
                  className={`p-3 rounded-xl border transition-all cursor-pointer ${
                    categoryFilter === item.cat
                      ? "border-[#27AAE1] bg-white ring-2 ring-[#27AAE1]/20 shadow-md"
                      : "border-slate-200/90 bg-white hover:border-slate-300 shadow-sm"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider truncate">
                      {item.label}
                    </span>
                    {item.cashOnly && (
                      <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200 shrink-0">
                        Cash
                      </span>
                    )}
                  </div>
                  <p className={`text-base sm:text-lg font-semibold mt-0.5 ${item.color}`}>
                    ₹{totalVal.toLocaleString("en-IN")}
                  </p>
                  <span className="text-[10px] text-slate-400 mt-0.5 block truncate">
                    {categoryFilter === item.cat ? "Active filter" : item.cashOnly ? "Excluded from P&L" : "Click to filter"}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Search Filter Bar */}
          <div className="bg-white p-3.5 rounded-2xl border border-slate-200/90 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-3 w-full sm:w-96">
              <Search className="w-4 h-4 text-slate-400 ml-1.5" />
              <input
                type="text"
                placeholder="Search expenses by vendor, invoice reference, notes, or category..."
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

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <input
                  type="month"
                  value={monthFilter}
                  onChange={(e) => setMonthFilter(e.target.value)}
                  className="bg-transparent text-xs font-semibold text-slate-700 outline-none"
                  title="Filter expenses by month"
                />
                {monthFilter && (
                  <button
                    type="button"
                    onClick={() => setMonthFilter("")}
                    className="text-[11px] font-semibold text-slate-400 hover:text-slate-700 px-1"
                    title="Show all months"
                  >
                    ×
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setCategoryFilter("all");
                  setMonthFilter("");
                }}
                disabled={searchQuery.trim() === "" && categoryFilter === "all" && !monthFilter}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
                  searchQuery.trim() !== "" || categoryFilter !== "all" || monthFilter !== ""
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

          {/* Expenses Table */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm text-slate-700">
                <thead className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <tr>
                    <th className="py-2.5 px-3 sm:px-6">Date</th>
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-3">Amount (₹)</th>
                    <th className="py-2.5 px-3">Vendor / Payee</th>
                    <th className="py-2.5 px-3">Invoice / Ref #</th>
                    <th className="py-2.5 px-3">Notes</th>
                    <th className="py-2.5 px-3">Logged By</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center">
                        <RefreshCw className="w-6 h-6 text-[#061B2B] animate-spin mx-auto mb-2" />
                        <span className="text-slate-500 font-medium">Loading expense records...</span>
                      </td>
                    </tr>
                  ) : filteredExpenses.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400">
                        No expenses match the selected filter.
                      </td>
                    </tr>
                  ) : (
                    filteredExpenses.map((exp) => (
                      <tr key={exp.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-2.5 px-3 sm:px-6 whitespace-nowrap text-slate-600 font-mono">
                          {exp.date}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-800 border border-slate-200">
                              {exp.category === "Product cost" ? "Inventory Purchase" : exp.category}
                            </span>
                            {isExpenseExcludedFromPL(exp.category) && (
                              <span
                                title="Excluded from Monthly P&L (counted in Cash Flow only)"
                                className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-semibold bg-sky-50 text-sky-700 border border-sky-200"
                              >
                                Cash Only
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-900 whitespace-nowrap">
                          ₹{exp.amount.toLocaleString("en-IN")}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-800 whitespace-nowrap">
                          {exp.vendor || "-"}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[#061B2B] whitespace-nowrap">
                          {exp.reference_no || "-"}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 max-w-xs truncate">
                          {exp.notes || "-"}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap text-slate-400">
                          {exp.created_by || "Admin"}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <button
                            onClick={() => setExpenseToDelete(exp)}
                            title="Delete this expense"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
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

      {/* Add Expense Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto overscroll-contain">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-semibold text-slate-900 text-base">
                Record Business Expense
              </h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddExpense} className="mt-4 space-y-4 text-xs sm:text-sm">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Category *
                </label>
                <select
                  value={category}
                  onChange={(e) => {
                    const nextCat = e.target.value as ExpenseRecord["category"];
                    setCategory(nextCat);
                    setPaidFrom(nextCat === "Meta Ads" ? "Ad Account / Wallet" : "Bank / UPI");
                  }}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#061B2B]/20 focus:border-[#061B2B]"
                >
                  <option value="Meta Ads">Meta Ads (P&L Ad Spend)</option>
                  <option value="Shiprocket/shipping">Shiprocket / Shipping Extra (P&L)</option>
                  <option value="RTO charges">RTO Charges (P&L)</option>
                  <option value="Software/subscriptions">Software / Subscriptions (P&L)</option>
                  <option value="Other">Other Operating Overhead (P&L)</option>
                  <option value="Inventory Purchase">Inventory Purchase (Cash Flow Only - Not P&L)</option>
                  <option value="Transfer (Wallet / Ad-Account Top-Up)">Transfer: Wallet / Ad Top-Up (Cash Flow Only - Not P&L)</option>
                  <option value="Owner withdrawal">Owner Withdrawal (Bank Match Only - Not P&L)</option>
                </select>
                {isExpenseExcludedFromPL(category) && (
                  <p className="mt-1 text-[11px] text-sky-700 font-medium">
                    Cash movement only — excluded from P&L so order COGS / freight / ad spend are never double-counted.
                  </p>
                )}
              </div>

              {category === "Meta Ads" && productsList.length > 0 && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Attributed Product (Optional)
                  </label>
                  <select
                    value={productId}
                    onChange={(e) => setProductId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#061B2B]/20 focus:border-[#061B2B]"
                  >
                    <option value="">All Products / Storewide Campaign</option>
                    {productsList.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Paid From (Cash Flow Source)
                </label>
                <select
                  value={paidFrom}
                  onChange={(e) => setPaidFrom(e.target.value as "Bank / UPI" | "Ad Account / Wallet")}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#061B2B]/20 focus:border-[#061B2B]"
                >
                  <option value="Bank / UPI">Bank / UPI (Reduces Cash Balance)</option>
                  <option value="Ad Account / Wallet">Ad Account / Wallet Balance (P&amp;L Only — Already Topped Up)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Amount (₹) *
                  </label>
                  <input
                    type="number"
                    placeholder="2500"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#061B2B]/20 focus:border-[#061B2B]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Expense Date *
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#061B2B]/20 focus:border-[#061B2B]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Paid From (Cash Flow Source)
                </label>
                <select
                  value={paidFrom}
                  onChange={(e) => setPaidFrom(e.target.value as "Bank / UPI" | "Ad Account / Wallet")}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#061B2B]/20 focus:border-[#061B2B]"
                >
                  <option value="Bank / UPI">Bank / UPI (Reduces Cash Balance)</option>
                  <option value="Ad Account / Wallet">Ad Account / Wallet Balance (P&amp;L Only — Already Topped Up)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Vendor / Payee
                  </label>
                  <select
                    value={STANDARD_VENDORS.includes(vendor) ? vendor : "Other"}
                    onChange={(e) => setVendor(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#061B2B]/20 focus:border-[#061B2B]"
                  >
                    {STANDARD_VENDORS.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                  {vendor === "Other" && (
                    <input
                      type="text"
                      placeholder="Custom vendor name"
                      value={customVendor}
                      onChange={(e) => setCustomVendor(e.target.value)}
                      className="mt-1.5 w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-[#061B2B]/20 focus:border-[#061B2B]"
                    />
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Invoice / Reference #
                  </label>
                  <input
                    type="text"
                    placeholder="INV-12345"
                    value={referenceNo}
                    onChange={(e) => setReferenceNo(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#061B2B]/20 focus:border-[#061B2B]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Notes (Description)
                </label>
                <textarea
                  rows={2}
                  placeholder="Details of campaign or inventory batch"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#061B2B]/20 focus:border-[#061B2B]"
                />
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
                  disabled={submitting}
                  className="px-5 py-2 bg-[#27AAE1] text-white text-white rounded-xl hover:bg-[#E66E00] font-semibold shadow-sm shadow-[#27AAE1]/20 disabled:opacity-60"
                >
                  {submitting ? "Saving..." : "Save Expense"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Expense Confirmation Modal */}
      {expenseToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="w-10 h-10 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
              <Trash2 className="w-5 h-5" />
            </div>

            <div className="text-center space-y-1">
              <h3 className="font-semibold text-slate-900 text-base">
                Delete Expense Record?
              </h3>
              <p className="text-xs text-slate-500">
                Are you sure you want to delete this expense of{" "}
                <span className="font-semibold text-slate-800">
                  ₹{expenseToDelete.amount.toLocaleString("en-IN")}
                </span>{" "}
                ({expenseToDelete.category})? This will update P&L reports immediately.
              </p>
            </div>

            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setExpenseToDelete(null)}
                className="flex-1 py-2 border border-slate-200 text-slate-700 rounded-xl hover:bg-slate-50 font-semibold text-xs sm:text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteExpense}
                disabled={deleting}
                className="flex-1 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-semibold text-xs sm:text-sm shadow-sm disabled:opacity-60"
              >
                {deleting ? "Deleting..." : "Confirm Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
