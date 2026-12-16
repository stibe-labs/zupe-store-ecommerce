"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import {
  DEFAULT_COLLECTION_BANNER,
  type CollectionBannerConfig,
} from "@/lib/storeContent";

interface CollectionBannerCardProps {
  /** Optional preloaded banner config; if omitted, fetches live config from /api/content/collection-banner. */
  banner?: CollectionBannerConfig;
}

export function CollectionBannerCard({ banner }: CollectionBannerCardProps) {
  const [fetchedBanner, setFetchedBanner] = useState<CollectionBannerConfig>(
    DEFAULT_COLLECTION_BANNER
  );

  useEffect(() => {
    if (banner) return;
    let cancelled = false;
    async function loadBanner() {
      try {
        const res = await fetch("/api/content/collection-banner", {
          cache: "no-store",
        });
        const data = await res.json();
        if (!cancelled && data.success && data.banner) {
          setFetchedBanner(data.banner);
        }
      } catch (err) {
        console.warn("Could not fetch customized collection banner, using default:", err);
      }
    }
    loadBanner();
    return () => {
      cancelled = true;
    };
  }, [banner]);

  const activeBanner = banner || fetchedBanner;
  if (activeBanner.active === false) {
    return null;
  }

  return (
    <div
      style={{
        background:
          activeBanner.bgGradient ||
          "linear-gradient(90deg, #061B2B 0%, #0B2A43 50%, #171C24 100%)",
      }}
      className="group w-full rounded-2xl overflow-hidden p-6 sm:p-8 lg:px-10 relative flex flex-col md:flex-row items-center justify-between shadow-xl"
    >
      {/* Left Text Content */}
      <div className="max-w-xl z-10 text-center md:text-left mb-5 md:mb-0">
        {activeBanner.showBadge !== false && activeBanner.badgeText && (
          <span
            style={{
              backgroundColor:
                activeBanner.badgeBgColor || "rgba(39, 170, 225, 0.2)",
              color: activeBanner.badgeTextColor || "#CFEAF9",
              borderColor:
                activeBanner.badgeBorderColor || "rgba(39, 170, 225, 0.4)",
            }}
            className="text-[11px] font-semibold tracking-widest uppercase px-3 py-0.5 rounded-full border inline-block mb-2"
          >
            {activeBanner.badgeText}
          </span>
        )}
        <h2
          style={{ color: activeBanner.textColor || "#FFFFFF" }}
          className="text-2xl sm:text-3xl lg:text-4xl font-bold leading-tight mb-1.5"
        >
          {activeBanner.titleLine1}
          {activeBanner.titleLine2 && (
            <>
              <br />
              {activeBanner.titleLine2}
            </>
          )}
        </h2>
        {activeBanner.subtitle && (
          <p
            style={{
              color: activeBanner.subtitleColor || "rgba(207, 234, 249, 0.85)",
            }}
            className="text-xs sm:text-sm mb-4"
          >
            {activeBanner.subtitle}
          </p>
        )}
        <Link
          href={activeBanner.ctaLink || "/products"}
          style={{
            backgroundColor: activeBanner.btnBgColor || "#27AAE1",
            color: activeBanner.btnTextColor || "#FFFFFF",
          }}
          className="inline-flex items-center gap-2 font-semibold text-xs sm:text-sm px-6 py-2.5 rounded-lg transition-opacity hover:opacity-90 shadow-lg"
        >
          <span>{activeBanner.ctaText || "Shop the Collection"}</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      {/* Right Product Devices Graphic */}
      {activeBanner.image && (
        <div className="relative w-full md:w-1/2 h-48 sm:h-56 lg:h-64 z-10 flex items-center justify-center transition-transform duration-300 ease-out group-hover:-translate-y-2.5 group-hover:scale-105">
          <Image
            src={activeBanner.image}
            alt={activeBanner.imageAlt || "Electronics Collection"}
            fill
            style={{
              transform:
                typeof activeBanner.imageScale === "number" &&
                activeBanner.imageScale !== 100
                  ? `scale(${activeBanner.imageScale / 100})`
                  : undefined,
            }}
            className="object-contain drop-shadow-[0_15px_30px_rgba(0,0,0,0.5)] group-hover:drop-shadow-[0_22px_38px_rgba(0,0,0,0.65)] transition-all duration-300"
          />
        </div>
      )}
    </div>
  );
}
