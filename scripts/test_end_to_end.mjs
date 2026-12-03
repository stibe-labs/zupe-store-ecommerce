/**
 * Vittal Lifestyle — Automated Enterprise End-to-End QA & Regression Suite
 *
 * Usage:
 *   node scripts/test_end_to_end.mjs
 *   BASE_URL=https://vittallifestyle.com ADMIN_URL=https://admin.vittallifestyle.com node scripts/test_end_to_end.mjs
 *   node scripts/test_end_to_end.mjs --create-order   # Opt-in: tests order creation + immediate cancellation
 */

import fs from "node:fs";
import path from "node:path";

function loadWranglerVars() {
  try {
    const wranglerPath = path.resolve(process.cwd(), "wrangler.json");
    if (fs.existsSync(wranglerPath)) {
      const cfg = JSON.parse(fs.readFileSync(wranglerPath, "utf-8"));
      return cfg?.vars || {};
    }
  } catch {
    // Ignore parse errors
  }
  return {};
}

const wranglerVars = loadWranglerVars();

const BASE_URL = (
  process.env.BASE_URL ||
  wranglerVars.NEXT_PUBLIC_SITE_URL ||
  "https://vittallifestyle.com"
).replace(/\/+$/, "");

const ADMIN_URL = (
  process.env.ADMIN_URL ||
  "https://admin.vittallifestyle.com"
).replace(/\/+$/, "");

const ADMIN_EMAIL =
  process.env.ADMIN_EMAIL ||
  wranglerVars.ADMIN_EMAIL ||
  "admin@vittallifestyle.com";

const ADMIN_PASSWORD =
  process.env.ADMIN_PASSWORD || wranglerVars.ADMIN_PASSWORD || "";

const WA_VERIFY_TOKEN =
  process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN ||
  wranglerVars.WHATSAPP_WEBHOOK_VERIFY_TOKEN ||
  "";

const EXPECTED_RZP_KEY =
  process.env.RAZORPAY_KEY_ID || wranglerVars.RAZORPAY_KEY_ID || "";

const CREATE_ORDER_MODE = process.argv.includes("--create-order");
const UA = "Vittal-QA-E2E/1.0";

const results = [];
let adminCookieHeader = "";

function record(phase, name, ok, detail = "") {
  results.push({ phase, name, ok, detail });
  const icon = ok ? "PASS" : "FAIL";
  console.log(`  [${icon}] (${phase}) ${name}${detail ? ` — ${detail}` : ""}`);
}

async function req(url, options = {}) {
  const {
    method = "GET",
    headers = {},
    body = undefined,
    redirect = "manual",
    cookie = "",
  } = options;

  const finalHeaders = {
    "User-Agent": UA,
    ...headers,
  };
  if (cookie) {
    finalHeaders["Cookie"] = cookie;
  }
  if (body !== undefined && !finalHeaders["Content-Type"]) {
    finalHeaders["Content-Type"] = "application/json";
  }

  const res = await fetch(url, {
    method,
    headers: finalHeaders,
    body:
      body !== undefined && typeof body !== "string"
        ? JSON.stringify(body)
        : body,
    redirect,
  });

  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // Non-JSON response (e.g. HTML)
  }

  // Extract cookies when present
  let setCookie = "";
  if (typeof res.headers.getSetCookie === "function") {
    const arr = res.headers.getSetCookie();
    if (arr.length > 0) {
      setCookie = arr.map((c) => c.split(";")[0]).join("; ");
    }
  } else {
    const raw = res.headers.get("set-cookie");
    if (raw) {
      setCookie = raw.split(";")[0];
    }
  }

  return {
    status: res.status,
    headers: res.headers,
    location: res.headers.get("location") || "",
    setCookie,
    text,
    json,
  };
}

async function runPhaseSmokeAndBrand() {
  console.log("\n=== PHASE 1: Storefront Smoke & Brand Identity ===");
  const pages = [
    "/",
    "/products",
    "/products/whey-protein-isolate",
    "/products/red-vl-athletic-tee",
    "/cart",
    "/wishlist",
    "/checkout",
    "/order-tracking",
    "/about",
    "/brand",
    "/contact",
    "/privacy",
    "/terms-and-conditions",
    "/return",
    "/shipping-and-delivery",
  ];

  for (const p of pages) {
    const res = await req(`${BASE_URL}${p}`);
    record("SMOKE", `GET ${p}`, res.status === 200, `HTTP ${res.status}`);
  }

  const home = await req(`${BASE_URL}/`);
  const hasBrandLogos =
    home.text.includes("vl-logo-light-bg.png") ||
    home.text.includes("vl-app-icon.png");
  const hasFonts =
    home.text.includes("Outfit") || home.text.includes("Poppins");
  const hasTagline = home.text.includes("A Lifestyle Beyond Limits");
  const noLegacyJam =
    !home.text.includes("Turkiye Jam") && !home.text.toLowerCase().includes("zupestore");
  record("UI", "Home official logo & favicon markers", hasBrandLogos);
  record("UI", "Home Outfit/Poppins font tokens", hasFonts);
  record("UI", "Home official tagline present", hasTagline);
  record("UI", "No Turkiye Jam / Zupe strings on /", noLegacyJam);

  const about = await req(`${BASE_URL}/about`);
  record(
    "UI",
    "/about Mission & Vision present",
    about.text.includes("Mission") && about.text.includes("Vision")
  );

  const pdp = await req(`${BASE_URL}/products/whey-protein-isolate`);
  record(
    "UI",
    "PDP Whey Protein Isolate + Select Weight label",
    pdp.text.includes("Whey Protein Isolate") && pdp.text.includes("Select Weight")
  );

  // Catalog & storefront APIs
  const prods = await req(`${BASE_URL}/api/products`);
  record(
    "FUNC",
    "GET /api/products (D1 source)",
    prods.status === 200 &&
      prods.json?.success === true &&
      prods.json?.source === "cloudflare-d1" &&
      Array.isArray(prods.json?.products) &&
      prods.json.products.length > 0,
    `source=${prods.json?.source}, count=${prods.json?.products?.length ?? 0}`
  );

  for (const ep of [
    "/api/content/banners",
    "/api/content/categories",
    "/api/inventory/check?ids=whey-protein-isolate",
    "/api/reviews?productId=whey-protein-isolate",
  ]) {
    const r = await req(`${BASE_URL}${ep}`);
    record("FUNC", `GET ${ep}`, r.status === 200, `HTTP ${r.status}`);
  }

  const pin = await req(`${BASE_URL}/api/location/pincode?pincode=680001`);
  record(
    "FUNC",
    "GET /api/location/pincode?pincode=680001",
    pin.status === 200 &&
      JSON.stringify(pin.json || {}).toLowerCase().includes("thrissur"),
    `HTTP ${pin.status}`
  );
}

async function runPhaseAuthAndRbac() {
  console.log("\n=== PHASE 2: Auth & RBAC Security Guards ===");

  const subdomainGuards = [
    `${ADMIN_URL}/orders`,
    `${ADMIN_URL}/products`,
  ];
  for (const url of subdomainGuards) {
    const r = await req(url);
    const ok = r.status === 307 && r.location.includes("/admin/login");
    record("AUTH", `Unauth subdomain ${url.replace(ADMIN_URL, "")}`, ok, `HTTP ${r.status} -> ${r.location}`);
  }

  const mainGuards = [
    { path: "/admin/orders", expectLoc: "/admin/login" },
    { path: "/account", expectLoc: "/signin" },
    { path: "/orders", expectLoc: "/signin" },
  ];
  for (const g of mainGuards) {
    const r = await req(`${BASE_URL}${g.path}`);
    const ok = r.status === 307 && r.location.includes(g.expectLoc);
    record("AUTH", `Unauth ${g.path}`, ok, `HTTP ${r.status} -> ${r.location}`);
  }

  const protectedApis = [
    { method: "GET", path: "/api/admin/orders" },
    { method: "GET", path: "/api/admin/customers" },
    { method: "GET", path: "/api/admin/rto-ledger" },
    { method: "GET", path: "/api/admin/abandoned-checkouts" },
    { method: "POST", path: "/api/products", body: { name: "Blocked" } },
    { method: "DELETE", path: "/api/products?id=nonexistent" },
  ];
  for (const a of protectedApis) {
    const r = await req(`${BASE_URL}${a.path}`, {
      method: a.method,
      body: a.body,
    });
    record("AUTH", `Unauth ${a.method} ${a.path} -> 401`, r.status === 401, `HTTP ${r.status}`);
  }
}

async function runPhasePayments() {
  console.log("\n=== PHASE 3: Razorpay & Payment Verification ===");

  const invalidAmt = await req(`${BASE_URL}/api/razorpay/create-order`, {
    method: "POST",
    body: { amount: 0 },
  });
  record("PAY", "Razorpay create-order amount=0 rejected", invalidAmt.status === 400, `HTTP ${invalidAmt.status}`);

  const validInit = await req(`${BASE_URL}/api/razorpay/create-order`, {
    method: "POST",
    body: { amount: 1, receipt: `qa_probe_${Date.now()}`, notes: { qa: "e2e" } },
  });
  const initOk =
    validInit.status === 200 &&
    validInit.json?.success === true &&
    typeof validInit.json?.orderId === "string" &&
    validInit.json.orderId.startsWith("order_") &&
    (!EXPECTED_RZP_KEY || validInit.json?.keyId === EXPECTED_RZP_KEY);
  record(
    "PAY",
    "Razorpay live create-order initializes cleanly",
    initOk,
    `HTTP ${validInit.status} orderId=${validInit.json?.orderId || validInit.json?.error || "none"} keyId=${validInit.json?.keyId || ""}`
  );

  const badSig = await req(`${BASE_URL}/api/razorpay/verify-payment`, {
    method: "POST",
    body: {
      razorpay_order_id: "order_test_123",
      razorpay_payment_id: "pay_test_123",
      razorpay_signature: "invalid_sig",
    },
  });
  record("PAY", "Razorpay tampered signature rejected", badSig.status === 400, `HTTP ${badSig.status}`);

  const badCashfree = await req(`${BASE_URL}/api/cashfree/verify-payment`, {
    method: "POST",
    body: {},
  });
  record("PAY", "Cashfree missing order_id rejected", badCashfree.status === 400, `HTTP ${badCashfree.status}`);
}

async function runPhaseWhatsApp() {
  console.log("\n=== PHASE 4: WhatsApp Webhooks & OTP Guards ===");

  if (WA_VERIFY_TOKEN) {
    const okVerify = await req(
      `${BASE_URL}/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=${encodeURIComponent(WA_VERIFY_TOKEN)}&hub.challenge=qa_challenge_777`
    );
    record(
      "WA",
      "Webhook GET verification valid token",
      okVerify.status === 200 && okVerify.text === "qa_challenge_777",
      `HTTP ${okVerify.status}`
    );
  } else {
    record("WA", "Webhook GET verification valid token (skipped: no token env)", true, "skipped");
  }

  const badVerify = await req(
    `${BASE_URL}/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=wrong_token&hub.challenge=qa_challenge_777`
  );
  record("WA", "Webhook GET invalid token rejected (403)", badVerify.status === 403, `HTTP ${badVerify.status}`);

  const benignPost = await req(`${BASE_URL}/api/webhooks/whatsapp`, {
    method: "POST",
    body: { object: "whatsapp_business_account", entry: [] },
  });
  record(
    "WA",
    "Webhook POST benign payload -> EVENT_RECEIVED",
    benignPost.status === 200 && benignPost.json?.success === true,
    `HTTP ${benignPost.status}`
  );

  const waMissingPhone = await req(`${BASE_URL}/api/whatsapp-test`);
  record("WA", "/api/whatsapp-test missing phone rejected", waMissingPhone.status === 400, `HTTP ${waMissingPhone.status}`);

  const badOtp = await req(`${BASE_URL}/api/auth/whatsapp/verify-otp`, {
    method: "POST",
    body: { phone: "9999900000", code: "000000" },
  });
  record("WA", "Invalid OTP verification rejected", badOtp.status === 400, `HTTP ${badOtp.status}`);
}

async function runPhaseLogisticsAndAdmin() {
  console.log("\n=== PHASE 5 & 6: Tracking, Promos, Admin ERP & D1 Product CRUD ===");

  const trackEmpty = await req(`${BASE_URL}/api/orders/track`);
  record("LOG", "Track API missing query -> 400", trackEmpty.status === 400, `HTTP ${trackEmpty.status}`);

  const trackMissing = await req(`${BASE_URL}/api/orders/track?query=VL-NONEXISTENT-9999`);
  record("LOG", "Track API unknown ID -> 404", trackMissing.status === 404, `HTTP ${trackMissing.status}`);

  const badPromo = await req(`${BASE_URL}/api/promo-codes/validate`, {
    method: "POST",
    body: { code: "INVALID_QA_CODE_999", subtotal: 2499 },
  });
  record(
    "FUNC",
    "Invalid promo code returns valid:false",
    badPromo.status === 200 && badPromo.json?.valid === false,
    `HTTP ${badPromo.status}`
  );

  if (!ADMIN_PASSWORD) {
    record("ADM", "Admin login & ERP checks", false, "ADMIN_PASSWORD not set");
    return;
  }

  const loginRes = await req(`${BASE_URL}/api/admin/auth/login`, {
    method: "POST",
    body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
  });
  adminCookieHeader = loginRes.setCookie;
  record(
    "ADM",
    "POST /api/admin/auth/login",
    loginRes.status === 200 && loginRes.json?.success === true && Boolean(adminCookieHeader),
    `HTTP ${loginRes.status}`
  );

  if (!adminCookieHeader) return;

  const erpRoutes = [
    "/api/admin/orders",
    "/api/admin/promo-codes",
    "/api/admin/rto-ledger",
    "/api/admin/customers",
    "/api/admin/reports",
    "/api/admin/whatsapp",
    "/api/admin/abandoned-checkouts",
    "/api/admin/suppliers",
    "/api/admin/expenses",
  ];
  for (const r of erpRoutes) {
    const res = await req(`${BASE_URL}${r}`, { cookie: adminCookieHeader });
    record(
      "ADM",
      `Authenticated GET ${r}`,
      res.status === 200 && res.json?.success === true,
      `HTTP ${res.status}`
    );
  }

  // Promo lifecycle: Create -> Validate -> Delete
  const testCode = `QAE2E_${Date.now().toString().slice(-4)}`;
  const promoCreate = await req(`${BASE_URL}/api/admin/promo-codes`, {
    method: "POST",
    cookie: adminCookieHeader,
    body: {
      code: testCode,
      description: "Automated E2E test coupon",
      discount_type: "FLAT",
      discount_value: 50,
      min_order_amount: 500,
      is_active: true,
    },
  });
  const couponId = promoCreate.json?.coupon?.id;
  record("ADM", "Create QA promo code", promoCreate.status === 200 && Boolean(couponId), `id=${couponId}`);

  if (couponId) {
    const promoVal = await req(`${BASE_URL}/api/promo-codes/validate`, {
      method: "POST",
      body: { code: testCode, subtotal: 2499 },
    });
    record(
      "FUNC",
      "Validate created QA promo code",
      promoVal.status === 200 && promoVal.json?.valid === true && Number(promoVal.json?.discount) === 50,
      `discount=${promoVal.json?.discount}`
    );

    const promoDel = await req(`${BASE_URL}/api/admin/promo-codes?id=${encodeURIComponent(couponId)}`, {
      method: "DELETE",
      cookie: adminCookieHeader,
    });
    record("ADM", "Cleanup QA promo code", promoDel.status === 200 && promoDel.json?.success === true);
  }

  // Product D1 CRUD lifecycle: Create -> Read -> Update -> Delete
  const qaSlug = `qa-e2e-item-${Date.now()}`;
  const prodCreate = await req(`${BASE_URL}/api/products`, {
    method: "POST",
    cookie: adminCookieHeader,
    body: {
      name: "[QA_TEST] Automated E2E Supplement",
      slug: qaSlug,
      subtitle: "Automated QA E2E Test Product",
      description: "Temporary QA test record — cleaned up automatically",
      price: 999,
      mrp: 1499,
      category: "Supplements",
      subcategory: "Whey Protein",
      stock_count: 5,
      variant_label: "Select Weight",
      features: ["QA Point 1", "QA Point 2"],
      variants: [{ label: "500 g", price: 999, mrp: 1499, stock_count: 5 }],
    },
  });
  const prodId = prodCreate.json?.product?.id;
  record("ADM", "Create QA product in D1", prodCreate.status === 200 && Boolean(prodId), `id=${prodId}`);

  if (prodId) {
    const prodRead = await req(`${BASE_URL}/api/products?id=${encodeURIComponent(prodId)}`);
    const readOk =
      prodRead.status === 200 &&
      prodRead.json?.product?.id === prodId &&
      prodRead.json?.product?.subcategory === "Whey Protein" &&
      Array.isArray(prodRead.json?.product?.variants) &&
      prodRead.json.product.variants.length === 1;
    record("ADM", "Read back QA product from D1 (subcategory & variants intact)", readOk, `HTTP ${prodRead.status} source=${prodRead.json?.source}`);

    const prodUpdate = await req(`${BASE_URL}/api/products`, {
      method: "PUT",
      cookie: adminCookieHeader,
      body: { id: prodId, price: 1099 },
    });
    record(
      "ADM",
      "Update QA product preserves existing name/slug",
      prodUpdate.status === 200 &&
        prodUpdate.json?.product?.name === "[QA_TEST] Automated E2E Supplement" &&
        Number(prodUpdate.json?.product?.price) === 1099,
      `price=${prodUpdate.json?.product?.price}`
    );

    const prodDel = await req(`${BASE_URL}/api/products?id=${encodeURIComponent(prodId)}`, {
      method: "DELETE",
      cookie: adminCookieHeader,
    });
    record("ADM", "Cleanup QA product from D1", prodDel.status === 200 && prodDel.json?.success === true);
  }

  if (CREATE_ORDER_MODE) {
    console.log("\n=== OPTIONAL: Storefront COD Order Create + Immediate Cancel ===");
    const ordCreate = await req(`${BASE_URL}/api/orders`, {
      method: "POST",
      body: {
        customer_name: "[QA_TEST] Automation Runner",
        customer_email: "qa-automation@vittallifestyle.com",
        customer_phone: "9999900001",
        shipping_address: "QA Test Address, Thrissur",
        city: "Thrissur",
        postal_code: "680001",
        total_amount: 2548,
        payment_method: "Cash on Delivery",
        items: [
          {
            product_id: "whey-protein-isolate",
            name: "Whey Protein Isolate",
            price: 2499,
            quantity: 1,
          },
        ],
      },
    });
    const createdOrderId = ordCreate.json?.order?.id;
    record("FUNC", "Opt-in COD order creation", ordCreate.status === 200 && Boolean(createdOrderId), `orderId=${createdOrderId}`);

    if (createdOrderId) {
      const ordCancel = await req(`${BASE_URL}/api/orders/cancel`, {
        method: "POST",
        body: { orderId: createdOrderId, reason: "Automated QA E2E cleanup" },
      });
      record("FUNC", "Opt-in order immediate cancellation cleanup", ordCancel.status === 200, `HTTP ${ordCancel.status}`);
    }
  }
}

async function main() {
  console.log(`Vittal Lifestyle E2E QA Suite`);
  console.log(`Target Storefront : ${BASE_URL}`);
  console.log(`Target Admin      : ${ADMIN_URL}`);
  console.log(`Create Order Mode : ${CREATE_ORDER_MODE ? "ENABLED" : "SAFE (non-destructive)"}`);

  await runPhaseSmokeAndBrand();
  await runPhaseAuthAndRbac();
  await runPhasePayments();
  await runPhaseWhatsApp();
  await runPhaseLogisticsAndAdmin();

  const total = results.length;
  const passed = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok);

  console.log("\n========================================");
  console.log(`QA SUMMARY: ${passed}/${total} checks passed (${failed.length} failed)`);
  if (failed.length > 0) {
    console.log("FAILED CHECKS:");
    for (const f of failed) {
      console.log(`  - [${f.phase}] ${f.name}: ${f.detail}`);
    }
    process.exit(1);
  }
  console.log("ALL AUTOMATED E2E CHECKS PASSED.");
}

main().catch((err) => {
  console.error("E2E Suite Fatal Error:", err);
  process.exit(1);
});
