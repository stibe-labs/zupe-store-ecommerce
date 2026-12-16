"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import {
  CollectionBannerConfig,
  DEFAULT_COLLECTION_BANNER,
  StoreCategory,
} from "@/lib/storeContent";
import { resolveCategoryHref } from "@/components/CategoryPills";
import {
  Monitor,
  Smartphone,
  Upload,
  RotateCcw,
  Save,
  CheckCircle2,
  ArrowRight,
  RefreshCw,
  Image as ImageIcon,
  Palette,
  Link as LinkIcon,
  Sliders,
  Eye,
  EyeOff,
} from "lucide-react";
import ConfirmActionModal from "@/components/admin/ConfirmActionModal";

interface CollectionBannerCustomizerProps {
  categories: StoreCategory[];
  showToast: (type: "success" | "error", text: string) => void;
}

const BANNER_BG_PRESETS = [
  {
    label: "Vittal Midnight Navy (Default)",
    gradient: "linear-gradient(90deg, #061B2B 0%, #0B2A43 50%, #171C24 100%)",
    textColor: "#FFFFFF",
    subtitleColor: "rgba(207, 234, 249, 0.85)",
    badgeBgColor: "rgba(39, 170, 225, 0.2)",
    badgeTextColor: "#CFEAF9",
    badgeBorderColor: "rgba(39, 170, 225, 0.4)",
    btnBgColor: "#27AAE1",
    btnTextColor: "#FFFFFF",
    swatch: "from-[#061B2B] via-[#0B2A43] to-[#171C24]",
  },
  {
    label: "Deep Slate Obsidian",
    gradient: "linear-gradient(90deg, #0F172A 0%, #1E293B 100%)",
    textColor: "#FFFFFF",
    subtitleColor: "#CBD5E1",
    badgeBgColor: "rgba(56, 189, 248, 0.2)",
    badgeTextColor: "#BAE6FD",
    badgeBorderColor: "rgba(56, 189, 248, 0.4)",
    btnBgColor: "#27AAE1",
    btnTextColor: "#FFFFFF",
    swatch: "from-slate-900 to-slate-800",
  },
  {
    label: "Royal Indigo Glow",
    gradient: "linear-gradient(120deg, #1E1B4B 0%, #312E81 60%, #1E293B 100%)",
    textColor: "#FFFFFF",
    subtitleColor: "#C7D2FE",
    badgeBgColor: "rgba(165, 180, 252, 0.2)",
    badgeTextColor: "#E0E7FF",
    badgeBorderColor: "rgba(165, 180, 252, 0.4)",
    btnBgColor: "#6366F1",
    btnTextColor: "#FFFFFF",
    swatch: "from-indigo-950 via-indigo-900 to-slate-800",
  },
  {
    label: "Emerald Tech Studio",
    gradient: "linear-gradient(120deg, #064E3B 0%, #065F46 60%, #0F172A 100%)",
    textColor: "#FFFFFF",
    subtitleColor: "#A7F3D0",
    badgeBgColor: "rgba(52, 211, 153, 0.2)",
    badgeTextColor: "#D1FAE5",
    badgeBorderColor: "rgba(52, 211, 153, 0.4)",
    btnBgColor: "#10B981",
    btnTextColor: "#FFFFFF",
    swatch: "from-emerald-950 via-emerald-800 to-slate-900",
  },
  {
    label: "Crimson Pro Drop",
    gradient: "linear-gradient(120deg, #450A0A 0%, #7F1D1D 55%, #1F2937 100%)",
    textColor: "#FFFFFF",
    subtitleColor: "#FECACA",
    badgeBgColor: "rgba(248, 113, 113, 0.2)",
    badgeTextColor: "#FEE2E2",
    badgeBorderColor: "rgba(248, 113, 113, 0.4)",
    btnBgColor: "#EF4444",
    btnTextColor: "#FFFFFF",
    swatch: "from-red-950 via-red-900 to-slate-800",
  },
  {
    label: "Vittal Airy Sky (Light)",
    gradient: "linear-gradient(135deg, #FFFFFF 0%, #EBF6FC 55%, #CFEAF9 100%)",
    textColor: "#061B2B",
    subtitleColor: "#475569",
    badgeBgColor: "#061B2B",
    badgeTextColor: "#FFFFFF",
    badgeBorderColor: "#061B2B",
    btnBgColor: "#27AAE1",
    btnTextColor: "#FFFFFF",
    swatch: "from-white via-sky-50 to-sky-200 border border-slate-300",
  },
];

const GRAPHIC_PRESETS = [
  { label: "Devices Collection (Default)", url: "/vittal/products/bottom-banner-devices-transparent.png" },
  { label: "HP Victus Laptop", url: "/vittal/products/hp-victus-transparent.png" },
  { label: "iPhone 15 Blue", url: "/vittal/products/iphone-15-transparent.png" },
  { label: "AirPods Max Silver", url: "/vittal/products/airpods-max-transparent.png" },
  { label: "AirPods Pro", url: "/vittal/products/airpods-pro-transparent.png" },
  { label: "JBL Speaker", url: "/vittal/promo-speaker-nobg.png" },
  { label: "PS5 Controller", url: "/vittal/promo-console-nobg.png" },
  { label: "Smartwatch Pro", url: "/vittal/products/smart-watch-pro-transparent.png" },
];

export function CollectionBannerCustomizer({
  categories,
  showToast,
}: CollectionBannerCustomizerProps) {
  const [savedBanner, setSavedBanner] = useState<CollectionBannerConfig>(DEFAULT_COLLECTION_BANNER);
  const [draftBanner, setDraftBanner] = useState<CollectionBannerConfig>(DEFAULT_COLLECTION_BANNER);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<"desktop" | "mobile">("desktop");

  useEffect(() => {
    let mounted = true;
    async function loadBanner() {
      setLoading(true);
      try {
        const res = await fetch("/api/content/collection-banner", { cache: "no-store" });
        const data = await res.json();
        if (mounted && data.success && data.banner) {
          setSavedBanner(data.banner);
          setDraftBanner(data.banner);
        }
      } catch (err) {
        console.warn("Failed to load collection banner:", err);
      } finally {
        if (mounted) setLoading(false);
      }
    }
    loadBanner();
    return () => {
      mounted = false;
    };
  }, []);

  const isDirty = JSON.stringify(savedBanner) !== JSON.stringify(draftBanner);

  const updateField = <K extends keyof CollectionBannerConfig>(
    field: K,
    value: CollectionBannerConfig[K]
  ) => {
    setDraftBanner((prev) => ({ ...prev, [field]: value }));
  };

  const applyThemePreset = (preset: (typeof BANNER_BG_PRESETS)[number]) => {
    setDraftBanner((prev) => ({
      ...prev,
      bgGradient: preset.gradient,
      textColor: preset.textColor,
      subtitleColor: preset.subtitleColor,
      badgeBgColor: preset.badgeBgColor,
      badgeTextColor: preset.badgeTextColor,
      badgeBorderColor: preset.badgeBorderColor,
      btnBgColor: preset.btnBgColor,
      btnTextColor: preset.btnTextColor,
    }));
  };

  const handleUploadImage = async (file: File) => {
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("folder", "images");

      const res = await fetch("/api/admin/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (data.success && data.url) {
        updateField("image", data.url);
        showToast("success", "Collection banner image uploaded!");
      } else {
        showToast("error", data.error || "Failed to upload image");
      }
    } catch (err: any) {
      showToast("error", "Upload failed: " + err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/content/collection-banner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ banner: draftBanner }),
      });
      const data = await res.json();
      if (data.success && data.banner) {
        setSavedBanner(data.banner);
        setDraftBanner(data.banner);
        showToast("success", "Collection banner saved & synced live!");
      } else {
        showToast("error", data.error || "Failed to save collection banner");
      }
    } catch (err: any) {
      showToast("error", "Save failed: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  const executeResetDefaults = async () => {
    setShowResetConfirm(false);
    setSaving(true);
    try {
      const res = await fetch("/api/content/collection-banner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset_defaults" }),
      });
      const data = await res.json();
      if (data.success && data.banner) {
        setSavedBanner(data.banner);
        setDraftBanner(data.banner);
        showToast("success", "Collection banner reset to defaults!");
      } else {
        setDraftBanner(DEFAULT_COLLECTION_BANNER);
        showToast("success", "Restored local defaults.");
      }
    } catch (err: any) {
      setDraftBanner(DEFAULT_COLLECTION_BANNER);
      showToast("error", "Failed to reset: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-xs">
        <RefreshCw className="w-8 h-8 text-[#27AAE1] animate-spin mx-auto mb-3" />
        <p className="text-sm font-semibold text-slate-700">Loading Collection Banner...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-lg font-semibold text-slate-900">
              Collection Banner Customizer
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-sky-100 text-[#061B2B]">
              SECTION 8 BANNER
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" /> Live Website In Sync
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Customize the full-width promotional collection banner displayed between Trending This Week and Explore All Products on the homepage.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            onClick={() => updateField("active", !draftBanner.active)}
            className={`px-3 py-2 text-xs font-semibold rounded-xl border transition-colors flex items-center gap-1.5 cursor-pointer ${
              draftBanner.active
                ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                : "bg-slate-100 border-slate-200 text-slate-500"
            }`}
            title="Toggle banner visibility on homepage"
          >
            {draftBanner.active ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{draftBanner.active ? "Visible on Home" : "Hidden"}</span>
          </button>

          <button
            onClick={() => setShowResetConfirm(true)}
            disabled={saving}
            className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>

          <button
            onClick={handleSave}
            disabled={saving || !isDirty}
            className={`px-5 py-2 text-xs font-semibold rounded-xl transition-all flex items-center gap-2 cursor-pointer shadow-sm ${
              isDirty
                ? "bg-[#27AAE1] hover:bg-[#1D96CA] text-white font-semibold"
                : "bg-slate-100 text-slate-400 cursor-not-allowed"
            }`}
          >
            {saving ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Save className="w-3.5 h-3.5" />
                <span>{isDirty ? "Save Changes to Live Website" : "Changes Saved"}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Live Preview */}
      <div className="bg-slate-900 rounded-2xl border border-slate-800 p-5 sm:p-6 shadow-md text-white">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
            <h3 className="text-sm font-semibold tracking-wide uppercase text-slate-200">
              Real-Time Storefront Preview (Section 8)
            </h3>
            {!draftBanner.active && (
              <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px] font-semibold">
                CURRENTLY HIDDEN
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 bg-slate-800/80 p-1 rounded-xl border border-slate-700/60 self-start sm:self-auto">
            <button
              onClick={() => setPreviewDevice("desktop")}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-all cursor-pointer ${
                previewDevice === "desktop"
                  ? "bg-[#27AAE1] text-white shadow-xs"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>Desktop View</span>
            </button>
            <button
              onClick={() => setPreviewDevice("mobile")}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-all cursor-pointer ${
                previewDevice === "mobile"
                  ? "bg-[#27AAE1] text-white shadow-xs"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Mobile View</span>
            </button>
          </div>
        </div>

        <div className={`mx-auto ${previewDevice === "mobile" ? "max-w-[390px]" : "w-full"}`}>
          <div
            style={{ background: draftBanner.bgGradient }}
            className={`group w-full rounded-2xl overflow-hidden relative flex shadow-xl transition-opacity ${
              previewDevice === "mobile"
                ? "flex-col items-center p-5 text-center"
                : "flex-col md:flex-row items-center justify-between p-6 sm:p-8"
            } ${draftBanner.active ? "opacity-100" : "opacity-50"}`}
          >
            <div
              className={`z-10 ${
                previewDevice === "mobile"
                  ? "text-center mb-5"
                  : "max-w-xl text-center md:text-left mb-5 md:mb-0"
              }`}
            >
              {draftBanner.showBadge && draftBanner.badgeText && (
                <span
                  style={{
                    backgroundColor: draftBanner.badgeBgColor,
                    color: draftBanner.badgeTextColor,
                    borderColor: draftBanner.badgeBorderColor,
                  }}
                  className="text-[11px] font-semibold tracking-widest uppercase px-3 py-0.5 rounded-full border inline-block mb-2"
                >
                  {draftBanner.badgeText}
                </span>
              )}
              <h2
                style={{ color: draftBanner.textColor }}
                className={`${
                  previewDevice === "mobile"
                    ? "text-2xl"
                    : "text-2xl sm:text-3xl lg:text-4xl"
                } font-bold leading-tight mb-1.5`}
              >
                {draftBanner.titleLine1}
                {draftBanner.titleLine2 && (
                  <>
                    <br />
                    {draftBanner.titleLine2}
                  </>
                )}
              </h2>
              <p
                style={{ color: draftBanner.subtitleColor }}
                className="text-xs sm:text-sm mb-4"
              >
                {draftBanner.subtitle}
              </p>
              <span
                style={{
                  backgroundColor: draftBanner.btnBgColor,
                  color: draftBanner.btnTextColor,
                }}
                className="inline-flex items-center gap-2 font-semibold text-xs sm:text-sm px-6 py-2.5 rounded-lg shadow-lg"
              >
                <span>{draftBanner.ctaText || "Shop the Collection"}</span>
                <ArrowRight className="w-4 h-4" />
              </span>
            </div>

            <div
              className={`relative z-10 flex items-center justify-center transition-transform duration-300 ease-out group-hover:-translate-y-2.5 group-hover:scale-105 ${
                previewDevice === "mobile"
                  ? "w-full h-44"
                  : "w-full md:w-1/2 h-48 sm:h-56 lg:h-64"
              }`}
            >
              {draftBanner.image ? (
                <Image
                  src={draftBanner.image}
                  alt={draftBanner.imageAlt || "Collection Banner"}
                  fill
                  style={{
                    transform: `scale(${(draftBanner.imageScale || 100) / 100})`,
                  }}
                  className="object-contain drop-shadow-[0_15px_30px_rgba(0,0,0,0.5)] transition-transform duration-200"
                  sizes="500px"
                />
              ) : (
                <div className="text-slate-400 text-xs flex flex-col items-center gap-2">
                  <ImageIcon className="w-8 h-8" />
                  <span>No banner image set</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Editor Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left Panel: Copy, Badge & CTA Link */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <Sliders className="w-4 h-4 text-[#27AAE1]" />
            <h3 className="text-sm font-semibold text-slate-900">
              Banner Text & Call-to-Action
            </h3>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between bg-slate-50 p-3 rounded-xl border border-slate-200/80">
              <div>
                <p className="text-xs font-semibold text-slate-800">Top Pill Badge</p>
                <p className="text-[11px] text-slate-500">Show small label above headline</p>
              </div>
              <button
                onClick={() => updateField("showBadge", !draftBanner.showBadge)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  draftBanner.showBadge
                    ? "bg-[#27AAE1] text-white"
                    : "bg-slate-200 text-slate-600"
                }`}
              >
                {draftBanner.showBadge ? "Enabled" : "Disabled"}
              </button>
            </div>

            {draftBanner.showBadge && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                  Badge Text
                </label>
                <input
                  type="text"
                  value={draftBanner.badgeText}
                  onChange={(e) => updateField("badgeText", e.target.value)}
                  placeholder="NEW COLLECTION"
                  className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#27AAE1]/20 focus:border-[#27AAE1]"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                  Headline Line 1
                </label>
                <input
                  type="text"
                  value={draftBanner.titleLine1}
                  onChange={(e) => updateField("titleLine1", e.target.value)}
                  placeholder="Up to 30% Off"
                  className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#27AAE1]/20 focus:border-[#27AAE1]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                  Headline Line 2
                </label>
                <input
                  type="text"
                  value={draftBanner.titleLine2}
                  onChange={(e) => updateField("titleLine2", e.target.value)}
                  placeholder="Instant Discount"
                  className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#27AAE1]/20 focus:border-[#27AAE1]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                Subtitle / Offer Description
              </label>
              <input
                type="text"
                value={draftBanner.subtitle}
                onChange={(e) => updateField("subtitle", e.target.value)}
                placeholder="Laptops, Tablets, Smartphones, Accessories & More"
                className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#27AAE1]/20 focus:border-[#27AAE1]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                  Button Label
                </label>
                <input
                  type="text"
                  value={draftBanner.ctaText}
                  onChange={(e) => updateField("ctaText", e.target.value)}
                  placeholder="Shop the Collection"
                  className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#27AAE1]/20 focus:border-[#27AAE1]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                  Quick Destination
                </label>
                <select
                  value={draftBanner.ctaLink}
                  onChange={(e) => updateField("ctaLink", e.target.value)}
                  className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#27AAE1]/20 focus:border-[#27AAE1]"
                >
                  <option value="/products">All Products (/products)</option>
                  {categories.map((cat) => {
                    const href = resolveCategoryHref(cat);
                    return (
                      <option key={cat.id} value={href}>
                        {cat.name}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1 flex items-center gap-1">
                <LinkIcon className="w-3 h-3" />
                <span>Custom CTA Destination URL</span>
              </label>
              <input
                type="text"
                value={draftBanner.ctaLink}
                onChange={(e) => updateField("ctaLink", e.target.value)}
                placeholder="/products or /products/iphone-15-128"
                className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#27AAE1]/20 focus:border-[#27AAE1]"
              />
            </div>
          </div>
        </div>

        {/* Right Panel: Theme, Colors & Graphic */}
        <div className="space-y-6">
          {/* Background Theme & Colors */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <Palette className="w-4 h-4 text-[#27AAE1]" />
              <h3 className="text-sm font-semibold text-slate-900">
                Background Theme & Colors
              </h3>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-2">
                Curated Theme Presets
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {BANNER_BG_PRESETS.map((preset) => {
                  const isSelected = draftBanner.bgGradient === preset.gradient;
                  return (
                    <button
                      key={preset.label}
                      onClick={() => applyThemePreset(preset)}
                      className={`p-2 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2 ${
                        isSelected
                          ? "border-[#27AAE1] ring-2 ring-[#27AAE1]/20 bg-sky-50/40"
                          : "border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-lg bg-gradient-to-br shrink-0 ${preset.swatch}`}
                      />
                      <span className="text-[11px] font-semibold text-slate-700 leading-tight line-clamp-2">
                        {preset.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                Custom Background (CSS Gradient or Hex Color)
              </label>
              <input
                type="text"
                value={draftBanner.bgGradient}
                onChange={(e) => updateField("bgGradient", e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#27AAE1]/20 focus:border-[#27AAE1]"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                  Title Color
                </label>
                <div className="flex items-center gap-1.5 border border-slate-200 rounded-xl p-1.5">
                  <input
                    type="color"
                    value={draftBanner.textColor.startsWith("#") ? draftBanner.textColor : "#FFFFFF"}
                    onChange={(e) => updateField("textColor", e.target.value)}
                    className="w-6 h-6 rounded cursor-pointer border-0 p-0"
                  />
                  <span className="text-[10px] font-mono text-slate-600 truncate">
                    {draftBanner.textColor}
                  </span>
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                  Subtitle Color
                </label>
                <div className="flex items-center gap-1.5 border border-slate-200 rounded-xl p-1.5">
                  <input
                    type="color"
                    value={draftBanner.subtitleColor.startsWith("#") ? draftBanner.subtitleColor : "#CFEAF9"}
                    onChange={(e) => updateField("subtitleColor", e.target.value)}
                    className="w-6 h-6 rounded cursor-pointer border-0 p-0"
                  />
                  <span className="text-[10px] font-mono text-slate-600 truncate">
                    {draftBanner.subtitleColor.startsWith("#") ? draftBanner.subtitleColor : "Custom"}
                  </span>
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                  Button Bg
                </label>
                <div className="flex items-center gap-1.5 border border-slate-200 rounded-xl p-1.5">
                  <input
                    type="color"
                    value={draftBanner.btnBgColor.startsWith("#") ? draftBanner.btnBgColor : "#27AAE1"}
                    onChange={(e) => updateField("btnBgColor", e.target.value)}
                    className="w-6 h-6 rounded cursor-pointer border-0 p-0"
                  />
                  <span className="text-[10px] font-mono text-slate-600 truncate">
                    {draftBanner.btnBgColor}
                  </span>
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                  Button Text
                </label>
                <div className="flex items-center gap-1.5 border border-slate-200 rounded-xl p-1.5">
                  <input
                    type="color"
                    value={draftBanner.btnTextColor.startsWith("#") ? draftBanner.btnTextColor : "#FFFFFF"}
                    onChange={(e) => updateField("btnTextColor", e.target.value)}
                    className="w-6 h-6 rounded cursor-pointer border-0 p-0"
                  />
                  <span className="text-[10px] font-mono text-slate-600 truncate">
                    {draftBanner.btnTextColor}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Product Graphic */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-[#27AAE1]" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Right-Side Banner Graphic
                </h3>
              </div>

              <label className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploading ? "Uploading..." : "Upload Image"}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={uploading}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleUploadImage(file);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                  Image URL
                </label>
                <input
                  type="text"
                  value={draftBanner.image}
                  onChange={(e) => updateField("image", e.target.value)}
                  placeholder="/vittal/products/bottom-banner-devices-transparent.png"
                  className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#27AAE1]/20 focus:border-[#27AAE1]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                  Image Scale ({draftBanner.imageScale}%)
                </label>
                <input
                  type="range"
                  min={60}
                  max={150}
                  step={5}
                  value={draftBanner.imageScale}
                  onChange={(e) => updateField("imageScale", Number(e.target.value))}
                  className="w-full accent-[#27AAE1] mt-2"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-2">
                Quick Graphic Presets
              </label>
              <div className="flex flex-wrap gap-1.5">
                {GRAPHIC_PRESETS.map((preset) => (
                  <button
                    key={preset.url}
                    onClick={() => updateField("image", preset.url)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                      draftBanner.image === preset.url
                        ? "bg-[#27AAE1] text-white border-[#27AAE1]"
                        : "bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200"
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
      <ConfirmActionModal
        open={showResetConfirm}
        title="Reset Collection Banner?"
        message="This will overwrite your custom Section 8 collection banner text, colors, and graphic with factory defaults."
        confirmLabel="Reset Defaults"
        tone="warning"
        loading={saving}
        onConfirm={executeResetDefaults}
        onCancel={() => setShowResetConfirm(false)}
      />
    </div>
  );
}
