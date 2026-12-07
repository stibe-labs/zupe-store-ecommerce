import type { Metadata } from "next";
import { AuthProvider } from "@/context/AuthContext";
import { CartProvider } from "@/context/CartContext";
import { WishlistProvider } from "@/context/WishlistContext";
import { SearchProvider } from "@/context/SearchContext";
import { SmoothScrollProvider } from "@/components/SmoothScrollProvider";
import { CartDrawer } from "@/components/CartDrawer";
import { AuthModal } from "@/components/AuthModal";
import { SearchModal } from "@/components/SearchModal";
import { LoadingScreen } from "@/components/LoadingScreen";
import { AbandonedCartAutoChecker } from "@/components/AbandonedCartAutoChecker";
import { MetaPixelTracker } from "@/components/MetaPixelTracker";
import { MobileBottomNav } from "@/components/MobileBottomNav";
import { siteConfig } from "@/config/siteConfig";
import React, { Suspense } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: `${siteConfig.name} | ${siteConfig.tagline}`,
  description: siteConfig.description,
  icons: {
    icon: [
      { url: siteConfig.faviconUrl },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
    ],
    shortcut: siteConfig.faviconUrl,
    apple: "/apple-touch-icon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png" />
        <link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png" />
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800;900&family=Poppins:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;0,900;1,400;1,600;1,700&display=swap"
        />
        {/* Shiprocket Fastrr Smart 1-Click Checkout */}
        <link rel="stylesheet" href="https://checkout-ui.shiprocket.com/assets/styles/shopify.css" />
        <script src="https://checkout-ui.shiprocket.com/assets/js/channels/shopify.js" defer />
        <style
          dangerouslySetInnerHTML={{
            __html: `
              #initial-splash-screen {
                position: fixed;
                inset: 0;
                z-index: 99999;
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                background: radial-gradient(circle at 18% 82%, rgba(39, 170, 225, 0.22) 0%, rgba(6, 27, 43, 0) 48%), #061B2B;
                pointer-events: auto;
                transition: opacity 0.4s ease-in-out, visibility 0.4s ease-in-out;
              }
              html.splash-hidden #initial-splash-screen,
              body.splash-hidden #initial-splash-screen,
              #initial-splash-screen.splash-hidden {
                display: none !important;
              }
              #initial-splash-screen.splash-fade-out {
                opacity: 0;
                visibility: hidden;
                pointer-events: none;
              }
              @keyframes splash-pulse {
                0%, 100% { opacity: 1; transform: scale(1); }
                50% { opacity: 0.88; transform: scale(0.97); }
              }
              @keyframes splash-bounce {
                0%, 100% { transform: translateY(0); }
                50% { transform: translateY(-7px); }
              }
              .splash-logo-pulse {
                animation: splash-pulse 2s infinite ease-in-out;
              }
              .splash-dot {
                width: 8px;
                height: 8px;
                border-radius: 9999px;
                background-color: #27AAE1;
                animation: splash-bounce 1s infinite ease-in-out;
              }
              .splash-dot-1 { animation-delay: -0.3s; }
              .splash-dot-2 { animation-delay: -0.15s; }
              .splash-dot-3 { animation-delay: 0s; }
            `,
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var p = window.location.pathname;
                  var isExcluded = p === '/signin' || p === '/login' || p.indexOf('/checkout') === 0 || p.indexOf('/orders') === 0 || p.indexOf('/order-tracking') === 0 || p.indexOf('/admin') === 0;
                  if (isExcluded || sessionStorage.getItem('zp_splash_shown')) {
                    document.documentElement.classList.add('splash-hidden');
                  }
                } catch(e) {}
              })();
            `,
          }}
        />
      </head>
      <body
        className="antialiased font-sans bg-[#F4F7FA] text-[#171C24]"
        suppressHydrationWarning
      >
        <div id="initial-splash-screen" aria-hidden="true">
          <div
            className="splash-logo-pulse select-none"
            style={{ position: "relative", width: "200px", height: "72px", display: "flex", alignItems: "center", justifyContent: "center" }}
          >
            <img
              src="/vittal-digital-logo-white.png"
              alt={siteConfig.name}
              width={200}
              height={64}
              style={{ objectFit: "contain", width: "100%", height: "100%", filter: "drop-shadow(0 8px 24px rgba(0,0,0,0.35))" }}
            />
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "18px" }}>
            <span className="splash-dot splash-dot-1" />
            <span className="splash-dot splash-dot-2" />
            <span className="splash-dot splash-dot-3" />
          </div>
        </div>
        <LoadingScreen />
        <AuthProvider>
          <WishlistProvider>
            <CartProvider>
              <SearchProvider>
                <SmoothScrollProvider>
                  {children}
                  <CartDrawer />
                  <AuthModal />
                  <SearchModal />
                  <AbandonedCartAutoChecker />
                  <Suspense fallback={null}>
                    <MetaPixelTracker />
                  </Suspense>
                  <MobileBottomNav />
                </SmoothScrollProvider>
              </SearchProvider>
            </CartProvider>
          </WishlistProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
