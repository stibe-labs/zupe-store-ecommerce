import { NextResponse } from "next/server";
import { getSettings } from "@/lib/erpStore";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const settings = await getSettings();
    const sp = settings.storeProfile || ({} as any);
    return NextResponse.json({
      success: true,
      freeShippingThreshold: Number(sp.freeShippingThreshold ?? 500),
      underThresholdShippingFee: Number(sp.underThresholdShippingFee ?? 19),
      standardShippingFee: Number(sp.standardShippingFee ?? 49),
    });
  } catch (err: any) {
    return NextResponse.json({
      success: true,
      freeShippingThreshold: 500,
      underThresholdShippingFee: 19,
      standardShippingFee: 49,
    });
  }
}
