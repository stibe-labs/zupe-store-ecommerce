import { NextRequest, NextResponse } from "next/server";
import { addInfluencerLink, deleteInfluencerLink } from "@/lib/influencerService";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { influencer_id, name, destination, custom_code } = body;

    if (!influencer_id || !name) {
      return NextResponse.json(
        { success: false, error: "Influencer ID and Link Name are required." },
        { status: 400 }
      );
    }

    const link = await addInfluencerLink({
      influencer_id,
      name,
      destination: destination || "home",
      custom_code,
    });

    return NextResponse.json({
      success: true,
      link,
    });
  } catch (err: any) {
    console.error("POST /api/admin/influencers/links error:", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    let linkId = (searchParams.get("id") || searchParams.get("linkId") || "").trim();

    if (!linkId) {
      try {
        const body = await req.json();
        linkId = (body?.id || body?.linkId || "").trim();
      } catch {
        // No JSON body provided
      }
    }

    if (!linkId) {
      return NextResponse.json(
        { success: false, error: "Link ID is required." },
        { status: 400 }
      );
    }

    const result = await deleteInfluencerLink(linkId);
    if (!result.deleted) {
      return NextResponse.json(
        { success: false, error: "Tracking link not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      deleted: true,
      link: result.link,
    });
  } catch (err: any) {
    console.error("DELETE /api/admin/influencers/links error:", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
