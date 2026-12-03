import type { Metadata, Viewport } from "next";
import React from "react";
import { OfficialBrandGuidelines } from "@/components/OfficialBrandGuidelines";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0B5D44",
};

export const metadata: Metadata = {
  title: "Vittal Lifestyle — Official Brand Identity Guidelines",
  description:
    "Official Vittal Lifestyle brand identity: Orbital-V logos, Outfit + Poppins typography, Forest Green & Charcoal color palette, and mission & vision.",
};

export default function BrandGuidelinesPage() {
  return <OfficialBrandGuidelines />;
}
