import { NextRequest, NextResponse } from "next/server";
import { getSettings, saveSettings, ERPIntegrationsSettings } from "@/lib/erpStore";

export async function GET(req: NextRequest) {
  try {
    const settings = await getSettings();
    return NextResponse.json({ success: true, settings });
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
        const { testRazorpayConnection } = await import("@/lib/razorpay");
        const testRes = await testRazorpayConnection();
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
        const cleanAccount = String(body.accountId || "").replace(/^act_/, "").trim();
        const token = String(body.token || "").trim();
        if (!cleanAccount || !token) {
          return NextResponse.json({
            success: false,
            message: "Meta Ad Account ID and Access Token are required.",
          });
        }
        try {
          const metaRes = await fetch(
            `https://graph.facebook.com/v21.0/act_${cleanAccount}?fields=name,account_status,currency&access_token=${encodeURIComponent(token)}`
          );
          const metaData = await metaRes.json();
          if (metaData && !metaData.error) {
            return NextResponse.json({
              success: true,
              message: `Connected to Meta Ad Account "${metaData.name || `act_${cleanAccount}`}" (${metaData.currency || "INR"}).`,
              accountDetails: metaData,
            });
          }

          const meRes = await fetch(
            `https://graph.facebook.com/v21.0/me?fields=id,name&access_token=${encodeURIComponent(token)}`
          );
          const meData = await meRes.json();
          if (meData && meData.id && !meData.error) {
            return NextResponse.json({
              success: true,
              message: `Meta CAPI token verified (${meData.name || meData.id}). Grant 'ads_read' permission on act_${cleanAccount} to sync daily ad spend.`,
            });
          }

          return NextResponse.json({
            success: false,
            message: `Meta API Error: ${metaData?.error?.message || meData?.error?.message || "Invalid Ad Account ID or expired Access Token."}`,
          });
        } catch (err: any) {
          return NextResponse.json({
            success: false,
            message: `Meta Graph API network error: ${err?.message || "Connection failed"}`,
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
              name: "Vittal Lifestyle Performance Stack",
              quantity: 1,
              price: 1099,
              image: "/vl-logo-nobg.png",
            },
          ],
        });

        if (res.success && !res.skipped) {
          return NextResponse.json({
            success: true,
            message: `Test order confirmation email dispatched from support@vittallifestyle.com to ${testTo}!`,
          });
        } else {
          return NextResponse.json({
            success: false,
            message: res.error || res.message || "Email dispatch failed. Please verify SMTP credentials.",
          });
        }
      }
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
