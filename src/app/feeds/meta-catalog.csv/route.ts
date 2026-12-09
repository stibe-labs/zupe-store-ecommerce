import { NextRequest, NextResponse } from "next/server";
import { generateMetaCatalogCsv } from "@/lib/metaCatalogFeed";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: NextRequest) {
  try {
    const requestOrigin = req.nextUrl?.origin;
    const csv = await generateMetaCatalogCsv(requestOrigin);

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'inline; filename="meta-catalog.csv"',
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0",
        Pragma: "no-cache",
        Expires: "0",
      },
    });
  } catch (err: any) {
    console.error("Meta catalog CSV generation failed:", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to generate Meta catalog feed" },
      { status: 500 }
    );
  }
}
