import { NextRequest, NextResponse } from "next/server";
import { executeD1Query } from "@/lib/d1";

const PROVIDER_KEY = "calculator_batches";

export async function GET() {
  try {
    const rows = await executeD1Query<{ config_data: string }>(
      "SELECT config_data FROM integrations_config WHERE provider = ? LIMIT 1",
      [PROVIDER_KEY]
    );
    if (rows && rows.length > 0 && rows[0].config_data) {
      const parsed = JSON.parse(rows[0].config_data);
      return NextResponse.json({ success: true, data: parsed });
    }
  } catch (err) {
    console.warn("Calculator GET fallback:", err);
  }
  return NextResponse.json({
    success: true,
    data: { suppliers: {}, selected: "" },
  });
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const payload = {
      suppliers: body?.suppliers && typeof body.suppliers === "object" ? body.suppliers : {},
      selected: typeof body?.selected === "string" ? body.selected : "",
    };

    await executeD1Query(
      `INSERT INTO integrations_config (provider, config_data, is_active, last_synced_at, updated_at)
       VALUES (?, ?, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
       ON CONFLICT(provider) DO UPDATE SET
         config_data = excluded.config_data,
         updated_at = CURRENT_TIMESTAMP`,
      [PROVIDER_KEY, JSON.stringify(payload)]
    );

    return NextResponse.json({ success: true, data: payload });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
