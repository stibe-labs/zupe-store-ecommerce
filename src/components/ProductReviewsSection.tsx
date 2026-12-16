"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Star,
  CheckCircle2,
  Camera,
  ThumbsUp,
  X,
  MessageSquare,
  Sparkles,
  ChevronDown,
  Upload,
  ArrowRight,
  Loader2,
  ImageIcon,
} from "lucide-react";
import { ProductReview } from "@/lib/reviewStore";
import { useAuth } from "@/context/AuthContext";

interface ProductReviewsSectionProps {
  productId: string;
  productSlug?: string;
  productName: string;
  productImage?: string;
  fallbackRating?: number;
  fallbackReviewCount?: number;
  onStatsChange?: (stats: { averageRating: number; totalReviews: number; recommendPercentage?: number }) => void;
}

export function ProductReviewsSection({
  productId,
  productSlug,
  productName,
  productImage,
  fallbackRating = 0,
  fallbackReviewCount = 0,
  onStatsChange,
}: ProductReviewsSectionProps) {
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    averageRating: fallbackReviewCount > 0 ? fallbackRating : 0,
    totalReviews: 0,
    recommendPercentage: 0,
    ratingCounts: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 } as Record<number, number>,
    ratingPercentages: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 } as Record<number, number>,
    customerPhotos: [] as string[],
  });

  const [activeFilter, setActiveFilter] = useState<"all" | "photos" | "5" | "4" | "3">("all");
  const [sortBy, setSortBy] = useState<"newest" | "highest" | "helpful">("newest");
  const [showAllReviews, setShowAllReviews] = useState(false);
  const [lightboxData, setLightboxData] = useState<{ image: string; review?: ProductReview } | null>(null);

  // Write Review Modal state (anyone can review & rate)
  const { user } = useAuth();
  const [writeModalOpen, setWriteModalOpen] = useState(false);
  const [checkingEligibility, setCheckingEligibility] = useState(false);
  const [verifiedOrder, setVerifiedOrder] = useState<{
    orderId: string;
    customerName?: string;
    customerEmail?: string;
  } | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [formRating, setFormRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [formTitle, setFormTitle] = useState("");
  const [formComment, setFormComment] = useState("");
  const [formName, setFormName] = useState("");
  const [formPhotos, setFormPhotos] = useState<string[]>([]);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [votedHelpful, setVotedHelpful] = useState<Set<string>>(new Set());

  // Freeze background scrolling when review modal is open
  useEffect(() => {
    if (writeModalOpen) {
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
  }, [writeModalOpen]);

  const fetchReviews = async () => {
    try {
      const slugParam = productSlug ? `&productSlug=${encodeURIComponent(productSlug)}` : "";
      const res = await fetch(`/api/reviews?productId=${encodeURIComponent(productId)}${slugParam}&_t=${Date.now()}`);
      const data = await res.json();
      if (data.success) {
        setReviews(data.reviews || []);
        if (data.stats) {
          setStats({
            averageRating: Number(data.stats.averageRating) || 0,
            totalReviews: Number(data.stats.totalReviews) || 0,
            recommendPercentage: Number(data.stats.recommendPercentage) || 0,
            ratingCounts: data.stats.ratingCounts || { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
            ratingPercentages: data.stats.ratingPercentages || { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
            customerPhotos: Array.isArray(data.stats.customerPhotos) ? data.stats.customerPhotos : [],
          });
          onStatsChange?.({
            averageRating: Number(data.stats.averageRating) || 0,
            totalReviews: Number(data.stats.totalReviews) || 0,
            recommendPercentage: Number(data.stats.recommendPercentage) || 0,
          });
        }
      }
    } catch (err) {
      console.warn("Failed to fetch product reviews:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (productId) {
      fetchReviews();
    }
  }, [productId]);

  // Lock background scroll when review modal or lightbox is open
  useEffect(() => {
    if (writeModalOpen || Boolean(lightboxData)) {
      document.body.classList.add("modal-open");
      document.documentElement.classList.add("modal-open");
      const prevBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.classList.remove("modal-open");
        document.documentElement.classList.remove("modal-open");
        document.body.style.overflow = prevBodyOverflow;
      };
    }
  }, [writeModalOpen, lightboxData]);

  // Handle local photo uploads (converts files to base64 Data URLs)
  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    Array.from(files).forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (reader.result) {
          setFormPhotos((prev) => [...prev, reader.result as string]);
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const removePhoto = (idx: number) => {
    setFormPhotos((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleOpenWriteReview = async () => {
    // 1. If user is logged in, auto-fill name and check if they have a verified order in the background
    if (user) {
      if (user.name && !formName) {
        setFormName(user.name);
      } else if (!formName && user.email) {
        const emailName = user.email.split("@")[0];
        setFormName(emailName.charAt(0).toUpperCase() + emailName.slice(1));
      }

      // If not yet verified in this session, try to attach their orderId
      if (!verifiedOrder) {
        try {
          const query = new URLSearchParams({
            productId,
            productName: productName || "",
            email: user.email || "",
            phone: user.phone || "",
          });

          const res = await fetch(`/api/reviews/verify-buyer?${query.toString()}`);
          const data = await res.json();

          if (data.success && data.isVerified) {
            setVerifiedOrder({
              orderId: data.orderId,
              customerName: data.customerName || user.name || "",
              customerEmail: data.customerEmail || user.email || "",
            });
            if (data.customerName || user.name) {
              setFormName(data.customerName || user.name || "");
            }
          }
        } catch (err) {
          console.warn("Could not check buyer verification:", err);
        }
      }
    }

    // 2. Everyone can rate and review! Smoothly open review form without any gating popup
    setWriteModalOpen(true);
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formComment.trim()) return;

    setSubmitting(true);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId,
          orderId: verifiedOrder?.orderId,
          userName: formName.trim() || verifiedOrder?.customerName || user?.name || "Customer",
          userEmail: verifiedOrder?.customerEmail || user?.email,
          rating: formRating,
          title: formTitle.trim(),
          comment: formComment.trim(),
          images: formPhotos,
          verifiedPurchase: true,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setSubmitSuccess(true);
        // Refresh reviews list
        await fetchReviews();
        setTimeout(() => {
          setWriteModalOpen(false);
          setSubmitSuccess(false);
          setFormTitle("");
          setFormComment("");
          setFormPhotos([]);
          setFormRating(5);
        }, 1800);
      }
    } catch (err) {
      console.error("Failed to submit review:", err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleHelpfulClick = async (reviewId: string) => {
    if (votedHelpful.has(reviewId)) return;
    setVotedHelpful((prev) => new Set(prev).add(reviewId));

    // Optimistically update review helpful count in state
    setReviews((prev) =>
      prev.map((r) => (r.id === reviewId ? { ...r, helpfulCount: (r.helpfulCount || 0) + 1 } : r))
    );

    try {
      await fetch("/api/reviews", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reviewId, action: "helpful" }),
      });
    } catch {}
  };

  // Filter & Sort reviews
  const filteredReviews = reviews.filter((r) => {
    if (activeFilter === "photos") return r.images && r.images.length > 0;
    if (activeFilter === "5") return Math.round(r.rating) === 5;
    if (activeFilter === "4") return Math.round(r.rating) === 4;
    if (activeFilter === "3") return Math.round(r.rating) <= 3;
    return true;
  });

  const sortedReviews = [...filteredReviews].sort((a, b) => {
    if (sortBy === "highest") return b.rating - a.rating;
    if (sortBy === "helpful") return (b.helpfulCount || 0) - (a.helpfulCount || 0);
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  const hasLiveReviews = stats.totalReviews > 0 || reviews.length > 0;
  const displayTotal = hasLiveReviews ? stats.totalReviews : (fallbackReviewCount || 0);
  const displayAverage = hasLiveReviews
    ? stats.averageRating
    : (displayTotal > 0 ? fallbackRating : 0);

  // Live recommend percentage (synced with reviews rating >= 4)
  return (
    <div id="reviews" className="w-full">
      <div className="w-full">
        {/* Section Header */}
        <div className="mb-4 sm:mb-6">
          <h2 className="text-xl sm:text-2xl md:text-3xl font-bold text-[#111111] tracking-tight">
            Customer Reviews &amp; Ratings
          </h2>
        </div>

        {displayTotal === 0 ? (
          <div className="text-center py-10 px-4 bg-neutral-50/80 rounded-2xl border border-neutral-200/70 my-4">
            <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-500 mx-auto flex items-center justify-center mb-3">
              <Star className="w-6 h-6 fill-current text-amber-400" />
            </div>
            <h3 className="text-base sm:text-lg font-bold text-neutral-900 mb-1">
              No reviews yet for {productName}
            </h3>
            <p className="text-xs sm:text-sm text-neutral-500 max-w-md mx-auto mb-5">
              Be the first verified customer to share your thoughts, ratings, and unboxing photos!
            </p>
            <button
              onClick={handleOpenWriteReview}
              disabled={checkingEligibility}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#111111] text-white text-xs sm:text-sm font-bold hover:bg-[#0B5D44] transition-all cursor-pointer shadow-sm disabled:opacity-60"
            >
              <Star className="w-4 h-4 fill-current text-amber-400" />
              <span>Write the First Review</span>
            </button>
          </div>
        ) : (
          <>
            {/* Rating Breakdown Summary (Clean borderless side-by-side layout) */}
            <div className="flex flex-row items-center gap-4 sm:gap-8 md:gap-12 mb-6 sm:mb-8 py-1">
              {/* Compact Score Column (Left side beside stars lines) */}
              <div className="shrink-0 flex flex-col items-center sm:items-start text-center sm:text-left justify-center pr-2 sm:pr-8 sm:border-r sm:border-neutral-200">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-3xl sm:text-4xl md:text-5xl font-black text-neutral-950 tracking-tight">
                    {displayAverage.toFixed(1)}
                  </span>
                  <span className="text-xs sm:text-sm font-bold text-neutral-400">/ 5.0</span>
                </div>
                <div className="flex items-center gap-0.5 sm:gap-1 my-1.5 text-amber-400">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star
                      key={star}
                      className={`w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current ${
                        star <= Math.round(displayAverage) ? "text-amber-400" : "text-neutral-200"
                      }`}
                    />
                  ))}
                </div>
                <span className="text-[10px] sm:text-xs font-medium text-neutral-500 whitespace-nowrap">
                  {`Based on ${displayTotal.toLocaleString()} ${displayTotal === 1 ? "review" : "reviews"}`}
                </span>
              </div>

              {/* Compact Progress Bars Column (Beside score on right) */}
              <div className="flex-1 min-w-0 space-y-1.5 sm:space-y-2">
                {[5, 4, 3, 2, 1].map((star) => {
                  const pct = stats.ratingPercentages[star] || 0;
                  const count = stats.ratingCounts[star] || 0;
                  return (
                    <div key={star} className="flex items-center gap-2 sm:gap-3 text-xs">
                      <div className="flex items-center gap-0.5 w-6 sm:w-8 text-neutral-700 font-bold justify-end text-[11px] sm:text-xs shrink-0">
                        <span>{star}</span>
                        <Star className="w-2.5 h-2.5 sm:w-3 sm:h-3 fill-current text-amber-400 shrink-0" />
                      </div>
                      <div className="flex-1 h-2 sm:h-2.5 rounded-full bg-neutral-100 overflow-hidden relative">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#10B981] to-[#0B5D44] transition-all duration-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="w-10 sm:w-16 text-right font-mono font-bold text-neutral-500 text-[10px] sm:text-[11px] shrink-0">
                        {pct}% <span className="text-neutral-400 font-normal hidden sm:inline">({count})</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Write a Customer Review Button */}
            <div className="flex justify-center sm:justify-end mb-8">
              <button
                onClick={handleOpenWriteReview}
                disabled={checkingEligibility}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-[#111111] text-white text-xs sm:text-sm font-bold hover:bg-[#0B5D44] transition-all shadow-sm cursor-pointer disabled:opacity-60"
              >
                {checkingEligibility ? (
                  <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                ) : (
                  <Star className="w-4 h-4 fill-current text-amber-400" />
                )}
                <span>Write a Customer Review</span>
              </button>
            </div>
          </>
        )}

        {/* Customer Uploaded Photos Gallery (if any exist) */}
        {stats.customerPhotos.length > 0 && (
          <div className="mb-8">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-2 mb-3.5">
              <div className="flex items-center gap-2">
                <Camera className="w-4 h-4 sm:w-5 sm:h-5 text-[#0B5D44] shrink-0" />
                <h3 className="text-sm sm:text-base font-bold text-gray-900">
                  Customer Photos &amp; Unboxing ({stats.customerPhotos.length})
                </h3>
              </div>
              <span className="text-[11px] sm:text-xs text-gray-400 font-medium">
                Click any photo to zoom &amp; read review
              </span>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3 overflow-x-auto pb-2 scrollbar-none">
              {stats.customerPhotos.map((photoUrl, idx) => {
                const matchingReview = reviews.find((r) => r.images?.includes(photoUrl));
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setLightboxData({ image: photoUrl, review: matchingReview })}
                    className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden shrink-0 border border-gray-200 group hover:ring-2 hover:ring-[#0B5D44] transition-all shadow-xs cursor-pointer bg-white"
                  >
                    <Image
                      src={photoUrl}
                      alt={`Customer photo ${idx + 1}`}
                      fill
                      className="object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-xs font-bold">
                      Zoom
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Filter and Sort Toolbar & Reviews List */}
        {displayTotal > 0 && (
          <>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-gray-200 mb-6">
              {/* Filter Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none w-full sm:w-auto -mx-0.5 px-0.5">
                <button
                  onClick={() => setActiveFilter("all")}
                  className={`px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-full text-[11px] sm:text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    activeFilter === "all"
                      ? "bg-[#111111] text-white shadow-xs"
                      : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                  }`}
                >
                  All Reviews ({reviews.length})
                </button>
                {stats.customerPhotos.length > 0 && (
                  <button
                    onClick={() => setActiveFilter("photos")}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-full text-[11px] sm:text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                      activeFilter === "photos"
                        ? "bg-[#0B5D44] text-white shadow-xs"
                        : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                    }`}
                  >
                    <Camera className="w-3 h-3 shrink-0" />
                    <span>With Photos ({reviews.filter((r) => r.images && r.images.length > 0).length})</span>
                  </button>
                )}
                <button
                  onClick={() => setActiveFilter("5")}
                  className={`px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-full text-[11px] sm:text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    activeFilter === "5"
                      ? "bg-[#111111] text-white shadow-xs"
                      : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                  }`}
                >
                  5 Stars ({stats.ratingCounts[5] || 0})
                </button>
                <button
                  onClick={() => setActiveFilter("4")}
                  className={`px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-full text-[11px] sm:text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    activeFilter === "4"
                      ? "bg-[#111111] text-white shadow-xs"
                      : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                  }`}
                >
                  4 Stars ({stats.ratingCounts[4] || 0})
                </button>
              </div>

              {/* Sort Selector */}
              <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-gray-500 self-end sm:self-auto shrink-0">
                <span>Sort by:</span>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  aria-label="Sort customer reviews"
                  className="bg-white border border-gray-200 rounded-lg sm:rounded-xl px-2 py-0.5 sm:px-2.5 sm:py-1 text-[11px] sm:text-xs font-bold text-gray-800 focus:outline-none focus:border-[#0B5D44] cursor-pointer"
                >
                  <option value="newest">Newest First</option>
                  <option value="highest">Highest Rating</option>
                  <option value="helpful">Most Helpful</option>
                </select>
              </div>
            </div>

            {/* Reviews List */}
            {sortedReviews.length === 0 ? (
              <div className="p-12 text-center rounded-3xl bg-white border border-gray-100">
                <MessageSquare className="w-10 h-10 text-gray-300 mx-auto mb-2" />
                <h4 className="text-base font-bold text-gray-800">No reviews found for this filter</h4>
                <p className="text-xs text-gray-500 mt-1 mb-4">Try clearing the star or photo filters above.</p>
                <button
                  onClick={() => setActiveFilter("all")}
                  className="px-5 py-2 rounded-full bg-[#111111] text-white text-xs font-bold hover:bg-[#0B5D44] cursor-pointer transition-all"
                >
                  Show All Reviews
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {(showAllReviews ? sortedReviews : sortedReviews.slice(0, 4)).map((rev) => (
                  <div
                    key={rev.id}
                    className="p-6 rounded-3xl bg-white border border-gray-100 shadow-xs hover:shadow-md transition-shadow"
                  >
                    {/* Header: User Info + Rating + Verified Badge */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                      <div className="flex items-center gap-3">
                        {/* User Avatar Circle with Initials */}
                        <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-orange-100 to-amber-200 text-amber-800 font-extrabold flex items-center justify-center text-sm shadow-xs shrink-0">
                          {rev.userName ? rev.userName.charAt(0).toUpperCase() : "U"}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm text-gray-900">{rev.userName}</span>
                            {rev.verifiedPurchase && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Verified Buyer
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-gray-400">
                            {new Date(rev.createdAt).toLocaleDateString("en-IN", {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })}
                          </span>
                        </div>
                      </div>

                      {/* Stars */}
                      <div className="flex items-center gap-0.5 text-amber-400">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Star
                            key={star}
                            className={`w-4 h-4 fill-current ${
                              star <= rev.rating ? "text-amber-400" : "text-gray-200"
                            }`}
                          />
                        ))}
                      </div>
                    </div>

                    {/* Review Title & Comment */}
                    {rev.title && (
                      <h4 className="font-extrabold text-sm text-gray-900 mb-1.5">{rev.title}</h4>
                    )}
                    <p className="text-xs sm:text-sm text-gray-700 leading-relaxed">{rev.comment}</p>

                    {/* Uploaded Photos Thumbnails */}
                    {rev.images && rev.images.length > 0 && (
                      <div className="mt-3.5 flex flex-wrap gap-2.5">
                        {rev.images.map((imgUrl, imgIdx) => (
                          <button
                            key={imgIdx}
                            type="button"
                            onClick={() => setLightboxData({ image: imgUrl, review: rev })}
                            className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden border border-gray-200 hover:ring-2 hover:ring-[#0B5D44] transition-all cursor-pointer shadow-xs"
                          >
                            <Image
                              src={imgUrl}
                              alt="Customer product photo"
                              fill
                              className="object-cover"
                            />
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Helpful voting footer */}
                    <div className="mt-4 pt-3 border-t border-gray-50 flex items-center justify-between text-xs text-gray-500">
                      <button
                        type="button"
                        onClick={() => handleHelpfulClick(rev.id)}
                        disabled={votedHelpful.has(rev.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                          votedHelpful.has(rev.id)
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                        }`}
                      >
                        <ThumbsUp className="w-3 h-3" />
                        <span>Helpful ({rev.helpfulCount || 0})</span>
                      </button>

                      {rev.verifiedPurchase && (
                        <span className="text-[11px] text-gray-400">Verified Purchase</span>
                      )}
                    </div>
                  </div>
                ))}

                {sortedReviews.length > 4 && (
                  <div className="pt-2 flex justify-center">
                    <button
                      type="button"
                      onClick={() => setShowAllReviews((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white border border-gray-200 text-xs font-bold text-gray-800 hover:bg-gray-50 hover:border-gray-300 shadow-xs transition-all cursor-pointer"
                    >
                      <span>
                        {showAllReviews
                          ? "Show Less Reviews"
                          : `Show More Reviews (${sortedReviews.length - 4} more)`}
                      </span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform ${
                          showAllReviews ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>



      {/* ========================================================
          MODAL: WRITE A CUSTOMER REVIEW
         ======================================================== */}
      {writeModalOpen && (
        <div 
          data-lenis-prevent
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setWriteModalOpen(false);
          }}
        >
          <div 
            data-lenis-prevent
            className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] flex flex-col min-h-0 overflow-hidden shadow-2xl animate-scaleIn"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between shrink-0 bg-white">
              <div>
                <h3 className="text-base font-bold text-gray-900">Write a Product Review</h3>
                <p className="text-xs text-gray-500">Share your experience with verified Vittal Lifestyle shoppers</p>
              </div>
              <button
                onClick={() => setWriteModalOpen(false)}
                className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form 
              onSubmit={handleSubmitReview} 
              data-lenis-prevent
              className="p-6 overflow-y-auto min-h-0 overscroll-contain space-y-4 flex-1"
              style={{ WebkitOverflowScrolling: "touch" }}
            >
              {submitSuccess ? (
                <div className="py-12 text-center space-y-3">
                  <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>
                  <h4 className="text-lg font-bold text-gray-900">Thank You for Your Feedback!</h4>
                  <p className="text-xs text-gray-500 max-w-xs mx-auto">
                    Your review and photos are now published live on this product's page.
                  </p>
                </div>
              ) : (
                <>
                  {/* Product Mini Header */}
                  <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-2xl border border-gray-100">
                    {productImage && (
                      <div className="relative w-12 h-12 rounded-xl overflow-hidden bg-white border border-gray-200 shrink-0">
                        <Image src={productImage} alt={productName} fill className="object-cover" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-gray-900 truncate">{productName}</p>
                      <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Verified Purchase
                      </span>
                    </div>
                  </div>

                  {/* Rating Selector */}
                  <div className="text-center py-2 bg-amber-50/50 rounded-2xl border border-amber-100/80">
                    <label className="block text-xs font-bold text-gray-700 mb-1.5">
                      Your Overall Rating *
                    </label>
                    <div className="flex items-center justify-center gap-2">
                      {[1, 2, 3, 4, 5].map((star) => {
                        const activeStar = (hoverRating || formRating) >= star;
                        return (
                          <button
                            key={star}
                            type="button"
                            onMouseEnter={() => setHoverRating(star)}
                            onMouseLeave={() => setHoverRating(0)}
                            onClick={() => setFormRating(star)}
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
                    <span className="text-[11px] font-bold text-amber-700 mt-1 block">
                      {formRating === 5
                        ? "5 - Excellent / Loved it! ⭐⭐⭐⭐⭐"
                        : formRating === 4
                        ? "4 - Very Good / High Quality ⭐⭐⭐⭐"
                        : formRating === 3
                        ? "3 - Average ⭐⭐⭐"
                        : formRating === 2
                        ? "2 - Below Average ⭐⭐"
                        : "1 - Poor ⭐"}
                    </span>
                  </div>

                  {/* Review Title */}
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      Review Headline / Title
                    </label>
                    <input
                      type="text"
                      value={formTitle}
                      onChange={(e) => setFormTitle(e.target.value)}
                      placeholder="e.g. Stunning design and fast delivery!"
                      className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-900 focus:outline-none focus:border-[#0B5D44]"
                    />
                  </div>

                  {/* Detailed Comment */}
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      Detailed Review *
                    </label>
                    <textarea
                      required
                      rows={3}
                      value={formComment}
                      onChange={(e) => setFormComment(e.target.value)}
                      placeholder="What did you love about the product? Mention quality, packaging, finish, or functionality..."
                      className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 focus:outline-none focus:border-[#0B5D44]"
                    />
                  </div>

                  {/* Customer Photo Upload */}
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      Upload Photos & Images (Optional)
                    </label>
                    <label className="cursor-pointer border-2 border-dashed border-gray-200 hover:border-[#0B5D44] bg-gray-50 hover:bg-lime-50/40 rounded-2xl p-4 flex flex-col items-center justify-center transition-all">
                      <Camera className="w-6 h-6 text-gray-400 mb-1" />
                      <span className="text-xs font-bold text-gray-700">Click to upload product pictures</span>
                      <span className="text-[10px] text-gray-400">Supports PNG, JPG, WebP</span>
                      <input
                        type="file"
                        multiple
                        accept="image/*"
                        className="hidden"
                        onChange={handlePhotoUpload}
                      />
                    </label>

                    {/* Image previews */}
                    {formPhotos.length > 0 && (
                      <div className="flex flex-wrap gap-2 mt-2.5">
                        {formPhotos.map((photo, i) => (
                          <div
                            key={i}
                            className="relative w-16 h-16 rounded-xl overflow-hidden border border-gray-200 group"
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

                  {/* Reviewer Name */}
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      Your Name
                    </label>
                    <input
                      type="text"
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      placeholder="e.g. Rahul M."
                      className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-900 focus:outline-none focus:border-[#0B5D44]"
                    />
                  </div>

                  <div className="pt-2 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setWriteModalOpen(false)}
                      className="px-4 py-2 rounded-xl text-xs font-bold text-gray-600 hover:bg-gray-100 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submitting || !formComment.trim()}
                      className="px-6 py-2.5 rounded-full text-xs font-bold text-white bg-[#0B5D44] hover:bg-[#0B5D44] disabled:opacity-50 transition-all cursor-pointer shadow-sm"
                    >
                      {submitting ? "Publishing Review..." : "Submit Review"}
                    </button>
                  </div>
                </>
              )}
            </form>
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL: CUSTOMER PHOTO LIGHTBOX
         ======================================================== */}
      {lightboxData && (
        <div
          data-lenis-prevent
          onClick={(e) => {
            if (e.target === e.currentTarget) setLightboxData(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-fadeIn"
        >
          <div
            data-lenis-prevent
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-2xl w-full bg-white border border-gray-100 rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]"
          >
            <button
              onClick={() => setLightboxData(null)}
              className="absolute top-3.5 right-3.5 z-20 p-2 rounded-full bg-white/90 text-gray-700 hover:bg-white border border-gray-200 shadow-md transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Photo */}
            <div className="relative w-full h-80 sm:h-96 bg-gray-50 flex items-center justify-center">
              <img
                src={lightboxData.image}
                alt="Enlarged customer photo"
                className="max-w-full max-h-full object-contain"
              />
            </div>

            {/* Review Details below photo */}
            {lightboxData.review && (
              <div className="p-5 bg-white text-gray-900 border-t border-gray-100 overflow-y-auto">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-gray-900">{lightboxData.review.userName}</span>
                    {lightboxData.review.verifiedPurchase && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Verified Buyer
                      </span>
                    )}
                  </div>
                  <div className="flex items-center text-amber-400">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className={`w-3.5 h-3.5 fill-current ${
                          star <= lightboxData.review!.rating ? "text-amber-400" : "text-gray-200"
                        }`}
                      />
                    ))}
                  </div>
                </div>
                {lightboxData.review.title && (
                  <h4 className="font-extrabold text-xs text-gray-900 mb-1">{lightboxData.review.title}</h4>
                )}
                <p className="text-xs text-gray-700 leading-relaxed">{lightboxData.review.comment}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
