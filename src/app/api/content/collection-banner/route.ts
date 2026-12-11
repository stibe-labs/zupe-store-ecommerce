import { NextRequest, NextResponse } from "next/server";
import {
  getCollectionBanner,
  saveCollectionBanner,
  DEFAULT_COLLECTION_BANNER,
  CollectionBannerConfig,
} from "@/lib/storeContent";
import { ADMIN_COOKIE_NAME, verifyAdminSessionToken } from "@/lib/adminAuth";

async function checkAdminAuth(req: NextRequest): Promise<boolean> {
  const token = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  if (!token) return false;
  const session = await verifyAdminSessionToken(token);
  return session.valid;
}

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  try {
    const banner = await getCollectionBanner();
    return NextResponse.json(
      { success: true, banner },
      { headers: { "Cache-Control": "no-store, must-revalidate" } }
    );
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const isAdmin = await checkAdminAuth(req);
    if (!isAdmin) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Admin privileges required." },
        { status: 401 }
      );
    }

    const body = await req.json();

    if (body.action === "reset_defaults") {
      const reset = await saveCollectionBanner({ ...DEFAULT_COLLECTION_BANNER });
      return NextResponse.json({ success: true, banner: reset });
    }

    const { banner } = body;
    if (!banner || typeof banner !== "object") {
      return NextResponse.json(
        { success: false, error: "Invalid collection banner payload provided." },
        { status: 400 }
      );
    }

    const updated = await saveCollectionBanner(banner as Partial<CollectionBannerConfig>);
    return NextResponse.json({ success: true, banner: updated });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
