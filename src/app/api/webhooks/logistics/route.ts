import { NextRequest, NextResponse } from "next/server";
import { processShiprocketWebhook } from "@/lib/shiprocketService";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    success: true,
    message: "Logistics tracking webhook endpoint is active",
  });
}

export async function POST(req: NextRequest) {
  try {
    let body: any = {};
    try {
      body = await req.json();
    } catch {
      body = {};
    }

    if (body.awb || body.awb_code || body.current_status || body.order_id || body.channel_order_id || body.shipment_id) {
      const result = await processShiprocketWebhook(body);
      return NextResponse.json(
        { success: true, acknowledged: true, ...result },
        { status: 200 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        acknowledged: true,
        message: "Logistics webhook endpoint active and ready for events",
      },
      { status: 200 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Webhook processing failed" },
      { status: 500 }
    );
  }
}
