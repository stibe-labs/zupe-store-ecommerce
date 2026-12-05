import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  images: {
    unoptimized: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  async rewrites() {
    return [
      { source: '/product/:id', destination: '/products/:id' },
      { source: '/account/:id', destination: '/checkout?mode=switch&orderId=:id' },
      { source: "/Privacy", destination: "/privacy" },
      { source: "/Return", destination: "/return" },
      { source: "/Terms-and-Conditions", destination: "/terms-and-conditions" },
      { source: "/terms", destination: "/terms-and-conditions" },
      { source: "/Shipping-and-Delivery", destination: "/shipping-and-delivery" },
    ];
  },
};

export default nextConfig;
