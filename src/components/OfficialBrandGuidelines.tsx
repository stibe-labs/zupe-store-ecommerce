"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, Check } from "lucide-react";
import { VittalOfficialLogo } from "@/components/VittalOfficialLogo";

const PRIMARY_COLORS = [
  { name: "Forest Green", hex: "#0B5D44", darkText: false },
  { name: "Charcoal", hex: "#1D1D1F", darkText: false },
  { name: "Sage Green", hex: "#E8F3EC", darkText: true },
];

const SECONDARY_COLORS = [
  { name: "Deep Green", hex: "#0A2E22", darkText: false },
  { name: "Sand", hex: "#F5EFE6", darkText: true },
  { name: "Cool Grey", hex: "#D9D9D9", darkText: true },
  { name: "Off White", hex: "#FAFAFA", darkText: true },
];

export function OfficialBrandGuidelines() {
  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#1D1D1F] font-mograph">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#D9D9D9]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-3">
            <VittalOfficialLogo variant="horizontal" surface="light" size={30} />
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B5D44] hover:text-[#0A2E22]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Store</span>
          </Link>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-12">
        {/* Hero */}
        <section className="rounded-3xl bg-gradient-to-br from-[#0A2E22] via-[#0B5D44] to-[#1D1D1F] text-white p-8 sm:p-12 shadow-xl">
          <VittalOfficialLogo variant="horizontal" surface="dark" size={44} className="mb-6" />
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#E8F3EC] mb-2">
            Official Brand Identity
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight">
            A Lifestyle Beyond Limits.
          </h1>
          <p className="mt-4 text-sm sm:text-base text-white/80 max-w-2xl leading-relaxed">
            Vittal Lifestyle is a curated marketplace bringing together premium lifestyle, wellness and everyday essentials. From global nutrition and athletic apparel to royal dates, nuts and gourmet chocolates, we bring quality products closer to modern consumers.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-8">
            <div className="rounded-2xl bg-white/10 border border-white/15 p-5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#E8F3EC]">Mission</span>
              <p className="mt-1 text-sm sm:text-base font-semibold font-display">
                To bring global wellness and lifestyle products closer to you.
              </p>
            </div>
            <div className="rounded-2xl bg-white/10 border border-white/15 p-5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#E8F3EC]">Vision</span>
              <p className="mt-1 text-sm sm:text-base font-semibold font-display">
                To become India&apos;s most trusted lifestyle marketplace.
              </p>
            </div>
          </div>
        </section>

        {/* Logo Lockups */}
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-bold text-[#1D1D1F]">Logo Lockups</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="rounded-2xl bg-white border border-[#D9D9D9] p-6 flex flex-col items-center justify-between gap-5">
              <div className="h-24 flex items-center justify-center">
                <VittalOfficialLogo variant="horizontal" surface="light" size={34} />
              </div>
              <div className="text-center">
                <h3 className="font-display font-bold text-sm">Primary Logo — Horizontal</h3>
                <p className="text-xs text-neutral-500 mt-1">Websites, official docs, packaging & marketing.</p>
              </div>
            </div>
            <div className="rounded-2xl bg-white border border-[#D9D9D9] p-6 flex flex-col items-center justify-between gap-5">
              <div className="h-24 flex items-center justify-center">
                <VittalOfficialLogo variant="stacked" surface="light" size={44} />
              </div>
              <div className="text-center">
                <h3 className="font-display font-bold text-sm">Secondary Logo — Stacked</h3>
                <p className="text-xs text-neutral-500 mt-1">Compact spaces, square layouts & merchandise.</p>
              </div>
            </div>
            <div className="rounded-2xl bg-white border border-[#D9D9D9] p-6 flex flex-col items-center justify-between gap-5">
              <div className="h-24 flex items-center justify-center gap-5">
                <VittalOfficialLogo variant="symbol" surface="light" size={48} />
                <VittalOfficialLogo variant="app-icon" size={56} className="rounded-2xl shadow-md" />
              </div>
              <div className="text-center">
                <h3 className="font-display font-bold text-sm">Brand Symbol & App Icon</h3>
                <p className="text-xs text-neutral-500 mt-1">App icons, favicons, avatars & product marks.</p>
              </div>
            </div>
          </div>
        </section>

        {/* Logo Variations */}
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-bold text-[#1D1D1F]">Approved Logo Environments</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-[#0B5D44] p-6 flex items-center justify-center h-28">
              <VittalOfficialLogo variant="horizontal" surface="forest" size={28} />
            </div>
            <div className="rounded-2xl bg-[#E8F3EC] border border-[#0B5D44]/20 p-6 flex items-center justify-center h-28">
              <VittalOfficialLogo variant="horizontal" surface="light" size={28} />
            </div>
            <div className="rounded-2xl bg-white border border-[#D9D9D9] p-6 flex items-center justify-center h-28">
              <VittalOfficialLogo variant="horizontal" surface="light" size={28} />
            </div>
            <div className="rounded-2xl bg-[#1D1D1F] p-6 flex items-center justify-center h-28">
              <VittalOfficialLogo variant="horizontal" surface="dark" size={28} />
            </div>
          </div>
        </section>

        {/* Typography */}
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-bold text-[#1D1D1F]">Typography</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="rounded-2xl bg-white border border-[#D9D9D9] p-6 space-y-2">
              <span className="text-4xl font-bold text-[#0B5D44] font-display block">Aa — Outfit</span>
              <p className="text-sm font-bold text-[#1D1D1F] font-display">Primary Typeface (Headlines & Brand Titles)</p>
              <p className="text-xs text-neutral-600">Modern geometric sans-serif giving Vittal Lifestyle a clean, bold, contemporary identity.</p>
            </div>
            <div className="rounded-2xl bg-white border border-[#D9D9D9] p-6 space-y-2">
              <span className="text-4xl font-semibold text-[#0B5D44] font-mograph block">Aa — Poppins</span>
              <p className="text-sm font-bold text-[#1D1D1F]">Secondary Typeface (Body Text & Supporting Info)</p>
              <p className="text-xs text-neutral-600">Versatile geometric sans-serif for product details, descriptions, and digital communication.</p>
            </div>
          </div>
        </section>

        {/* Color Palettes */}
        <section className="space-y-6">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#1D1D1F] mb-4">Primary Colour Palette</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {PRIMARY_COLORS.map((c) => (
                <div
                  key={c.hex}
                  style={{ backgroundColor: c.hex }}
                  className={`rounded-2xl p-6 h-32 flex flex-col justify-end border border-[#D9D9D9]/60 ${
                    c.darkText ? "text-[#1D1D1F]" : "text-white"
                  }`}
                >
                  <span className="font-display font-bold text-sm">{c.name}</span>
                  <span className="font-mono text-xs opacity-85">{c.hex}</span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h2 className="font-display text-2xl font-bold text-[#1D1D1F] mb-4">Secondary Colour Palette</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {SECONDARY_COLORS.map((c) => (
                <div
                  key={c.hex}
                  style={{ backgroundColor: c.hex }}
                  className={`rounded-2xl p-5 h-28 flex flex-col justify-end border border-[#D9D9D9] ${
                    c.darkText ? "text-[#1D1D1F]" : "text-white"
                  }`}
                >
                  <span className="font-display font-bold text-sm">{c.name}</span>
                  <span className="font-mono text-xs opacity-85">{c.hex}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
