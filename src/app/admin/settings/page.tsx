"use client";

import React, { useState, useEffect } from "react";
import AdminSidebar from "@/components/admin/AdminSidebar";
import AdminHeader from "@/components/admin/AdminHeader";
import {
  Settings,
  ShoppingBag,
  Truck,
  Database,
  Key,
  Shield,
  CheckCircle2,
  RefreshCw,
  Save,
  Download,
  Store,
  Check,
  AlertTriangle,
  Activity,
  Layers,
  Mail,
  CreditCard,
  IndianRupee,
} from "lucide-react";
import type { ERPIntegrationsSettings } from "@/lib/erpStore";

export default function AdminSettingsPage() {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{ provider: string; success: boolean; message: string } | null>(null);
  const [testingProvider, setTestingProvider] = useState<string | null>(null);
  const [fetchingPickups, setFetchingPickups] = useState(false);

  // Store Profile
  const [storeName, setStoreName] = useState("Zupestore");
  const [supportEmail, setSupportEmail] = useState("zupestoreonline@gmail.com");
  const [testEmailAddress, setTestEmailAddress] = useState("zupestoreonline@gmail.com");
  const [supportPhone, setSupportPhone] = useState("+91 97441 22853");
  const [currency, setCurrency] = useState("INR (₹)");
  const [freeShippingThreshold, setFreeShippingThreshold] = useState("500");
  const [underThresholdShippingFee, setUnderThresholdShippingFee] = useState("19");
  const [standardShippingFee, setStandardShippingFee] = useState("49");

  // Razorpay
  const [razorpayKeyId, setRazorpayKeyId] = useState("");
  const [razorpayMode, setRazorpayMode] = useState("live");
  const [razorpayWebhookUrl, setRazorpayWebhookUrl] = useState("https://zupe-store.stibelabs.workers.dev/api/razorpay/webhook");
  const [razorpayActive, setRazorpayActive] = useState(true);

  // Payment & Courier Charges (Feature 9 & 11)
  const [razorpayFeePct, setRazorpayFeePct] = useState("2");
  const [razorpayGstPct, setRazorpayGstPct] = useState("18");
  const [shiprocketCodRemittancePct, setShiprocketCodRemittancePct] = useState("0.99");
  const [shiprocketCodMinFee, setShiprocketCodMinFee] = useState("47");
  const [shiprocketCodPct, setShiprocketCodPct] = useState("1.9");
  const [shiprocketRtoEstimate, setShiprocketRtoEstimate] = useState("52");
  const [shiprocketWalletMin, setShiprocketWalletMin] = useState("300");

  // Shiprocket
  const [shiprocketEmail, setShiprocketEmail] = useState("");
  const [shiprocketPassword, setShiprocketPassword] = useState("");
  const [shiprocketToken, setShiprocketToken] = useState("");
  const [shiprocketPickupLocation, setShiprocketPickupLocation] = useState("Primary");
  const [shiprocketPickupLocations, setShiprocketPickupLocations] = useState<string[]>([]);
  const [shiprocketAutoSync, setShiprocketAutoSync] = useState(true);
  const [preferredCourier, setPreferredCourier] = useState("Delhivery Priority");
  const [shiprocketActive, setShiprocketActive] = useState(true);

  // Meta
  const [metaAccountId, setMetaAccountId] = useState("");
  const [metaToken, setMetaToken] = useState("");
  const [metaPixelId, setMetaPixelId] = useState("");
  const [metaActive, setMetaActive] = useState(false);
  const [metaTestEventCode, setMetaTestEventCode] = useState("");

  const fetchSettings = async () => {
    try {
      const res = await fetch("/api/admin/settings");
      const data = await res.json();
      if (data.success && data.settings) {
        const s: ERPIntegrationsSettings = data.settings;
        if (s.storeProfile) {
          setStoreName(
            s.storeProfile.storeName === "Zupe Store India"
              ? "Zupestore"
              : s.storeProfile.storeName || "Zupestore"
          );
          setSupportEmail(s.storeProfile.supportEmail || "zupestoreonline@gmail.com");
          setSupportPhone(s.storeProfile.supportPhone || "+91 97441 22853");
          setCurrency(s.storeProfile.currency || "INR (₹)");
          setFreeShippingThreshold(String(s.storeProfile.freeShippingThreshold ?? 500));
          setUnderThresholdShippingFee(String(s.storeProfile.underThresholdShippingFee ?? 19));
          setStandardShippingFee(String(s.storeProfile.standardShippingFee ?? 49));
        }
        if (s.razorpay) {
          setRazorpayKeyId(s.razorpay.keyId || "");
          setRazorpayMode(s.razorpay.mode || "live");
          setRazorpayWebhookUrl(s.razorpay.webhookUrl || "https://zupe-store.stibelabs.workers.dev/api/razorpay/webhook");
          setRazorpayActive(s.razorpay.isActive !== false);
        }
        if (s.charges) {
          setRazorpayFeePct(String(s.charges.razorpayFeePct ?? 2));
          setRazorpayGstPct(String(s.charges.razorpayGstPct ?? 18));
          setShiprocketCodRemittancePct(String(s.charges.shiprocketCodRemittancePct ?? 0.99));
          setShiprocketCodMinFee(String(s.charges.shiprocketCodMinFee ?? 47));
          setShiprocketCodPct(String(s.charges.shiprocketCodPct ?? 1.9));
          setShiprocketRtoEstimate(String(s.charges.shiprocketRtoEstimate ?? 52));
          setShiprocketWalletMin(String(s.charges.shiprocketWalletMin ?? 300));
        }
        if (s.shiprocket) {
          setShiprocketEmail(s.shiprocket.email || "");
          setShiprocketPassword((s.shiprocket as any).password || "");
          setShiprocketToken(s.shiprocket.token || "");
          setShiprocketPickupLocation((s.shiprocket as any).pickup_location || "Primary");
          setShiprocketPickupLocations(Array.isArray(s.shiprocket.pickup_locations) ? s.shiprocket.pickup_locations : []);
          setShiprocketAutoSync(s.shiprocket.autoSync !== false);
          setPreferredCourier(s.shiprocket.preferredCourier || "Delhivery Priority");
          setShiprocketActive(s.shiprocket.isActive !== false);
        }
        if (s.meta) {
          setMetaAccountId(s.meta.accountId || "");
          setMetaToken(s.meta.token || "");
          setMetaPixelId(s.meta.pixelId || "");
          setMetaActive(Boolean(s.meta.isActive && s.meta.token));
        }
      }
    } catch (err) {
      console.warn("Failed to load settings:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMessage(null);

    const payload = {
      storeProfile: {
        storeName: storeName.trim() || "Zupestore",
        supportEmail: supportEmail.trim(),
        supportPhone: supportPhone.trim(),
        currency,
        freeShippingThreshold: Number(freeShippingThreshold) || 500,
        underThresholdShippingFee: Number(underThresholdShippingFee) >= 0 ? Number(underThresholdShippingFee) : 19,
        standardShippingFee: Number(standardShippingFee) >= 0 ? Number(standardShippingFee) : 49,
      },
      shopify: {
        domain: "",
        token: "",
        webhookSecret: "",
        autoPushOrders: false,
        apiVersion: "2024-01",
        isActive: false,
      },
      razorpay: {
        keyId: razorpayKeyId.trim(),
        mode: razorpayMode,
        webhookUrl: razorpayWebhookUrl.trim(),
        isActive: razorpayActive,
      },
      charges: {
        razorpayFeePct: Number(razorpayFeePct) || 2,
        razorpayGstPct: Number(razorpayGstPct) || 18,
        shiprocketCodRemittancePct: Number(shiprocketCodRemittancePct) || 0.99,
        shiprocketCodMinFee: Number(shiprocketCodMinFee) || 47,
        shiprocketCodPct: Number(shiprocketCodPct) || 1.9,
        shiprocketRtoEstimate: Number(shiprocketRtoEstimate) || 52,
        shiprocketWalletMin: Number(shiprocketWalletMin) || 300,
      },
      shiprocket: {
        email: shiprocketEmail.trim(),
        password: shiprocketPassword.trim(),
        token: shiprocketToken.trim(),
        pickup_location: shiprocketPickupLocation.trim() || "Primary",
        pickup_locations: shiprocketPickupLocations,
        autoSync: shiprocketAutoSync,
        preferredCourier,
        isActive: shiprocketActive,
      },
      meta: {
        accountId: metaAccountId.trim(),
        token: metaToken.trim(),
        pixelId: metaPixelId.trim(),
        isActive: Boolean(metaActive && metaToken.trim()),
      },
    };

    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.success) {
        setSavedMessage("All integration credentials, charges & store settings saved securely!");
        setTimeout(() => setSavedMessage(null), 5000);
      }
    } catch (err) {
      console.error("Save settings error:", err);
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async (provider: "razorpay" | "shiprocket" | "meta" | "email") => {
    setTestingProvider(provider);
    setTestResult(null);

    let testPayload: any = { action: "test_connection", provider };
    if (provider === "razorpay") {
      testPayload.keyId = razorpayKeyId.trim();
    } else if (provider === "shiprocket") {
      testPayload.email = shiprocketEmail.trim();
      testPayload.password = shiprocketPassword.trim();
      testPayload.token = shiprocketToken.trim();
    } else if (provider === "meta") {
      testPayload.accountId = metaAccountId;
      testPayload.pixelId = metaPixelId;
      testPayload.token = metaToken;
      testPayload.testEventCode = metaTestEventCode;
    } else if (provider === "email") {
      testPayload.to = testEmailAddress;
    }

    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(testPayload),
      });
      const data = await res.json();
      setTestResult({
        provider,
        success: Boolean(data.success),
        message: data.message || (data.success ? "Connection verified!" : "Handshake failed."),
      });
      if (provider === "shiprocket" && data.success && data.token) {
        setShiprocketToken(data.token);
      }
      if (provider === "razorpay" && data.success && data.keyId) {
        setRazorpayKeyId(data.keyId);
      }
    } catch (err: any) {
      setTestResult({
        provider,
        success: false,
        message: "Failed to connect to verification server.",
      });
    } finally {
      setTestingProvider(null);
    }
  };

  const handleFetchPickups = async () => {
    setFetchingPickups(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "fetch_shiprocket_pickups" }),
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.names)) {
        setShiprocketPickupLocations(data.names);
        if (data.names.length > 0 && (!shiprocketPickupLocation || shiprocketPickupLocation === "Primary")) {
          setShiprocketPickupLocation(data.names[0]);
        }
        setTestResult({
          provider: "shiprocket",
          success: true,
          message: `Synced ${data.names.length} pickup locations from Shiprocket: ${data.names.join(", ")}`,
        });
      } else {
        setTestResult({
          provider: "shiprocket",
          success: false,
          message: data.message || "Could not fetch pickup locations from Shiprocket.",
        });
      }
    } catch (err: any) {
      setTestResult({
        provider: "shiprocket",
        success: false,
        message: err?.message || "Failed to fetch pickup locations.",
      });
    } finally {
      setFetchingPickups(false);
    }
  };

  const handleBackupExport = () => {
    const backupData = {
      timestamp: new Date().toISOString(),
      storeProfile: {
        storeName,
        supportEmail,
        supportPhone,
        currency,
        freeShippingThreshold,
        underThresholdShippingFee,
        standardShippingFee,
      },
      integrations: {
        razorpay: { keyId: razorpayKeyId, mode: razorpayMode, isActive: razorpayActive },
        shiprocket: {
          email: shiprocketEmail,
          pickupLocation: shiprocketPickupLocation,
          pickupLocations: shiprocketPickupLocations,
          preferredCourier,
          autoSync: shiprocketAutoSync,
        },
        meta: { accountId: metaAccountId, pixelId: metaPixelId, isActive: metaActive },
        charges: {
          razorpayFeePct,
          razorpayGstPct,
          shiprocketCodRemittancePct,
          shiprocketCodMinFee,
          shiprocketCodPct,
          shiprocketRtoEstimate,
          shiprocketWalletMin,
        },
      },
      exportedBy: "Zupe Administrator",
    };

    const dataStr =
      "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(backupData, null, 2));
    const downloadAnchor = document.createElement("a");
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute(
      "download",
      `zupe_store_erp_settings_backup_${new Date().toISOString().split("T")[0]}.json`
    );
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  return (
    <div className="min-h-screen bg-[#F4F6FA] text-slate-800 font-sans">
      <AdminSidebar
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="lg:pl-64 flex flex-col min-h-screen">
        <AdminHeader onOpenMobile={() => setMobileSidebarOpen(true)} />

        <main className="flex-1 p-3 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto space-y-4 sm:space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <h1 className="text-lg sm:text-2xl font-bold text-slate-900 tracking-tight">
                  Integrations & API Settings
                </h1>
                <span className="px-2 sm:px-2.5 py-0.5 rounded-full text-[10px] sm:text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                  Live Persistent
                </span>
              </div>
              <p className="text-[11px] sm:text-sm text-slate-500 mt-0.5">
                Configure Razorpay gateway, Shiprocket logistics & pickup hubs, Meta CAPI, and payment/courier charge rates.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleBackupExport}
                className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 sm:py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-[11px] sm:text-sm font-semibold rounded-xl transition-all shadow-sm"
              >
                <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-500" />
                <span>Export ERP Backup</span>
              </button>
            </div>
          </div>

          {savedMessage && (
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs sm:text-sm flex items-center gap-2 font-semibold shadow-sm animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{savedMessage}</span>
            </div>
          )}

          {testResult && (
            <div
              className={`p-4 rounded-xl border text-xs sm:text-sm flex items-center justify-between gap-2 font-semibold shadow-sm animate-in fade-in ${
                testResult.success
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-rose-50 border-rose-200 text-rose-800"
              }`}
            >
              <div className="flex items-center gap-2">
                {testResult.success ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                <span>
                  <strong className="uppercase font-bold tracking-wider mr-1">[{testResult.provider}]:</strong>
                  {testResult.message}
                </span>
              </div>
              <button
                onClick={() => setTestResult(null)}
                className="text-xs opacity-60 hover:opacity-100"
              >
                Dismiss
              </button>
            </div>
          )}

          {loading ? (
            <div className="bg-white rounded-2xl p-12 border border-slate-200/90 flex flex-col items-center justify-center gap-3">
              <RefreshCw className="w-8 h-8 text-[#FF7A00] animate-spin" />
              <p className="text-sm font-semibold text-slate-600">Loading stored integration credentials...</p>
            </div>
          ) : (
            <form onSubmit={handleSave} className="space-y-4 sm:space-y-6 text-xs sm:text-sm">
              {/* 1. General Store Profile */}
              <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200/90 shadow-sm space-y-4">
                <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                  <div className="w-8 h-8 rounded-lg bg-orange-50 text-[#FF7A00] flex items-center justify-center">
                    <Store className="w-4 h-4 stroke-[2.2]" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-base">Store Profile & Logistics Policy</h3>
                    <p className="text-xs text-slate-500">General store identity, customer support details, and shipping thresholds</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Store Brand Name
                    </label>
                    <input
                      type="text"
                      value={storeName}
                      onChange={(e) => setStoreName(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Support Email
                    </label>
                    <input
                      type="email"
                      value={supportEmail}
                      onChange={(e) => setSupportEmail(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Customer Helpline Phone
                    </label>
                    <input
                      type="text"
                      value={supportPhone}
                      onChange={(e) => setSupportPhone(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-1">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Store Currency
                    </label>
                    <input
                      type="text"
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Order Threshold (₹)
                    </label>
                    <input
                      type="number"
                      value={freeShippingThreshold}
                      onChange={(e) => setFreeShippingThreshold(e.target.value)}
                      placeholder="500"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Under ₹{freeShippingThreshold || 500} Charge (₹)
                    </label>
                    <input
                      type="number"
                      value={underThresholdShippingFee}
                      onChange={(e) => setUnderThresholdShippingFee(e.target.value)}
                      placeholder="19"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      ₹{freeShippingThreshold || 500} &amp; Above Charge (₹)
                    </label>
                    <input
                      type="number"
                      value={standardShippingFee}
                      onChange={(e) => setStandardShippingFee(e.target.value)}
                      placeholder="49"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* 2. Razorpay Payment Gateway & Payment/Courier Charges */}
              <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200/90 shadow-sm space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center">
                      <CreditCard className="w-4 h-4 stroke-[2.2]" />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-900 text-base">Razorpay Gateway &amp; Fee Rules</h3>
                      <p className="text-xs text-slate-500">Live prepaid settlement sync, payment links &amp; automatic P&amp;L charge rates</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleTestConnection("razorpay")}
                      disabled={testingProvider === "razorpay"}
                      className="px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50"
                    >
                      {testingProvider === "razorpay" ? "Testing..." : "Test Connection"}
                    </button>
                    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${razorpayActive ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
                      <CheckCircle2 className="w-3.5 h-3.5" /> {razorpayMode === "live" ? "Live Mode" : "Test Mode"}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Razorpay Key ID (from Worker Secrets / Config)
                    </label>
                    <input
                      type="text"
                      value={razorpayKeyId}
                      onChange={(e) => setRazorpayKeyId(e.target.value)}
                      placeholder="rzp_live_..."
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Razorpay Webhook Receiver URL
                    </label>
                    <input
                      type="text"
                      readOnly
                      value={razorpayWebhookUrl}
                      className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-xl font-mono text-xs text-slate-600 cursor-not-allowed"
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100">
                  <div className="flex items-center gap-2 mb-3">
                    <IndianRupee className="w-4 h-4 text-[#FF7A00]" />
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                      Payment &amp; Courier Charges (used for live margin &amp; alert calculations)
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Razorpay Fee %</label>
                      <input
                        type="number"
                        step="0.01"
                        value={razorpayFeePct}
                        onChange={(e) => setRazorpayFeePct(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">GST on Fee %</label>
                      <input
                        type="number"
                        step="0.01"
                        value={razorpayGstPct}
                        onChange={(e) => setRazorpayGstPct(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">COD Remit %</label>
                      <input
                        type="number"
                        step="0.01"
                        value={shiprocketCodRemittancePct}
                        onChange={(e) => setShiprocketCodRemittancePct(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">SR COD Min ₹</label>
                      <input
                        type="number"
                        step="1"
                        value={shiprocketCodMinFee}
                        onChange={(e) => setShiprocketCodMinFee(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">SR COD %</label>
                      <input
                        type="number"
                        step="0.01"
                        value={shiprocketCodPct}
                        onChange={(e) => setShiprocketCodPct(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">RTO Est. ₹</label>
                      <input
                        type="number"
                        step="1"
                        value={shiprocketRtoEstimate}
                        onChange={(e) => setShiprocketRtoEstimate(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Wallet Alert ₹</label>
                      <input
                        type="number"
                        step="50"
                        value={shiprocketWalletMin}
                        onChange={(e) => setShiprocketWalletMin(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* 3. Shiprocket Logistics Box */}
              <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200/90 shadow-sm space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-orange-100 text-[#FF7A00] flex items-center justify-center">
                      <Truck className="w-4 h-4 stroke-[2.2]" />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-900 text-base">Shiprocket Logistics Gateway</h3>
                      <p className="text-xs text-slate-500">Live courier AWB generation, NDR automation, and RTO events</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleTestConnection("shiprocket")}
                      disabled={testingProvider === "shiprocket"}
                      className="px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50"
                    >
                      {testingProvider === "shiprocket" ? "Testing..." : "Test Connection"}
                    </button>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Connected
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Shiprocket Account Email
                    </label>
                    <input
                      type="email"
                      value={shiprocketEmail}
                      onChange={(e) => setShiprocketEmail(e.target.value)}
                      placeholder="e.g. logistics@zupestore.com"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Account Password <span className="text-[10px] text-emerald-600 font-normal">(Auto-Renews Token)</span>
                    </label>
                    <input
                      type="password"
                      value={shiprocketPassword}
                      onChange={(e) => setShiprocketPassword(e.target.value)}
                      placeholder="Enter Shiprocket password"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block font-semibold text-slate-700">
                        Default Pickup Location
                      </label>
                      <button
                        type="button"
                        onClick={handleFetchPickups}
                        disabled={fetchingPickups}
                        className="text-[11px] font-bold text-[#FF7A00] hover:underline disabled:opacity-50"
                      >
                        {fetchingPickups ? "Fetching..." : "Sync Pickups"}
                      </button>
                    </div>
                    {shiprocketPickupLocations.length > 0 ? (
                      <select
                        value={shiprocketPickupLocation}
                        onChange={(e) => setShiprocketPickupLocation(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                      >
                        {shiprocketPickupLocations.map((loc) => (
                          <option key={loc} value={loc}>{loc}</option>
                        ))}
                        {!shiprocketPickupLocations.includes(shiprocketPickupLocation) && shiprocketPickupLocation && (
                          <option value={shiprocketPickupLocation}>{shiprocketPickupLocation}</option>
                        )}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={shiprocketPickupLocation}
                        onChange={(e) => setShiprocketPickupLocation(e.target.value)}
                        placeholder="Primary"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                      />
                    )}
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Preferred Courier Routing
                    </label>
                    <select
                      value={preferredCourier}
                      onChange={(e) => setPreferredCourier(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    >
                      <option value="Delhivery Priority">Delhivery Priority (Recommended)</option>
                      <option value="Bluedart Express">Bluedart Express</option>
                      <option value="Shadowfax Local">Shadowfax Local</option>
                      <option value="Xpressbees Standard">Xpressbees Standard</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Direct API Token / JWT <span className="text-[10px] text-slate-400 font-normal">(Optional if Email & Password are provided)</span>
                  </label>
                  <input
                    type="password"
                    value={shiprocketToken}
                    onChange={(e) => setShiprocketToken(e.target.value)}
                    placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Shiprocket Webhook Receiver URL
                  </label>
                  <input
                    type="text"
                    readOnly
                    value="https://zupestore.in/api/admin/sync/shiprocket"
                    className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-xl font-mono text-xs text-slate-600 cursor-not-allowed"
                  />
                </div>
              </div>

              {/* 4. Meta Ads Box */}
              <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200/90 shadow-sm space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center">
                      <Key className="w-4 h-4 stroke-[2.2]" />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-900 text-base">Meta Marketing & Conversion API (CAPI)</h3>
                      <p className="text-xs text-slate-500">Track campaign spend, customer ROAS, and purchase events</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleTestConnection("meta")}
                      disabled={testingProvider === "meta"}
                      className="px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50"
                    >
                      {testingProvider === "meta" ? "Testing..." : "Test Connection"}
                    </button>
                    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${metaActive && metaToken ? "bg-purple-100 text-purple-700" : "bg-slate-100 text-slate-500"}`}>
                      {metaActive && metaToken ? "CAPI Ready" : "Not Connected"}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Meta Ad Account ID
                    </label>
                    <input
                      type="text"
                      value={metaAccountId}
                      onChange={(e) => setMetaAccountId(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-xs"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Meta Pixel ID
                    </label>
                    <input
                      type="text"
                      value={metaPixelId}
                      onChange={(e) => setMetaPixelId(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-xs"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      System User Access Token
                    </label>
                    <input
                      type="password"
                      value={metaToken}
                      onChange={(e) => setMetaToken(e.target.value)}
                      placeholder="EAAG..."
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-xs"
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 text-xs">
                  <div className="flex-1 flex items-center gap-2">
                    <label className="text-slate-600 font-semibold whitespace-nowrap">
                      Meta Test Event Code:
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. TEST12345 (from Events Manager)"
                      value={metaTestEventCode}
                      onChange={(e) => setMetaTestEventCode(e.target.value)}
                      className="w-56 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-mono text-xs placeholder:text-slate-400"
                    />
                  </div>
                  <div className="text-slate-500 text-[11px]">
                    Paste your code from <strong>Events Manager &gt; Test Events</strong> tab, then click <strong>Test Connection</strong> above to stream a live server test event!
                  </div>
                </div>
              </div>

              {/* 5. Automated Order Confirmation Emails Box */}
              <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200/90 shadow-sm space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-orange-100 text-[#FF7A00] flex items-center justify-center">
                      <Mail className="w-4 h-4 stroke-[2.2]" />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-900 text-base">Automated Order Confirmation Emails</h3>
                      <p className="text-xs text-slate-500">
                        Dispatches branded emails from <strong className="text-slate-800">zupestoreonline@gmail.com</strong> when customer fills optional checkout email
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-700">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Automated Active
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-700">Sender Email Address</span>
                      <span className="text-[10px] uppercase font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        Official Sender
                      </span>
                    </div>
                    <div className="font-mono text-xs font-bold text-slate-900">
                      zupestoreonline@gmail.com
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      All confirmation emails are addressed as <strong className="text-slate-700">&quot;Zupe Store&quot; &lt;zupestoreonline@gmail.com&gt;</strong>.
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-700">Automation Trigger Condition</span>
                      <span className="text-[10px] uppercase font-bold text-orange-700 bg-orange-50 px-2 py-0.5 rounded border border-orange-200">
                        Checkout Opt-in
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      Customers receive this automation <strong>strictly when they enter their email</strong> in the optional checkout input field. If left blank, email dispatch is cleanly skipped.
                    </p>
                  </div>
                </div>

                {/* Test Dispatch Form */}
                <div className="pt-2 border-t border-slate-100">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Send Test Order Confirmation Email (Preview in Inbox)
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="email"
                      value={testEmailAddress}
                      onChange={(e) => setTestEmailAddress(e.target.value)}
                      placeholder="Enter recipient email (e.g. zupestoreonline@gmail.com)"
                      className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleTestConnection("email")}
                      disabled={testingProvider === "email" || !testEmailAddress}
                      className="px-4 py-2 bg-[#FF7A00] hover:bg-[#E66E00] text-white rounded-xl text-xs font-bold transition-all shadow-sm disabled:opacity-50 shrink-0"
                    >
                      {testingProvider === "email" ? "Dispatching..." : "Send Test Email →"}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1.5">
                    Tests full HTML layout with sample product details, payment method, estimated delivery, and live tracking order link.
                  </p>
                </div>
              </div>

              {/* Submit Action */}
              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#FF7A00] hover:bg-[#E66E00] text-white rounded-xl font-bold shadow-md shadow-orange-500/25 text-xs sm:text-sm transition-all disabled:opacity-60"
                >
                  <Save className={`w-4 h-4 ${saving ? "animate-spin" : ""}`} />
                  <span>{saving ? "Saving All Settings..." : "Save All Settings"}</span>
                </button>
              </div>
            </form>
          )}
        </main>
      </div>
    </div>
  );
}
