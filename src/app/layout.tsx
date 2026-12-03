import type { Metadata, Viewport } from "next";
import { AuthProvider } from "@/context/AuthContext";
import { CartProvider } from "@/context/CartContext";
import { WishlistProvider } from "@/context/WishlistContext";
import { SearchProvider } from "@/context/SearchContext";
import { SmoothScrollProvider } from "@/components/SmoothScrollProvider";
import { AuthModal } from "@/components/AuthModal";
import { SearchModal } from "@/components/SearchModal";
import { LoadingScreen } from "@/components/LoadingScreen";
import { Logo80MotionStyles } from "@/components/Logo80AnimatedMark";
import { WhatsAppFloatingButton } from "@/components/WhatsAppFloatingButton";
import { AbandonedCartAutoChecker } from "@/components/AbandonedCartAutoChecker";
import { MetaPixelTracker } from "@/components/MetaPixelTracker";
import { MobileBottomNav } from "@/components/MobileBottomNav";
import { siteConfig } from "@/config/siteConfig";
import React, { Suspense } from "react";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0B5D44",
};

export const metadata: Metadata = {
  title: `${siteConfig.name} — ${siteConfig.tagline}`,
  description: siteConfig.description,
  icons: {
    icon: [
      { url: "/brand/vl-app-icon.png?v=vl2", sizes: "512x512", type: "image/png" },
      { url: "/favicon-32x32.png?v=vl2", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16x16.png?v=vl2", sizes: "16x16", type: "image/png" },
      { url: "/favicon.ico?v=vl2" },
    ],
    shortcut: "/favicon-32x32.png?v=vl2",
    apple: "/apple-touch-icon.png?v=vl2",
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
        <link rel="icon" type="image/png" sizes="512x512" href="/brand/vl-app-icon.png?v=vl2" />
        <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png?v=vl2" />
        <link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png?v=vl2" />
        <link rel="shortcut icon" href="/favicon.ico?v=vl2" />
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png?v=vl2" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@500;600&family=Outfit:wght@100;200;300;400;500;600;700;800;900&family=Poppins:ital,wght@0,100;0,200;0,300;0,400;0,500;0,600;0,700;0,800;0,900;1,400;1,600&display=swap"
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
                background-color: #FAFAFA;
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
              @keyframes vl-splash-orbit {
                0% { opacity: 0; transform: scale(0.86) translateY(8px); }
                100% { opacity: 1; transform: scale(1) translateY(0); }
              }
              @keyframes vl-splash-word {
                0% { opacity: 0; transform: translateY(6px); }
                100% { opacity: 1; transform: translateY(0); }
              }
              @keyframes splash-bounce {
                0%, 100% { transform: translateY(0); opacity: 0.4; }
                50% { transform: translateY(-6px); opacity: 1; }
              }
              .vl-sp-orbit { opacity: 0; animation: vl-splash-orbit 380ms cubic-bezier(0.32, 0.72, 0, 1) 40ms forwards; }
              .vl-sp-word { opacity: 0; animation: vl-splash-word 320ms cubic-bezier(0.32, 0.72, 0, 1) 240ms forwards; }
              .splash-dot {
                width: 7px;
                height: 7px;
                border-radius: 9999px;
                background-color: #0B5D44;
                animation: splash-bounce 0.9s infinite ease-in-out;
              }
              .splash-dot-2 { background-color: #1D1D1F; animation-delay: -0.15s; }
              .splash-dot-1 { animation-delay: -0.3s; }
              .splash-dot-3 { background-color: #0A2E22; animation-delay: 0s; }
              @media (prefers-reduced-motion: reduce) {
                .vl-sp-orbit, .vl-sp-word {
                  animation: none !important;
                  opacity: 1 !important;
                }
              }
            `,
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var p = window.location.pathname;
                  var isExcluded = p === '/signin' || p === '/login' || p.indexOf('/brand') === 0 || p.indexOf('/checkout') === 0 || p.indexOf('/orders') === 0 || p.indexOf('/order-tracking') === 0 || p.indexOf('/admin') === 0;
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
        className="antialiased font-mograph bg-[#FAFAFA] text-[#1D1D1F] selection:bg-[#E8F3EC] selection:text-[#1D1D1F]"
        suppressHydrationWarning
      >
        <div id="initial-splash-screen" aria-hidden="true">
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "12px" }}>
            <img
              className="vl-sp-orbit"
              src="/brand/vl-logo-light-bg.png"
              alt="Vittal Lifestyle"
              style={{ height: "54px", width: "auto", objectFit: "contain" }}
            />
            <div
              className="vl-sp-word"
              style={{
                fontFamily: "'Poppins', sans-serif",
                fontSize: "12px",
                fontWeight: 500,
                letterSpacing: "0.08em",
                color: "#0B5D44",
                textTransform: "uppercase",
              }}
            >
              A Lifestyle Beyond Limits.
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "20px" }}>
            <span className="splash-dot splash-dot-1" />
            <span className="splash-dot splash-dot-2" />
            <span className="splash-dot splash-dot-3" />
          </div>
        </div>
        <Logo80MotionStyles />
        <LoadingScreen />
        <AuthProvider>
          <WishlistProvider>
            <CartProvider>
              <SearchProvider>
                <SmoothScrollProvider>
                  {children}
                  <AuthModal />
                  <SearchModal />
                  <WhatsAppFloatingButton />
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
