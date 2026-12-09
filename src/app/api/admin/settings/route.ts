import { NextRequest, NextResponse } from "next/server";
import { getSettings, saveSettings, ERPIntegrationsSettings } from "@/lib/erpStore";

export async function GET(req: NextRequest) {
  try {
    const settings = await getSettings();
    const envRzpKey = (process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "").trim();
    const resolvedSettings = {
      ...settings,
      razorpay: {
        ...settings.razorpay,
        keyId: settings.razorpay?.keyId || envRzpKey,
        mode: (settings.razorpay?.keyId || envRzpKey).startsWith("rzp_live") ? "live" : "test",
        webhookUrl: settings.razorpay?.webhookUrl || "https://zupe-store.stibelabs.workers.dev/api/razorpay/webhook",
        isActive: Boolean(settings.razorpay?.isActive ?? Boolean(envRzpKey)),
      },
    };
    return NextResponse.json({ success: true, settings: resolvedSettings });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // Check if this is a connection test request
    if (body.action === "test_connection") {
      const { provider } = body;
      if (provider === "razorpay") {
        const keyId = (body.keyId || process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "").trim();
        const keySecret = (body.keySecret || process.env.RAZORPAY_KEY_SECRET || "").trim();
        if (!keyId || !keySecret) {
          return NextResponse.json({
            success: false,
            message: "RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET is not configured in worker environment.",
          });
        }
        try {
          const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
          const rzpRes = await fetch("https://api.razorpay.com/v1/payments?count=1", {
            headers: { Authorization: `Basic ${auth}` },
            signal: AbortSignal.timeout(8000),
          });
          if (!rzpRes.ok) {
            return NextResponse.json({
              success: false,
              message: `Razorpay API authentication failed (${rzpRes.status}). Check Key ID / Secret.`,
            });
          }
          const rzpData = (await rzpRes.json()) as any;
          return NextResponse.json({
            success: true,
            keyId,
            message: `Razorpay connected (${keyId.startsWith("rzp_live") ? "LIVE" : "TEST"} mode). ${Array.isArray(rzpData?.items) ? "Settlements & Payments API accessible." : ""}`,
          });
        } catch (err: any) {
          return NextResponse.json({
            success: false,
            message: `Razorpay connection error: ${err.message}`,
          });
        }
      }

      if (provider === "shopify") {
        const domain = body.domain || "";
        const token = body.token || "";
        const { testShopifyConnection } = await import("@/lib/shopifyOutbound");
        const testRes = await testShopifyConnection(domain, token, body.apiVersion || "2024-01");
        return NextResponse.json(testRes);
      }

      if (provider === "shiprocket") {
        const { testShiprocketConnection } = await import("@/lib/shiprocketService");
        const testRes = await testShiprocketConnection({
          email: body.email,
          password: body.password,
          token: body.token,
        });
        return NextResponse.json(testRes);
      }

      if (provider === "meta") {
        const pixelId = body.pixelId || "2452586698455782";
        const token = body.token || "";
        const testEventCode = body.testEventCode?.trim();

        if (!token || token.startsWith("EAAK10928374...")) {
          return NextResponse.json({
            success: false,
            message: "Meta System User Access Token is required. Generate one in Meta Events Manager > Pixel Settings > Conversions API.",
          });
        }

        try {
          // 1. Verify token & pixel with Meta Graph API
          const verifyUrl = `https://graph.facebook.com/v19.0/${encodeURIComponent(pixelId)}?access_token=${encodeURIComponent(token)}&fields=id,name`;
          const metaRes = await fetch(verifyUrl);
          const metaData = (await metaRes.json()) as any;

          if (!metaRes.ok || metaData.error) {
            return NextResponse.json({
              success: false,
              message: metaData?.error?.message || "Meta API authentication failed. Please verify your Access Token.",
            });
          }

          // 2. If testEventCode is supplied, dispatch a live test Purchase event!
          let testEventMsg = "";
          if (testEventCode) {
            const { sendMetaConversionsPurchase } = await import("@/lib/metaConversionsApi");
            const testOrderRes = await sendMetaConversionsPurchase({
              orderId: `TEST_CAPI_${Date.now().toString().slice(-6)}`,
              totalAmount: 999,
              customerName: "Test Customer",
              customerEmail: "test@zupestore.in",
              customerPhone: "9876543210",
              items: [{ id: "test_item", name: "Meta CAPI Test Product", price: 999, quantity: 1 }],
              testEventCode,
            });

            if (testOrderRes.success && !testOrderRes.skipped) {
              testEventMsg = ` Live test Purchase event sent with code "${testEventCode}"! Check your Meta Events Manager "Test Events" tab.`;
            } else if (testOrderRes.error) {
              testEventMsg = ` (Test event dispatch error: ${JSON.stringify(testOrderRes.error)})`;
            }
          }

          return NextResponse.json({
            success: true,
            message: `Meta Pixel verified: "${metaData.name || pixelId}" (ID: ${metaData.id || pixelId}).${testEventMsg}`,
          });
        } catch (err: any) {
          return NextResponse.json({
            success: false,
            message: `Meta API connection error: ${err.message}`,
          });
        }
      }

      if (provider === "email" || provider === "smtp") {
        const testTo = (body.to || body.email || "").trim();
        if (!testTo || !testTo.includes("@")) {
          return NextResponse.json({
            success: false,
            message: "Please enter a valid recipient email address to test order confirmation delivery.",
          });
        }
        const { sendOrderConfirmationEmail } = await import("@/lib/orderEmailService");
        const res = await sendOrderConfirmationEmail({
          orderId: `test_${Date.now().toString().slice(-6)}`,
          customerName: body.name || "Test Customer",
          customerEmail: testTo,
          customerPhone: "+91 98765 43210",
          shippingAddress: "Flat 101, Lotus Boulevard, Sector 100",
          city: "Noida",
          state: "Uttar Pradesh",
          postalCode: "201304",
          totalAmount: 1099,
          subtotal: 1050,
          discountAmount: 0,
          shippingCost: 49,
          paymentMethod: body.paymentMethod || "Cash on Delivery",
          paymentStatus: body.paymentMethod === "Prepaid" ? "paid" : "pending",
          items: [
            {
              name: "Dynamic Water Ripple Night Light",
              quantity: 1,
              price: 1050,
              image: "/products/ripple/ripple-amber.jpg",
            },
          ],
        });

        if (res.success && !res.skipped) {
          return NextResponse.json({
            success: true,
            message: `Test order confirmation email dispatched from zupestoreonline@gmail.com to ${testTo}!`,
          });
        } else {
          return NextResponse.json({
            success: false,
            message: res.error || res.message || "Email dispatch failed. Please verify SMTP credentials.",
          });
        }
      }
    }

    if (body.action === "fetch_shiprocket_pickups") {
      const { fetchShiprocketPickupLocations } = await import("@/lib/shiprocketService");
      const pickupRes = await fetchShiprocketPickupLocations();
      return NextResponse.json(pickupRes);
    }

    // Normal settings save
    const updated = await saveSettings(body);
    return NextResponse.json({
      success: true,
      message: "Settings saved successfully",
      settings: updated,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
