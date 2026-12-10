import { NextRequest, NextResponse } from "next/server";
import { executeD1Query } from "@/lib/d1";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = await executeD1Query<{ config_data: string }>(
      "SELECT config_data FROM integrations_config WHERE provider = 'calculator_batches' LIMIT 1"
    );
    if (rows && rows[0]?.config_data) {
      return NextResponse.json({ success: true, data: JSON.parse(rows[0].config_data) });
    }
  } catch {
    // Non-fatal
  }
  return NextResponse.json({ success: true, data: null });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    await executeD1Query(
      `INSERT INTO integrations_config (provider, config_data, is_active, updated_at)
       VALUES ('calculator_batches', ?, 1, datetime('now'))
       ON CONFLICT(provider) DO UPDATE SET
         config_data = excluded.config_data,
         updated_at = excluded.updated_at`,
      [JSON.stringify(body)]
    );
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message }, { status: 500 });
  }
}
