"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import AdminSidebar from "@/components/admin/AdminSidebar";
import AdminHeader from "@/components/admin/AdminHeader";
import {
  Box,
  Plus,
  Search,
  DollarSign,
  X,
  Edit2,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  RefreshCw,
  ExternalLink,
  Palette,
  Image as ImageIcon,
  Sparkles,
  ListPlus,
  Check,
  Star,
  Info,
  Upload,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  Move,
} from "lucide-react";
import {
  Product,
  ProductColorVariant,
  ProductFaqItem,
  ProductHighlightItem,
} from "@/types/product";
import { DEFAULT_PRODUCTS, CATEGORY_SUBCATEGORIES_CONFIG, getSubcategoriesForCategory } from "@/data/zupeProducts";
import { invalidateClientProductsCache } from "@/lib/productsClientCache";
import {
  HIGHLIGHT_ICON_OPTIONS,
  getHighlightIconComponent,
  getDefaultHighlightsForCategory,
  getDefaultSpotlightForCategory,
  DEFAULT_PRODUCT_FAQS,
} from "@/lib/productHighlightIcons";

const PRODUCT_CATEGORIES_DATA = CATEGORY_SUBCATEGORIES_CONFIG.map((g) => ({
  main: g.mainCategory,
  subcategories: g.subcategories,
}));

const FORM_TABS_LIST = [
  "basic",
  "pricing",
  "media",
  "colors",
  "overview",
  "specs",
] as const;

type FormTabKey = (typeof FORM_TABS_LIST)[number];

const BADGE_PRESETS = ["Bestseller", "Featured", "New Arrival", "Trending", "Limited Stock", "Top Rated"];

const COMMON_SPEC_PRESETS = [
  "Processor",
  "RAM / Memory",
  "Storage",
  "Display",
  "Battery",
  "Connectivity",
  "Audio",
  "Warranty",
  "Weight",
];

export default function AdminProductsPage() {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [products, setProducts] = useState<Product[]>(DEFAULT_PRODUCTS);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [stockFilter, setStockFilter] = useState("all");

  const isFiltered =
    search.trim() !== "" || categoryFilter !== "all" || stockFilter !== "all";

  const handleResetFilters = () => {
    setSearch("");
    setCategoryFilter("all");
    setStockFilter("all");
  };

  // Modals state
  const [showModal, setShowModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [deleteConfirmProduct, setDeleteConfirmProduct] = useState<Product | null>(null);
  const modalScrollRef = useRef<HTMLDivElement>(null);

  // Lock body & html scroll completely when any modal is open
  useEffect(() => {
    if (showModal || deleteConfirmProduct) {
      document.body.classList.add("modal-open");
      document.documentElement.classList.add("modal-open");
      const prevBodyOverflow = document.body.style.overflow;
      const prevHtmlOverflow = document.documentElement.style.overflow;
      document.body.style.overflow = "hidden";
      document.documentElement.style.overflow = "hidden";
      return () => {
        document.body.classList.remove("modal-open");
        document.documentElement.classList.remove("modal-open");
        document.body.style.overflow = prevBodyOverflow;
        document.documentElement.style.overflow = prevHtmlOverflow;
      };
    }
  }, [showModal, deleteConfirmProduct]);

  // Tab state in Edit/Add Modal
  const [activeTab, setActiveTab] = useState<FormTabKey>("basic");

  // Form states:
  // Tab 1: Basic Info
  const [formName, setFormName] = useState("");
  const [formBrand, setFormBrand] = useState("");
  const [formSubtitle, setFormSubtitle] = useState("");
  const [formSlug, setFormSlug] = useState("");
  const [formCategory, setFormCategory] = useState("Smartphones");
  const [formSubcategory, setFormSubcategory] = useState("");
  const [formBadge, setFormBadge] = useState("Bestseller");
  const [formTagline, setFormTagline] = useState("");
  const [formSoldCount, setFormSoldCount] = useState("1,250+ Sold");

  // Tab 2: Pricing & Stock
  const [formPrice, setFormPrice] = useState("");
  const [formMrp, setFormMrp] = useState("");
  const [formCost, setFormCost] = useState("");
  const [formStock, setFormStock] = useState("50");
  const [formInStock, setFormInStock] = useState(true);

  // Tab 3: Poster & Gallery
  const [formImage, setFormImage] = useState("");
  const [formGalleryImages, setFormGalleryImages] = useState<string[]>([]);
  const [newGalleryInput, setNewGalleryInput] = useState("");
  const [draggedGalleryIdx, setDraggedGalleryIdx] = useState<number | null>(null);
  const [dragOverGalleryIdx, setDragOverGalleryIdx] = useState<number | null>(null);

  // Tab 4: Colors & Multi-Angle Photos
  const [formColors, setFormColors] = useState<ProductColorVariant[]>([]);
  const [formHasColors, setFormHasColors] = useState<boolean>(true);
  const [draggedAngleKey, setDraggedAngleKey] = useState<string | null>(null);
  const [dragOverAngleKey, setDragOverAngleKey] = useState<string | null>(null);

  // Tab 5: Overview & Highlights (Sidebar Key Highlights + Spotlight Banner + Key Features)
  const [formKeyHighlights, setFormKeyHighlights] = useState<ProductHighlightItem[]>([]);
  const [formSpotlightTitle, setFormSpotlightTitle] = useState("Experience");
  const [formSpotlightHighlight, setFormSpotlightHighlight] = useState("Flagship Innovation");
  const [formSpotlightDesc, setFormSpotlightDesc] = useState("");
  const [formSpotlightImage, setFormSpotlightImage] = useState("");
  const [formSpotlightImageFit, setFormSpotlightImageFit] = useState<"cover" | "contain">("cover");
  const [formSpotlightPills, setFormSpotlightPills] = useState<ProductHighlightItem[]>([]);
  const [formFeatures, setFormFeatures] = useState<string[]>([]);
  const [newFeatureInput, setNewFeatureInput] = useState("");
  const [formImageZooms, setFormImageZooms] = useState<Record<string, number>>({});

  // Tab 6: Technical Specifications & FAQs
  const [formVolume, setFormVolume] = useState("");
  const [formMaterial, setFormMaterial] = useState("");
  const [formSpecs, setFormSpecs] = useState<{ key: string; val: string }[]>([]);
  const [newSpecKey, setNewSpecKey] = useState("");
  const [newSpecVal, setNewSpecVal] = useState("");
  const [formFaqs, setFormFaqs] = useState<ProductFaqItem[]>([]);
  const [newFaqQ, setNewFaqQ] = useState("");
  const [newFaqA, setNewFaqA] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionMessage, setActionMessage] = useState<{
    text: string;
    type: "success" | "error";
  } | null>(null);

  const fetchProducts = async () => {
    setIsRefreshing(true);
    try {
      const res = await fetch("/api/products?_t=" + Date.now());
      const data = await res.json();
      if (data.success && Array.isArray(data.products)) {
        setProducts(data.products);
      }
    } catch (err) {
      console.warn("Failed to fetch products:", err);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  };

  const toggleStockStatus = async (prod: Product) => {
    const newInStock = prod.in_stock === 1 ? 0 : 1;
    // Optimistic UI update
    setProducts((prev) =>
      prev.map((p) => (p.id === prod.id ? { ...p, in_stock: newInStock } : p))
    );
    try {
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: prod.id,
          in_stock: newInStock,
        }),
      });
      const data = await res.json();
      if (data.success && data.product) {
        setProducts((prev) =>
          prev.map((p) => (p.id === data.product.id ? data.product : p))
        );
        setActionMessage({
          text: `"${prod.name}" is now marked ${newInStock === 1 ? "In Stock" : "Out of Stock"}!`,
          type: "success",
        });
        setTimeout(() => setActionMessage(null), 3500);
      } else {
        fetchProducts();
      }
    } catch (err) {
      fetchProducts();
    }
  };

  const [dynamicCategories, setDynamicCategories] = useState<{ id: string; name: string; slug?: string }[]>([]);

  const resolveCategoryLabel = (rawCat?: string) => {
    const val = (rawCat || "").trim();
    if (!val) return "Accessories";
    const lower = val.toLowerCase();
    const matched = dynamicCategories.find(
      (c) =>
        c.id.toLowerCase() === lower ||
        c.name.toLowerCase() === lower ||
        (c.slug && c.slug.toLowerCase() === lower)
    );
    if (matched) return matched.name;
    if (lower === "monitors") return "Computers & Laptops";
    if (lower === "speakers") return "Audio & Headphones";
    return val;
  };

  useEffect(() => {
    fetchProducts();
    fetch("/api/content/categories")
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.categories)) {
          setDynamicCategories(
            data.categories.filter(
              (c: any) => c.active !== false && c.id !== "all" && c.slug?.toLowerCase() !== "all"
            )
          );
        }
      })
      .catch((err) => console.warn("Failed to fetch dynamic categories in admin products:", err));
  }, []);

  const applyCategoryOverviewPresets = (categoryName: string, productName?: string) => {
    setFormKeyHighlights(getDefaultHighlightsForCategory(categoryName, productName));
    const spotlightDefaults = getDefaultSpotlightForCategory(categoryName, productName);
    setFormSpotlightTitle(spotlightDefaults.title);
    setFormSpotlightHighlight(spotlightDefaults.highlight);
    setFormSpotlightDesc(spotlightDefaults.desc);
    setFormSpotlightPills(spotlightDefaults.pills);
  };

  const openAddModal = () => {
    setEditingProduct(null);
    setActiveTab("basic");
    setFormName("");
    setFormBrand("");
    setFormSubtitle("");
    setFormSlug("");
    setFormCategory("Smartphones");
    setFormSubcategory("Flagships");
    setFormBadge("Bestseller");
    setFormTagline("");
    setFormSoldCount("1,250+ Sold");

    setFormPrice("");
    setFormMrp("");
    setFormCost("");
    setFormStock("50");
    setFormInStock(true);

    setFormHasColors(true);
    setFormColors([
      {
        name: "Black",
        colorHex: "#0F172A",
        image: "",
        images: [],
      },
    ]);

    setFormImage("");
    setFormGalleryImages([]);
    setNewGalleryInput("");
    setFormImageZooms({});

    applyCategoryOverviewPresets("Smartphones", "");
    setFormSpotlightImage("");
    setFormSpotlightImageFit("cover");
    setFormFeatures([]);
    setNewFeatureInput("");

    setFormVolume("");
    setFormMaterial("");
    setFormSpecs([{ key: "Warranty", val: "1 Year Official Coverage" }]);
    setNewSpecKey("");
    setNewSpecVal("");
    setFormFaqs(DEFAULT_PRODUCT_FAQS.map((f) => ({ ...f })));
    setNewFaqQ("");
    setNewFaqA("");

    setActionMessage(null);
    setShowModal(true);
  };

  const openEditModal = (prod: Product) => {
    const cost =
      prod.cost_price !== undefined ? prod.cost_price : Math.round(prod.price * 0.42);
    const resolvedCategory = resolveCategoryLabel(prod.category);

    setEditingProduct(prod);
    setActiveTab("basic");

    setFormName(prod.name || "");
    setFormBrand(prod.brand || prod.specifications?.Brand || "");
    setFormSubtitle(prod.subtitle || "");
    setFormSlug(prod.slug || "");
    setFormCategory(resolvedCategory);
    setFormSubcategory(prod.subcategory || "");
    setFormBadge(prod.badge || "");
    setFormTagline(prod.tagline || "");
    setFormSoldCount(prod.sold_count || "1,250+ Sold");

    setFormPrice(String(prod.price || ""));
    setFormMrp(String(prod.mrp || prod.price || ""));
    setFormCost(String(cost));
    setFormStock(String(prod.stock_count ?? 0));
    setFormInStock(prod.in_stock === 1);

    const hasColorsConfigured =
      prod.has_colors !== undefined
        ? Boolean(prod.has_colors)
        : Boolean(
            prod.colors &&
              Array.isArray(prod.colors) &&
              prod.colors.length > 0 &&
              !(
                prod.colors.length === 1 &&
                prod.colors[0].name.toLowerCase() === "standard" &&
                (!prod.colors[0].images || prod.colors[0].images.length <= 1)
              )
          );
    setFormHasColors(hasColorsConfigured);

    const posterImg = prod.poster_image?.trim() || "";
    const cleanGalleryImages = (Array.isArray(prod.images) ? prod.images : []).filter(Boolean);

    setFormColors(
      prod.colors && Array.isArray(prod.colors) && prod.colors.length > 0
        ? JSON.parse(JSON.stringify(prod.colors)).map((c: any) => ({
            ...c,
            images:
              Array.isArray(c.images) && c.images.length > 0
                ? c.images.filter(Boolean)
                : posterImg
                ? [posterImg]
                : [],
          }))
        : [
            {
              name: prod.color || "Standard",
              colorHex: "#0F172A",
              image: posterImg || "",
              images: posterImg ? [posterImg] : [],
            },
          ]
    );

    setFormImage(posterImg);
    const initialGallery = cleanGalleryImages.filter((img) => img !== posterImg);
    if (posterImg) {
      initialGallery.unshift(posterImg);
    }
    setFormGalleryImages(initialGallery);
    setNewGalleryInput("");
    setFormImageZooms(
      prod.image_zooms && typeof prod.image_zooms === "object" ? { ...prod.image_zooms } : {}
    );

    // Sidebar Key Highlights
    const existingHighlights = Array.isArray(prod.key_highlights)
      ? prod.key_highlights.filter((h) => h && h.label?.trim())
      : [];
    setFormKeyHighlights(
      existingHighlights.length > 0
        ? JSON.parse(JSON.stringify(existingHighlights))
        : getDefaultHighlightsForCategory(resolvedCategory, prod.name)
    );

    // Overview Spotlight Banner
    const spotlightDefaults = getDefaultSpotlightForCategory(resolvedCategory, prod.name);
    const sp = prod.spotlight_data;
    setFormSpotlightTitle(sp?.title?.trim() || spotlightDefaults.title);
    setFormSpotlightHighlight(sp?.highlight?.trim() || spotlightDefaults.highlight);
    setFormSpotlightDesc(
      sp?.desc?.trim() ||
        (prod.description?.trim() && prod.description.trim().length > 20
          ? prod.description.trim()
          : spotlightDefaults.desc)
    );
    setFormSpotlightImage(sp?.image?.trim() || "");
    setFormSpotlightImageFit(
      sp?.imageFit === "contain" || sp?.imageFit === "cover" ? sp.imageFit : "cover"
    );
    setFormSpotlightPills(
      sp?.pills && Array.isArray(sp.pills) && sp.pills.some((p) => p.label?.trim())
        ? JSON.parse(JSON.stringify(sp.pills))
        : spotlightDefaults.pills.map((p) => ({ ...p }))
    );

    // Overview Key Features & Benefits
    setFormFeatures(Array.isArray(prod.features) ? [...prod.features] : []);
    setNewFeatureInput("");

    // Specs & FAQs
    setFormVolume(prod.volume || "");
    setFormMaterial(prod.material || "");
    setFormSpecs(
      prod.specifications && typeof prod.specifications === "object"
        ? Object.entries(prod.specifications)
            .filter(([key]) => key.trim().toLowerCase() !== "brand")
            .map(([key, val]) => ({
              key,
              val: String(val),
            }))
        : []
    );
    setNewSpecKey("");
    setNewSpecVal("");

    const existingFaqs = Array.isArray(prod.faqs)
      ? prod.faqs.filter((f) => f && f.q?.trim() && f.a?.trim())
      : [];
    setFormFaqs(
      existingFaqs.length > 0
        ? JSON.parse(JSON.stringify(existingFaqs))
        : DEFAULT_PRODUCT_FAQS.map((f) => ({ ...f }))
    );
    setNewFaqQ("");
    setNewFaqA("");

    setActionMessage(null);
    setShowModal(true);
  };

  // File Upload Helper (uploads to R2 via /api/admin/upload, falls back to base64 Data URL)
  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    onSuccess: (url: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("folder", "products");
      const res = await fetch("/api/admin/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (data.success && data.url) {
        onSuccess(data.url);
        return;
      }
    } catch (err) {
      console.warn("R2 upload fallback to Data URL:", err);
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      if (dataUrl) {
        onSuccess(dataUrl);
      }
    };
    reader.readAsDataURL(file);
  };

  // Color Variant Manipulation Helpers
  const addColorVariant = () => {
    setFormColors((prev) => [
      ...prev,
      {
        name: `Color ${prev.length + 1}`,
        colorHex: "#27AAE1",
        image: formImage || "",
        images: formImage ? [formImage] : [],
      },
    ]);
  };

  // Step-by-Step wizard navigation helpers
  const handleNextTab = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setActionMessage(null);
    if (activeTab === "basic") {
      if (!formName.trim()) {
        setActionMessage({
          text: "Please enter a Product Name before proceeding to the next step.",
          type: "error",
        });
        return;
      }
      setActiveTab("pricing");
    } else if (activeTab === "pricing") {
      if (!formPrice.trim()) {
        setActionMessage({
          text: "Please enter a Selling Price before proceeding to the next step.",
          type: "error",
        });
        return;
      }
      setActiveTab("media");
    } else if (activeTab === "media") {
      setActiveTab("colors");
    } else if (activeTab === "colors") {
      setActiveTab("overview");
    } else if (activeTab === "overview") {
      setActiveTab("specs");
    }

    if (modalScrollRef.current) {
      modalScrollRef.current.scrollTop = 0;
    }
  };

  const handlePrevTab = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setActionMessage(null);
    const currentIndex = FORM_TABS_LIST.indexOf(activeTab);
    if (currentIndex > 0) {
      setActiveTab(FORM_TABS_LIST[currentIndex - 1]);
      if (modalScrollRef.current) {
        modalScrollRef.current.scrollTop = 0;
      }
    }
  };

  const removeColorVariant = (idx: number) => {
    setFormColors((prev) => prev.filter((_, i) => i !== idx));
  };

  const updateColorField = (idx: number, field: string, value: any) => {
    setFormColors((prev) =>
      prev.map((c, i) => (i === idx ? { ...c, [field]: value } : c))
    );
  };

  const addAnglePhotoToColor = (colorIdx: number, photoUrl: string) => {
    if (!photoUrl.trim()) return;
    setFormColors((prev) =>
      prev.map((c, i) => {
        if (i !== colorIdx) return c;
        const currentImgs = Array.isArray(c.images) ? c.images : [];
        return {
          ...c,
          images: [...currentImgs, photoUrl.trim()],
        };
      })
    );
  };

  const removeAnglePhotoFromColor = (colorIdx: number, photoIdx: number) => {
    setFormColors((prev) =>
      prev.map((c, i) => {
        if (i !== colorIdx) return c;
        const currentImgs = Array.isArray(c.images) ? c.images : [];
        return {
          ...c,
          images: currentImgs.filter((_, pi) => pi !== photoIdx),
        };
      })
    );
  };

  // Key Highlights (Sidebar Card) helpers
  const updateKeyHighlight = (idx: number, field: "icon" | "label", value: string) => {
    setFormKeyHighlights((prev) =>
      prev.map((h, i) => (i === idx ? { ...h, [field]: value } : h))
    );
  };

  const addKeyHighlight = () => {
    setFormKeyHighlights((prev) => [...prev, { icon: "check", label: "" }]);
  };

  const removeKeyHighlight = (idx: number) => {
    setFormKeyHighlights((prev) => prev.filter((_, i) => i !== idx));
  };

  // Spotlight Pills helpers
  const updateSpotlightPill = (idx: number, field: "icon" | "label", value: string) => {
    setFormSpotlightPills((prev) =>
      prev.map((p, i) => (i === idx ? { ...p, [field]: value } : p))
    );
  };

  // Key Features & Benefits (Overview Section Checklist) helpers
  const updateFeature = (idx: number, val: string) => {
    setFormFeatures((prev) => prev.map((f, i) => (i === idx ? val : f)));
  };

  const addFeature = () => {
    if (!newFeatureInput.trim()) return;
    setFormFeatures((prev) => [...prev, newFeatureInput.trim()]);
    setNewFeatureInput("");
  };

  const removeFeature = (idx: number) => {
    setFormFeatures((prev) => prev.filter((_, i) => i !== idx));
  };

  // Specs manipulation helpers - Fully editable key and value
  const updateSpecKey = (idx: number, key: string) => {
    setFormSpecs((prev) =>
      prev.map((s, i) => (i === idx ? { ...s, key } : s))
    );
  };

  const updateSpecVal = (idx: number, val: string) => {
    setFormSpecs((prev) =>
      prev.map((s, i) => (i === idx ? { ...s, val } : s))
    );
  };

  const addSpec = (presetKey?: string) => {
    const k = (presetKey ?? newSpecKey).trim();
    const v = newSpecVal.trim();
    if (presetKey) {
      setFormSpecs((prev) => [...prev, { key: presetKey, val: "" }]);
      return;
    }
    if (!k || !v) return;
    setFormSpecs((prev) => [...prev, { key: k, val: v }]);
    setNewSpecKey("");
    setNewSpecVal("");
  };

  const removeSpec = (idx: number) => {
    setFormSpecs((prev) => prev.filter((_, i) => i !== idx));
  };

  // FAQ manipulation helpers
  const updateFaq = (idx: number, field: "q" | "a", value: string) => {
    setFormFaqs((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: value } : item))
    );
  };

  const addFaqItem = () => {
    if (!newFaqQ.trim() || !newFaqA.trim()) return;
    setFormFaqs((prev) => [...prev, { q: newFaqQ.trim(), a: newFaqA.trim() }]);
    setNewFaqQ("");
    setNewFaqA("");
  };

  const removeFaqItem = (idx: number) => {
    setFormFaqs((prev) => prev.filter((_, i) => i !== idx));
  };

  // Gallery image helpers
  const addGalleryImage = () => {
    if (!newGalleryInput.trim()) return;
    setFormGalleryImages((prev) => [...prev, newGalleryInput.trim()]);
    setNewGalleryInput("");
  };

  const removeGalleryImage = (idx: number) => {
    setFormGalleryImages((prev) => prev.filter((_, i) => i !== idx));
  };

  const reorderGalleryImage = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return;
    setFormGalleryImages((prev) => {
      const updated = [...prev];
      const [moved] = updated.splice(fromIndex, 1);
      updated.splice(toIndex, 0, moved);
      return updated;
    });
  };

  const reorderAnglePhoto = (colorIndex: number, fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return;
    setFormColors((prev) =>
      prev.map((c, i) => {
        if (i !== colorIndex) return c;
        const currentImgs = Array.isArray(c.images) ? [...c.images] : [];
        const [moved] = currentImgs.splice(fromIndex, 1);
        currentImgs.splice(toIndex, 0, moved);
        return {
          ...c,
          images: currentImgs,
        };
      })
    );
  };

  const handleSaveProduct = async (e?: React.FormEvent | React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }

    if (!formName.trim()) {
      setActiveTab("basic");
      setActionMessage({ text: "Product Name is required", type: "error" });
      return;
    }
    if (!formPrice) {
      setActiveTab("pricing");
      setActionMessage({ text: "Selling Price is required", type: "error" });
      return;
    }

    setIsSubmitting(true);
    setActionMessage(null);

    const priceNum = Number(formPrice) || 0;
    const mrpNum = Number(formMrp) || priceNum;
    const costNum = formCost ? Number(formCost) : Math.round(priceNum * 0.42);
    const stockNum = Number(formStock) || 0;

    const specsObj: Record<string, string> = {};
    if (formBrand.trim()) {
      specsObj["Brand"] = formBrand.trim();
    }
    formSpecs.forEach((s) => {
      if (s.key.trim() && s.val.trim()) {
        specsObj[s.key.trim()] = s.val.trim();
      }
    });

    const generatedSlug =
      (formSlug.trim()
        ? formSlug.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
        : "") ||
      formName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");

    const posterImg =
      formImage.trim() ||
      formColors[0]?.image ||
      formColors[0]?.images?.[0] ||
      "";

    const cleanGallery = formGalleryImages.filter(Boolean);
    const galleryWithPoster =
      posterImg && !cleanGallery.includes(posterImg)
        ? [posterImg, ...cleanGallery]
        : cleanGallery;

    const finalImages =
      galleryWithPoster.length > 0
        ? galleryWithPoster
        : !formHasColors
        ? posterImg
          ? [posterImg]
          : []
        : formColors[0]?.images && formColors[0].images.length > 0
        ? formColors[0].images.filter(Boolean)
        : posterImg
        ? [posterImg]
        : [];

    const cleanColors = formColors.map((c: any) => ({
      ...c,
      images:
        Array.isArray(c.images) && c.images.length > 0
          ? c.images.filter(Boolean)
          : c.image
          ? [c.image]
          : posterImg
          ? [posterImg]
          : [],
    }));

    const payload = {
      ...(editingProduct ? { id: editingProduct.id } : {}),
      slug: generatedSlug,
      name: formName.trim(),
      brand: formBrand.trim(),
      subtitle: formSubtitle.trim(),
      category: formCategory.trim(),
      subcategory: formSubcategory.trim(),
      badge: formBadge.trim(),
      tagline: formTagline.trim(),
      description: formSpotlightDesc.trim(),
      sold_count: formSoldCount.trim() || "1,250+ Sold",
      price: priceNum,
      mrp: mrpNum,
      offer_price: priceNum,
      cost_price: costNum,
      stock_count: stockNum,
      in_stock: formInStock ? 1 : 0,
      poster_image: posterImg,
      images: finalImages,
      image_zooms: formImageZooms,
      has_colors: formHasColors,
      color: formHasColors ? formColors[0]?.name || "" : "",
      colors: cleanColors,
      volume: formVolume.trim(),
      material: formMaterial.trim(),
      key_highlights: formKeyHighlights
        .filter((h) => h.label.trim())
        .map((h) => ({ icon: h.icon || "check", label: h.label.trim() })),
      spotlight_data: {
        title: formSpotlightTitle.trim(),
        highlight: formSpotlightHighlight.trim(),
        desc: formSpotlightDesc.trim(),
        image: formSpotlightImage.trim(),
        imageFit: formSpotlightImageFit,
        pills: formSpotlightPills
          .filter((p) => p.label.trim())
          .map((p) => ({ icon: p.icon || "sparkles", label: p.label.trim() })),
      },
      features: formFeatures.map((f) => f.trim()).filter(Boolean),
      specifications: specsObj,
      faqs: formFaqs
        .filter((f) => f.q.trim() && f.a.trim())
        .map((f) => ({ q: f.q.trim(), a: f.a.trim() })),
    };

    try {
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.success && data.product) {
        invalidateClientProductsCache();
        if (editingProduct) {
          setProducts((prev) =>
            prev.map((p) => (p.id === data.product.id ? data.product : p))
          );
        } else {
          setProducts((prev) => [data.product, ...prev]);
        }
        setActionMessage({
          text: `Product "${data.product.name}" successfully saved and synced to storefront!`,
          type: "success",
        });
        setTimeout(() => {
          setShowModal(false);
          setEditingProduct(null);
        }, 900);
      } else {
        setActionMessage({ text: data.error || "Save failed", type: "error" });
      }
    } catch (err: any) {
      setActionMessage({
        text: err.message || "Failed to save product",
        type: "error",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteProduct = async (prodId: string) => {
    try {
      const res = await fetch(`/api/products?id=${encodeURIComponent(prodId)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (data.success) {
        invalidateClientProductsCache();
        setProducts((prev) => prev.filter((p) => p.id !== prodId));
        setDeleteConfirmProduct(null);
      }
    } catch (err) {
      console.warn("Error deleting product:", err);
    }
  };

  // Categories list
  const categories = Array.from(new Set(products.map((p) => p.category).filter(Boolean)));

  // Filtered products
  const filtered = products.filter((p) => {
    if (categoryFilter !== "all" && p.category !== categoryFilter) return false;
    if (stockFilter === "in_stock" && p.in_stock !== 1) return false;
    if (stockFilter === "out_of_stock" && p.in_stock === 1) return false;
    if (search.trim()) {
      const s = search.toLowerCase();
      return (
        p.name.toLowerCase().includes(s) ||
        p.category.toLowerCase().includes(s) ||
        (p.tagline && p.tagline.toLowerCase().includes(s)) ||
        (p.slug && p.slug.toLowerCase().includes(s))
      );
    }
    return true;
  });

  // KPI calculations
  const totalProducts = products.length;
  const totalUnits = products.reduce((sum, p) => sum + (Number(p.stock_count) || 0), 0);
  const totalCatalogValue = products.reduce(
    (sum, p) => sum + (Number(p.stock_count) || 0) * (Number(p.price) || 0),
    0
  );
  const totalCapitalInvested = products.reduce(
    (sum, p) =>
      sum +
      (Number(p.stock_count) || 0) *
        (p.cost_price !== undefined
          ? Number(p.cost_price)
          : Math.round(Number(p.price) * 0.42)),
    0
  );
  const avgMargin =
    totalCatalogValue > 0
      ? (
          ((totalCatalogValue - totalCapitalInvested) / totalCatalogValue) *
          100
        ).toFixed(1)
      : "58.0";

  return (
    <div className="min-h-screen bg-[#F4F7FA] text-slate-800 font-sans">
      <AdminSidebar
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="lg:pl-56 flex flex-col min-h-screen">
        <AdminHeader
          onOpenMobile={() => setMobileSidebarOpen(true)}
          onRefresh={fetchProducts}
          isRefreshing={isRefreshing}
        />

        <main className="flex-1 px-2 sm:px-3 py-2.5 sm:py-3 w-full space-y-3 sm:space-y-3.5">
          {/* Header & Add Button */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                Products & Multi-Angle Catalog
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Edit all details of live products, create new entries, configure color variants with multiple angle photos, and manage pricing & stock.
              </p>
            </div>

            <button
              onClick={openAddModal}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#27AAE1] hover:bg-[#1D96CA] text-white font-semibold rounded-xl text-xs sm:text-sm font-semibold transition-all shadow-sm shadow-[#27AAE1]/20 active:scale-[0.98]"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Product</span>
            </button>
          </div>

          {/* Catalog KPI Cards */}
          {/* Catalog KPI Cards: 2 per row on mobile */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
            <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-sm flex flex-col justify-between">
              <span className="text-[10px] sm:text-[11px] font-semibold text-slate-500 uppercase tracking-wider truncate">
                Total Products
              </span>
              <p className="text-lg sm:text-3xl font-bold text-slate-900 mt-1 sm:mt-2 tracking-tight truncate">
                {totalProducts}
              </p>
              <span className="text-[10px] sm:text-xs text-slate-500 mt-1 block truncate">
                {totalUnits.toLocaleString("en-IN")} units in stock
              </span>
            </div>

            <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-sm flex flex-col justify-between">
              <span className="text-[10px] sm:text-[11px] font-semibold text-slate-500 uppercase tracking-wider truncate">
                Retail Value
              </span>
              <p className="text-lg sm:text-3xl font-bold text-slate-900 mt-1 sm:mt-2 tracking-tight truncate">
                ₹{totalCatalogValue.toLocaleString("en-IN")}
              </p>
              <span className="text-[10px] sm:text-xs text-slate-500 mt-1 block truncate">
                At selling prices
              </span>
            </div>

            <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-sm flex flex-col justify-between">
              <span className="text-[10px] sm:text-[11px] font-semibold text-slate-500 uppercase tracking-wider truncate">
                Capital (COGS)
              </span>
              <p className="text-lg sm:text-3xl font-bold text-slate-900 mt-1 sm:mt-2 tracking-tight truncate">
                ₹{totalCapitalInvested.toLocaleString("en-IN")}
              </p>
              <span className="text-[10px] sm:text-xs text-slate-500 mt-1 block truncate">
                Capital tied in stock
              </span>
            </div>

            <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200/90 shadow-sm flex flex-col justify-between">
              <span className="text-[10px] sm:text-[11px] font-semibold text-slate-500 uppercase tracking-wider truncate">
                Gross Margin
              </span>
              <p className="text-lg sm:text-3xl font-bold text-emerald-600 mt-1 sm:mt-2 tracking-tight truncate">
                {avgMargin}%
              </p>
              <span className="text-[10px] sm:text-xs text-slate-500 mt-1 block truncate">
                Active catalog avg
              </span>
            </div>
          </div>

          {/* Search & Category Filter Toolbar */}
          <div className="bg-white rounded-xl p-3 border border-slate-200/90 shadow-sm flex flex-col lg:flex-row gap-3 items-center justify-between">
            <div className="flex flex-col sm:flex-row items-center gap-2.5 w-full lg:w-auto">
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search by title, category, or slug..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#061B2B]/20 focus:border-[#061B2B]"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5 rounded-full hover:bg-slate-200/60"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <select
                value={stockFilter}
                onChange={(e) => setStockFilter(e.target.value)}
                className="w-full sm:w-auto px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-700 font-medium focus:ring-2 focus:ring-[#061B2B]/20 focus:border-[#061B2B] focus:outline-none"
              >
                <option value="all">All Stock Status</option>
                <option value="in_stock">In Stock Only</option>
                <option value="out_of_stock">Out of Stock Only</option>
              </select>

              <button
                type="button"
                onClick={handleResetFilters}
                disabled={!isFiltered}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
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

            <div className="flex items-center gap-2 w-full lg:w-auto overflow-x-auto pb-1 sm:pb-0">
              <button
                onClick={() => setCategoryFilter("all")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                  categoryFilter === "all"
                    ? "bg-[#27AAE1] text-white text-white shadow-sm shadow-[#27AAE1]/20"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                All Categories ({products.length})
              </button>
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                    categoryFilter === cat
                      ? "bg-[#27AAE1] text-white text-white shadow-sm shadow-[#27AAE1]/20"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Products Table */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase text-[10px] sm:text-[11px] tracking-wider">
                    <th className="py-2.5 px-3">Product & Visuals</th>
                    <th className="py-2.5 px-3">Colors & Angles</th>
                    <th className="py-2.5 px-3">Price & MRP</th>
                    <th className="py-2.5 px-3">Supplier Cost</th>
                    <th className="py-2.5 px-3">Margin</th>
                    <th className="py-2.5 px-3">Stock Status (Toggle)</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-12 text-slate-500">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <AlertTriangle className="w-7 h-7 text-slate-300" />
                          <p className="font-semibold text-slate-800 text-sm">
                            No products match your search or filter
                          </p>
                          <p className="text-xs text-slate-400">
                            Try changing category, stock status, or clearing the search query.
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
                    filtered.map((prod) => {
                      const cost =
                        prod.cost_price !== undefined
                          ? prod.cost_price
                          : Math.round(prod.price * 0.42);
                      const estShipping = 65;
                      const estPaymentFee = Math.round(prod.price * 0.0236);
                      const marginAmount = prod.price - cost - estShipping - estPaymentFee;
                      const marginPercent =
                        prod.price > 0 ? ((marginAmount / prod.price) * 100).toFixed(0) : "0";

                      const colorCount = prod.colors?.length || 0;
                      const totalPhotosCount =
                        prod.colors && prod.colors.length > 0
                          ? prod.colors.reduce((acc, c) => acc + (c.images?.length || 1), 0)
                          : prod.images?.length || 1;

                      return (
                        <tr key={prod.id} className="hover:bg-slate-50/50 transition-colors">
                          {/* Product & Visuals */}
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-3">
                              {prod.poster_image ? (
                                <img
                                  src={prod.poster_image}
                                  alt={prod.name}
                                  className="w-12 h-12 rounded-xl object-cover border border-slate-200 shadow-xs shrink-0"
                                  onError={(e) => {
                                    (e.target as any).src =
                                      "https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=800&auto=format&fit=crop";
                                  }}
                                />
                              ) : (
                                <div className="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 shrink-0">
                                  <ImageIcon className="w-5 h-5 text-slate-400" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-semibold text-slate-900 truncate max-w-[200px]">
                                    {prod.name}
                                  </span>
                                  {prod.badge && (
                                    <span className="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-amber-100 text-amber-800">
                                      {prod.badge}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-2">
                                  <span className="font-medium text-slate-600">
                                    {resolveCategoryLabel(prod.category)}
                                  </span>
                                  <span>•</span>
                                  <span className="font-mono text-slate-400 text-[10px]">
                                    /{prod.slug}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Colors & Angles */}
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {prod.has_colors !== false && prod.colors && prod.colors.length > 0 ? (
                                <>
                                  <div className="flex items-center -space-x-1.5">
                                    {prod.colors.slice(0, 4).map((c, i) => (
                                      <span
                                        key={i}
                                        className="w-4 h-4 rounded-full border-2 border-white shadow-xs"
                                        style={{ backgroundColor: c.colorHex || "#CBD5E1" }}
                                        title={`${c.name} (${c.images?.length || 1} photos)`}
                                      />
                                    ))}
                                  </div>
                                  <span className="text-[11px] font-semibold text-slate-600 ml-1">
                                    {colorCount} colors
                                  </span>
                                  <span className="text-[10px] text-slate-400">
                                    ({totalPhotosCount} photos)
                                  </span>
                                </>
                              ) : (
                                <span className="text-xs text-slate-400 italic">No color variants</span>
                              )}
                            </div>
                          </td>

                          {/* Price & MRP */}
                          <td className="py-2.5 px-3 font-semibold text-slate-900">
                            <div>₹{prod.price.toLocaleString("en-IN")}</div>
                            {prod.mrp && prod.mrp > prod.price && (
                              <div className="text-[10px] text-slate-400 line-through">
                                ₹{prod.mrp.toLocaleString("en-IN")}
                              </div>
                            )}
                          </td>

                          {/* Supplier Cost */}
                          <td className="py-2.5 px-3 font-medium text-amber-700">
                            ₹{cost.toLocaleString("en-IN")}
                          </td>

                          {/* Margin (after avg shipping + fee) */}
                          <td className="py-2.5 px-3">
                            <span
                              title={`Price ₹${prod.price} - Cost ₹${cost} - Est. Ship ₹${estShipping} - Est. Fee ₹${estPaymentFee}`}
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${
                                marginAmount >= 0
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : "bg-rose-50 text-rose-700 border-rose-200"
                              }`}
                            >
                              {marginAmount >= 0 ? "+" : ""}
                              {marginPercent}% (₹{marginAmount})
                            </span>
                          </td>

                          {/* Modern Toggle Switch for Stock Status */}
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-2.5">
                              <button
                                type="button"
                                role="switch"
                                aria-checked={prod.in_stock === 1}
                                onClick={() => toggleStockStatus(prod)}
                                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                                  prod.in_stock === 1 ? "bg-emerald-500" : "bg-slate-300"
                                }`}
                                title={prod.in_stock === 1 ? "Click to set Out of Stock" : "Click to set In Stock"}
                              >
                                <span
                                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                                    prod.in_stock === 1 ? "translate-x-5" : "translate-x-0"
                                  }`}
                                />
                              </button>
                              <span
                                className={`text-xs font-semibold ${
                                  prod.in_stock === 1 ? "text-emerald-700" : "text-slate-400"
                                }`}
                              >
                                {prod.in_stock === 1
                                  ? `In Stock (${prod.stock_count || 0})`
                                  : "Out of Stock"}
                              </span>
                            </div>
                          </td>

                          {/* Actions */}
                          <td className="py-2.5 px-3 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <a
                                href={`/products/${prod.slug || prod.id}`}
                                target="_blank"
                                rel="noreferrer"
                                title="View Live Product Page"
                                className="p-1.5 text-slate-400 hover:text-[#061B2B] rounded-lg hover:bg-orange-50 transition-colors"
                              >
                                <ExternalLink className="w-4 h-4" />
                              </a>
                              <button
                                onClick={() => openEditModal(prod)}
                                title="Edit All Product Details"
                                className="p-1.5 text-slate-400 hover:text-[#061B2B] rounded-lg hover:bg-orange-50 transition-colors"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => setDeleteConfirmProduct(prod)}
                                title="Delete Product"
                                className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </main>
      </div>

      {/* ========================================================
          FULL EDIT & ADD PRODUCT MODAL (FIXED SCROLL & PINNED FOOTER)
         ======================================================== */}
      {showModal && (
        <div
          data-lenis-prevent="true"
          onWheel={(e) => {
            e.stopPropagation();
            if (modalScrollRef.current && !modalScrollRef.current.contains(e.target as Node)) {
              modalScrollRef.current.scrollTop += e.deltaY;
            }
          }}
          style={{ overscrollBehavior: "contain", touchAction: "none" }}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm overflow-hidden"
        >
          <form
            data-lenis-prevent="true"
            onSubmit={(e) => {
              e.preventDefault();
              if (activeTab === "specs") {
                handleSaveProduct(e);
              }
            }}
            onKeyDown={(e) => {
              // Prevent Enter key in inputs from accidentally submitting the form
              if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") {
                const target = e.target as HTMLInputElement;
                if (target.id?.startsWith("angle-input")) {
                  return;
                }
                e.preventDefault();
              }
            }}
            onWheel={(e) => {
              e.stopPropagation();
              if (modalScrollRef.current && !modalScrollRef.current.contains(e.target as Node)) {
                modalScrollRef.current.scrollTop += e.deltaY;
              }
            }}
            style={{ overscrollBehavior: "contain" }}
            className="bg-white rounded-2xl max-w-4xl w-full h-[90vh] max-h-[850px] flex flex-col min-h-0 shadow-2xl border border-slate-200 overflow-hidden"
          >
            {/* 1. Modal Header (shrink-0) */}
            <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50/80 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-orange-50 text-[#061B2B] flex items-center justify-center font-semibold shrink-0">
                  {editingProduct ? <Edit2 className="w-4 h-4" /> : <Plus className="w-5 h-5" />}
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900 text-sm sm:text-base">
                    {editingProduct ? `Edit: ${editingProduct.name}` : "Create New Product"}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    All details update live on the storefront and sync directly to Cloudflare D1.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {editingProduct && (
                  <button
                    type="button"
                    onClick={(e) => handleSaveProduct(e)}
                    disabled={isSubmitting}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 active:scale-95 rounded-lg transition-all shadow-xs disabled:opacity-50"
                  >
                    {isSubmitting ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Check className="w-3.5 h-3.5" />
                    )}
                    <span>{isSubmitting ? "Saving..." : "Save"}</span>
                  </button>
                )}
                {editingProduct && (
                  <a
                    href={`/products/${editingProduct.slug ? editingProduct.slug.toLowerCase().replace(/[\s_]+/g, "-") : editingProduct.id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#061B2B] bg-orange-50 hover:bg-orange-100 rounded-lg transition-all"
                  >
                    <span>View Live</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setShowModal(false);
                    setEditingProduct(null);
                  }}
                  className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-200/50"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* 2. Tab Navigation (shrink-0) */}
            <div className="flex items-center gap-1 px-4 sm:px-5 border-b border-slate-200 bg-slate-50/40 overflow-x-auto text-xs font-semibold shrink-0 scrollbar-none">
              <button
                type="button"
                onClick={() => setActiveTab("basic")}
                className={`py-3 px-3 border-b-2 whitespace-nowrap transition-all flex items-center gap-1.5 ${
                  activeTab === "basic"
                    ? "border-[#27AAE1] text-[#061B2B]"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <Info className="w-3.5 h-3.5" />
                <span>1. Basic Info</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("pricing")}
                className={`py-3 px-3 border-b-2 whitespace-nowrap transition-all flex items-center gap-1.5 ${
                  activeTab === "pricing"
                    ? "border-[#27AAE1] text-[#061B2B]"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <DollarSign className="w-3.5 h-3.5" />
                <span>2. Pricing & Stock</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("media")}
                className={`py-3 px-3 border-b-2 whitespace-nowrap transition-all flex items-center gap-1.5 ${
                  activeTab === "media"
                    ? "border-[#27AAE1] text-[#061B2B]"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>3. Poster & Gallery</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("colors")}
                className={`py-3 px-3 border-b-2 whitespace-nowrap transition-all flex items-center gap-1.5 ${
                  activeTab === "colors"
                    ? "border-[#27AAE1] text-[#061B2B]"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <Palette className="w-3.5 h-3.5" />
                <span>4. Colors & Photos {formHasColors ? `(${formColors.length})` : "(Off)"}</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("overview")}
                className={`py-3 px-3 border-b-2 whitespace-nowrap transition-all flex items-center gap-1.5 ${
                  activeTab === "overview"
                    ? "border-[#27AAE1] text-[#061B2B]"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>5. Overview & Highlights</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("specs")}
                className={`py-3 px-3 border-b-2 whitespace-nowrap transition-all flex items-center gap-1.5 ${
                  activeTab === "specs"
                    ? "border-[#27AAE1] text-[#061B2B]"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <ListPlus className="w-3.5 h-3.5" />
                <span>6. Specs & FAQs</span>
              </button>
            </div>

            {/* Action Feedback Message */}
            {actionMessage && (
              <div
                className={`mx-5 mt-4 p-3 rounded-xl text-xs font-semibold flex items-center gap-2 shrink-0 ${
                  actionMessage.type === "success"
                    ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                    : "bg-rose-50 text-rose-800 border border-rose-200"
                }`}
              >
                {actionMessage.type === "success" ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                <span>{actionMessage.text}</span>
              </div>
            )}

            {/* 3. Fully Scrollable Body (flex-1 min-h-0 overflow-y-auto) */}
            <div
              ref={modalScrollRef}
              data-lenis-prevent="true"
              onWheel={(e) => {
                e.stopPropagation();
              }}
              style={{
                overscrollBehavior: "contain",
                WebkitOverflowScrolling: "touch",
                touchAction: "pan-y",
              }}
              className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-4 space-y-5 text-xs sm:text-sm"
            >
              {/* ========================================================
                  TAB 1: BASIC INFO
                 ======================================================== */}
              {activeTab === "basic" && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Product Name / Title *
                      </label>
                      <input
                        type="text"
                        required
                        value={formName}
                        onChange={(e) => setFormName(e.target.value)}
                        placeholder="e.g. PS5 DualSense Wireless Controller"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#27AAE1]/30 focus:border-[#27AAE1]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Brand (Shown above Title)
                      </label>
                      <input
                        type="text"
                        value={formBrand}
                        onChange={(e) => setFormBrand(e.target.value)}
                        placeholder="e.g. Sony PlayStation, Apple, Samsung"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#27AAE1]/30 focus:border-[#27AAE1]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Subtitle (Shown below Title on Product Page)
                      </label>
                      <input
                        type="text"
                        value={formSubtitle}
                        onChange={(e) => setFormSubtitle(e.target.value)}
                        placeholder="e.g. Haptic Feedback | Adaptive Triggers | USB-C Fast Charge"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#27AAE1]/30 focus:border-[#27AAE1]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Slug (URL identifier)
                      </label>
                      <input
                        type="text"
                        value={formSlug}
                        onChange={(e) => setFormSlug(e.target.value)}
                        placeholder="e.g. dualsense-ps5"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-mono text-slate-600 focus:outline-none focus:ring-2 focus:ring-[#27AAE1]/30 focus:border-[#27AAE1]"
                      />
                      <p className="text-[10px] text-slate-400 mt-0.5">
                        Leave blank to auto-generate from Product Name.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Category *
                      </label>
                      <select
                        required
                        value={formCategory}
                        onChange={(e) => {
                          const newCat = e.target.value;
                          setFormCategory(newCat);
                          const subs = getSubcategoriesForCategory(newCat, dynamicCategories);
                          if (subs.length > 0) {
                            setFormSubcategory(subs[0]);
                          } else {
                            setFormSubcategory("");
                          }
                          if (!editingProduct) {
                            applyCategoryOverviewPresets(newCat, formName);
                          }
                        }}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#27AAE1]/30 focus:border-[#27AAE1] cursor-pointer"
                      >
                        <option value="" disabled>
                          Select Category...
                        </option>
                        {dynamicCategories.length > 0
                          ? dynamicCategories.map((cat) => (
                              <option key={cat.id} value={cat.name}>
                                {cat.name}
                              </option>
                            ))
                          : PRODUCT_CATEGORIES_DATA.map((group) => (
                              <option key={group.main} value={group.main}>
                                {group.main}
                              </option>
                            ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Subcategory (Breadcrumb)
                      </label>
                      <select
                        value={formSubcategory}
                        onChange={(e) => setFormSubcategory(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#27AAE1]/30 focus:border-[#27AAE1] cursor-pointer"
                      >
                        <option value="">None / General</option>
                        {getSubcategoriesForCategory(formCategory, dynamicCategories).map((sub) => (
                          <option key={sub} value={sub}>
                            {sub}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Image Badge (Top-Left Pill on Photo)
                      </label>
                      <div className="space-y-1.5">
                        <input
                          type="text"
                          value={formBadge === "none" ? "" : formBadge}
                          onChange={(e) => setFormBadge(e.target.value)}
                          placeholder="e.g. Bestseller, Featured, New Arrival (or leave blank)"
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#27AAE1]/30 focus:border-[#27AAE1]"
                        />
                        <div className="flex flex-wrap gap-1">
                          {BADGE_PRESETS.map((b) => (
                            <button
                              key={b}
                              type="button"
                              onClick={() => setFormBadge(b)}
                              className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border transition-colors cursor-pointer ${
                                formBadge === b
                                  ? "bg-[#061B2B] text-white border-[#061B2B]"
                                  : "bg-white text-slate-600 border-slate-200 hover:border-[#27AAE1]"
                              }`}
                            >
                              {b}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => setFormBadge("none")}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border transition-colors cursor-pointer ${
                              formBadge === "none"
                                ? "bg-rose-600 text-white border-rose-600"
                                : "bg-white text-slate-500 border-slate-200 hover:border-rose-300"
                            }`}
                          >
                            Hide Badge
                          </button>
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Sold Count Label (Next to Star Rating)
                      </label>
                      <input
                        type="text"
                        value={formSoldCount}
                        onChange={(e) => setFormSoldCount(e.target.value)}
                        placeholder="e.g. 9,500+ Sold or 1,250+ verified orders"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#27AAE1]/30 focus:border-[#27AAE1]"
                      />
                      <p className="text-[10px] text-slate-400 mt-1">
                        Displayed next to the live synced review rating (e.g. ★ 0.0 (0 Reviews) | 🔥 {formSoldCount || "1,250+ Sold"}).
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Short Tagline (Catalog & Spotlight Fallback)
                    </label>
                    <input
                      type="text"
                      value={formTagline}
                      onChange={(e) => setFormTagline(e.target.value)}
                      placeholder="e.g. Immerse yourself in next-gen console gaming precision"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#27AAE1]/30 focus:border-[#27AAE1]"
                    />
                  </div>
                </div>
              )}

              {/* ========================================================
                  TAB 2: PRICING & STOCK (WITH MODERN TOGGLE SWITCH)
                 ======================================================== */}
              {activeTab === "pricing" && (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/90 space-y-3">
                    <span className="text-xs font-semibold text-slate-800 uppercase tracking-wider block">
                      Price Configuration & Profit Margins
                    </span>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Selling Price (₹) *
                        </label>
                        <input
                          type="number"
                          required
                          value={formPrice}
                          onChange={(e) => setFormPrice(e.target.value)}
                          placeholder="799"
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#061B2B]/20 focus:border-[#061B2B]"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          MRP (₹) [Strikethrough Price]
                        </label>
                        <input
                          type="number"
                          value={formMrp}
                          onChange={(e) => setFormMrp(e.target.value)}
                          placeholder="1149"
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#061B2B]/20 focus:border-[#061B2B]"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Supplier Cost / COGS (₹)
                        </label>
                        <input
                          type="number"
                          value={formCost}
                          onChange={(e) => setFormCost(e.target.value)}
                          placeholder="280"
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-amber-700 focus:outline-none focus:ring-2 focus:ring-[#061B2B]/20 focus:border-[#061B2B]"
                        />
                      </div>
                    </div>

                    {formPrice && (
                      <div className="pt-2 border-t border-slate-200/80 flex flex-wrap items-center justify-between text-xs gap-2">
                        {formMrp && Number(formMrp) > Number(formPrice) && (
                          <div className="text-slate-600">
                            Customer Discount:{" "}
                            <span className="font-semibold text-rose-600">
                              {Math.round(
                                ((Number(formMrp) - Number(formPrice)) / Number(formMrp)) * 100
                              )}
                              % OFF
                            </span>
                          </div>
                        )}
                        {formCost && (
                          <div className="text-slate-600">
                            Unit Profit:{" "}
                            <span className="font-semibold text-emerald-600">
                              ₹{Number(formPrice) - Number(formCost)} (
                              {(
                                ((Number(formPrice) - Number(formCost)) / Number(formPrice)) *
                                100
                              ).toFixed(0)}
                              % margin)
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Inventory Stock Units *
                      </label>
                      <input
                        type="number"
                        required
                        value={formStock}
                        onChange={(e) => setFormStock(e.target.value)}
                        placeholder="92"
                        className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#061B2B]/20 focus:border-[#061B2B]"
                      />
                      <p className="text-[10px] text-slate-400 mt-1">
                        Displayed to customer as "In Stock (XX units available)".
                      </p>
                    </div>

                    {/* Modern Toggle Switch UI */}
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Storefront Availability Toggle
                      </label>
                      <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <div>
                          <span className="font-semibold text-slate-800 text-xs block">
                            {formInStock ? "In Stock (Active)" : "Out of Stock (Disabled)"}
                          </span>
                          <span className="text-[10px] text-slate-500">
                            {formInStock ? "Purchasable by customers" : "Cart buttons disabled"}
                          </span>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={formInStock}
                          onClick={() => setFormInStock(!formInStock)}
                          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                            formInStock ? "bg-emerald-500" : "bg-slate-300"
                          }`}
                        >
                          <span
                            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                              formInStock ? "translate-x-5" : "translate-x-0"
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ========================================================
                  TAB 3: POSTER & GALLERY (WITH UPLOAD & PREVIEWS)
                 ======================================================== */}
              {activeTab === "media" && (
                <div className="space-y-5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Primary Poster Image URL *
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={formImage}
                        onChange={(e) => {
                          const val = e.target.value;
                          setFormImage(val);
                          const trimmed = val.trim();
                          if (trimmed && (trimmed.startsWith("http://") || trimmed.startsWith("https://") || trimmed.startsWith("/"))) {
                            setFormGalleryImages((prev) => (prev.includes(trimmed) ? prev : [trimmed, ...prev]));
                          }
                        }}
                        onBlur={(e) => {
                          const trimmed = e.target.value.trim();
                          if (trimmed) {
                            setFormGalleryImages((prev) => (prev.includes(trimmed) ? prev : [trimmed, ...prev]));
                          }
                        }}
                        placeholder="https://... or click Upload File"
                        className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#061B2B]/20 focus:border-[#061B2B]"
                      />
                      <label
                        className="px-3 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer transition-colors flex items-center gap-1.5 shrink-0"
                        title="Upload Image File"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload File</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) =>
                            handleFileUpload(e, (dataUrl) => {
                              setFormImage(dataUrl);
                              setFormGalleryImages((prev) => (prev.includes(dataUrl) ? prev : [dataUrl, ...prev]));
                            })
                          }
                        />
                      </label>
                    </div>

                    {formImage && (
                      <div className="mt-3 flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={formImage}
                            alt="Poster Preview"
                            style={{
                              transform: `scale(${Number(formImageZooms[formImage.trim()] ?? 1)})`,
                            }}
                            className="w-16 h-16 rounded-xl object-contain bg-white border border-slate-200 shadow-xs shrink-0"
                            onError={(e) => {
                              (e.target as any).src =
                                "https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=800&auto=format&fit=crop";
                            }}
                          />
                          <div className="min-w-0">
                            <span className="text-xs font-semibold text-slate-800 block">
                              Poster Image Preview
                            </span>
                            <span className="text-[11px] text-slate-500 block truncate">
                              Primary photo displayed on catalog product cards and search results.
                            </span>
                            {formGalleryImages.includes(formImage.trim()) ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 mt-0.5">
                                ✓ Automatically added to product gallery images
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  const trimmed = formImage.trim();
                                  if (trimmed) {
                                    setFormGalleryImages((prev) => [trimmed, ...prev.filter((x) => x !== trimmed)]);
                                  }
                                }}
                                className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#061B2B] hover:underline mt-0.5 cursor-pointer"
                              >
                                + Add to gallery images
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-200">
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] font-semibold text-slate-700">
                        General Product Gallery Images ({formGalleryImages.length} images)
                      </label>
                      {formGalleryImages.length > 1 && (
                        <span className="text-[10px] text-amber-600 font-semibold flex items-center gap-1 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                          <Move className="w-2.5 h-2.5" />
                          Click & slide to reorder photos
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-slate-400 mb-2">
                      Used when no color swatches are selected or as default photos. Click & drag/slide photos to change their sequence.
                    </p>

                    <div className="flex items-center gap-3 flex-wrap mb-3 p-2 bg-slate-50/80 rounded-2xl border border-slate-200 min-h-[88px]">
                      {formGalleryImages.length === 0 ? (
                        <p className="text-xs text-slate-400 italic px-2 py-3">
                          No gallery images added yet. Upload or paste a URL below.
                        </p>
                      ) : (
                        formGalleryImages.map((gImg, gIdx) => {
                          const isDragging = draggedGalleryIdx === gIdx;
                          const isDragOver = dragOverGalleryIdx === gIdx;

                          return (
                            <div
                              key={gIdx}
                              draggable
                              onDragStart={(e) => {
                                setDraggedGalleryIdx(gIdx);
                                e.dataTransfer.setData("text/plain", `${gIdx}`);
                                e.dataTransfer.effectAllowed = "move";
                              }}
                              onDragOver={(e) => {
                                e.preventDefault();
                                e.dataTransfer.dropEffect = "move";
                                if (dragOverGalleryIdx !== gIdx) setDragOverGalleryIdx(gIdx);
                              }}
                              onDragLeave={() => {
                                if (dragOverGalleryIdx === gIdx) setDragOverGalleryIdx(null);
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                if (draggedGalleryIdx !== null && draggedGalleryIdx !== gIdx) {
                                  reorderGalleryImage(draggedGalleryIdx, gIdx);
                                }
                                setDraggedGalleryIdx(null);
                                setDragOverGalleryIdx(null);
                              }}
                              onDragEnd={() => {
                                setDraggedGalleryIdx(null);
                                setDragOverGalleryIdx(null);
                              }}
                              className={`relative group w-20 h-20 rounded-xl overflow-visible border bg-white shrink-0 shadow-xs cursor-grab active:cursor-grabbing transition-all select-none ${
                                isDragging
                                  ? "opacity-30 scale-90 border-dashed border-[#FF7A00]"
                                  : isDragOver
                                  ? "ring-2 ring-[#FF7A00] ring-offset-2 scale-105 border-[#FF7A00]"
                                  : "border-slate-200 hover:border-[#FF7A00]/60 hover:shadow-md"
                              }`}
                              title="Click & drag to move order position"
                            >
                              {/* Inner Image Container */}
                              <div className="w-full h-full rounded-xl overflow-hidden relative">
                                <img
                                  src={gImg}
                                  alt={`Gallery ${gIdx + 1}`}
                                  className="w-full h-full object-cover pointer-events-none"
                                  onError={(e) => {
                                    (e.target as any).src =
                                      "https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=800&auto=format&fit=crop";
                                  }}
                                />

                                {/* Sequence Number Badge */}
                                <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded-md bg-black/75 text-[9px] font-semibold text-white backdrop-blur-xs select-none">
                                  #{gIdx + 1}
                                </span>

                                {/* Drag Grip Indicator Overlay on Hover */}
                                <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity pointer-events-none">
                                  <GripVertical className="w-4 h-4 text-white drop-shadow-md" />
                                </div>

                                {/* Arrow Step Reorder Controls (Hover) */}
                                <div className="absolute inset-x-1 bottom-1 flex items-center justify-between opacity-0 group-hover:opacity-100 transition-opacity z-10">
                                  {gIdx > 0 ? (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        reorderGalleryImage(gIdx, gIdx - 1);
                                      }}
                                      className="w-4 h-4 bg-black/80 hover:bg-[#27AAE1] text-white text-white rounded flex items-center justify-center shadow-xs transition-colors cursor-pointer"
                                      title="Move earlier"
                                    >
                                      <ChevronLeft className="w-3 h-3" />
                                    </button>
                                  ) : (
                                    <span />
                                  )}

                                  {gIdx < formGalleryImages.length - 1 && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        reorderGalleryImage(gIdx, gIdx + 1);
                                      }}
                                      className="w-4 h-4 bg-black/80 hover:bg-[#27AAE1] text-white text-white rounded flex items-center justify-center shadow-xs transition-colors cursor-pointer"
                                      title="Move later"
                                    >
                                      <ChevronRight className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              </div>

                              {/* Small Individual Corner Remove Icon */}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  removeGalleryImage(gIdx);
                                }}
                                className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-rose-600 hover:bg-rose-700 text-white rounded-full flex items-center justify-center shadow-md transition-transform hover:scale-110 z-20 cursor-pointer"
                                title="Remove this photo"
                              >
                                <X className="w-3 h-3 stroke-[3]" />
                              </button>
                            </div>
                          );
                        })
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newGalleryInput}
                        onChange={(e) => setNewGalleryInput(e.target.value)}
                        placeholder="Paste image URL (e.g. /vittal/products/airpods-pro-gallery-1.jpg)"
                        className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#061B2B]/20 focus:border-[#061B2B]"
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            addGalleryImage();
                          }
                        }}
                      />
                      <label
                        className="px-3 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer transition-colors flex items-center gap-1 shrink-0"
                        title="Upload Gallery Photo"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) =>
                            handleFileUpload(e, (dataUrl) =>
                              setFormGalleryImages((prev) => [...prev, dataUrl])
                            )
                          }
                        />
                      </label>
                      <button
                        type="button"
                        onClick={addGalleryImage}
                        className="px-4 py-2 bg-orange-50 hover:bg-orange-100 text-[#061B2B] rounded-xl text-xs font-semibold shrink-0 transition-colors"
                      >
                        + Add Image
                      </button>
                    </div>

                    {/* Per-Image Zoom Adjuster */}
                    {(() => {
                      const zoomTargets = Array.from(
                        new Set(
                          [formImage.trim(), ...formGalleryImages.map((u) => u.trim())].filter(Boolean)
                        )
                      );
                      if (zoomTargets.length === 0) return null;
                      return (
                        <div className="mt-4 pt-3 border-t border-slate-200 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-semibold text-slate-700">
                              Per-Image Zoom Adjuster (Storefront Fit)
                            </span>
                            <span className="text-[10px] text-slate-400">
                              100% shows the full uncropped image
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {zoomTargets.map((imgUrl, idx) => {
                              const zoomVal = Number(formImageZooms[imgUrl] ?? 1);
                              return (
                                <div
                                  key={`${imgUrl}-${idx}`}
                                  className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 border border-slate-200"
                                >
                                  <div className="w-14 h-14 rounded-lg bg-white border border-slate-200 overflow-hidden flex items-center justify-center shrink-0 p-1">
                                    <img
                                      src={imgUrl}
                                      alt={`Zoom preview ${idx + 1}`}
                                      style={{ transform: `scale(${zoomVal})` }}
                                      className="w-full h-full object-contain transition-transform duration-150"
                                    />
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center justify-between text-[11px] mb-1">
                                      <span className="font-semibold text-slate-700">
                                        Photo #{idx + 1}
                                      </span>
                                      <span className="font-mono font-semibold text-[#061B2B]">
                                        {Math.round(zoomVal * 100)}%
                                      </span>
                                    </div>
                                    <input
                                      type="range"
                                      min={0.7}
                                      max={2.0}
                                      step={0.05}
                                      value={zoomVal}
                                      onChange={(e) => {
                                        const next = Number(e.target.value);
                                        setFormImageZooms((prev) => ({ ...prev, [imgUrl]: next }));
                                      }}
                                      className="w-full accent-[#061B2B] cursor-pointer"
                                    />
                                    <div className="flex items-center justify-between text-[10px] text-slate-400 mt-0.5">
                                      <span>70%</span>
                                      {zoomVal !== 1 && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setFormImageZooms((prev) => {
                                              const copy = { ...prev };
                                              delete copy[imgUrl];
                                              return copy;
                                            })
                                          }
                                          className="text-[#27AAE1] hover:underline font-semibold cursor-pointer"
                                        >
                                          Reset 100%
                                        </button>
                                      )}
                                      <span>200%</span>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              )}

              {/* ========================================================
                  TAB 4: COLORS & MULTI-ANGLE PHOTOS (WITH FILE UPLOAD & URL)
                 ======================================================== */}
              {activeTab === "colors" && (
                <div className="space-y-4">
                  {/* Master Enable/Disable Bar */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                    <div>
                      <h4 className="font-semibold text-slate-800 text-xs sm:text-sm">
                        Product Color Options & Swatches
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Enable if this product offers selectable color variants. Disable for single-style products with no color choices.
                      </p>
                    </div>

                    <div className="flex items-center gap-2.5 self-start sm:self-auto bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200">
                      <span className={`text-xs font-semibold ${formHasColors ? "text-emerald-700" : "text-slate-500"}`}>
                        {formHasColors ? "Color Options Enabled" : "Colors Disabled"}
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={formHasColors}
                        onClick={() => {
                          setFormHasColors((prev) => {
                            const next = !prev;
                            if (next && formColors.length === 0) {
                              setFormColors([
                                {
                                  name: "Standard",
                                  colorHex: "#3B82F6",
                                  image: formImage || "",
                                  images: formImage ? [formImage] : [],
                                },
                              ]);
                            }
                            return next;
                          });
                        }}
                        className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                          formHasColors ? "bg-emerald-500" : "bg-slate-300"
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                            formHasColors ? "translate-x-5" : "translate-x-0"
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  {!formHasColors ? (
                    <div className="p-8 text-center border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/60">
                      <div className="w-12 h-12 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center mx-auto mb-2.5 text-slate-400">
                        <Palette className="w-6 h-6 text-slate-400" />
                      </div>
                      <h5 className="text-xs sm:text-sm font-semibold text-slate-700">Color Options are Disabled</h5>
                      <p className="text-[11px] text-slate-500 max-w-sm mx-auto mt-1 leading-relaxed">
                        This product is sold as a single style. No color selector, &ldquo;Color: Standard&rdquo; text, or swatch buttons will appear on the live storefront.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setFormHasColors(true);
                          if (formColors.length === 0) {
                            setFormColors([
                              {
                                name: "Standard",
                                colorHex: "#3B82F6",
                                image: formImage || "",
                                images: formImage ? [formImage] : [],
                              },
                            ]);
                          }
                        }}
                        className="mt-3.5 px-3.5 py-1.5 bg-[#27AAE1] hover:bg-[#1D96CA] text-white font-semibold rounded-lg text-xs font-semibold shadow-xs transition-colors"
                      >
                        Enable Color Variants
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-[11px] text-slate-500">
                            Each color variant has its own thumbnail swatch, color dot, and independent multi-angle photo gallery.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={addColorVariant}
                          className="px-3 py-1.5 bg-orange-50 hover:bg-orange-100 text-[#061B2B] rounded-lg text-xs font-semibold flex items-center gap-1 transition-all"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Color Variant</span>
                        </button>
                      </div>

                      {formColors.length === 0 ? (
                        <div className="p-8 text-center border-2 border-dashed border-slate-200 rounded-2xl">
                          <Palette className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                          <p className="text-xs text-slate-500">No color variants added yet.</p>
                          <button
                            type="button"
                            onClick={addColorVariant}
                            className="mt-3 px-3 py-1.5 bg-[#27AAE1] hover:bg-[#1D96CA] text-white font-semibold rounded-lg text-xs font-semibold shadow-sm shadow-[#27AAE1]/20"
                          >
                            Add First Color
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-4">
                      {formColors.map((colorItem, cIdx) => (
                        <div
                          key={cIdx}
                          className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-slate-800 text-xs flex items-center gap-2">
                              <span
                                className="w-4 h-4 rounded-full border border-slate-300 inline-block shadow-xs"
                                style={{ backgroundColor: colorItem.colorHex || "#ccc" }}
                              />
                              Color Variant #{cIdx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeColorVariant(cIdx)}
                              className="text-slate-400 hover:text-rose-600 p-1 rounded transition-colors text-xs flex items-center gap-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Remove Color</span>
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                                Color Name *
                              </label>
                              <input
                                type="text"
                                required
                                value={colorItem.name}
                                onChange={(e) =>
                                  updateColorField(cIdx, "name", e.target.value)
                                }
                                placeholder="e.g. Soft Pink, Pearl White"
                                className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-[#061B2B]/20 focus:border-[#061B2B]"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                                Swatch Hex Code
                              </label>
                              <div className="flex items-center gap-2">
                                <input
                                  type="color"
                                  value={colorItem.colorHex || "#FF7A00"}
                                  onChange={(e) =>
                                    updateColorField(cIdx, "colorHex", e.target.value)
                                  }
                                  className="w-8 h-8 rounded-lg border border-slate-200 cursor-pointer p-0.5"
                                />
                                <input
                                  type="text"
                                  value={colorItem.colorHex || ""}
                                  onChange={(e) =>
                                    updateColorField(cIdx, "colorHex", e.target.value)
                                  }
                                  placeholder="#F9A8D4"
                                  className="flex-1 px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono focus:outline-none focus:ring-2 focus:ring-[#061B2B]/20 focus:border-[#061B2B]"
                                />
                              </div>
                            </div>

                            <div>
                              <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                                Swatch Thumbnail (URL or Upload)
                              </label>
                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={colorItem.image || ""}
                                  onChange={(e) =>
                                    updateColorField(cIdx, "image", e.target.value)
                                  }
                                  placeholder="/products/... or https://..."
                                  className="flex-1 px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-[#061B2B]/20 focus:border-[#061B2B]"
                                />
                                <label
                                  className="p-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg cursor-pointer transition-colors shrink-0"
                                  title="Upload Image File from Computer"
                                >
                                  <Upload className="w-3.5 h-3.5" />
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={(e) =>
                                      handleFileUpload(e, (dataUrl) =>
                                        updateColorField(cIdx, "image", dataUrl)
                                      )
                                    }
                                  />
                                </label>
                                {colorItem.image && (
                                  <img
                                    src={colorItem.image}
                                    alt="Swatch"
                                    className="w-7 h-7 rounded-md object-cover border border-slate-200 shrink-0"
                                    onError={(e) => {
                                      (e.target as any).src =
                                        "https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=800&auto=format&fit=crop";
                                    }}
                                  />
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Angle Photos for this Color */}
                          <div className="pt-2 border-t border-slate-200/80">
                            <div className="flex items-center justify-between mb-1">
                              <label className="block text-[10px] font-semibold text-slate-600">
                                Different Angle Photos for this Color ({colorItem.images?.length || 0} photos)
                              </label>
                              {(colorItem.images?.length || 0) > 1 && (
                                <span className="text-[9px] text-amber-600 font-semibold flex items-center gap-1 bg-amber-50 px-1.5 py-0.5 rounded-full border border-amber-200">
                                  <Move className="w-2.5 h-2.5" />
                                  Drag to reorder
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-2.5 flex-wrap mb-2 p-1.5 bg-slate-50 rounded-xl border border-slate-200 min-h-[68px]">
                              {colorItem.images?.map((angleImg, aIdx) => {
                                const angleKey = `${cIdx}-${aIdx}`;
                                const isDragging = draggedAngleKey === angleKey;
                                const isDragOver = dragOverAngleKey === angleKey;

                                return (
                                  <div
                                    key={aIdx}
                                    draggable
                                    onDragStart={(e) => {
                                      setDraggedAngleKey(angleKey);
                                      e.dataTransfer.setData("text/plain", `${aIdx}`);
                                      e.dataTransfer.effectAllowed = "move";
                                    }}
                                    onDragOver={(e) => {
                                      e.preventDefault();
                                      e.dataTransfer.dropEffect = "move";
                                      if (dragOverAngleKey !== angleKey) setDragOverAngleKey(angleKey);
                                    }}
                                    onDragLeave={() => {
                                      if (dragOverAngleKey === angleKey) setDragOverAngleKey(null);
                                    }}
                                    onDrop={(e) => {
                                      e.preventDefault();
                                      if (draggedAngleKey && draggedAngleKey.startsWith(`${cIdx}-`)) {
                                        const fromAIdx = parseInt(draggedAngleKey.split("-")[1], 10);
                                        if (fromAIdx !== aIdx) {
                                          reorderAnglePhoto(cIdx, fromAIdx, aIdx);
                                        }
                                      }
                                      setDraggedAngleKey(null);
                                      setDragOverAngleKey(null);
                                    }}
                                    onDragEnd={() => {
                                      setDraggedAngleKey(null);
                                      setDragOverAngleKey(null);
                                    }}
                                    className={`relative group w-16 h-16 rounded-xl overflow-visible border bg-white shrink-0 shadow-xs cursor-grab active:cursor-grabbing transition-all select-none ${
                                      isDragging
                                        ? "opacity-30 scale-90 border-dashed border-[#FF7A00]"
                                        : isDragOver
                                        ? "ring-2 ring-[#FF7A00] ring-offset-2 scale-105 border-[#FF7A00]"
                                        : "border-slate-200 hover:border-[#FF7A00]/60 hover:shadow-md"
                                    }`}
                                    title="Click & drag to reorder"
                                  >
                                    <div className="w-full h-full rounded-xl overflow-hidden relative">
                                      <img
                                        src={angleImg}
                                        alt={`Angle ${aIdx + 1}`}
                                        className="w-full h-full object-cover pointer-events-none"
                                        onError={(e) => {
                                          (e.target as any).src =
                                            "https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=800&auto=format&fit=crop";
                                        }}
                                      />
                                      {/* Sequence Badge */}
                                      <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded-md bg-black/75 text-[9px] font-semibold text-white backdrop-blur-xs select-none">
                                        #{aIdx + 1}
                                      </span>

                                      {/* Hover Arrow Reorder Controls */}
                                      <div className="absolute inset-x-0.5 bottom-1 flex items-center justify-between opacity-0 group-hover:opacity-100 transition-opacity z-10">
                                        {aIdx > 0 ? (
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              reorderAnglePhoto(cIdx, aIdx, aIdx - 1);
                                            }}
                                            className="w-3.5 h-3.5 bg-black/80 hover:bg-[#27AAE1] text-white text-white rounded flex items-center justify-center shadow-xs transition-colors cursor-pointer"
                                            title="Move Left"
                                          >
                                            <ChevronLeft className="w-2.5 h-2.5" />
                                          </button>
                                        ) : (
                                          <span />
                                        )}
                                        {aIdx < (colorItem.images?.length || 0) - 1 && (
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              reorderAnglePhoto(cIdx, aIdx, aIdx + 1);
                                            }}
                                            className="w-3.5 h-3.5 bg-black/80 hover:bg-[#27AAE1] text-white text-white rounded flex items-center justify-center shadow-xs transition-colors cursor-pointer"
                                            title="Move Right"
                                          >
                                            <ChevronRight className="w-2.5 h-2.5" />
                                          </button>
                                        )}
                                      </div>
                                    </div>

                                    {/* Small Individual Corner Remove Icon */}
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        removeAnglePhotoFromColor(cIdx, aIdx);
                                      }}
                                      className="absolute -top-1.5 -right-1.5 w-4.5 h-4.5 bg-rose-600 hover:bg-rose-700 text-white rounded-full flex items-center justify-center shadow-md transition-transform hover:scale-110 z-20 cursor-pointer"
                                      title="Remove photo"
                                    >
                                      <X className="w-3 h-3 stroke-[3]" />
                                    </button>
                                  </div>
                                );
                              })}
                            </div>

                            {/* Add Angle Photo input row */}
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                id={`angle-input-${cIdx}`}
                                placeholder="Paste image path / URL (e.g. /vittal/products/dualsense-white.jpg)"
                                className="flex-1 px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-[#061B2B]/20 focus:border-[#061B2B]"
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    const val = (e.target as HTMLInputElement).value;
                                    addAnglePhotoToColor(cIdx, val);
                                    (e.target as HTMLInputElement).value = "";
                                  }
                                }}
                              />
                              <label
                                className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer transition-colors flex items-center gap-1 shrink-0"
                                title="Upload Photo File"
                              >
                                <Upload className="w-3 h-3" />
                                <span>Upload</span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) =>
                                    handleFileUpload(e, (dataUrl) =>
                                      addAnglePhotoToColor(cIdx, dataUrl)
                                    )
                                  }
                                />
                              </label>
                              <button
                                type="button"
                                onClick={() => {
                                  const el = document.getElementById(
                                    `angle-input-${cIdx}`
                                  ) as HTMLInputElement;
                                  if (el && el.value) {
                                    addAnglePhotoToColor(cIdx, el.value);
                                    el.value = "";
                                  }
                                }}
                                className="px-3 py-1.5 bg-orange-50 hover:bg-orange-100 text-[#061B2B] rounded-lg text-xs font-semibold transition-colors shrink-0"
                              >
                                + Add Angle Photo
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}



              {/* ========================================================
                  TAB 5: OVERVIEW & HIGHLIGHTS (SIDEBAR HIGHLIGHTS + SPOTLIGHT + KEY FEATURES)
                 ======================================================== */}
              {activeTab === "overview" && (
                <div className="space-y-5">
                  {/* 1. Sidebar Key Highlights Card (5 Items shown on Right Sidebar) */}
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-slate-200/80 pb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="p-1 rounded-md bg-sky-100 text-[#061B2B]">
                            <Sparkles className="w-3.5 h-3.5 text-[#27AAE1]" />
                          </span>
                          <h4 className="font-semibold text-slate-900 text-xs sm:text-sm">
                            Sidebar Key Highlights Card ({formKeyHighlights.length} points)
                          </h4>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Displayed in the right-hand &ldquo;KEY HIGHLIGHTS&rdquo; card (and below Buy Now on mobile) with icons.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => applyCategoryOverviewPresets(formCategory, formName)}
                          className="px-2.5 py-1 rounded-lg bg-white hover:bg-sky-50 text-[#061B2B] border border-slate-200 text-[11px] font-semibold transition-colors cursor-pointer"
                        >
                          Load {formCategory || "Category"} Preset
                        </button>
                        <button
                          type="button"
                          onClick={addKeyHighlight}
                          className="px-2.5 py-1 rounded-lg bg-[#27AAE1] hover:bg-[#1D96CA] text-white text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Add Highlight</span>
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      {formKeyHighlights.map((hl, idx) => {
                        const IconComp = getHighlightIconComponent(hl.icon);
                        return (
                          <div
                            key={idx}
                            className="flex flex-col sm:flex-row sm:items-center gap-2 p-2.5 rounded-xl bg-white border border-slate-200 shadow-2xs"
                          >
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="w-7 h-7 rounded-lg bg-slate-100 flex items-center justify-center text-[#061B2B] shrink-0">
                                <IconComp className="w-4 h-4" />
                              </span>
                              <select
                                value={hl.icon || "check"}
                                onChange={(e) => updateKeyHighlight(idx, "icon", e.target.value)}
                                className="px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-none focus:border-[#27AAE1]"
                              >
                                {HIGHLIGHT_ICON_OPTIONS.map((opt) => (
                                  <option key={opt.key} value={opt.key}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <input
                              type="text"
                              value={hl.label}
                              onChange={(e) => updateKeyHighlight(idx, "label", e.target.value)}
                              placeholder="e.g. Immersive Haptic Feedback"
                              className="flex-1 px-2.5 py-1.5 bg-slate-50/70 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:border-[#27AAE1]"
                            />

                            <button
                              type="button"
                              onClick={() => removeKeyHighlight(idx)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors self-end sm:self-center shrink-0"
                              title="Remove highlight"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* 2. Overview Spotlight Banner (Shown at top of Overview Section) */}
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3.5">
                    <div>
                      <h4 className="font-semibold text-slate-900 text-xs sm:text-sm">
                        Overview Spotlight Banner
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Large feature spotlight heading, paragraph, and 4 icon pills displayed in the Product Overview section.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Headline Prefix
                        </label>
                        <input
                          type="text"
                          value={formSpotlightTitle}
                          onChange={(e) => setFormSpotlightTitle(e.target.value)}
                          placeholder="e.g. Experience or Bring Gaming"
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold focus:outline-none focus:border-[#27AAE1]"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Highlighted Accent Text (Blue)
                        </label>
                        <input
                          type="text"
                          value={formSpotlightHighlight}
                          onChange={(e) => setFormSpotlightHighlight(e.target.value)}
                          placeholder="e.g. Worlds To Life"
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-[#27AAE1] focus:outline-none focus:border-[#27AAE1]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Overview Spotlight Description
                      </label>
                      <textarea
                        rows={3}
                        value={formSpotlightDesc}
                        onChange={(e) => setFormSpotlightDesc(e.target.value)}
                        placeholder="Provide a compelling overview of performance, build quality, and standout electronics capabilities..."
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:border-[#27AAE1] leading-relaxed"
                      />
                    </div>

                    {/* Whole Overview Feature Image */}
                    <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2.5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-800">
                            Overview Right Image (Whole Image Card)
                          </label>
                          <p className="text-[10px] text-slate-500">
                            Displayed as a clean full image card beside the overview copy. Leave blank to automatically show the product photo.
                          </p>
                        </div>
                        <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg text-[10px] font-semibold shrink-0">
                          <button
                            type="button"
                            onClick={() => setFormSpotlightImageFit("cover")}
                            className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                              formSpotlightImageFit === "cover"
                                ? "bg-white text-[#061B2B] shadow-2xs"
                                : "text-slate-500 hover:text-slate-800"
                            }`}
                          >
                            Fill Frame (Cover)
                          </button>
                          <button
                            type="button"
                            onClick={() => setFormSpotlightImageFit("contain")}
                            className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                              formSpotlightImageFit === "contain"
                                ? "bg-white text-[#061B2B] shadow-2xs"
                                : "text-slate-500 hover:text-slate-800"
                            }`}
                          >
                            Full Fit (Contain)
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={formSpotlightImage}
                          onChange={(e) => setFormSpotlightImage(e.target.value)}
                          placeholder="Paste image URL or upload (optional, falls back to poster photo)"
                          className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:border-[#27AAE1]"
                        />
                        <label
                          className="px-3 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer transition-colors flex items-center gap-1.5 shrink-0"
                          title="Upload Overview Image"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>Upload</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) =>
                              handleFileUpload(e, (url) => setFormSpotlightImage(url))
                            }
                          />
                        </label>
                        {formSpotlightImage && (
                          <button
                            type="button"
                            onClick={() => setFormSpotlightImage("")}
                            className="px-2.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl text-xs font-semibold transition-colors shrink-0 cursor-pointer"
                          >
                            Reset
                          </button>
                        )}
                      </div>

                      {(formSpotlightImage || formImage) && (
                        <div className="w-full max-w-[320px] h-36 rounded-xl bg-white border border-slate-200 overflow-hidden flex items-center justify-center shadow-2xs">
                          <img
                            src={formSpotlightImage || formImage}
                            alt="Overview Image Preview"
                            className={
                              formSpotlightImage && formSpotlightImageFit === "cover"
                                ? "w-full h-full object-cover"
                                : "w-full h-full object-contain p-2"
                            }
                          />
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-2">
                        4 Spotlight Icon Pills (Below Overview Paragraph)
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {formSpotlightPills.map((pill, idx) => {
                          const PillIcon = getHighlightIconComponent(pill.icon);
                          return (
                            <div
                              key={idx}
                              className="flex items-center gap-2 p-2 rounded-xl bg-white border border-slate-200"
                            >
                              <span className="w-7 h-7 rounded-lg bg-slate-100 flex items-center justify-center text-[#061B2B] shrink-0">
                                <PillIcon className="w-4 h-4" />
                              </span>
                              <select
                                value={pill.icon || "zap"}
                                onChange={(e) => updateSpotlightPill(idx, "icon", e.target.value)}
                                className="px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-[11px] font-medium text-slate-700 focus:outline-none"
                              >
                                {HIGHLIGHT_ICON_OPTIONS.map((opt) => (
                                  <option key={opt.key} value={opt.key}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                              <input
                                type="text"
                                value={pill.label}
                                onChange={(e) => updateSpotlightPill(idx, "label", e.target.value)}
                                placeholder={`Pill ${idx + 1} label`}
                                className="flex-1 px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:bg-white focus:outline-none"
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* 3. Key Features & Benefits Checklist (2-Col Checklist under Overview) */}
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h4 className="font-semibold text-slate-900 text-xs sm:text-sm">
                          Key Features &amp; Benefits Checklist ({formFeatures.length} items)
                        </h4>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Shown as a 2-column green-checkmark list directly inside the Overview section on the product page.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setFormFeatures(
                            formKeyHighlights.map((h) => h.label).filter(Boolean)
                          )
                        }
                        className="px-2.5 py-1 rounded-lg bg-white hover:bg-sky-50 text-[#061B2B] border border-slate-200 text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
                      >
                        Copy from Key Highlights
                      </button>
                    </div>

                    {formFeatures.length > 0 && (
                      <div className="space-y-2">
                        {formFeatures.map((feat, fIdx) => (
                          <div
                            key={fIdx}
                            className="flex items-center gap-2 p-2 rounded-xl bg-white border border-slate-200 shadow-2xs"
                          >
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            <input
                              type="text"
                              value={feat}
                              onChange={(e) => updateFeature(fIdx, e.target.value)}
                              placeholder="Enter key feature or benefit..."
                              className="flex-1 px-2 py-1 bg-slate-50/70 border border-slate-200 rounded-lg text-xs text-slate-800 focus:bg-white focus:border-[#27AAE1] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => removeFeature(fIdx)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors shrink-0"
                              title="Remove feature"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newFeatureInput}
                        onChange={(e) => setNewFeatureInput(e.target.value)}
                        placeholder="e.g. Dual USB-C fast charging with pass-through audio"
                        className="flex-1 px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:border-[#27AAE1]"
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            addFeature();
                          }
                        }}
                      />
                      <button
                        type="button"
                        onClick={addFeature}
                        className="px-4 py-2 bg-[#27AAE1] hover:bg-[#1D96CA] text-white font-semibold rounded-xl text-xs shrink-0 transition-colors cursor-pointer"
                      >
                        + Add Feature
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* ========================================================
                  TAB 6: TECHNICAL SPECIFICATIONS & FAQS
                 ======================================================== */}
              {activeTab === "specs" && (
                <div className="space-y-4">
                  {/* General Electronics Metadata */}
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                    <h4 className="font-semibold text-slate-900 text-xs sm:text-sm">
                      Model &amp; Build Details
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Model / Capacity / Storage
                        </label>
                        <input
                          type="text"
                          value={formVolume}
                          onChange={(e) => setFormVolume(e.target.value)}
                          placeholder="e.g. 256GB / USB-C Edition / 44mm"
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:border-[#27AAE1]"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Build Material
                        </label>
                        <input
                          type="text"
                          value={formMaterial}
                          onChange={(e) => setFormMaterial(e.target.value)}
                          placeholder="e.g. Aerospace Aluminum, Matte Polycarbonate"
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:border-[#27AAE1]"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Technical Specifications (2-Col Spec Table on Product Page) */}
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h4 className="font-semibold text-slate-900 text-xs sm:text-sm">
                          Technical Specifications ({formSpecs.length} rows + Brand)
                        </h4>
                        <p className="text-[10px] text-slate-500">
                          Shown in the 2-column &ldquo;Technical Specifications&rdquo; table on the product page. Brand from Basic Info syncs automatically.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-semibold text-slate-500 mr-1">Quick Add Row:</span>
                      {COMMON_SPEC_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => addSpec(preset)}
                          className="px-2 py-0.5 rounded-md bg-white hover:bg-sky-50 border border-slate-200 hover:border-[#27AAE1] text-[10px] font-semibold text-slate-700 transition-colors cursor-pointer"
                        >
                          + {preset}
                        </button>
                      ))}
                    </div>

                    <div className="space-y-2">
                      {formSpecs.map((s, idx) => (
                        <div
                          key={idx}
                          className="flex items-center gap-2 p-2 rounded-xl bg-white border border-slate-200 shadow-2xs"
                        >
                          <input
                            type="text"
                            value={s.key}
                            onChange={(e) => updateSpecKey(idx, e.target.value)}
                            placeholder="Spec Name (e.g. Connectivity)"
                            className="w-1/3 px-2.5 py-1.5 bg-slate-50/70 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 focus:bg-white focus:border-[#27AAE1] focus:outline-none"
                          />
                          <input
                            type="text"
                            value={s.val}
                            onChange={(e) => updateSpecVal(idx, e.target.value)}
                            placeholder="Spec Value (e.g. Bluetooth 5.3 & USB-C)"
                            className="flex-1 px-2.5 py-1.5 bg-slate-50/70 border border-slate-200 rounded-lg text-xs text-slate-700 focus:bg-white focus:border-[#27AAE1] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => removeSpec(idx)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors shrink-0"
                            title="Delete this spec row"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>

                    <div className="p-3 rounded-xl bg-white border border-slate-200/90 space-y-2">
                      <span className="text-[11px] font-semibold text-slate-700 block">
                        + Add Custom Technical Specification
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          placeholder="Spec Name (e.g. Battery Life)"
                          value={newSpecKey}
                          onChange={(e) => setNewSpecKey(e.target.value)}
                          className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#27AAE1]"
                        />
                        <input
                          type="text"
                          placeholder="Spec Value (e.g. Up to 20 Hours)"
                          value={newSpecVal}
                          onChange={(e) => setNewSpecVal(e.target.value)}
                          className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#27AAE1]"
                        />
                        <button
                          type="button"
                          onClick={() => addSpec()}
                          className="px-3 py-1.5 bg-[#27AAE1] hover:bg-[#1D96CA] text-white font-semibold rounded-xl text-xs transition-colors cursor-pointer"
                        >
                          + Add Spec Row
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Product FAQs (Questions & Answers Accordion on Product Page) */}
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h4 className="font-semibold text-slate-900 text-xs sm:text-sm">
                          Frequently Asked Questions ({formFaqs.length} items)
                        </h4>
                        <p className="text-[10px] text-slate-500">
                          Rendered inside the Questions &amp; Answers accordion on the product page.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setFormFaqs(DEFAULT_PRODUCT_FAQS.map((f) => ({ ...f })))}
                        className="px-2.5 py-1 rounded-lg bg-white hover:bg-sky-50 text-[#061B2B] border border-slate-200 text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
                      >
                        Reset to Vittal Defaults
                      </button>
                    </div>

                    <div className="space-y-2.5">
                      {formFaqs.map((faq, fIdx) => (
                        <div
                          key={fIdx}
                          className="p-3 rounded-xl bg-white border border-slate-200 space-y-2 shadow-2xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-semibold text-[#27AAE1] uppercase tracking-wider">
                              FAQ #{fIdx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeFaqItem(fIdx)}
                              className="p-1 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors"
                              title="Remove FAQ"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <input
                            type="text"
                            value={faq.q}
                            onChange={(e) => updateFaq(fIdx, "q", e.target.value)}
                            placeholder="Question..."
                            className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:bg-white focus:outline-none focus:border-[#27AAE1]"
                          />
                          <textarea
                            rows={2}
                            value={faq.a}
                            onChange={(e) => updateFaq(fIdx, "a", e.target.value)}
                            placeholder="Answer..."
                            className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600 focus:bg-white focus:outline-none focus:border-[#27AAE1]"
                          />
                        </div>
                      ))}
                    </div>

                    <div className="p-3 rounded-xl bg-white border border-slate-200/90 space-y-2">
                      <span className="text-[11px] font-semibold text-slate-700 block">
                        + Add New FAQ Item
                      </span>
                      <input
                        type="text"
                        value={newFaqQ}
                        onChange={(e) => setNewFaqQ(e.target.value)}
                        placeholder="Question (e.g. Does this support fast charging?)"
                        className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#27AAE1]"
                      />
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={newFaqA}
                          onChange={(e) => setNewFaqA(e.target.value)}
                          placeholder="Answer..."
                          className="flex-1 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#27AAE1]"
                        />
                        <button
                          type="button"
                          onClick={addFaqItem}
                          className="px-4 py-1.5 bg-[#27AAE1] hover:bg-[#1D96CA] text-white font-semibold rounded-xl text-xs shrink-0 transition-colors cursor-pointer"
                        >
                          + Add FAQ
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Real Reviews & Social Proof Auto-Sync Notice */}
                  <div className="p-4 rounded-2xl bg-sky-50/70 border border-sky-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#27AAE1]/15 text-[#061B2B] flex items-center justify-center shrink-0">
                        <Star className="w-5 h-5 fill-amber-400 text-amber-400" />
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-slate-800">
                          Ratings &amp; Reviews are Live &amp; Auto-Synced
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Product ratings &amp; review counts calculate automatically from verified reviews in Social Proof (showing 0.0 / 0 Reviews when none exist).
                        </p>
                      </div>
                    </div>
                    <Link
                      href="/admin/reviews"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:border-[#27AAE1] text-xs font-semibold text-slate-700 hover:text-[#061B2B] shrink-0 transition-colors shadow-xs"
                    >
                      <span>Manage Reviews</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {/* 4. Pinned Sticky Footer (shrink-0) - Step Navigation & Create/Update */}
            <div className="p-4 border-t border-slate-200 bg-slate-50/95 flex items-center justify-between shrink-0 gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowModal(false);
                    setEditingProduct(null);
                  }}
                  className="px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl font-semibold text-xs transition-colors"
                >
                  Cancel
                </button>

                {activeTab !== "basic" && (
                  <button
                    type="button"
                    onClick={handlePrevTab}
                    className="px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl font-semibold text-xs transition-colors flex items-center gap-1.5"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Back</span>
                  </button>
                )}
              </div>

              <div className="text-[11px] font-medium text-slate-500 hidden sm:flex items-center gap-1.5">
                <span className="font-semibold text-slate-700">
                  Step {FORM_TABS_LIST.indexOf(activeTab) + 1} of {FORM_TABS_LIST.length}:
                </span>
                <span>
                  {activeTab === "basic" && "Basic Info"}
                  {activeTab === "pricing" && "Pricing & Stock"}
                  {activeTab === "media" && "Poster & Gallery"}
                  {activeTab === "colors" && "Colors & Multi-Angle Photos"}
                  {activeTab === "overview" && "Overview & Highlights"}
                  {activeTab === "specs" && "Specs & FAQs"}
                </span>
              </div>

              <div className="flex items-center gap-2.5">
                {editingProduct && activeTab !== "specs" && (
                  <button
                    key="btn-step-save-changes-early"
                    type="button"
                    onClick={(e) => handleSaveProduct(e)}
                    disabled={isSubmitting}
                    className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white rounded-xl font-semibold text-xs transition-all shadow-sm shadow-emerald-600/25 flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {isSubmitting ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Saving...</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Save Changes</span>
                      </>
                    )}
                  </button>
                )}

                {activeTab !== "specs" ? (
                  <button
                    key={`btn-step-${activeTab}`}
                    type="button"
                    onClick={(e) => handleNextTab(e)}
                    className="px-6 py-2.5 bg-[#27AAE1] hover:bg-[#1D96CA] text-white font-semibold rounded-xl font-semibold text-xs transition-all shadow-sm shadow-[#27AAE1]/20 flex items-center gap-2 active:scale-[0.98]"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    key="btn-step-create-submit"
                    type="button"
                    onClick={(e) => handleSaveProduct(e)}
                    disabled={isSubmitting}
                    className="px-6 py-2.5 bg-[#27AAE1] hover:bg-[#1D96CA] text-white font-semibold rounded-xl font-semibold text-xs transition-all shadow-sm shadow-[#27AAE1]/20 flex items-center gap-2 disabled:opacity-50 active:scale-[0.98]"
                  >
                    {isSubmitting ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Saving to Cloudflare D1...</span>
                      </>
                    ) : (
                      <span>{editingProduct ? "Update Product" : "Create Product"}</span>
                    )}
                  </button>
                )}
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmProduct && (
        <div
          data-lenis-prevent="true"
          onWheel={(e) => e.stopPropagation()}
          style={{ overscrollBehavior: "contain" }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm"
        >
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[92vh] overflow-y-auto overscroll-contain">
            <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>

            <div className="text-center">
              <h3 className="font-semibold text-slate-900 text-base">Delete Product?</h3>
              <p className="text-xs text-slate-500 mt-1">
                Are you sure you want to remove{" "}
                <span className="font-semibold text-slate-800">
                  {deleteConfirmProduct.name}
                </span>{" "}
                from the store catalog?
              </p>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmProduct(null)}
                className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDeleteProduct(deleteConfirmProduct.id)}
                className="flex-1 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-semibold text-xs"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
