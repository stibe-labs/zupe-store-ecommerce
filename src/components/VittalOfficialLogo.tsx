"use client";

import React from "react";

export type VittalLogoVariant = "horizontal" | "stacked" | "symbol" | "app-icon";
export type VittalLogoSurface = "light" | "dark" | "forest" | "mono-white" | "mono-black";

interface VittalOfficialLogoProps {
  variant?: VittalLogoVariant;
  surface?: VittalLogoSurface;
  size?: number;
  className?: string;
  alt?: string;
}

/**
 * Official Vittal Lifestyle Brand Logo Component
 * Derived from VL IDENTITY guidelines (Horizontal, Stacked, Brand Symbol & App Icon).
 */
export function VittalOfficialLogo({
  variant = "horizontal",
  surface = "light",
  size = 36,
  className = "",
  alt = "Vittal Lifestyle",
}: VittalOfficialLogoProps) {
  if (variant === "app-icon") {
    return (
      <img
        src="/brand/vl-app-icon.png"
        alt={alt}
        style={{ height: size, width: size }}
        className={`object-contain shrink-0 select-none ${className}`}
      />
    );
  }

  if (variant === "symbol") {
    const symbolSrc =
      surface === "forest" || surface === "mono-white"
        ? "/brand/vl-symbol-white.png"
        : surface === "dark"
        ? "/brand/vl-symbol-light.png"
        : "/brand/vl-symbol-dark.png";

    return (
      <img
        src={symbolSrc}
        alt={alt}
        style={{ height: size, width: "auto" }}
        className={`object-contain shrink-0 select-none ${className}`}
      />
    );
  }

  if (variant === "stacked") {
    const isLightText = surface === "dark" || surface === "forest" || surface === "mono-white";
    const symbolSrc =
      surface === "forest" || surface === "mono-white"
        ? "/brand/vl-symbol-white.png"
        : surface === "dark"
        ? "/brand/vl-symbol-light.png"
        : "/brand/vl-symbol-dark.png";

    return (
      <span className={`inline-flex flex-col items-center text-center select-none ${className}`}>
        <img
          src={symbolSrc}
          alt=""
          aria-hidden="true"
          style={{ height: Math.round(size * 0.95), width: "auto" }}
          className="object-contain mb-1.5"
        />
        <span
          className={`font-display font-bold tracking-tight leading-[1.05] ${
            isLightText ? "text-white" : "text-[#1D1D1F]"
          }`}
          style={{ fontSize: Math.max(14, Math.round(size * 0.42)) }}
        >
          <span className="block">Vittal</span>
          <span className="block">Lifestyle</span>
        </span>
      </span>
    );
  }

  // Horizontal lockup (Primary Logo)
  const horizontalSrc =
    surface === "mono-white" || surface === "forest"
      ? "/brand/vl-logo-mono-white.png"
      : surface === "mono-black"
      ? "/brand/vl-logo-mono-black.png"
      : surface === "dark"
      ? "/brand/vl-logo-dark-bg.png"
      : "/brand/vl-logo-light-bg.png";

  return (
    <img
      src={horizontalSrc}
      alt={alt}
      style={{ height: size, width: "auto" }}
      className={`object-contain shrink-0 select-none ${className}`}
    />
  );
}
