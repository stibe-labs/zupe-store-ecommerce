import { NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE_NAME, verifyAdminSessionToken } from "@/lib/adminAuth";
import { USER_COOKIE_NAME, verifyUserSessionToken } from "@/lib/userAuth";

/**
 * Standard OWASP Recommended Security Headers
 */
function applySecurityHeaders(response: NextResponse): NextResponse {
  response.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "SAMEORIGIN");
  response.headers.set("X-XSS-Protection", "1; mode=block");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://checkout.razorpay.com https://checkout-ui.shiprocket.com https://sr-cdn.shiprocket.in https://fastrr-boost-ui.pickrr.com https://otpless.com https://static.cloudflareinsights.com https://connect.facebook.net https://*.googletagmanager.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://checkout-ui.shiprocket.com https://fastrr-boost-ui.pickrr.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https:; connect-src 'self' https:; frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com https://checkout-ui.shiprocket.com https://fastrr-boost-ui.pickrr.com https://sr-cdn.shiprocket.in https://otpless.com;"
  );
  response.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(self), geolocation=(self)"
  );
  return response;
}

export async function middleware(req: NextRequest) {
  const host = req.headers.get("host") || "";
  const url = req.nextUrl.clone();
  const { pathname } = url;

  // -- -1. Enforce HTTPS on production hosts --
  const forwardedProto = req.headers.get("x-forwarded-proto") || "";
  const isLocalHost = host.includes("localhost") || host.startsWith("127.0.0.1");
  if (!isLocalHost && (forwardedProto === "http" || url.protocol === "http:")) {
    const httpsUrl = new URL(pathname + url.search, `https://${host}`);
    return applySecurityHeaders(NextResponse.redirect(httpsUrl, 301));
  }

  // -- 0. Canonical Domain Enforcement: Redirect all *.workers.dev requests immediately to vittaldigital.com --
  if (host.includes("workers.dev")) {
    const targetUrl = new URL(pathname + url.search, "https://vittaldigital.com");
    return applySecurityHeaders(NextResponse.redirect(targetUrl, 301));
  }

  // -- 0b. Canonical Product Alias Redirects (TC-071) --
  const canonicalAliases: Record<string, string> = {
    "/products/victus-15": "/products/hp-victus-15",
    "/products/victus": "/products/hp-victus-15",
  };
  const aliasTarget = canonicalAliases[pathname.toLowerCase()];
  if (aliasTarget) {
    const redirectUrl = new URL(aliasTarget + url.search, req.url);
    return applySecurityHeaders(NextResponse.redirect(redirectUrl, 301));
  }

  // Check if this request is on the admin subdomain (e.g. admin.vittaldigital.com or admin.localhost)
  const isAdminSubdomain =
    host.startsWith("admin.") || host.startsWith("admin.localhost");

  // Handle Admin Subdomain (e.g. admin.vittaldigital.com or admin.localhost)
  if (isAdminSubdomain) {
    // If accessing root "/" on admin subdomain
    if (pathname === "/" || pathname === "") {
      const adminToken = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
      if (!adminToken) {
        url.pathname = "/admin/login";
        return applySecurityHeaders(NextResponse.redirect(url));
      }

      const session = await verifyAdminSessionToken(adminToken);
      if (!session.valid) {
        url.pathname = "/admin/login";
        url.searchParams.set("notice", "Admin session expired. Please sign in again.");
        const res = NextResponse.redirect(url);
        res.cookies.delete(ADMIN_COOKIE_NAME);
        return applySecurityHeaders(res);
      }

      url.pathname = "/admin";
      return applySecurityHeaders(NextResponse.rewrite(url));
    }

    // Direct /login alias to /admin/login
    if (pathname === "/login") {
      url.pathname = "/admin/login";
      return applySecurityHeaders(NextResponse.rewrite(url));
    }

    // If accessing clean paths like /orders, /products, /whatsapp on admin subdomain
    // rewrite them internally to /admin/orders, /admin/products, etc.
    const adminSections = [
      "orders",
      "whatsapp",
      "crm",
      "abandoned-carts",
      "shipments",
      "products",
      "promo-codes",
      "reviews",
      "website-content",
      "suppliers",
      "expenses",
      "payments",
      "refund-requests",
      "rto-refund-balance",
      "reports",
      "calculator",
      "customers",
      "settings",
    ];

    const firstSegment = pathname.split("/")[1];
    if (adminSections.includes(firstSegment)) {
      url.pathname = `/admin${pathname}`;
      return applySecurityHeaders(NextResponse.rewrite(url));
    }
  }

  // -- 1. Protect Admin Portal Pages (/admin, /admin/*) --
  if (pathname.startsWith("/admin")) {
    // Dedicated Admin Login Page
    if (pathname === "/admin/login") {
      const adminToken = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
      if (adminToken) {
        const session = await verifyAdminSessionToken(adminToken);
        if (session.valid) {
          url.pathname = isAdminSubdomain ? "/" : "/admin";
          url.search = "";
          return applySecurityHeaders(NextResponse.redirect(url));
        }
      }
      return applySecurityHeaders(NextResponse.next());
    }

    // Check for valid Admin Session Token
    const adminToken = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
    if (!adminToken) {
      url.pathname = "/admin/login";
      url.searchParams.set("redirect", pathname + (url.search ? url.search : ""));
      return applySecurityHeaders(NextResponse.redirect(url));
    }

    const session = await verifyAdminSessionToken(adminToken);
    if (!session.valid) {
      url.pathname = "/admin/login";
      url.searchParams.set("redirect", pathname + (url.search ? url.search : ""));
      url.searchParams.set("notice", "Admin session expired. Please sign in again.");
      const res = NextResponse.redirect(url);
      res.cookies.delete(ADMIN_COOKIE_NAME);
      return applySecurityHeaders(res);
    }

    return applySecurityHeaders(NextResponse.next());
  }

  // -- 2. Protect Admin Internal APIs (/api/admin/*) --
  if (pathname.startsWith("/api/admin")) {
    // Only exempt admin login/auth routes, whatsapp media streaming proxy, and incoming external POST webhooks (Shiprocket/Shopify)
    const isExempt =
      pathname.startsWith("/api/admin/auth") ||
      pathname.startsWith("/api/admin/whatsapp/media") ||
      (req.method === "POST" && pathname.startsWith("/api/admin/sync"));

    if (!isExempt) {
      const adminToken = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
      if (!adminToken) {
        return applySecurityHeaders(
          NextResponse.json(
            { success: false, error: "Unauthorized: Admin authentication required" },
            { status: 401 }
          )
        );
      }

      const session = await verifyAdminSessionToken(adminToken);
      if (!session.valid) {
        return applySecurityHeaders(
          NextResponse.json(
            { success: false, error: "Invalid or expired admin session token" },
            { status: 401 }
          )
        );
      }
    }

    return applySecurityHeaders(NextResponse.next());
  }

  // -- 3. Protect Customer Account Pages (/account, /orders) on main site --
  if (!isAdminSubdomain && (pathname === "/account" || pathname === "/orders")) {
    const userToken = req.cookies.get(USER_COOKIE_NAME)?.value;
    const adminToken = req.cookies.get(ADMIN_COOKIE_NAME)?.value;

    let hasValidSession = false;

    if (adminToken) {
      const adminSession = await verifyAdminSessionToken(adminToken);
      if (adminSession.valid) hasValidSession = true;
    }

    if (!hasValidSession && userToken) {
      const userSession = await verifyUserSessionToken(userToken);
      if (userSession.valid) hasValidSession = true;
    }

    // If no valid session cookie found, redirect to signin with return URL
    if (!hasValidSession) {
      url.pathname = "/signin";
      url.searchParams.set("redirect", pathname);
      url.searchParams.set("notice", "Please sign in to access this page");
      const res = NextResponse.redirect(url);
      if (userToken) res.cookies.delete(USER_COOKIE_NAME);
      return applySecurityHeaders(res);
    }

    return applySecurityHeaders(NextResponse.next());
  }

  return applySecurityHeaders(NextResponse.next());
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
