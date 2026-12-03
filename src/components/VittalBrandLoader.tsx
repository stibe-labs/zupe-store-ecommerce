"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { RotateCcw } from "lucide-react";
import { VittalOfficialLogo } from "@/components/VittalOfficialLogo";

// ---------------------------------------------------------------------------
// 1. Official Vittal Lifestyle Branded Loader (Light & Dark Surfaces)
// ---------------------------------------------------------------------------
interface VittalBrandLoaderProps {
  label?: string;
  sublabel?: string;
  surface?: "light" | "dark";
  fullScreen?: boolean;
  size?: number;
  className?: string;
}

export function VittalBrandLoader({
  label = "Loading Vittal Lifestyle…",
  sublabel = "",
  surface = "light",
  fullScreen = false,
  size = 56,
  className = "",
}: VittalBrandLoaderProps) {
  const isDark = surface === "dark";

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-col items-center justify-center text-center font-mograph ${
        fullScreen
          ? isDark
            ? "min-h-[100dvh] w-full bg-[#0A2E22] text-white px-4"
            : "min-h-[100dvh] w-full bg-[#FAFAFA] text-[#1D1D1F] px-4"
          : "py-10 px-4"
      } ${className}`}
    >
      <div
        className={`inline-flex flex-col items-center gap-3.5 ${
          fullScreen
            ? isDark
              ? "px-8 py-7 rounded-3xl bg-[#1D1D1F]/70 border border-white/10 shadow-2xl"
              : "px-8 py-7 rounded-3xl bg-white border border-[#D9D9D9] shadow-lg"
            : ""
        }`}
      >
        <div className="animate-pulse">
          <VittalOfficialLogo
            variant="symbol"
            surface={isDark ? "dark" : "light"}
            size={size}
          />
        </div>
        <div className="space-y-1">
          <p
            className={`text-sm font-bold tracking-tight font-display ${
              isDark ? "text-white" : "text-[#1D1D1F]"
            }`}
          >
            {label}
          </p>
          {sublabel && (
            <p
              className={`text-[10px] font-mono uppercase tracking-[0.22em] ${
                isDark ? "text-[#E8F3EC]/90" : "text-[#0B5D44]"
              }`}
            >
              {sublabel}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. Official Shimmer Product Skeleton Grid
// ---------------------------------------------------------------------------
interface VittalSkeletonGridProps {
  count?: number;
  label?: string;
}

export function VittalSkeletonGrid({
  count = 8,
  label = "Curating 100% original products…",
}: VittalSkeletonGridProps) {
  const items = Array.from({ length: count });

  return (
    <div
      role="status"
      aria-live="polite"
      className="min-h-[100dvh] bg-[#FAFAFA] text-[#1D1D1F] font-mograph"
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-16">
        {/* Compact brand status header */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pb-8 mb-8 border-b border-[#D9D9D9]/70">
          <div className="flex items-center gap-3.5">
            <div className="animate-pulse">
              <VittalOfficialLogo variant="symbol" surface="light" size={40} />
            </div>
            <div className="text-left">
              <p className="text-sm font-bold text-[#1D1D1F] tracking-tight font-display">
                {label}
              </p>
              <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#0B5D44]">
                Verified Authentic Catalog
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {[1, 2, 3].map((pill) => (
              <div
                key={pill}
                className="relative h-8 w-20 rounded-full bg-[#E8F3EC] border border-[#0B5D44]/15 overflow-hidden"
              >
                <div className="vl80-shimmer-bar absolute inset-0 w-1/2 bg-gradient-to-r from-transparent via-white/80 to-transparent" />
              </div>
            ))}
          </div>
        </div>

        {/* Responsive 2 -> 3 -> 4 column product card skeletons */}
        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
          {items.map((_, idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-[#D9D9D9]/80 bg-white overflow-hidden shadow-2xs flex flex-col"
            >
              {/* Image placeholder with subtle V symbol + sweeping shimmer */}
              <div className="relative aspect-[4/5] bg-[#E8F3EC]/50 flex items-center justify-center overflow-hidden">
                <VittalOfficialLogo
                  variant="symbol"
                  surface="light"
                  size={42}
                  className="opacity-20"
                />
                <div className="vl80-shimmer-bar absolute inset-0 w-1/2 bg-gradient-to-r from-transparent via-white/75 to-transparent" />
              </div>

              {/* Meta lines */}
              <div className="p-3.5 space-y-2.5">
                <div className="relative h-2.5 w-1/3 rounded-full bg-[#E8F3EC] overflow-hidden">
                  <div className="vl80-shimmer-bar absolute inset-0 w-1/2 bg-gradient-to-r from-transparent via-white/80 to-transparent" />
                </div>
                <div className="relative h-3.5 w-5/6 rounded-full bg-neutral-100 overflow-hidden">
                  <div className="vl80-shimmer-bar absolute inset-0 w-1/2 bg-gradient-to-r from-transparent via-white/80 to-transparent" />
                </div>
                <div className="flex items-center justify-between pt-1">
                  <div className="relative h-4 w-16 rounded-full bg-[#E8F3EC] overflow-hidden">
                    <div className="vl80-shimmer-bar absolute inset-0 w-1/2 bg-gradient-to-r from-transparent via-white/80 to-transparent" />
                  </div>
                  <div className="relative h-7 w-7 rounded-full bg-neutral-100 overflow-hidden">
                    <div className="vl80-shimmer-bar absolute inset-0 w-1/2 bg-gradient-to-r from-transparent via-white/80 to-transparent" />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. Interactive "100% Original Verified Seal"
// ---------------------------------------------------------------------------
interface VittalVerifiedBadgeProps {
  compact?: boolean;
  className?: string;
}

export function VittalVerifiedBadge({
  compact = false,
  className = "",
}: VittalVerifiedBadgeProps) {
  const [flipKey, setFlipKey] = useState(0);
  const [isFlipping, setIsFlipping] = useState(false);

  const handleTriggerFlip = () => {
    setIsFlipping(true);
    setFlipKey((prev) => prev + 1);
  };

  if (compact) {
    return (
      <button
        type="button"
        onMouseEnter={handleTriggerFlip}
        onClick={handleTriggerFlip}
        aria-label="100% Original Marketplace Guarantee — click to replay verification seal"
        className={`w-full text-center p-4 rounded-2xl bg-gradient-to-b from-[#E8F3EC]/70 to-[#FAFAFA] border border-[#0B5D44]/20 shadow-2xs hover:border-[#0B5D44]/50 active:scale-[0.99] transition-all cursor-pointer flex flex-col items-center gap-1.5 min-h-[44px] group ${className}`}
      >
        <motion.div
          key={flipKey}
          animate={
            flipKey > 0
              ? {
                  rotateY: [0, 180, 360],
                  scale: [1, 1.12, 1],
                }
              : { rotateY: 0, scale: 1 }
          }
          transition={{
            duration: 0.75,
            ease: [0.4, 0.0, 0.2, 1],
          }}
          onAnimationComplete={() => setIsFlipping(false)}
          style={{
            transformStyle: "preserve-3d",
            perspective: 600,
            backfaceVisibility: "visible",
          }}
          className="shrink-0 overflow-visible"
        >
          <VittalOfficialLogo variant="app-icon" size={40} className="rounded-xl" />
        </motion.div>
        <p className="text-xs font-extrabold text-[#1D1D1F] uppercase tracking-wide font-display">
          100% Original Verified
        </p>
        <p className="text-[11px] text-[#0A2E22] leading-snug font-normal">
          Authorized brand sourcing, sealed batch checks &amp; insured pan-India express shipping.
        </p>
      </button>
    );
  }

  return (
    <button
      type="button"
      onMouseEnter={handleTriggerFlip}
      onClick={handleTriggerFlip}
      aria-label="100% Original Marketplace Guarantee — click to replay authenticity check"
      className={`w-full text-left rounded-2xl bg-gradient-to-r from-[#E8F3EC]/70 via-white to-[#F5EFE6]/60 border border-[#0B5D44]/20 hover:border-[#0B5D44]/50 active:scale-[0.99] px-3.5 py-3 flex items-center gap-3.5 shadow-2xs transition-all cursor-pointer min-h-[56px] group ${className}`}
    >
      <motion.div
        key={flipKey}
        animate={
          flipKey > 0
            ? {
                rotateY: [0, 180, 360],
                scale: [1, 1.12, 1],
              }
            : { rotateY: 0, scale: 1 }
        }
        transition={{
          duration: 0.75,
          ease: [0.4, 0.0, 0.2, 1],
        }}
        onAnimationComplete={() => setIsFlipping(false)}
        style={{
          transformStyle: "preserve-3d",
          perspective: 600,
          backfaceVisibility: "visible",
        }}
        className="shrink-0 overflow-visible"
      >
        <VittalOfficialLogo variant="app-icon" size={44} className="rounded-xl" />
      </motion.div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs sm:text-sm font-extrabold text-[#1D1D1F] tracking-tight font-display">
            100% Original Marketplace Seal
          </span>
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#0B5D44] text-white uppercase tracking-wider">
            Verified
          </span>
        </div>
        <p className="text-[11px] text-[#0A2E22] leading-snug mt-0.5">
          Direct authorized partner stock • Tamper-proof quality check before dispatch
        </p>
      </div>
      <motion.span
        animate={isFlipping ? { rotate: -360 } : { rotate: 0 }}
        transition={{ duration: 0.75, ease: "easeInOut" }}
        className="shrink-0 w-8 h-8 rounded-full bg-white border border-[#D9D9D9] flex items-center justify-center text-[#0B5D44] group-hover:bg-[#E8F3EC] transition-colors"
        aria-hidden="true"
      >
        <RotateCcw className="w-3.5 h-3.5" />
      </motion.span>
    </button>
  );
}

// ---------------------------------------------------------------------------
// 4. 3D Doorstep Parcel Unboxing Celebration (Order-Tracking Delivered State)
// ---------------------------------------------------------------------------
interface VittalUnboxingCelebrationProps {
  orderNumber?: string;
  title?: string;
  subtitle?: string;
  className?: string;
}

export function VittalUnboxingCelebration({
  orderNumber,
  title = "Delivered & Verified at Your Doorstep!",
  subtitle = "Every sealed Vittal Lifestyle parcel passes our 100% Original authenticity inspection.",
  className = "",
}: VittalUnboxingCelebrationProps) {
  const [replayKey, setReplayKey] = useState(0);

  return (
    <div
      className={`rounded-3xl bg-gradient-to-br from-[#0A2E22] via-[#0B5D44] to-[#0A2E22] border border-[#E8F3EC]/25 p-5 sm:p-6 text-white shadow-xl flex flex-col sm:flex-row items-center gap-5 ${className}`}
    >
      {/* 3D Carton Stage */}
      <button
        type="button"
        key={replayKey}
        onClick={() => setReplayKey((k) => k + 1)}
        aria-label="Replay 3D parcel unboxing animation"
        className="relative w-28 h-28 shrink-0 flex items-end justify-center pb-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E8F3EC] rounded-2xl"
        style={{ perspective: "800px" }}
      >
        {/* Rising Official Symbol */}
        <div className="vl80-unbox-mark absolute top-1 z-20">
          <VittalOfficialLogo variant="app-icon" size={50} className="rounded-xl shadow-lg" />
        </div>

        {/* Parcel Lid (3D rotateX open) */}
        <div
          className="vl80-unbox-lid absolute bottom-10 w-20 h-4 rounded-t-md bg-gradient-to-r from-[#E8F3EC] via-[#F5EFE6] to-[#E8F3EC] border border-white/60 z-30 shadow-md"
          style={{ transformStyle: "preserve-3d" }}
        />

        {/* Parcel Base */}
        <div className="relative w-20 h-10 rounded-b-lg bg-[#0A2E22] border border-[#E8F3EC]/40 shadow-inner flex items-center justify-center z-10">
          <div className="w-3 h-full bg-[#E8F3EC]/80" />
        </div>
      </button>

      {/* Copy */}
      <div className="text-center sm:text-left flex-1 min-w-0">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/10 border border-[#E8F3EC]/30 text-[#E8F3EC] text-[10px] font-mono uppercase tracking-[0.18em] mb-1.5">
          <span>100% Original Delivered</span>
          {orderNumber && <span>• {orderNumber}</span>}
        </div>
        <h3 className="text-base sm:text-lg font-extrabold tracking-tight text-white font-display">
          {title}
        </h3>
        <p className="text-xs text-[#E8F3EC]/85 mt-1 leading-relaxed">
          {subtitle}
        </p>
        <button
          type="button"
          onClick={() => setReplayKey((k) => k + 1)}
          className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-full bg-white/10 hover:bg-white/15 border border-white/20 text-[11px] font-bold text-[#E8F3EC] transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Replay Unbox</span>
        </button>
      </div>
    </div>
  );
}
