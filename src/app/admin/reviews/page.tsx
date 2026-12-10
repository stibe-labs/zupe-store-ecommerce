"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import AdminSidebar from "@/components/admin/AdminSidebar";
import AdminHeader from "@/components/admin/AdminHeader";
import {
  Star,
  Plus,
  Download,
  Upload,
  Search,
  Filter,
  Trash2,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
  X,
  Loader2,
  Eye,
  RefreshCw,
  ShoppingBag,
  Layers,
  Sparkles,
  Check,
  Calendar,
  MessageSquare,
  ShieldCheck,
  ImageIcon,
  Video,
  Play,
  Edit,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Package,
  List,
  Camera,
  Ban,
  Home,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import { DEFAULT_PRODUCTS } from "@/data/zupeProducts";
import { ProductReview } from "@/lib/reviewStore";
import { ProductVideo } from "@/lib/videoStore";
import { resolveProductMatch, normalizeImageUrl } from "@/lib/productMatcher";

// Robust client-side CSV Parser supporting quoted fields, escaped commas & line breaks
function parseCSV(text: string): Array<Record<string, string>> {
  const lines: string[] = [];
  let currentLine = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const nextChar = text[i + 1];

    if (char === '"' && inQuotes && nextChar === '"') {
      currentLine += '"';
      i++; // skip escaped quote
    } else if (char === '"') {
      inQuotes = !inQuotes;
    } else if ((char === "\r" || char === "\n") && !inQuotes) {
      if (char === "\r" && nextChar === "\n") i++;
      if (currentLine.trim()) lines.push(currentLine);
      currentLine = "";
    } else {
      currentLine += char;
    }
  }
  if (currentLine.trim()) lines.push(currentLine);

  if (lines.length < 2) return [];

  // Parse header
  const parseRow = (line: string): string[] => {
    const row: string[] = [];
    let field = "";
    let inside = false;
    for (let j = 0; j < line.length; j++) {
      const c = line[j];
      const nc = line[j + 1];
      if (c === '"' && inside && nc === '"') {
        field += '"';
        j++;
      } else if (c === '"') {
        inside = !inside;
      } else if (c === "," && !inside) {
        row.push(field.trim());
        field = "";
      } else {
        field += c;
      }
    }
    row.push(field.trim());
    return row;
  };

  const rawHeaders = parseRow(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9_]/g, ""));
  const data: Array<Record<string, string>> = [];

  for (let i = 1; i < lines.length; i++) {
    const values = parseRow(lines[i]);
    const rowObj: Record<string, string> = {};
    rawHeaders.forEach((header, idx) => {
      rowObj[header] = values[idx] || "";
    });
    data.push(rowObj);
  }

  return data;
}

export default function AdminReviewsPage() {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [productsList, setProductsList] = useState(DEFAULT_PRODUCTS);

  // Filters
  const [selectedProductFilter, setSelectedProductFilter] = useState("all");
  const [selectedSourceFilter, setSelectedSourceFilter] = useState("all");
  const [selectedRatingFilter, setSelectedRatingFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Review presentation layout: "grouped" (arranges reviews under each product) vs "flat" (all reviews table)
  const [viewMode, setViewMode] = useState<"grouped" | "flat">("grouped");
  const [collapsedProducts, setCollapsedProducts] = useState<Set<string>>(new Set());
  const [photoLightbox, setPhotoLightbox] = useState<{ image: string; review?: ProductReview } | null>(null);

  // Modals
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Manual Review Form State
  const [manualForm, setManualForm] = useState({
    productId: DEFAULT_PRODUCTS[0]?.slug || "dynamic-water-ripple-night-light",
    userName: "",
    rating: 5,
    title: "",
    comment: "",
    source: "amazon",
    images: "",
  });
  const [submittingManual, setSubmittingManual] = useState(false);

  // CSV Importer State
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [parsedRows, setParsedRows] = useState<any[]>([]);
  const [defaultImportProduct, setDefaultImportProduct] = useState("auto");
  const [defaultImportSource, setDefaultImportSource] = useState("amazon");
  const [isImporting, setIsImporting] = useState(false);
  const [importResult, setImportResult] = useState<{ success?: boolean; message?: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Tab Switcher: "reviews" vs "videos"
  const [activeTab, setActiveTab] = useState<"reviews" | "videos">("reviews");

  // Video Reels Management State
  const [videos, setVideos] = useState<ProductVideo[]>([]);
  const [loadingVideos, setLoadingVideos] = useState(false);
  const [videoModalOpen, setVideoModalOpen] = useState(false);
  const [editingVideo, setEditingVideo] = useState<ProductVideo | null>(null);
  const [deleteConfirmVideoId, setDeleteConfirmVideoId] = useState<string | null>(null);
  const [deletingVideo, setDeletingVideo] = useState(false);
  const [videoFilterProduct, setVideoFilterProduct] = useState("all");
  const [videoSearchQuery, setVideoSearchQuery] = useState("");
  const [previewModalVideo, setPreviewModalVideo] = useState<ProductVideo | null>(null);

  // Home Page Video Selector State
  const [homeVideoIds, setHomeVideoIds] = useState<string[]>([]);
  const [savingHomeVideos, setSavingHomeVideos] = useState(false);
  const [homeSelectorModalOpen, setHomeSelectorModalOpen] = useState(false);
  const [selectorSelectedIds, setSelectorSelectedIds] = useState<string[]>([]);
  const [selectorSearch, setSelectorSearch] = useState("");

  const [videoForm, setVideoForm] = useState({
    id: "",
    productId: "none",
    title: "",
    videoUrl: "",
    posterUrl: "",
    viewsText: "24.5k",
    badge: "NEW",
    active: true,
  });
  const [submittingVideo, setSubmittingVideo] = useState(false);
  const [isUploadingVideo, setIsUploadingVideo] = useState(false);
  const [videoUploadProgress, setVideoUploadProgress] = useState(0);
  const [videoUploadError, setVideoUploadError] = useState<string | null>(null);
  const [uploadedVideoMeta, setUploadedVideoMeta] = useState<{ name?: string; size?: string } | null>(null);

  const [isUploadingPoster, setIsUploadingPoster] = useState(false);
  const [posterUploadProgress, setPosterUploadProgress] = useState(0);
  const [posterUploadError, setPosterUploadError] = useState<string | null>(null);

  const [productDropdownOpen, setProductDropdownOpen] = useState(false);
  const [productSearchQuery, setProductSearchQuery] = useState("");
  const productDropdownRef = useRef<HTMLDivElement>(null);

  // Metrics
  const [metrics, setMetrics] = useState({
    totalReviews: 0,
    avgRating: "5.0",
    bySource: { storefront: 0, amazon: 0, flipkart: 0, meesho: 0, imported: 0 },
    ratingDistribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
  });

  // Fetch reviews & videos & catalog
  const fetchReviews = async () => {
    setIsRefreshing(true);
    try {
      const res = await fetch("/api/admin/reviews");
      if (!res.ok) return;
      const data = await res.json();
      if (data.success) {
        setReviews(data.reviews || []);
        if (data.metrics) setMetrics(data.metrics);
      }
    } catch (err) {
      console.warn("Failed to fetch reviews:", err);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  };

  const fetchVideos = async () => {
    setLoadingVideos(true);
    try {
      const res = await fetch(`/api/admin/videos?_t=${Date.now()}`);
      if (!res.ok) return;
      const data = await res.json();
      if (data.success && Array.isArray(data.videos)) {
        setVideos(data.videos);
        if (Array.isArray(data.homeVideoIds)) {
          const availIds = new Set(data.videos.map((v: any) => v.id));
          setHomeVideoIds(data.homeVideoIds.filter((id: string) => availIds.has(id)));
        }
      }
    } catch (err) {
      console.warn("Failed to fetch videos:", err);
    } finally {
      setLoadingVideos(false);
    }
  };

  const refreshAll = async () => {
    await Promise.all([fetchReviews(), fetchVideos()]);
  };

  const getProductThumbnail = (p: any): string => {
    if (!p) return "/images/placeholder.png";
    if (p.poster_image) return p.poster_image;
    if (Array.isArray(p.images) && p.images[0]) return p.images[0];
    if (typeof p.images === "string") {
      try {
        const parsed = JSON.parse(p.images);
        if (Array.isArray(parsed) && parsed[0]) return parsed[0];
      } catch {}
      if (p.images.startsWith("http")) return p.images;
    }
    return "/images/placeholder.png";
  };

  const fetchProducts = async () => {
    try {
      const res = await fetch(`/api/products?_t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (data.products && Array.isArray(data.products) && data.products.length > 0) {
        setProductsList(data.products);
      }
    } catch (err) {
      console.warn("Failed to fetch fresh products list:", err);
    }
  };

  // Close custom product dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        productDropdownRef.current &&
        !productDropdownRef.current.contains(event.target as Node)
      ) {
        setProductDropdownOpen(false);
      }
    }
    if (productDropdownOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [productDropdownOpen]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("tab") === "videos") {
        setActiveTab("videos");
      }
    }
    refreshAll();
    fetchProducts();
  }, []);

  const handleOpenAddVideo = () => {
    setEditingVideo(null);
    setVideoForm({
      id: "",
      productId: "none",
      title: "",
      videoUrl: "",
      posterUrl: "",
      viewsText: "24.5k",
      badge: "NEW",
      active: true,
    });
    setIsUploadingVideo(false);
    setVideoUploadProgress(0);
    setVideoUploadError(null);
    setUploadedVideoMeta(null);
    setIsUploadingPoster(false);
    setPosterUploadProgress(0);
    setPosterUploadError(null);
    setProductDropdownOpen(false);
    setProductSearchQuery("");
    setVideoModalOpen(true);
  };

  const handleOpenEditVideo = (v: ProductVideo) => {
    setEditingVideo(v);
    setVideoForm({
      id: v.id,
      productId: v.productId && v.productId !== "all" ? v.productId : "none",
      title: v.title,
      videoUrl: v.videoUrl,
      posterUrl: v.posterUrl || "",
      viewsText: v.viewsText || "24.5k",
      badge: v.badge || "NEW",
      active: v.active !== false,
    });
    setIsUploadingVideo(false);
    setVideoUploadProgress(0);
    setVideoUploadError(null);
    setUploadedVideoMeta(null);
    setIsUploadingPoster(false);
    setPosterUploadProgress(0);
    setPosterUploadError(null);
    setProductDropdownOpen(false);
    setProductSearchQuery("");
    setVideoModalOpen(true);
  };

  const handleSaveVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isUploadingVideo || isUploadingPoster) {
      alert("Please wait for the media file upload to complete before saving.");
      return;
    }
    if (!videoForm.title || !videoForm.videoUrl) {
      alert("Please provide both a video title and a video URL or uploaded file.");
      return;
    }
    setSubmittingVideo(true);

    try {
      const isEdit = Boolean(editingVideo && editingVideo.id);

      // Final safety net: if URL is still a raw data: URL, convert it to cloud storage first
      let finalVideoUrl = videoForm.videoUrl.trim();
      let finalPosterUrl = (videoForm.posterUrl || "").trim();

      if (finalVideoUrl.startsWith("data:")) {
        try {
          const upRes = await fetch("/api/admin/upload", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ dataUrl: finalVideoUrl, folder: "videos" }),
          });
          const upData = await upRes.json();
          if (upData.success && upData.url) {
            finalVideoUrl = upData.url;
          }
        } catch (e) {
          console.warn("Base64 auto-upload failed during save:", e);
        }
      }

      if (finalPosterUrl.startsWith("data:")) {
        try {
          const upRes = await fetch("/api/admin/upload", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ dataUrl: finalPosterUrl, folder: "images" }),
          });
          const upData = await upRes.json();
          if (upData.success && upData.url) {
            finalPosterUrl = upData.url;
          }
        } catch (e) {
          console.warn("Poster auto-upload failed during save:", e);
        }
      }

      const payload = isEdit
        ? { action: "update", ...videoForm, videoUrl: finalVideoUrl, posterUrl: finalPosterUrl }
        : { ...videoForm, videoUrl: finalVideoUrl, posterUrl: finalPosterUrl };

      const res = await fetch("/api/admin/videos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errText = await res.text();
        console.error("Save video server response error:", res.status, errText);
        alert(`Server error (${res.status}): Please try again.`);
        return;
      }

      const data = await res.json();
      if (data.success) {
        await fetchVideos();
        setVideoModalOpen(false);
      } else {
        alert(data.error || "Failed to save video");
      }
    } catch (err: any) {
      console.error("Error saving video:", err);
      alert("Error saving video: " + (err?.message || "Check connection"));
    } finally {
      setSubmittingVideo(false);
    }
  };

  const handleDeleteVideo = async (vidId: string) => {
    setDeletingVideo(true);
    try {
      const res = await fetch(`/api/admin/videos?id=${encodeURIComponent(vidId)}`, {
        method: "DELETE",
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.success) {
        setVideos((prev) => prev.filter((v) => v.id !== vidId));
        setDeleteConfirmVideoId(null);
      }
    } catch (err) {
      console.error("Error deleting video:", err);
    } finally {
      setDeletingVideo(false);
    }
  };

  const handleToggleVideoActive = async (vid: ProductVideo) => {
    try {
      const res = await fetch("/api/admin/videos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update",
          id: vid.id,
          active: !vid.active,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setVideos((prev) =>
          prev.map((v) => (v.id === vid.id ? { ...v, active: !v.active } : v))
        );
      }
    } catch (err) {
      console.warn("Failed to toggle video active status:", err);
    }
  };

  // Toggle video on home page creator reel section
  const handleToggleHomeVideo = async (vidId: string) => {
    const isCurrentlyOnHome = homeVideoIds.includes(vidId);
    const next = isCurrentlyOnHome
      ? homeVideoIds.filter((id) => id !== vidId)
      : [...homeVideoIds, vidId];
    setHomeVideoIds(next);

    try {
      const res = await fetch("/api/admin/videos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggle_home_video",
          id: vidId,
        }),
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.homeVideoIds)) {
        setHomeVideoIds(data.homeVideoIds);
      }
    } catch (err) {
      console.warn("Failed to toggle home video status:", err);
    }
  };

  const handleOpenHomeSelector = () => {
    const validIds = new Set(videos.map((v) => v.id));
    setSelectorSelectedIds(homeVideoIds.filter((id) => validIds.has(id)));
    setSelectorSearch("");
    setHomeSelectorModalOpen(true);
  };

  const handleSaveHomeSelector = async (idsToSave?: string[]) => {
    const ids = idsToSave !== undefined ? idsToSave : selectorSelectedIds;
    setSavingHomeVideos(true);
    try {
      const res = await fetch("/api/admin/videos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "set_home_videos",
          homeVideoIds: ids,
        }),
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.homeVideoIds)) {
        setHomeVideoIds(data.homeVideoIds);
        setHomeSelectorModalOpen(false);
      } else {
        alert(data.error || "Failed to update home page videos");
      }
    } catch (err: any) {
      console.error("Failed to save home video selection:", err);
      alert("Error saving: " + (err.message || "Failed"));
    } finally {
      setSavingHomeVideos(false);
    }
  };

  const handleMoveSelectorVideo = (id: string, direction: "up" | "down") => {
    setSelectorSelectedIds((prev) => {
      const idx = prev.indexOf(id);
      if (idx === -1) return prev;
      const targetIdx = direction === "up" ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const next = [...prev];
      const temp = next[idx];
      next[idx] = next[targetIdx];
      next[targetIdx] = temp;
      return next;
    });
  };

  // Video file upload reader with progress & cloud storage upload
  const handleVideoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setVideoUploadError(null);

    // Validate size (max 100MB)
    const sizeInMB = file.size / (1024 * 1024);
    if (sizeInMB > 100) {
      setVideoUploadError(`Video file is too large (${sizeInMB.toFixed(1)} MB). Limit is 100 MB.`);
      return;
    }

    const formattedSize =
      sizeInMB >= 1 ? `${sizeInMB.toFixed(1)} MB` : `${(file.size / 1024).toFixed(0)} KB`;
    setUploadedVideoMeta({ name: file.name, size: formattedSize });
    setIsUploadingVideo(true);
    setVideoUploadProgress(0);

    // Auto-extract first frame as default poster thumbnail if user hasn't uploaded one
    try {
      const vEl = document.createElement("video");
      const tempUrl = URL.createObjectURL(file);
      vEl.src = tempUrl;
      vEl.muted = true;
      vEl.playsInline = true;
      vEl.preload = "auto";
      vEl.currentTime = 0.05;
      vEl.onloadeddata = () => {
        vEl.currentTime = 0.05;
      };
      vEl.onseeked = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = vEl.videoWidth || 720;
          canvas.height = vEl.videoHeight || 1280;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(vEl, 0, 0, canvas.width, canvas.height);
            const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
            URL.revokeObjectURL(tempUrl);
            setVideoForm((prev) => {
              if (!prev.posterUrl) {
                fetch("/api/admin/upload", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ dataUrl, folder: "images" }),
                })
                  .then((r) => r.json())
                  .then((d) => {
                    if (d.success && d.url) {
                      setVideoForm((current) => ({
                        ...current,
                        posterUrl: current.posterUrl || d.url,
                      }));
                    }
                  })
                  .catch((err) => console.warn("Auto first-frame upload fallback:", err));
              }
              return prev;
            });
            return;
          }
        } catch (e) {
          console.warn("First frame canvas extraction error:", e);
        }
        URL.revokeObjectURL(tempUrl);
      };
      vEl.onerror = () => URL.revokeObjectURL(tempUrl);
    } catch (e) {
      console.warn("Could not extract frame from video:", e);
    }

    const formData = new FormData();
    formData.append("file", file);
    formData.append("folder", "videos");

    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/admin/upload");

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        const percent = Math.min(99, Math.round((event.loaded / event.total) * 100));
        setVideoUploadProgress(percent);
      }
    };

    xhr.onload = () => {
      setIsUploadingVideo(false);
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const res = JSON.parse(xhr.responseText);
          if (res.success && res.url) {
            setVideoForm((prev) => ({ ...prev, videoUrl: res.url }));
            setVideoUploadProgress(100);
          } else {
            setVideoUploadError(res.error || "Upload failed. Please try again.");
          }
        } catch {
          setVideoUploadError("Failed to parse server upload response.");
        }
      } else {
        setVideoUploadError(`Upload failed with server error ${xhr.status}`);
      }
    };

    xhr.onerror = () => {
      setIsUploadingVideo(false);
      setVideoUploadError("Network connection interrupted during video upload.");
    };

    xhr.send(formData);
    e.target.value = "";
  };

  // Poster photo upload reader with progress & cloud storage upload
  const handlePosterFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setPosterUploadError(null);
    setIsUploadingPoster(true);
    setPosterUploadProgress(0);

    const formData = new FormData();
    formData.append("file", file);
    formData.append("folder", "images");

    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/admin/upload");

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        const percent = Math.min(99, Math.round((event.loaded / event.total) * 100));
        setPosterUploadProgress(percent);
      }
    };

    xhr.onload = () => {
      setIsUploadingPoster(false);
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const res = JSON.parse(xhr.responseText);
          if (res.success && res.url) {
            setVideoForm((prev) => ({ ...prev, posterUrl: res.url }));
            setPosterUploadProgress(100);
          } else {
            setPosterUploadError(res.error || "Poster upload failed.");
          }
        } catch {
          setPosterUploadError("Failed to parse server poster response.");
        }
      } else {
        setPosterUploadError(`Upload failed with status ${xhr.status}`);
      }
    };

    xhr.onerror = () => {
      setIsUploadingPoster(false);
      setPosterUploadError("Network error during poster upload.");
    };

    xhr.send(formData);
    e.target.value = "";
  };

  // Filtered reviews
  const filteredReviews = useMemo(() => {
    return reviews.filter((r) => {
      if (selectedProductFilter !== "all") {
        const pSlug = (r.productId || "").toLowerCase();
        if (pSlug !== selectedProductFilter.toLowerCase() && !pSlug.includes(selectedProductFilter.toLowerCase())) {
          return false;
        }
      }
      if (selectedSourceFilter !== "all") {
        const src = (r.source || "storefront").toLowerCase();
        if (src !== selectedSourceFilter.toLowerCase()) return false;
      }
      if (selectedRatingFilter !== "all") {
        if (r.rating !== Number(selectedRatingFilter)) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesName = (r.userName || "").toLowerCase().includes(q);
        const matchesComment = (r.comment || "").toLowerCase().includes(q);
        const matchesTitle = (r.title || "").toLowerCase().includes(q);
        const matchesProduct = (r.productId || "").toLowerCase().includes(q);
        if (!matchesName && !matchesComment && !matchesTitle && !matchesProduct) return false;
      }
      return true;
    });
  }, [reviews, selectedProductFilter, selectedSourceFilter, selectedRatingFilter, searchQuery]);

  // Filtered videos
  const filteredVideos = useMemo(() => {
    return videos.filter((v) => {
      if (videoFilterProduct !== "all") {
        if (videoFilterProduct === "home_only") {
          if (!homeVideoIds.includes(v.id)) return false;
        } else if (videoFilterProduct === "not_on_home") {
          if (homeVideoIds.includes(v.id)) return false;
        } else {
          const vPid = (v.productId || "").toLowerCase().trim();
          const targetPid = videoFilterProduct.toLowerCase().trim();
          if (targetPid === "none") {
            if (vPid && vPid !== "none" && vPid !== "all") return false;
          } else {
            if (vPid !== targetPid) return false;
          }
        }
      }
      if (videoSearchQuery.trim()) {
        const q = videoSearchQuery.toLowerCase().trim();
        const matchesTitle = (v.title || "").toLowerCase().includes(q);
        const matchesProduct = (v.productId || "").toLowerCase().includes(q);
        if (!matchesTitle && !matchesProduct) return false;
      }
      return true;
    });
  }, [videos, videoFilterProduct, videoSearchQuery, homeVideoIds]);

  // Filtered videos for the Home Page Selector Modal
  const filteredModalVideos = useMemo(() => {
    if (!selectorSearch.trim()) return videos;
    const q = selectorSearch.toLowerCase().trim();
    return videos.filter(
      (v) =>
        (v.title && v.title.toLowerCase().includes(q)) ||
        (v.productId && v.productId.toLowerCase().includes(q))
    );
  }, [videos, selectorSearch]);

  // Product helper lookup with intelligent matching
  const getProductInfo = (prodSlug: string) => {
    const norm = (prodSlug || "").toLowerCase().trim();
    if (!norm || norm === "none" || norm === "all") {
      return {
        name: norm === "all" ? "All Products (Storewide)" : "None (No product attached)",
        image: "",
        slug: "",
        price: 0,
        category: "",
      };
    }
    const matchResult = resolveProductMatch(norm, productsList);
    const found = matchResult.matchedProduct;
    return {
      name: found?.name || prodSlug || "Unknown Product",
      image: found ? getProductThumbnail(found) : "/images/placeholder.png",
      slug: found?.slug || matchResult.resolvedSlug || prodSlug,
      price: found?.price || 0,
      category: found?.category || "",
    };
  };

  // Group filtered reviews under each product for arranged layout
  const reviewsByProduct = useMemo(() => {
    const map = new Map<
      string,
      {
        product: any;
        reviews: ProductReview[];
        avgRating: number;
        photosCount: number;
        sources: Record<string, number>;
      }
    >();

    // 1. Seed all products from catalog
    productsList.forEach((p) => {
      const pid = p.slug || p.id;
      if (
        selectedProductFilter !== "all" &&
        selectedProductFilter !== pid &&
        !pid.includes(selectedProductFilter)
      ) {
        return;
      }
      map.set(pid, {
        product: p,
        reviews: [],
        avgRating: 5.0,
        photosCount: 0,
        sources: {},
      });
    });

    // 2. Distribute reviews into their matched product bucket
    filteredReviews.forEach((rev) => {
      const prodInfo = getProductInfo(rev.productId);
      const targetKey = prodInfo.slug || rev.productId || "unknown";

      if (!map.has(targetKey)) {
        map.set(targetKey, {
          product: {
            id: targetKey,
            slug: targetKey,
            name: prodInfo.name || targetKey,
            images: prodInfo.image ? [prodInfo.image] : [],
            price: prodInfo.price,
            category: prodInfo.category,
          },
          reviews: [],
          avgRating: 5.0,
          photosCount: 0,
          sources: {},
        });
      }

      const entry = map.get(targetKey)!;
      entry.reviews.push(rev);
      const src = rev.source || "storefront";
      entry.sources[src] = (entry.sources[src] || 0) + 1;
      if (rev.images && rev.images.length > 0) {
        entry.photosCount++;
      }
    });

    // 3. Calculate summary metrics per product
    const list: Array<{
      productId: string;
      product: any;
      reviews: ProductReview[];
      avgRating: number;
      photosCount: number;
      sources: Record<string, number>;
    }> = [];

    map.forEach((val, key) => {
      // If a search query or source/rating filter is active, only show products with matching reviews
      if (
        (searchQuery.trim() ||
          selectedRatingFilter !== "all" ||
          selectedSourceFilter !== "all") &&
        val.reviews.length === 0
      ) {
        return;
      }

      const revCount = val.reviews.length;
      const sum = val.reviews.reduce((acc, r) => acc + (Number(r.rating) || 5), 0);
      const avg = revCount > 0 ? Number((sum / revCount).toFixed(1)) : 5.0;

      list.push({
        productId: key,
        product: val.product,
        reviews: val.reviews,
        avgRating: avg,
        photosCount: val.photosCount,
        sources: val.sources,
      });
    });

    // Sort: products with reviews first (most to least), then products without reviews
    return list.sort((a, b) => b.reviews.length - a.reviews.length);
  }, [
    filteredReviews,
    productsList,
    selectedProductFilter,
    searchQuery,
    selectedRatingFilter,
    selectedSourceFilter,
  ]);

  const toggleProductCollapse = (pid: string) => {
    setCollapsedProducts((prev) => {
      const next = new Set(prev);
      if (next.has(pid)) {
        next.delete(pid);
      } else {
        next.add(pid);
      }
      return next;
    });
  };

  const expandAllProducts = () => {
    setCollapsedProducts(new Set());
  };

  const collapseAllProducts = () => {
    const allIds = new Set(reviewsByProduct.map((g) => g.productId));
    setCollapsedProducts(allIds);
  };

  // Selected attached product in modal
  const selectedAttachedProduct = useMemo(() => {
    if (!videoForm.productId || videoForm.productId === "none" || videoForm.productId === "all") {
      return null;
    }
    const norm = videoForm.productId.toLowerCase().trim();
    return (
      productsList.find(
        (p) =>
          String(p.slug || "").toLowerCase() === norm ||
          String(p.id || "").toLowerCase() === norm
      ) || null
    );
  }, [productsList, videoForm.productId]);

  // Filtered products inside modal dropdown search
  const filteredDropdownProducts = useMemo(() => {
    if (!productSearchQuery.trim()) return productsList;
    const q = productSearchQuery.toLowerCase().trim();
    return productsList.filter(
      (p) =>
        (p.name && p.name.toLowerCase().includes(q)) ||
        (p.category && p.category.toLowerCase().includes(q)) ||
        (p.slug && p.slug.toLowerCase().includes(q))
    );
  }, [productsList, productSearchQuery]);

  // Delete review
  const handleDelete = async (id: string) => {
    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/reviews?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (data.success) {
        setReviews((prev) => prev.filter((r) => r.id !== id));
        setDeleteConfirmId(null);
      }
    } catch (err) {
      console.error("Delete failed:", err);
    } finally {
      setDeleting(false);
    }
  };

  // Sample CSV generator & downloader
  const handleDownloadSampleCSV = () => {
    const csvRows = [
      ["product_slug", "rating", "user_name", "title", "comment", "created_at", "images", "source"],
      [
        "portable-menstrual-heating-pad",
        "5",
        "Pooja Sharma",
        "Absolute life saver during periods",
        "Relieved cramping within 10 minutes. 3 heat modes and gentle vibration are wonderful. Premium velvety fabric.",
        "2026-02-14",
        "",
        "Amazon",
      ],
      [
        "portable-menstrual-heating-pad",
        "5",
        "Anjali Menon",
        "Very effective and portable",
        "Battery lasts almost 3 hours on medium heat. Highly recommended for all working women.",
        "2026-02-01",
        "",
        "Flipkart",
      ],
      [
        "dynamic-water-ripple-night-light",
        "5",
        "Rohit Verma",
        "Mesmerizing ceiling visual",
        "The rotating water ripple effect looks incredible at night in our bedroom. Solid wood base feels heavy.",
        "2026-01-28",
        "/products/ripple/ripple-amber.jpg",
        "Amazon",
      ],
      [
        "tf20-multipurpose-powerbank-with-airpods",
        "5",
        "Vikram Patel",
        "Super convenient 2-in-1 gadget",
        "Charges phone while earbuds are charging. Great bass and LED percentage display.",
        "2026-02-05",
        "",
        "Flipkart",
      ],
      [
        "mini-steam-iron",
        "4",
        "Kavita Rao",
        "Heats up very fast",
        "Handy for traveling and quick wrinkle removal on cotton and linen shirts.",
        "2026-01-18",
        "",
        "Amazon",
      ],
      [
        "car-fragrance-helicopter",
        "5",
        "Arjun Nair",
        "Solar rotor spins beautifully",
        "Looks great on dashboard. Whenever sunlight hits it starts rotating smoothly.",
        "2026-02-10",
        "",
        "Flipkart",
      ],
    ];

    const csvContent = csvRows
      .map((row) =>
        row
          .map((cell) => {
            const escaped = String(cell).replace(/"/g, '""');
            return `"${escaped}"`;
          })
          .join(",")
      )
      .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "zupe-reviews-sample-template.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // File change handler for CSV
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvFile(file);
    setImportResult(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const rows = parseCSV(text);

        // Normalize rows mapping standard, Judge.me, Loox, and user CSV formats
        const mapped = rows.map((r) => {
          const rawProduct = (
            r.product_name ||
            r.productname ||
            r.product_slug ||
            r.productslug ||
            r.product_title ||
            r.producttitle ||
            r.title_product ||
            r.product ||
            r.product_id ||
            r.productid ||
            r.product_handle ||
            r.producthandle ||
            r.handle ||
            r.item ||
            r.item_name ||
            ""
          ).toString().trim();

          const rating = Number(r.rating || r.score || r.stars || r.star_rating) || 5;

          const userName =
            r.username ||
            r.user_name ||
            r.reviewername ||
            r.reviewer_name ||
            r.name ||
            r.nickname ||
            r.author ||
            "Verified Customer";

          const title = r.title || r.reviewtitle || r.review_title || r.headline || r.subject || "";

          const comment =
            r.comment ||
            r.review ||
            r.review_text ||
            r.reviewtext ||
            r.body ||
            r.review_body ||
            r.reviewbody ||
            r.content ||
            r.description ||
            "";

          const createdAt = r.createdat || r.created_at || r.reviewdate || r.review_date || r.date || "";

          // Support customer_product_photo and all review photos variations
          const rawImages =
            r.customer_product_photo ||
            r.customerproductphoto ||
            r.customer_product_photo_data_uri ||
            r.customerproductphotodatauri ||
            r.customer_photos ||
            r.customer_photo ||
            r.customer_photo_data_uri ||
            r.product_photo ||
            r.product_photos ||
            r.product_photo_data_uri ||
            r.photo_data_uri ||
            r.image_data_uri ||
            r.review_photo ||
            r.review_photos ||
            r.images ||
            r.photos ||
            r.pictureurls ||
            r.picture_urls ||
            r.imgurl ||
            r.img_url ||
            "";

          const rawReviewerPhoto =
            r.reviewer_photo ||
            r.reviewerphoto ||
            r.reviewer_photo_data_uri ||
            r.reviewerphotodatauri ||
            r.reviewer_avatar ||
            r.revieweravatar ||
            r.user_photo ||
            r.userphoto ||
            r.user_photo_data_uri ||
            r.user_avatar ||
            r.avatar ||
            r.avatar_data_uri ||
            "";

          // Intelligently resolve product
          const matchResult = resolveProductMatch(rawProduct, productsList);
          const resolvedSlug = matchResult.resolvedSlug || rawProduct;
          const matchedProductName = matchResult.matchedProduct?.name || "";
          const matchedProductThumb = matchResult.matchedProduct
            ? getProductThumbnail(matchResult.matchedProduct)
            : "";

          return {
            rawProduct,
            productSlug: resolvedSlug,
            matchedProductName,
            matchedProductThumb,
            rating,
            userName,
            title,
            comment,
            createdAt,
            images: rawImages,
            reviewerPhoto: rawReviewerPhoto,
            source: r.source || r.platform || r.channel || defaultImportSource || "import",
            isValid: Boolean(comment.trim() && (resolvedSlug.trim() || defaultImportProduct !== "auto")),
          };
        });

        setParsedRows(mapped);
      } catch (parseErr) {
        console.error("Failed to parse CSV file:", parseErr);
        setImportResult({ success: false, message: "Could not parse CSV file. Please verify file formatting." });
      }
    };
    reader.readAsText(file);
  };

  // Submit bulk CSV import
  const handleImportSubmit = async () => {
    if (parsedRows.length === 0) return;
    setIsImporting(true);
    setImportResult(null);

    const validRows = parsedRows.filter((r) => r.isValid || defaultImportProduct !== "auto");

    const payload = validRows.map((r) => ({
      productId: defaultImportProduct !== "auto" ? defaultImportProduct : r.productSlug || r.rawProduct,
      userName: r.userName,
      rating: r.rating,
      title: r.title,
      comment: r.comment,
      createdAt: r.createdAt || new Date().toISOString(),
      images: r.images,
      reviewerPhoto: r.reviewerPhoto,
      source: r.source || defaultImportSource,
      verifiedPurchase: true,
    }));

    try {
      const res = await fetch("/api/admin/reviews/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reviews: payload,
          defaultProductId: defaultImportProduct !== "auto" ? defaultImportProduct : undefined,
          defaultSource: defaultImportSource,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setImportResult({
          success: true,
          message: `Success! ${data.inserted} reviews imported successfully.`,
        });
        fetchReviews();
        setTimeout(() => {
          setImportModalOpen(false);
          setCsvFile(null);
          setParsedRows([]);
        }, 1500);
      } else {
        setImportResult({ success: false, message: data.error || "Import failed. Please try again." });
      }
    } catch (err: any) {
      setImportResult({ success: false, message: err.message || "Failed to communicate with import endpoint." });
    } finally {
      setIsImporting(false);
    }
  };

  // Submit manual review
  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualForm.comment.trim()) return;

    setSubmittingManual(true);
    try {
      const res = await fetch("/api/admin/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: manualForm.productId,
          userName: manualForm.userName || "Verified Customer",
          rating: Number(manualForm.rating) || 5,
          title: manualForm.title,
          comment: manualForm.comment,
          source: manualForm.source,
          images: manualForm.images ? [manualForm.images] : [],
          verifiedPurchase: true,
        }),
      });

      const data = await res.json();
      if (data.success) {
        fetchReviews();
        setManualModalOpen(false);
        setManualForm({
          productId: DEFAULT_PRODUCTS[0]?.slug || "dynamic-water-ripple-night-light",
          userName: "",
          rating: 5,
          title: "",
          comment: "",
          source: "amazon",
          images: "",
        });
      }
    } catch (err) {
      console.error("Manual review add failed:", err);
    } finally {
      setSubmittingManual(false);
    }
  };

  // Render Source Badge helper
  const renderSourceBadge = (source?: string) => {
    const src = (source || "storefront").toLowerCase();
    switch (src) {
      case "amazon":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/10 text-amber-700 border border-amber-500/20">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
            Amazon India
          </span>
        );
      case "flipkart":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-500/10 text-blue-700 border border-blue-500/20">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
            Flipkart
          </span>
        );
      case "meesho":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-fuchsia-500/10 text-fuchsia-700 border border-fuchsia-500/20">
            <span className="w-1.5 h-1.5 rounded-full bg-fuchsia-500" />
            Meesho
          </span>
        );
      case "judge.me":
      case "loox":
      case "shopify":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-500/10 text-purple-700 border border-purple-500/20">
            <span className="w-1.5 h-1.5 rounded-full bg-purple-500" />
            Shopify Import
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-700 border border-emerald-500/20">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            Storefront Buyer
          </span>
        );
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6FA] text-slate-800 font-sans">
      <AdminSidebar
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="lg:pl-64 flex flex-col min-h-screen">
        <AdminHeader
          onOpenMobile={() => setMobileSidebarOpen(true)}
          onRefresh={refreshAll}
          isRefreshing={isRefreshing || loadingVideos}
        />

        <main className="flex-1 p-3 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto space-y-4 sm:space-y-6">
          {/* Top Title & Action Buttons */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-orange-100 text-[#FF7A00] shrink-0">
                  <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
                </span>
                <h1 className="text-lg sm:text-2xl font-bold text-slate-900 tracking-tight">
                  Social Proof Hub
                </h1>
              </div>
              <p className="text-[11px] sm:text-sm text-slate-500 mt-0.5 sm:mt-1">
                Manage verified customer ratings, CSV imports, and shoppable 9:16 product videos & reels.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5">
              {activeTab === "reviews" ? (
                <>
                  <button
                    onClick={handleDownloadSampleCSV}
                    className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:text-slate-900 hover:bg-slate-50 text-[11px] sm:text-xs font-semibold shadow-xs transition-all cursor-pointer"
                    title="Download CSV Template with sample Amazon & Flipkart reviews"
                  >
                    <Download className="w-3.5 h-3.5 text-slate-500" />
                    <span>Sample CSV</span>
                  </button>

                  <button
                    onClick={() => setManualModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:text-slate-900 hover:bg-slate-50 text-[11px] sm:text-xs font-semibold shadow-xs transition-all cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#FF7A00]" />
                    <span>Add Review</span>
                  </button>

                  <button
                    onClick={() => {
                      setImportModalOpen(true);
                      setImportResult(null);
                    }}
                    className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 sm:py-2 bg-[#FF7A00] hover:bg-[#E66E00] text-white rounded-xl text-[11px] sm:text-sm font-semibold transition-all shadow-sm shadow-orange-500/25 active:scale-[0.98] cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    <span>Import Reviews (CSV)</span>
                  </button>
                </>
              ) : (
                <button
                  onClick={handleOpenAddVideo}
                  className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 sm:py-2 bg-[#FF7A00] hover:bg-[#E66E00] text-white rounded-xl text-[11px] sm:text-sm font-semibold transition-all shadow-sm shadow-orange-500/25 active:scale-[0.98] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  <span>Attach New Video</span>
                </button>
              )}
            </div>
          </div>

          {/* Social Proof Segment Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 border-b border-slate-200 pb-2.5 sm:pb-3">
            <button
              type="button"
              onClick={() => setActiveTab("reviews")}
              className={`inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 sm:py-2.5 rounded-xl font-bold text-[11px] sm:text-sm transition-all cursor-pointer ${
                activeTab === "reviews"
                  ? "bg-[#FF7A00] text-white shadow-sm shadow-orange-500/25"
                  : "bg-white text-slate-600 hover:text-slate-900 border border-slate-200 hover:bg-slate-50"
              }`}
            >
              <Star className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current" />
              <span>1. Customer Reviews ({reviews.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("videos")}
              className={`inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 sm:py-2.5 rounded-xl font-bold text-[11px] sm:text-sm transition-all cursor-pointer ${
                activeTab === "videos"
                  ? "bg-[#FF7A00] text-white shadow-sm shadow-orange-500/25"
                  : "bg-white text-slate-600 hover:text-slate-900 border border-slate-200 hover:bg-slate-50"
              }`}
            >
              <Video className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span>2. Shoppable Product Videos & Reels ({videos.length})</span>
            </button>
          </div>

          {/* ========================================================
              TAB 1: CUSTOMER REVIEWS
             ======================================================== */}
          {activeTab === "reviews" && (
            <div className="space-y-4 sm:space-y-6">

          {/* KPI Analytics Cards */}
          {/* KPI Analytics Cards: 2 per row on mobile */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-4">
            <div className="bg-white rounded-2xl p-3 sm:p-5 border border-slate-200/90 shadow-xs flex flex-col justify-between">
              <span className="text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">
                Total Reviews
              </span>
              <div className="flex items-baseline justify-between mt-1 sm:mt-2">
                <p className="text-lg sm:text-3xl font-bold text-slate-900 tracking-tight truncate">
                  {reviews.length}
                </p>
                <span className="inline-flex items-center gap-1 text-[9px] sm:text-[11px] font-bold text-emerald-600 bg-emerald-50 px-1.5 sm:px-2 py-0.5 rounded-full shrink-0">
                  <ShieldCheck className="w-2.5 h-2.5 sm:w-3 sm:h-3" /> Live
                </span>
              </div>
              <span className="text-[10px] sm:text-xs text-slate-400 mt-1 block truncate">
                Across all products
              </span>
            </div>

            <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-xs flex flex-col justify-between">
              <span className="text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">
                Average Rating
              </span>
              <div className="flex items-baseline justify-between mt-1 sm:mt-2">
                <p className="text-lg sm:text-3xl font-bold text-amber-500 tracking-tight flex items-center gap-1">
                  <span>{metrics.avgRating}</span>
                  <Star className="w-4 h-4 sm:w-6 sm:h-6 fill-current" />
                </p>
                <span className="text-[9px] sm:text-[11px] font-bold text-slate-500 truncate">
                  {reviews.filter((r) => r.rating === 5).length} 5-Star
                </span>
              </div>
              <span className="text-[10px] sm:text-xs text-slate-400 mt-1 block truncate">
                Shopper feedback
              </span>
            </div>

            <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-xs flex flex-col justify-between">
              <span className="text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">
                Imports
              </span>
              <div className="flex items-baseline justify-between mt-1 sm:mt-2">
                <p className="text-lg sm:text-3xl font-bold text-blue-600 tracking-tight truncate">
                  {reviews.filter((r) => ["amazon", "flipkart", "meesho"].includes((r.source || "").toLowerCase())).length}
                </p>
                <span className="inline-flex items-center gap-1 text-[9px] sm:text-[11px] font-bold text-blue-700 bg-blue-50 px-1.5 sm:px-2 py-0.5 rounded-full shrink-0">
                  External
                </span>
              </div>
              <span className="text-[10px] sm:text-xs text-slate-400 mt-1 block truncate">
                Amazon / Flipkart CSV
              </span>
            </div>

            <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-xs flex flex-col justify-between">
              <span className="text-[10px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">
                Verified Orders
              </span>
              <div className="flex items-baseline justify-between mt-1 sm:mt-2">
                <p className="text-lg sm:text-3xl font-bold text-emerald-600 tracking-tight truncate">
                  {reviews.filter((r) => !r.source || r.source === "storefront").length}
                </p>
                <span className="inline-flex items-center gap-1 text-[9px] sm:text-[11px] font-bold text-emerald-700 bg-emerald-50 px-1.5 sm:px-2 py-0.5 rounded-full shrink-0">
                  Direct
                </span>
              </div>
              <span className="text-[10px] sm:text-xs text-slate-400 mt-1 block truncate">
                Genuine buyers
              </span>
            </div>
          </div>

          {/* Search & Filter Toolbar */}
          <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-xs flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search reviews by customer name, comments, or product..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Product selector */}
              <select
                value={selectedProductFilter}
                onChange={(e) => setSelectedProductFilter(e.target.value)}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#FF7A00]"
              >
                <option value="all">All Products ({productsList.length})</option>
                {productsList.map((p) => (
                  <option key={p.id} value={p.slug || p.id}>
                    {p.name.length > 28 ? p.name.slice(0, 28) + "..." : p.name}
                  </option>
                ))}
              </select>

              {/* Source filter */}
              <select
                value={selectedSourceFilter}
                onChange={(e) => setSelectedSourceFilter(e.target.value)}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#FF7A00]"
              >
                <option value="all">All Sources</option>
                <option value="storefront">Zupe Storefront</option>
                <option value="amazon">Amazon India</option>
                <option value="flipkart">Flipkart</option>
                <option value="meesho">Meesho</option>
                <option value="import">Other Import</option>
              </select>

              {/* Rating filter */}
              <select
                value={selectedRatingFilter}
                onChange={(e) => setSelectedRatingFilter(e.target.value)}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#FF7A00]"
              >
                <option value="all">All Ratings</option>
                <option value="5">5 Stars</option>
                <option value="4">4 Stars</option>
                <option value="3">3 Stars</option>
                <option value="2">2 Stars</option>
                <option value="1">1 Star</option>
              </select>
            </div>
          </div>

          {/* View Mode Switcher Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-slate-200/90 shadow-xs">
            <div className="flex items-center gap-1.5 p-1 bg-slate-100/90 rounded-xl">
              <button
                type="button"
                onClick={() => setViewMode("grouped")}
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  viewMode === "grouped"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Package className="w-3.5 h-3.5 text-[#FF7A00]" />
                <span>Group by Product ({reviewsByProduct.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setViewMode("flat")}
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  viewMode === "flat"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <List className="w-3.5 h-3.5 text-blue-600" />
                <span>All Reviews List ({filteredReviews.length})</span>
              </button>
            </div>

            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
              {viewMode === "grouped" && (
                <>
                  <button
                    type="button"
                    onClick={expandAllProducts}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                    <span>Expand All</span>
                  </button>
                  <span className="text-slate-300">•</span>
                  <button
                    type="button"
                    onClick={collapseAllProducts}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    <ChevronUp className="w-3.5 h-3.5" />
                    <span>Collapse All</span>
                  </button>
                </>
              )}
              {viewMode === "flat" && (
                <span>Showing {filteredReviews.length} reviews sorted by most recent</span>
              )}
            </div>
          </div>

          {/* ========================================================
              VIEW 1: GROUPED BY PRODUCT (Arranged under each product)
             ======================================================== */}
          {viewMode === "grouped" && (
            <div className="space-y-4">
              {loading ? (
                <div className="bg-white rounded-2xl border border-slate-200/90 p-16 text-center shadow-xs">
                  <Loader2 className="w-8 h-8 animate-spin text-[#FF7A00] mx-auto mb-2" />
                  <span className="text-xs font-semibold text-slate-500">Loading reviews grouped by product...</span>
                </div>
              ) : reviewsByProduct.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200/90 p-16 text-center shadow-xs">
                  <Star className="w-8 h-8 text-amber-400 mx-auto mb-2" />
                  <h3 className="text-sm font-bold text-slate-900">No products matching current filter</h3>
                  <p className="text-xs text-slate-400 mt-1">Try clearing filters or search query.</p>
                </div>
              ) : (
                reviewsByProduct.map((group) => {
                  const isCollapsed = collapsedProducts.has(group.productId);
                  const prodThumb = getProductThumbnail(group.product);

                  return (
                    <div
                      key={group.productId}
                      className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden transition-all"
                    >
                      {/* Product Header Bar */}
                      <div className="p-4 bg-slate-50/70 border-b border-slate-200/70 flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          {/* Product Thumbnail */}
                          <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 overflow-hidden shrink-0 shadow-xs">
                            <img
                              src={prodThumb}
                              alt={group.product.name}
                              className="w-full h-full object-cover"
                            />
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-bold text-slate-900 text-sm truncate" title={group.product.name}>
                                {group.product.name}
                              </h3>
                              <span className="font-mono text-[10px] text-slate-400 bg-white px-2 py-0.5 rounded-md border border-slate-200 truncate">
                                {group.productId}
                              </span>
                            </div>

                            {/* Metrics pills under title */}
                            <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[11px]">
                              {/* Rating badge */}
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold bg-amber-50 text-amber-800 border border-amber-200 shadow-xs">
                                <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                                <span>{group.reviews.length > 0 ? group.avgRating.toFixed(1) : "No rating"}</span>
                              </span>

                              {/* Reviews count badge */}
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                <span>{group.reviews.length} {group.reviews.length === 1 ? "Review" : "Reviews"}</span>
                              </span>

                              {/* Photos count badge */}
                              {group.photosCount > 0 && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold bg-orange-50 text-orange-700 border border-orange-200">
                                  <Camera className="w-3 h-3 text-[#FF7A00]" />
                                  <span>{group.photosCount} with photos</span>
                                </span>
                              )}

                              {/* Source breakdown pills */}
                              {Object.entries(group.sources).map(([src, count]) => (
                                <span key={src} className="text-[10px] text-slate-500 font-semibold bg-slate-100 px-2 py-0.5 rounded-md">
                                  {src}: {count}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>

                        {/* Right Actions */}
                        <div className="flex items-center gap-1.5 shrink-0 self-end md:self-auto">
                          <Link
                            href={`/products/${group.product.slug || group.productId}#reviews`}
                            target="_blank"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-slate-900 text-xs font-bold shadow-xs transition-colors cursor-pointer"
                            title="Open storefront product page"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span className="hidden sm:inline">Storefront</span>
                          </Link>

                          <button
                            type="button"
                            onClick={() => {
                              setManualForm({
                                ...manualForm,
                                productId: group.product.slug || group.productId,
                              });
                              setManualModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:text-slate-900 text-xs font-bold shadow-xs transition-colors cursor-pointer"
                            title="Add manual review for this product"
                          >
                            <Plus className="w-3 h-3 text-[#FF7A00]" />
                            <span className="hidden sm:inline">Add Review</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setDefaultImportProduct(group.product.slug || group.productId);
                              setImportModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-orange-50 text-[#FF7A00] border border-orange-200 hover:bg-orange-100 text-xs font-bold shadow-xs transition-colors cursor-pointer"
                            title="Import CSV specifically for this product"
                          >
                            <Upload className="w-3 h-3" />
                            <span>Import CSV</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => toggleProductCollapse(group.productId)}
                            className="p-1.5 rounded-xl bg-white border border-slate-200 text-slate-500 hover:text-slate-800 transition-colors cursor-pointer ml-1"
                            title={isCollapsed ? "Expand reviews" : "Collapse reviews"}
                          >
                            {isCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      {/* Product Reviews Body */}
                      {!isCollapsed && (
                        <div>
                          {group.reviews.length === 0 ? (
                            <div className="p-8 text-center bg-white">
                              <Star className="w-6 h-6 text-slate-300 mx-auto mb-1.5" />
                              <p className="text-xs font-bold text-slate-700">No reviews yet for this product</p>
                              <p className="text-[11px] text-slate-400 mt-0.5">
                                Import customer reviews from Amazon or Flipkart CSV, or add a verified buyer review.
                              </p>
                              <div className="mt-3 flex items-center justify-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setManualForm({
                                      ...manualForm,
                                      productId: group.product.slug || group.productId,
                                    });
                                    setManualModalOpen(true);
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                                >
                                  + Add Review
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDefaultImportProduct(group.product.slug || group.productId);
                                    setImportModalOpen(true);
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-[#FF7A00] hover:bg-[#E66E00] text-white text-xs font-bold transition-colors cursor-pointer"
                                >
                                  Import CSV
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="overflow-x-auto">
                              <table className="w-full text-left border-collapse text-xs">
                                <thead>
                                  <tr className="bg-slate-50/50 border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                                    <th className="py-2.5 px-4">Reviewer</th>
                                    <th className="py-2.5 px-4">Rating</th>
                                    <th className="py-2.5 px-4">Review & Comment</th>
                                    <th className="py-2.5 px-4">Source</th>
                                    <th className="py-2.5 px-4">Date</th>
                                    <th className="py-2.5 px-4 text-right">Actions</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {group.reviews.map((rev) => (
                                    <tr key={rev.id} className="hover:bg-slate-50/60 transition-colors">
                                      {/* Reviewer */}
                                      <td className="py-3 px-4 whitespace-nowrap">
                                        <div className="flex items-center gap-2.5">
                                          {rev.reviewerPhoto ? (
                                            <div className="w-8 h-8 rounded-full overflow-hidden border border-slate-200 shrink-0 bg-slate-100">
                                              <img
                                                src={normalizeImageUrl(rev.reviewerPhoto)}
                                                alt={rev.userName}
                                                className="w-full h-full object-cover"
                                              />
                                            </div>
                                          ) : (
                                            <div className="w-8 h-8 rounded-full bg-orange-100 text-[#FF7A00] font-extrabold flex items-center justify-center text-xs shrink-0">
                                              {rev.userName ? rev.userName.charAt(0).toUpperCase() : "U"}
                                            </div>
                                          )}
                                          <div>
                                            <p className="font-bold text-slate-900">{rev.userName}</p>
                                            {rev.verifiedPurchase && (
                                              <span className="text-[10px] text-emerald-600 font-semibold flex items-center gap-0.5">
                                                <CheckCircle2 className="w-2.5 h-2.5" /> Verified Buyer
                                              </span>
                                            )}
                                          </div>
                                        </div>
                                      </td>

                                      {/* Rating */}
                                      <td className="py-3 px-4 whitespace-nowrap">
                                        <div className="flex items-center gap-1 text-amber-400">
                                          {[...Array(5)].map((_, i) => (
                                            <Star
                                              key={i}
                                              className={`w-3.5 h-3.5 ${
                                                i < rev.rating ? "fill-current text-amber-400" : "text-slate-200"
                                              }`}
                                            />
                                          ))}
                                          <span className="ml-1 text-[11px] font-bold text-slate-700">
                                            {rev.rating}.0
                                          </span>
                                        </div>
                                      </td>

                                      {/* Comment & Photos */}
                                      <td className="py-3 px-4 max-w-[380px]">
                                        {rev.title && (
                                          <p className="font-bold text-slate-900 text-xs mb-0.5 truncate">
                                            {rev.title}
                                          </p>
                                        )}
                                        <p className="text-slate-600 line-clamp-2 leading-relaxed">
                                          {rev.comment}
                                        </p>

                                        {/* Attached Customer Product Photos Gallery */}
                                        {rev.images && rev.images.length > 0 && (
                                          <div className="flex items-center gap-2 mt-2">
                                            {rev.images.map((img, idx) => (
                                              <button
                                                key={idx}
                                                type="button"
                                                onClick={() => setPhotoLightbox({ image: normalizeImageUrl(img), review: rev })}
                                                className="w-10 h-10 rounded-lg overflow-hidden border border-slate-200 bg-slate-50 relative group cursor-pointer hover:ring-2 hover:ring-[#FF7A00] transition-all shadow-2xs"
                                                title="Click to zoom customer photo"
                                              >
                                                <img
                                                  src={normalizeImageUrl(img)}
                                                  alt="Customer product photo"
                                                  className="w-full h-full object-cover group-hover:scale-110 transition-transform"
                                                />
                                              </button>
                                            ))}
                                            <span className="text-[10px] text-slate-400 font-semibold">
                                              ({rev.images.length} {rev.images.length === 1 ? "photo" : "photos"})
                                            </span>
                                          </div>
                                        )}
                                      </td>

                                      {/* Source */}
                                      <td className="py-3 px-4 whitespace-nowrap">
                                        {renderSourceBadge(rev.source)}
                                      </td>

                                      {/* Date */}
                                      <td className="py-3 px-4 whitespace-nowrap text-slate-400 text-[11px]">
                                        {rev.createdAt
                                          ? new Date(rev.createdAt).toLocaleDateString("en-IN", {
                                              day: "numeric",
                                              month: "short",
                                              year: "numeric",
                                            })
                                          : "Recent"}
                                      </td>

                                      {/* Actions */}
                                      <td className="py-3 px-4 whitespace-nowrap text-right">
                                        <div className="flex items-center justify-end gap-1">
                                          <Link
                                            href={`/products/${group.product.slug || group.productId}#reviews`}
                                            target="_blank"
                                            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                                            title="View on storefront"
                                          >
                                            <ExternalLink className="w-3.5 h-3.5" />
                                          </Link>
                                          <button
                                            onClick={() => setDeleteConfirmId(rev.id)}
                                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                            title="Delete review"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        </div>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* ========================================================
              VIEW 2: FLAT ALL REVIEWS LIST
             ======================================================== */}
          {viewMode === "flat" && (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
              <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-slate-500" />
                  <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Review Entries ({filteredReviews.length})
                  </span>
                </div>
                <span className="text-xs text-slate-400">
                  Sorted by most recent
                </span>
              </div>

              {loading ? (
                <div className="py-20 flex flex-col items-center justify-center gap-3">
                  <Loader2 className="w-8 h-8 animate-spin text-[#FF7A00]" />
                  <span className="text-xs font-semibold text-slate-500">Loading reviews database...</span>
                </div>
              ) : filteredReviews.length === 0 ? (
                <div className="py-20 px-4 text-center max-w-sm mx-auto">
                  <div className="w-12 h-12 rounded-2xl bg-orange-50 text-[#FF7A00] flex items-center justify-center mx-auto mb-3">
                    <Star className="w-6 h-6 fill-current" />
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">No reviews found</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    No reviews match your current filter. Import reviews from Amazon/Flipkart via CSV or clear search filters.
                  </p>
                  <button
                    onClick={() => {
                      setSelectedProductFilter("all");
                      setSelectedSourceFilter("all");
                      setSelectedRatingFilter("all");
                      setSearchQuery("");
                    }}
                    className="mt-4 px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-xl text-xs font-bold text-slate-700 transition-colors"
                  >
                    Clear All Filters
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50/80 border-b border-slate-200/70 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                        <th className="py-3.5 px-4">Product</th>
                        <th className="py-3.5 px-4">Reviewer</th>
                        <th className="py-3.5 px-4">Rating</th>
                        <th className="py-3.5 px-4">Review & Comment</th>
                        <th className="py-3.5 px-4">Source</th>
                        <th className="py-3.5 px-4">Date</th>
                        <th className="py-3.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredReviews.map((rev) => {
                        const prodInfo = getProductInfo(rev.productId);
                        return (
                          <tr key={rev.id} className="hover:bg-slate-50/50 transition-colors">
                            {/* Product */}
                            <td className="py-3 px-4 max-w-[220px]">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-slate-100 overflow-hidden relative shrink-0 border border-slate-200/60">
                                  <img
                                    src={prodInfo.image}
                                    alt={prodInfo.name}
                                    className="w-full h-full object-cover"
                                  />
                                </div>
                                <div className="min-w-0">
                                  <p className="font-bold text-slate-900 truncate" title={prodInfo.name}>
                                    {prodInfo.name}
                                  </p>
                                  <span className="text-[10px] text-slate-400 font-mono truncate block">
                                    {rev.productId}
                                  </span>
                                </div>
                              </div>
                            </td>

                            {/* Reviewer */}
                            <td className="py-3 px-4 whitespace-nowrap">
                              <p className="font-bold text-slate-900">{rev.userName}</p>
                              {rev.orderId ? (
                                <span className="text-[10px] text-emerald-600 font-mono block">
                                  Order: {rev.orderId}
                                </span>
                              ) : (
                                <span className="text-[10px] text-slate-400">
                                  {rev.userEmail || "Verified Buyer"}
                                </span>
                              )}
                            </td>

                            {/* Rating */}
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="flex items-center gap-1 text-amber-400">
                                {[...Array(5)].map((_, i) => (
                                  <Star
                                    key={i}
                                    className={`w-3.5 h-3.5 ${
                                      i < rev.rating ? "fill-current text-amber-400" : "text-slate-200"
                                    }`}
                                  />
                                ))}
                                <span className="ml-1 text-[11px] font-bold text-slate-700">
                                  {rev.rating}.0
                                </span>
                              </div>
                            </td>

                            {/* Comment & Photos */}
                            <td className="py-3 px-4 max-w-[340px]">
                              {rev.title && (
                                <p className="font-bold text-slate-800 text-xs mb-0.5 truncate">
                                  {rev.title}
                                </p>
                              )}
                              <p className="text-slate-600 line-clamp-2 leading-relaxed">
                                {rev.comment}
                              </p>
                              {rev.images && rev.images.length > 0 && (
                                <div className="flex items-center gap-1.5 mt-2">
                                  {rev.images.map((img, idx) => (
                                    <button
                                      key={idx}
                                      type="button"
                                      onClick={() => setPhotoLightbox({ image: normalizeImageUrl(img), review: rev })}
                                      className="w-8 h-8 rounded-lg bg-slate-100 overflow-hidden relative border border-slate-200 block hover:ring-2 hover:ring-[#FF7A00] transition-all cursor-pointer"
                                    >
                                      <img src={normalizeImageUrl(img)} alt="review pic" className="w-full h-full object-cover" />
                                    </button>
                                  ))}
                                  <span className="text-[10px] font-bold text-slate-400">
                                    {rev.images.length} {rev.images.length === 1 ? "photo" : "photos"}
                                  </span>
                                </div>
                              )}
                            </td>

                            {/* Source */}
                            <td className="py-3 px-4 whitespace-nowrap">
                              {renderSourceBadge(rev.source)}
                            </td>

                            {/* Date */}
                            <td className="py-3 px-4 whitespace-nowrap text-slate-400 text-[11px]">
                              {rev.createdAt
                                ? new Date(rev.createdAt).toLocaleDateString("en-IN", {
                                    day: "numeric",
                                    month: "short",
                                    year: "numeric",
                                  })
                                : "Recent"}
                            </td>

                            {/* Actions */}
                            <td className="py-3 px-4 whitespace-nowrap text-right">
                              <div className="flex items-center justify-end gap-1">
                                <Link
                                  href={`/products/${prodInfo.slug}#reviews`}
                                  target="_blank"
                                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                                  title="View on storefront"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </Link>
                                <button
                                  onClick={() => setDeleteConfirmId(rev.id)}
                                  className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                  title="Delete review"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

          {/* ========================================================
              TAB 2: SHOPPABLE PRODUCT VIDEOS & REELS MANAGEMENT
             ======================================================== */}
          {activeTab === "videos" && (
            <div className="space-y-6">
              {/* Home Page Video Selector Banner */}
              <div className="bg-gradient-to-r from-amber-500/10 via-orange-500/10 to-amber-500/5 border border-amber-500/30 rounded-3xl p-5 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-5">
                <div className="space-y-1.5 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 text-amber-900 border border-amber-500/30 text-xs font-black uppercase tracking-wider">
                      <Home className="w-3.5 h-3.5 text-amber-700" />
                      Home Page Video Selector
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white text-slate-700 text-xs font-bold border border-slate-200">
                      <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                      {homeVideoIds.length} Selected for Home Page
                    </span>
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900">
                    Home Page Creator Reels Selector
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600">
                    Only selected videos will appear in the "From our creators" moving reel section on your storefront home page. Click <strong>★ On Home</strong> on any card to toggle, or click below to multi-select and order them.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleOpenHomeSelector}
                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-[#FF7A00] to-[#FF9029] hover:from-[#E66E00] hover:to-[#FF7A00] text-white font-bold rounded-xl text-xs sm:text-sm shadow-md shadow-orange-500/20 active:scale-95 transition-all cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Select Home Page Videos ({homeVideoIds.length})</span>
                  </button>
                </div>
              </div>

              {/* Video KPIs */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    Total Videos Attached
                  </span>
                  <div className="flex items-baseline justify-between mt-2">
                    <p className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                      {videos.length}
                    </p>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-orange-600 bg-orange-50 px-2 py-0.5 rounded-full">
                      <Video className="w-3 h-3" /> Reels
                    </span>
                  </div>
                  <span className="text-xs text-slate-400 mt-1 block">
                    Product unboxings & demos
                  </span>
                </div>

                <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    Selected for Home Page
                  </span>
                  <div className="flex items-baseline justify-between mt-2">
                    <p className="text-2xl sm:text-3xl font-bold text-amber-600 tracking-tight">
                      {homeVideoIds.length}
                    </p>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                      <Star className="w-3 h-3 fill-amber-500" /> Creator Reels
                    </span>
                  </div>
                  <span className="text-xs text-slate-400 mt-1 block">
                    Only these show on home
                  </span>
                </div>

                <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    Active on Storefront
                  </span>
                  <div className="flex items-baseline justify-between mt-2">
                    <p className="text-2xl sm:text-3xl font-bold text-emerald-600 tracking-tight">
                      {videos.filter((v) => v.active !== false).length}
                    </p>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                      Live
                    </span>
                  </div>
                  <span className="text-xs text-slate-400 mt-1 block">
                    Visible to shoppers
                  </span>
                </div>

                <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    Products Covered
                  </span>
                  <div className="flex items-baseline justify-between mt-2">
                    <p className="text-2xl sm:text-3xl font-bold text-blue-600 tracking-tight">
                      {new Set(videos.map((v) => v.productId)).size}
                    </p>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full">
                      Linked
                    </span>
                  </div>
                  <span className="text-xs text-slate-400 mt-1 block">
                    Catalog pages with reels
                  </span>
                </div>
              </div>

              {/* Video Filters & Search */}
              <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5 flex-1">
                  {/* Search */}
                  <div className="relative min-w-[200px] flex-1 max-w-sm">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search video title or product..."
                      value={videoSearchQuery}
                      onChange={(e) => setVideoSearchQuery(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
                    />
                  </div>

                  {/* Filter by Product & Home Page */}
                  <select
                    value={videoFilterProduct}
                    onChange={(e) => setVideoFilterProduct(e.target.value)}
                    className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#FF7A00]/20 focus:border-[#FF7A00]"
                  >
                    <option value="all">All Videos ({videos.length})</option>
                    <option value="home_only">★ Selected for Home Page ({homeVideoIds.length})</option>
                    <option value="not_on_home">Not on Home Page ({videos.length - homeVideoIds.length})</option>
                    <option value="none">No product attached</option>
                    {productsList.map((p) => (
                      <option key={p.id || p.slug} value={p.slug || p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-500">
                    Showing {filteredVideos.length} of {videos.length} reels
                  </span>
                  <button
                    onClick={handleOpenAddVideo}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#FF7A00] hover:bg-[#E66E00] text-white rounded-xl text-xs font-bold transition-all shadow-sm active:scale-95 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Attach Video</span>
                  </button>
                </div>
              </div>

              {/* Video Grid Cards */}
              {filteredVideos.length === 0 ? (
                <div className="bg-white rounded-2xl p-12 text-center border border-slate-200/90 shadow-xs">
                  <div className="w-14 h-14 rounded-2xl bg-orange-50 text-[#FF7A00] mx-auto flex items-center justify-center mb-3">
                    <Video className="w-7 h-7" />
                  </div>
                  <h3 className="font-bold text-slate-800 text-base">No shoppable videos found</h3>
                  <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                    Attach customer unboxing videos or product reels to boost conversion rates and social proof.
                  </p>
                  <button
                    onClick={handleOpenAddVideo}
                    className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-[#FF7A00] hover:bg-[#E66E00] text-white rounded-xl text-xs font-bold transition-all shadow-sm active:scale-95 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Attach First Video</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
                  {filteredVideos.map((vid) => {
                    const prod = getProductInfo(vid.productId);
                    const poster = vid.posterUrl || prod?.image || "";
                    const isOnHome = homeVideoIds.includes(vid.id);

                    return (
                      <div
                        key={vid.id}
                        className={`bg-white rounded-2xl overflow-hidden border transition-all flex flex-col justify-between group shadow-xs hover:shadow-md ${
                          isOnHome ? "border-amber-300 ring-2 ring-amber-400/20" : "border-slate-200/90"
                        }`}
                      >
                        {/* 9:16 Video Thumbnail Container */}
                        <div className="relative aspect-[9/16] bg-slate-900 overflow-hidden">
                          {poster ? (
                            <img
                              src={poster}
                              alt={vid.title}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                            />
                          ) : vid.videoUrl ? (
                            <video
                              src={`${vid.videoUrl}#t=0.001`}
                              preload="metadata"
                              playsInline
                              muted
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 pointer-events-none"
                            />
                          ) : (
                            <div className="w-full h-full bg-slate-900 flex items-center justify-center">
                              <Video className="w-8 h-8 text-slate-700" />
                            </div>
                          )}
                          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/40 pointer-events-none" />

                          {/* Top Badges */}
                          <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between z-10 gap-1">
                            <div className="flex flex-wrap items-center gap-1">
                              {vid.badge && (
                                <span className="bg-[#FF3B30] text-white text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full shadow-xs">
                                  {vid.badge}
                                </span>
                              )}
                              {isOnHome && (
                                <span className="bg-amber-500 text-white text-[10px] font-black px-2 py-0.5 rounded-full shadow-xs flex items-center gap-0.5">
                                  <Star className="w-3 h-3 fill-white" />
                                  Home
                                </span>
                              )}
                            </div>
                            <span className="inline-flex items-center gap-1 bg-black/60 backdrop-blur-xs text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                              <Eye className="w-3 h-3 text-rose-400" />
                              <span>{vid.viewsText || "24.5k"}</span>
                            </span>
                          </div>

                          {/* Center Play Button to Preview */}
                          <button
                            type="button"
                            onClick={() => setPreviewModalVideo(vid)}
                            className="absolute inset-0 flex items-center justify-center cursor-pointer group-hover:scale-110 transition-transform"
                            title="Preview Video"
                          >
                            <div className="w-12 h-12 rounded-full bg-black/50 backdrop-blur-xs border border-white/30 text-white flex items-center justify-center group-hover:bg-[#FF7A00] transition-colors shadow-lg">
                              <Play className="w-5 h-5 fill-white ml-0.5" />
                            </div>
                          </button>

                          {/* Bottom Title on Thumbnail */}
                          <div className="absolute bottom-2.5 left-2.5 right-2.5 z-10 text-white">
                            <p className="text-xs font-bold line-clamp-2 leading-snug drop-shadow-sm">
                              {vid.title}
                            </p>
                          </div>
                        </div>

                        {/* Card Info & Actions */}
                        <div className="p-3.5 space-y-2.5">
                          {/* Attached Product Tag */}
                          <div className="p-2 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <div className="w-7 h-7 rounded-lg overflow-hidden bg-white shrink-0 border border-slate-200 flex items-center justify-center">
                                {prod?.image ? (
                                  <img
                                    src={prod.image}
                                    alt=""
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <Ban className="w-3.5 h-3.5 text-slate-400" />
                                )}
                              </div>
                              <span className="text-[11px] font-bold text-slate-800 truncate">
                                {prod?.name || (vid.productId === "none" || !vid.productId || vid.productId === "all" ? "None (No product attached)" : vid.productId)}
                              </span>
                            </div>
                            {prod?.slug ? (
                              <Link
                                href={`/products/${prod.slug}`}
                                target="_blank"
                                className="text-slate-400 hover:text-[#FF7A00] shrink-0"
                                title="View live on store"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </Link>
                            ) : null}
                          </div>

                          {/* Footer Action Controls: Home Page Toggle + Active Toggle + Edit + Delete */}
                          <div className="flex items-center justify-between pt-1 gap-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {/* Home Page Selector 1-Click Toggle */}
                              <button
                                type="button"
                                onClick={() => handleToggleHomeVideo(vid.id)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                                  isOnHome
                                    ? "bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-200 shadow-xs"
                                    : "bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200"
                                }`}
                                title={isOnHome ? "Selected for Home Page. Click to remove." : "Click to show on Home Page"}
                              >
                                <Star className={`w-3 h-3 ${isOnHome ? "fill-amber-500 text-amber-500" : "text-slate-400"}`} />
                                <span>{isOnHome ? "On Home" : "+ Home"}</span>
                              </button>

                              {/* Active/Draft Toggle */}
                              <button
                                type="button"
                                onClick={() => handleToggleVideoActive(vid)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                                  vid.active !== false
                                    ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                    : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                                }`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${vid.active !== false ? "bg-emerald-500" : "bg-slate-400"}`} />
                                <span>{vid.active !== false ? "Active" : "Draft"}</span>
                              </button>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleOpenEditVideo(vid)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                                title="Edit video"
                              >
                                <Edit className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteConfirmVideoId(vid.id)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                title="Delete video"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* ========================================================
          MODAL: BULK CSV / EXCEL IMPORTER
         ======================================================== */}
      {importModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setImportModalOpen(false);
          }}
        >
          <div
            className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl relative my-8 animate-scaleIn max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setImportModalOpen(false)}
              className="absolute top-5 right-5 p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              title="Close"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 rounded-2xl bg-orange-100 text-[#FF7A00] flex items-center justify-center">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Bulk Import Product Reviews
                </h3>
                <p className="text-xs text-slate-500">
                  Upload CSV spreadsheet from Amazon, Flipkart, or Shopify (Judge.me / Loox format).
                </p>
              </div>
            </div>

            <div className="overflow-y-auto flex-1 pr-1 space-y-4 my-4">
              {/* Target Product Selection */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Assign to Product
                  </label>
                  <select
                    value={defaultImportProduct}
                    onChange={(e) => setDefaultImportProduct(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#FF7A00]"
                  >
                    <option value="auto">⚡ Auto-detect from CSV (Product Name / Slug)</option>
                    {productsList.map((p) => (
                      <option key={p.id} value={p.slug || p.id}>
                        {p.name} ({p.slug || p.id})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Default Source Platform
                  </label>
                  <select
                    value={defaultImportSource}
                    onChange={(e) => setDefaultImportSource(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#FF7A00]"
                  >
                    <option value="amazon">Amazon India</option>
                    <option value="flipkart">Flipkart</option>
                    <option value="meesho">Meesho</option>
                    <option value="judge.me">Shopify (Judge.me)</option>
                    <option value="loox">Shopify (Loox)</option>
                    <option value="storefront">Zupe Storefront</option>
                  </select>
                </div>
              </div>

              {/* Upload Dropzone */}
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-300 hover:border-[#FF7A00] rounded-2xl p-6 text-center cursor-pointer transition-colors bg-slate-50/50 hover:bg-orange-50/20"
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  accept=".csv,.tsv,.txt"
                  className="hidden"
                />
                <div className="w-12 h-12 rounded-full bg-white shadow-xs border border-slate-200 text-slate-500 mx-auto flex items-center justify-center mb-2">
                  <Upload className="w-5 h-5 text-[#FF7A00]" />
                </div>
                <p className="text-xs font-bold text-slate-800">
                  {csvFile ? csvFile.name : "Click to browse or drag and drop CSV file here"}
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Supports standard CSV, Judge.me CSV, or Loox CSV export
                </p>
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDownloadSampleCSV();
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#FF7A00] hover:underline"
                  >
                    <Download className="w-3 h-3" />
                    Download Sample CSV Template
                  </button>
                </div>
              </div>

              {/* Live Preview Table */}
              {parsedRows.length > 0 && (
                <div className="border border-slate-200 rounded-2xl p-3 bg-white">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-slate-800">
                      File Preview: {parsedRows.length} rows found
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                        {parsedRows.filter((r) => r.isValid || defaultImportProduct !== "auto").length} Valid
                      </span>
                      {parsedRows.filter((r) => r.images).length > 0 && (
                        <span className="text-[10px] font-bold text-orange-700 bg-orange-50 px-2 py-0.5 rounded-full flex items-center gap-1">
                          <Camera className="w-3 h-3" />
                          {parsedRows.filter((r) => r.images).length} With Photos
                        </span>
                      )}
                      {parsedRows.filter((r) => !r.isValid && defaultImportProduct === "auto").length > 0 && (
                        <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full">
                          {parsedRows.filter((r) => !r.isValid && defaultImportProduct === "auto").length} Unassigned
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="max-h-56 overflow-y-auto border border-slate-100 rounded-xl">
                    <table className="w-full text-[11px] text-left">
                      <thead className="bg-slate-50 text-slate-500 font-bold sticky top-0">
                        <tr>
                          <th className="p-2">Target Product</th>
                          <th className="p-2">Reviewer</th>
                          <th className="p-2">Rating</th>
                          <th className="p-2">Comment</th>
                          <th className="p-2">Photos</th>
                          <th className="p-2">Source</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {parsedRows.slice(0, 10).map((r, i) => (
                          <tr key={i} className="hover:bg-slate-50/50">
                            <td className="p-2 max-w-[150px]">
                              {defaultImportProduct !== "auto" ? (
                                <span className="font-mono text-[10px] text-slate-700 font-bold">{defaultImportProduct}</span>
                              ) : r.productSlug ? (
                                <div>
                                  <span className="font-bold text-slate-800 text-[11px] block truncate">{r.matchedProductName || r.productSlug}</span>
                                  <span className="font-mono text-[10px] text-emerald-600 block truncate">Slug: {r.productSlug}</span>
                                </div>
                              ) : (
                                <span className="text-rose-500 font-bold text-[10px]">Missing Product</span>
                              )}
                            </td>
                            <td className="p-2 font-bold text-slate-800 whitespace-nowrap">{r.userName}</td>
                            <td className="p-2 whitespace-nowrap font-bold text-amber-500">
                              {r.rating}★
                            </td>
                            <td className="p-2 max-w-[180px] truncate text-slate-600">{r.comment}</td>
                            <td className="p-2 whitespace-nowrap">
                              {r.images ? (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-md">
                                  <Camera className="w-2.5 h-2.5" />
                                  <span>Attached</span>
                                </span>
                              ) : (
                                <span className="text-[10px] text-slate-400">None</span>
                              )}
                            </td>
                            <td className="p-2 whitespace-nowrap text-slate-500">{r.source || defaultImportSource}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {parsedRows.length > 10 && (
                    <p className="text-[10px] text-slate-400 mt-1.5 text-center">
                      Showing first 10 of {parsedRows.length} reviews
                    </p>
                  )}
                </div>
              )}

              {/* Result banner */}
              {importResult && (
                <div
                  className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                    importResult.success
                      ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                      : "bg-rose-50 text-rose-800 border border-rose-200"
                  }`}
                >
                  {importResult.success ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{importResult.message}</span>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleImportSubmit}
                disabled={isImporting || parsedRows.length === 0}
                className="px-5 py-2 rounded-xl bg-[#FF7A00] hover:bg-[#E66E00] text-white text-xs font-bold transition-all shadow-sm shadow-orange-500/25 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 cursor-pointer"
              >
                {isImporting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Importing into Database...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Confirm & Import ({parsedRows.length})</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL: MANUAL REVIEW ADDITION
         ======================================================== */}
      {manualModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setManualModalOpen(false);
          }}
        >
          <div
            className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl relative my-8 animate-scaleIn"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setManualModalOpen(false)}
              className="absolute top-5 right-5 p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              title="Close"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-bold text-slate-900 mb-1">
              Add Verified Review
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Add an individual customer or imported review manually.
            </p>

            <form onSubmit={handleManualSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Target Product</label>
                <select
                  value={manualForm.productId}
                  onChange={(e) => setManualForm({ ...manualForm, productId: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-800 focus:outline-none focus:border-[#FF7A00]"
                >
                  {productsList.map((p) => (
                    <option key={p.id} value={p.slug || p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Customer Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Ramesh K."
                    value={manualForm.userName}
                    onChange={(e) => setManualForm({ ...manualForm, userName: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-800 focus:outline-none focus:border-[#FF7A00]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Platform Source</label>
                  <select
                    value={manualForm.source}
                    onChange={(e) => setManualForm({ ...manualForm, source: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-800 focus:outline-none focus:border-[#FF7A00]"
                  >
                    <option value="amazon">Amazon India</option>
                    <option value="flipkart">Flipkart</option>
                    <option value="storefront">Storefront Buyer</option>
                    <option value="meesho">Meesho</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Rating</label>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setManualForm({ ...manualForm, rating: s })}
                      className={`p-2 rounded-xl flex items-center gap-1 font-bold border transition-all cursor-pointer ${
                        manualForm.rating === s
                          ? "bg-amber-500 text-white border-amber-500 shadow-xs"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      <span>{s}</span>
                      <Star className="w-3.5 h-3.5 fill-current" />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Headline / Title (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Awesome quality and fast shipping"
                  value={manualForm.title}
                  onChange={(e) => setManualForm({ ...manualForm, title: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-800 focus:outline-none focus:border-[#FF7A00]"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Review Comment</label>
                <textarea
                  required
                  rows={3}
                  placeholder="Write the detailed review experience..."
                  value={manualForm.comment}
                  onChange={(e) => setManualForm({ ...manualForm, comment: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-800 focus:outline-none focus:border-[#FF7A00]"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Image URL (Optional)</label>
                <input
                  type="url"
                  placeholder="https://images-amazon.com/..."
                  value={manualForm.images}
                  onChange={(e) => setManualForm({ ...manualForm, images: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-800 focus:outline-none focus:border-[#FF7A00]"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setManualModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingManual}
                  className="px-5 py-2 rounded-xl bg-[#FF7A00] hover:bg-[#E66E00] text-white font-bold transition-all shadow-sm shadow-orange-500/25 flex items-center gap-1.5 cursor-pointer"
                >
                  {submittingManual ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  <span>Save Review</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL: DELETE CONFIRMATION
         ======================================================== */}
      {deleteConfirmId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
          onClick={() => setDeleteConfirmId(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl relative animate-scaleIn text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 mx-auto flex items-center justify-center mb-3">
              <Trash2 className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900">Delete this review?</h3>
            <p className="text-xs text-slate-500 mt-1">
              This will permanently remove the review from both the admin dashboard and product storefront page.
            </p>
            <div className="mt-5 flex items-center justify-center gap-2">
              <button
                onClick={() => setDeleteConfirmId(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDelete(deleteConfirmId)}
                disabled={deleting}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Delete</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ========================================================
          MODAL: ADD / EDIT SHOPPABLE VIDEO
         ======================================================== */}
      {videoModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto"
          onClick={() => setVideoModalOpen(false)}
        >
          <div
            className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl relative my-8 animate-scaleIn max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setVideoModalOpen(false)}
              className="absolute top-5 right-5 p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              title="Close"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-2xl bg-orange-100 text-[#FF7A00] flex items-center justify-center">
                <Video className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {editingVideo ? "Edit Shoppable Video" : "Attach New Shoppable Video"}
                </h3>
                <p className="text-xs text-slate-500">
                  Attach an unboxing or demo reel to a specific product or storewide.
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveVideo} className="space-y-4 overflow-y-auto pr-1 flex-1 text-xs">
              {/* Product Selector (Searchable Dropdown with Photo, Name & Price) */}
              <div className="relative" ref={productDropdownRef}>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-bold text-slate-700">
                    Attached Product *
                  </label>
                  <button
                    type="button"
                    onClick={fetchProducts}
                    className="text-[10px] text-[#FF7A00] hover:underline font-bold flex items-center gap-1 cursor-pointer"
                    title="Refresh latest products from catalog"
                  >
                    <RefreshCw className="w-2.5 h-2.5" />
                    <span>Sync Products</span>
                  </button>
                </div>

                {/* Dropdown Trigger Button */}
                <button
                  type="button"
                  onClick={() => setProductDropdownOpen((prev) => !prev)}
                  className="w-full p-2 bg-slate-50 hover:bg-slate-100/80 border border-slate-300 rounded-xl text-left flex items-center justify-between gap-2.5 transition-colors focus:outline-none focus:border-[#FF7A00] cursor-pointer"
                >
                  {selectedAttachedProduct ? (
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg overflow-hidden bg-white border border-slate-200 shrink-0">
                        <img
                          src={getProductThumbnail(selectedAttachedProduct)}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-slate-800 text-xs truncate">
                          {selectedAttachedProduct.name}
                        </p>
                        <p className="text-[10px] text-slate-500">
                          ₹{Number(selectedAttachedProduct.price || 0).toLocaleString("en-IN")}
                          {selectedAttachedProduct.category ? ` • ${selectedAttachedProduct.category}` : ""}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-slate-200/80 border border-slate-300 flex items-center justify-center text-slate-500 shrink-0">
                        <Ban className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="font-bold text-slate-700 text-xs">None (No product attached)</p>
                        <p className="text-[10px] text-slate-400">Plays as general unboxing / demo reel</p>
                      </div>
                    </div>
                  )}

                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 ${
                      productDropdownOpen ? "rotate-180 text-[#FF7A00]" : ""
                    }`}
                  />
                </button>

                {/* Dropdown Menu Popover */}
                {productDropdownOpen && (
                  <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-slate-200 rounded-2xl shadow-2xl z-50 overflow-hidden animate-fadeIn">
                    {/* Search Input */}
                    <div className="p-2 border-b border-slate-100 bg-slate-50 flex items-center gap-2">
                      <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <input
                        type="text"
                        placeholder="Search product by name or category..."
                        value={productSearchQuery}
                        onChange={(e) => setProductSearchQuery(e.target.value)}
                        className="w-full bg-transparent text-xs text-slate-800 placeholder-slate-400 focus:outline-none"
                        autoFocus
                      />
                      {productSearchQuery && (
                        <button
                          type="button"
                          onClick={() => setProductSearchQuery("")}
                          className="text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Options List */}
                    <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                      {/* Option: None */}
                      <button
                        type="button"
                        onClick={() => {
                          setVideoForm({ ...videoForm, productId: "none" });
                          setProductDropdownOpen(false);
                          setProductSearchQuery("");
                        }}
                        className={`w-full p-2.5 flex items-center gap-3 text-left transition-colors hover:bg-orange-50/60 cursor-pointer ${
                          !selectedAttachedProduct ? "bg-orange-50/80" : ""
                        }`}
                      >
                        <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 shrink-0">
                          <Ban className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-bold text-slate-800 text-xs">None (No product attached)</p>
                          <p className="text-[10px] text-slate-400">Plays as general reel across catalog</p>
                        </div>
                        {!selectedAttachedProduct && (
                          <Check className="w-4 h-4 text-[#FF7A00] shrink-0" />
                        )}
                      </button>

                      {/* Products List */}
                      {filteredDropdownProducts.map((p: any) => {
                        const isSel =
                          selectedAttachedProduct?.id === p.id ||
                          selectedAttachedProduct?.slug === p.slug;
                        const thumb = getProductThumbnail(p);
                        return (
                          <button
                            key={p.id || p.slug}
                            type="button"
                            onClick={() => {
                              setVideoForm({ ...videoForm, productId: p.slug || p.id });
                              setProductDropdownOpen(false);
                              setProductSearchQuery("");
                            }}
                            className={`w-full p-2.5 flex items-center gap-3 text-left transition-colors hover:bg-orange-50/60 cursor-pointer ${
                              isSel ? "bg-orange-50/80" : ""
                            }`}
                          >
                            <div className="w-9 h-9 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
                              <img src={thumb} alt="" className="w-full h-full object-cover" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="font-bold text-slate-800 text-xs truncate">{p.name}</p>
                              <div className="flex items-center gap-2 text-[10px] text-slate-500">
                                <span className="font-semibold text-slate-700">
                                  ₹{Number(p.price || 0).toLocaleString("en-IN")}
                                </span>
                                {p.category && <span className="truncate">• {p.category}</span>}
                              </div>
                            </div>
                            {isSel && <Check className="w-4 h-4 text-[#FF7A00] shrink-0" />}
                          </button>
                        );
                      })}

                      {filteredDropdownProducts.length === 0 && (
                        <div className="p-4 text-center text-xs text-slate-400">
                          No products matching "{productSearchQuery}"
                        </div>
                      )}
                    </div>

                    {/* Bottom Status Bar */}
                    <div className="p-2 px-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-500">
                      <span>{productsList.length} products available</span>
                      <span className="text-emerald-600 font-semibold flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Auto-synced
                      </span>
                    </div>
                  </div>
                )}

                <p className="text-[10px] text-slate-400 mt-1">
                  {selectedAttachedProduct
                    ? `This reel will attach to "${selectedAttachedProduct.name}" and redirect shoppers to its product page.`
                    : "No specific product attached. This video will appear as a general store reel."}
                </p>
              </div>

              {/* Video Title */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">Video Title / Hook *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 3 Heat Modes & Gentle Vibration Test"
                  value={videoForm.title}
                  onChange={(e) => setVideoForm({ ...videoForm, title: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-800 focus:outline-none focus:border-[#FF7A00]"
                />
              </div>

              {/* Video Source (URL + File Upload with Real-time Uploading State) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-bold text-slate-700">Video URL or Upload File *</label>
                  {isUploadingVideo && (
                    <span className="text-[10px] text-[#FF7A00] font-bold flex items-center gap-1 animate-pulse">
                      <Loader2 className="w-2.5 h-2.5 animate-spin" />
                      Uploading video ({videoUploadProgress}%)...
                    </span>
                  )}
                </div>

                <div className="flex gap-2">
                  <input
                    type="url"
                    required
                    placeholder="https://.../video.mp4 (or click Upload to select video file)"
                    value={videoForm.videoUrl}
                    onChange={(e) => setVideoForm({ ...videoForm, videoUrl: e.target.value })}
                    className="flex-1 px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-800 focus:outline-none focus:border-[#FF7A00]"
                  />

                  {/* Upload Button with Live Loading State */}
                  {isUploadingVideo ? (
                    <div
                      className="px-3.5 py-2 bg-orange-50 border border-[#FF7A00]/40 text-[#FF7A00] rounded-xl font-bold flex items-center gap-1.5 shrink-0 select-none shadow-xs"
                      title="Uploading video to cloud storage..."
                    >
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF7A00]" />
                      <span className="text-xs">
                        {videoUploadProgress > 0 ? `Uploading ${videoUploadProgress}%` : "Uploading..."}
                      </span>
                    </div>
                  ) : (
                    <label className="px-3.5 py-2 bg-gradient-to-r from-orange-500 to-[#FF7A00] hover:from-orange-600 hover:to-[#e66e00] text-white rounded-xl font-bold cursor-pointer transition-all flex items-center gap-1.5 shrink-0 shadow-xs hover:shadow-md active:scale-95">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{videoForm.videoUrl ? "Replace" : "Upload"}</span>
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime,video/*"
                        className="hidden"
                        onChange={handleVideoFileChange}
                        disabled={isUploadingVideo}
                      />
                    </label>
                  )}
                </div>

                {/* Video Upload Progress Bar */}
                {isUploadingVideo && (
                  <div className="mt-2 p-2.5 bg-orange-50/90 border border-orange-200 rounded-xl space-y-1.5 animate-fadeIn">
                    <div className="flex items-center justify-between text-[11px] text-orange-950 font-semibold">
                      <span className="flex items-center gap-1.5 truncate">
                        <Loader2 className="w-3 h-3 animate-spin text-[#FF7A00] shrink-0" />
                        <span>Uploading "{uploadedVideoMeta?.name || 'video'}" {uploadedVideoMeta?.size ? `(${uploadedVideoMeta.size})` : ''}</span>
                      </span>
                      <span className="font-bold text-[#FF7A00] shrink-0">{videoUploadProgress}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-orange-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-orange-400 to-[#FF7A00] transition-all duration-200"
                        style={{ width: `${Math.max(5, videoUploadProgress)}%` }}
                      />
                    </div>
                    <p className="text-[10px] text-orange-700/80">
                      Uploading to cloud media storage for fast, bufferless playback on customer reels.
                    </p>
                  </div>
                )}

                {/* Upload Error Alert */}
                {videoUploadError && (
                  <div className="mt-1.5 p-2 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-[11px] flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{videoUploadError}</span>
                  </div>
                )}

                {/* Inline Video Preview Player */}
                {videoForm.videoUrl && !isUploadingVideo && (
                  <div className="mt-2 p-2 bg-slate-900 rounded-xl flex items-center gap-3 border border-slate-800 text-white animate-fadeIn">
                    <div className="relative w-12 h-16 bg-black rounded-lg overflow-hidden shrink-0 border border-slate-700 flex items-center justify-center">
                      <video
                        src={videoForm.videoUrl}
                        className="w-full h-full object-cover"
                        muted
                        loop
                        autoPlay
                        playsInline
                      />
                    </div>
                    <div className="flex-1 min-w-0 text-xs">
                      <div className="flex items-center gap-1 text-emerald-400 font-bold text-[11px]">
                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                        <span>Video Ready to Stream</span>
                      </div>
                      <p className="text-[10px] text-slate-400 truncate mt-0.5">
                        {videoForm.videoUrl}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setVideoForm({ ...videoForm, videoUrl: "" })}
                      className="p-1 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                      title="Clear video URL"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Poster Thumbnail (URL + File Upload) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-bold text-slate-700">Thumbnail Poster Image (Optional)</label>
                  {isUploadingPoster && (
                    <span className="text-[10px] text-[#FF7A00] font-bold flex items-center gap-1 animate-pulse">
                      <Loader2 className="w-2.5 h-2.5 animate-spin" />
                      Uploading photo ({posterUploadProgress}%)...
                    </span>
                  )}
                </div>

                <div className="flex gap-2">
                  <input
                    type="url"
                    placeholder="https://.../poster.jpg (leave blank to auto-use product image)"
                    value={videoForm.posterUrl}
                    onChange={(e) => setVideoForm({ ...videoForm, posterUrl: e.target.value })}
                    className="flex-1 px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-800 focus:outline-none focus:border-[#FF7A00]"
                  />

                  {isUploadingPoster ? (
                    <div className="px-3.5 py-2 bg-orange-50 border border-[#FF7A00]/40 text-[#FF7A00] rounded-xl font-bold flex items-center gap-1.5 shrink-0 select-none shadow-xs">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF7A00]" />
                      <span className="text-xs">Uploading...</span>
                    </div>
                  ) : (
                    <label className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold cursor-pointer transition-colors flex items-center gap-1.5 shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{videoForm.posterUrl ? "Replace" : "Photo"}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handlePosterFileChange}
                        disabled={isUploadingPoster}
                      />
                    </label>
                  )}
                </div>

                {/* Poster Upload Error */}
                {posterUploadError && (
                  <div className="mt-1.5 p-2 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-[11px] flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{posterUploadError}</span>
                  </div>
                )}

                {/* Inline Poster Thumbnail Preview */}
                {videoForm.posterUrl && !isUploadingPoster ? (
                  <div className="mt-2 p-1.5 bg-slate-50 rounded-xl flex items-center gap-2.5 border border-slate-200 animate-fadeIn">
                    <div className="w-10 h-10 rounded-lg overflow-hidden bg-slate-200 shrink-0 border border-slate-300">
                      <img src={videoForm.posterUrl} alt="Poster" className="w-full h-full object-cover" />
                    </div>
                    <div className="flex-1 min-w-0 text-xs">
                      <p className="font-bold text-slate-700 text-[11px] truncate">Custom Thumbnail Cover</p>
                      <p className="text-[10px] text-slate-400 truncate">{videoForm.posterUrl}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setVideoForm({ ...videoForm, posterUrl: "" })}
                      className="p-1 text-slate-400 hover:text-rose-500 rounded-lg transition-colors cursor-pointer"
                      title="Clear poster URL"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : !videoForm.posterUrl && videoForm.videoUrl && !isUploadingVideo ? (
                  <div className="mt-2 p-1.5 bg-slate-50 rounded-xl flex items-center gap-2.5 border border-slate-200 animate-fadeIn">
                    <div className="w-10 h-14 rounded-lg overflow-hidden bg-slate-900 shrink-0 border border-slate-300 relative">
                      <video
                        src={`${videoForm.videoUrl}#t=0.001`}
                        preload="metadata"
                        playsInline
                        muted
                        className="w-full h-full object-cover pointer-events-none"
                      />
                    </div>
                    <div className="flex-1 min-w-0 text-xs">
                      <p className="font-bold text-slate-700 text-[11px] truncate flex items-center gap-1.5">
                        <span>Video First Frame Cover</span>
                        <span className="px-1.5 py-0.2 bg-emerald-100 text-emerald-700 rounded text-[9px] font-bold">Auto</span>
                      </p>
                      <p className="text-[10px] text-slate-400 truncate">No custom thumbnail attached — using video&apos;s first frame as cover</p>
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Views & Badge */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Views Display Text</label>
                  <input
                    type="text"
                    placeholder="e.g. 29.7k"
                    value={videoForm.viewsText}
                    onChange={(e) => setVideoForm({ ...videoForm, viewsText: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-800 focus:outline-none focus:border-[#FF7A00]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Badge Tag</label>
                  <select
                    value={videoForm.badge}
                    onChange={(e) => setVideoForm({ ...videoForm, badge: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-800 font-semibold focus:outline-none focus:border-[#FF7A00]"
                  >
                    <option value="NEW">🔥 NEW</option>
                    <option value="TRENDING">⚡ TRENDING</option>
                    <option value="POPULAR">⭐ POPULAR</option>
                    <option value="HOT">🌶️ HOT</option>
                    <option value="VIRAL">🚀 VIRAL</option>
                    <option value="BESTSELLER">🏆 BESTSELLER</option>
                    <option value="FEATURED">✨ FEATURED</option>
                    <option value="MUST WATCH">👀 MUST WATCH</option>
                    <option value="LIMITED">⏳ LIMITED</option>
                    <option value="">(None / No Badge)</option>
                  </select>
                </div>
              </div>

              {/* Active Toggle */}
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div>
                  <span className="font-bold text-slate-800 block">
                    {videoForm.active ? "Active & Visible on Store" : "Draft (Hidden)"}
                  </span>
                  <span className="text-[10px] text-slate-500">
                    {videoForm.active ? "Appears in customer video reels" : "Saved in admin only"}
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={videoForm.active}
                  onClick={() => setVideoForm({ ...videoForm, active: !videoForm.active })}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                    videoForm.active ? "bg-emerald-500" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                      videoForm.active ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setVideoModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingVideo || isUploadingVideo || isUploadingPoster}
                  className="px-5 py-2 rounded-xl bg-[#FF7A00] hover:bg-[#E66E00] text-white font-bold transition-all shadow-sm shadow-orange-500/25 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {(submittingVideo || isUploadingVideo || isUploadingPoster) && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  <span>
                    {isUploadingVideo
                      ? `Uploading Video (${videoUploadProgress}%)...`
                      : isUploadingPoster
                      ? "Uploading Poster..."
                      : submittingVideo
                      ? "Saving..."
                      : editingVideo
                      ? "Update Video"
                      : "Attach Video"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL: LIVE VIDEO PREVIEW PLAYER
         ======================================================== */}
      {previewModalVideo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md"
          onClick={() => setPreviewModalVideo(null)}
        >
          <div
            className="relative w-full max-w-sm aspect-[9/16] bg-black rounded-3xl overflow-hidden shadow-2xl flex flex-col justify-between"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setPreviewModalVideo(null)}
              className="absolute top-4 right-4 z-20 p-2 rounded-full bg-black/60 text-white hover:bg-black/90 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <video
              src={previewModalVideo.videoUrl}
              poster={previewModalVideo.posterUrl}
              autoPlay
              controls
              playsInline
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL: DELETE VIDEO CONFIRMATION
         ======================================================== */}
      {deleteConfirmVideoId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
          onClick={() => setDeleteConfirmVideoId(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl relative animate-scaleIn text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 mx-auto flex items-center justify-center mb-3">
              <Trash2 className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900">Delete this video?</h3>
            <p className="text-xs text-slate-500 mt-1">
              This will permanently detach and remove this reel from both admin and the storefront.
            </p>
            <div className="mt-5 flex items-center justify-center gap-2">
              <button
                onClick={() => setDeleteConfirmVideoId(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDeleteVideo(deleteConfirmVideoId)}
                disabled={deletingVideo}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
              >
                {deletingVideo && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Delete</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL: HOME PAGE VIDEO SELECTOR & REORDER
         ======================================================== */}
      {homeSelectorModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setHomeSelectorModalOpen(false);
          }}
        >
          <div
            className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-7 shadow-2xl relative my-8 animate-scaleIn max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setHomeSelectorModalOpen(false)}
              className="absolute top-5 right-5 p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              title="Close"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Select Home Page Creator Reels
                </h3>
                <p className="text-xs text-slate-500">
                  Choose which videos appear in the "From our creators" section on the home page. Reorder them using the arrows.
                </p>
              </div>
            </div>

            {/* Quick Actions & Search */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 pb-2 border-b border-slate-100">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search reels by title or product..."
                  value={selectorSearch}
                  onChange={(e) => setSelectorSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#FF7A00]"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectorSelectedIds(videos.map((v) => v.id))}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  Select All ({videos.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSelectorSelectedIds([])}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  Clear All
                </button>
              </div>
            </div>

            {/* Video List */}
            <div className="flex-1 overflow-y-auto space-y-2 py-3 pr-1">
              {filteredModalVideos.length === 0 ? (
                <div className="text-center py-10 text-slate-400 text-xs">
                  No videos match your search.
                </div>
              ) : (
                filteredModalVideos.map((vid) => {
                  const isSelected = selectorSelectedIds.includes(vid.id);
                  const orderIdx = selectorSelectedIds.indexOf(vid.id);
                  const prod = getProductInfo(vid.productId);
                  const poster = vid.posterUrl || prod?.image || "";

                  return (
                    <div
                      key={vid.id}
                      onClick={() => {
                        setSelectorSelectedIds((prev) =>
                          prev.includes(vid.id)
                            ? prev.filter((id) => id !== vid.id)
                            : [...prev, vid.id]
                        );
                      }}
                      className={`flex items-center justify-between p-3 rounded-2xl border transition-all cursor-pointer ${
                        isSelected
                          ? "bg-amber-50/70 border-amber-300 shadow-xs"
                          : "bg-white border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        {/* Checkbox */}
                        <div
                          className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                            isSelected
                              ? "bg-[#FF7A00] border-[#FF7A00] text-white"
                              : "border-slate-300 bg-white"
                          }`}
                        >
                          {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                        </div>

                        {/* Thumbnail */}
                        <div className="w-10 h-14 rounded-lg bg-slate-900 overflow-hidden relative shrink-0">
                          {poster ? (
                            <img src={poster} alt="" className="w-full h-full object-cover" />
                          ) : vid.videoUrl ? (
                            <video
                              src={`${vid.videoUrl}#t=0.001`}
                              preload="metadata"
                              playsInline
                              muted
                              className="w-full h-full object-cover pointer-events-none"
                            />
                          ) : (
                            <div className="w-full h-full bg-slate-800 flex items-center justify-center">
                              <Video className="w-4 h-4 text-slate-600" />
                            </div>
                          )}
                          <div className="absolute inset-0 flex items-center justify-center bg-black/20 pointer-events-none">
                            <Play className="w-3.5 h-3.5 fill-white text-white" />
                          </div>
                        </div>

                        {/* Title & Product */}
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {vid.title}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate flex items-center gap-1.5 mt-0.5">
                            <span className="font-semibold text-slate-700">{prod.name}</span>
                            {vid.badge && (
                              <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-rose-100 text-rose-700">
                                {vid.badge}
                              </span>
                            )}
                            <span className="text-slate-400 font-mono text-[10px]">
                              {vid.viewsText || "24.5k"} views
                            </span>
                          </p>
                        </div>
                      </div>

                      {/* Order & Reorder Controls */}
                      {isSelected && (
                        <div
                          className="flex items-center gap-1 ml-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold mr-1">
                            #{orderIdx + 1}
                          </span>
                          <button
                            type="button"
                            disabled={orderIdx === 0}
                            onClick={() => handleMoveSelectorVideo(vid.id, "up")}
                            className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-amber-100 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                            title="Move Up in order"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={orderIdx === selectorSelectedIds.length - 1}
                            onClick={() => handleMoveSelectorVideo(vid.id, "down")}
                            className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-amber-100 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                            title="Move Down in order"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Modal Footer */}
            <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">
                {selectorSelectedIds.length} of {videos.length} reels selected
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setHomeSelectorModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingHomeVideos}
                  onClick={() => handleSaveHomeSelector()}
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#FF7A00] to-[#FF9029] hover:from-[#E66E00] hover:to-[#FF7A00] text-white text-xs font-bold transition-all shadow-sm active:scale-95 cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  {savingHomeVideos && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Home Page Selection</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Customer Review Photo Lightbox Modal */}
      {photoLightbox && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn"
          onClick={() => setPhotoLightbox(null)}
        >
          <div
            className="relative max-w-4xl max-h-[90vh] bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Bar */}
            <div className="p-4 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between text-white">
              <div className="flex items-center gap-3 min-w-0">
                <span className="p-1.5 rounded-lg bg-orange-500/20 text-[#FF7A00]">
                  <Camera className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate">
                    {photoLightbox.review?.userName
                      ? `Photo by ${photoLightbox.review.userName}`
                      : "Customer Review Photo"}
                  </p>
                  {photoLightbox.review && (
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-0.5">
                      <span className="font-semibold text-slate-300">
                        {getProductInfo(photoLightbox.review.productId).name}
                      </span>
                      <span>•</span>
                      <div className="flex items-center text-amber-400">
                        <Star className="w-3 h-3 fill-current" />
                        <span className="ml-0.5 font-bold">{photoLightbox.review.rating}.0</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <a
                  href={photoLightbox.image}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
                  title="Open image in new tab"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  onClick={() => setPhotoLightbox(null)}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
                  title="Close (Esc)"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Photo Viewer Container */}
            <div className="flex-1 min-h-0 bg-black flex items-center justify-center p-4 overflow-auto">
              <img
                src={photoLightbox.image}
                alt="Customer review photo zoom"
                className="max-h-[68vh] max-w-full w-auto h-auto object-contain rounded-xl shadow-lg"
              />
            </div>

            {/* Review Comment Snippet Footer if available */}
            {photoLightbox.review && (photoLightbox.review.title || photoLightbox.review.comment) && (
              <div className="p-3.5 bg-slate-950/90 border-t border-slate-800 text-white text-xs">
                {photoLightbox.review.title && (
                  <p className="font-bold text-amber-400 mb-0.5">
                    "{photoLightbox.review.title}"
                  </p>
                )}
                <p className="text-slate-300 line-clamp-2 leading-relaxed">
                  {photoLightbox.review.comment}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
