import { NextRequest, NextResponse } from "next/server";
import {
  listRefundRequests,
  updateRefundRequestStatus,
  RefundRequestStatus,
} from "@/lib/refundRequestStore";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const VALID_STATUSES: RefundRequestStatus[] = [
  "pending",
  "under_review",
  "approved",
  "refunded",
  "rejected",
];

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status") || undefined;
    const search = searchParams.get("search") || undefined;

    const { requests, summary } = await listRefundRequests({
      status,
      search,
    });

    return NextResponse.json({
      success: true,
      requests,
      summary,
    });
  } catch (err: any) {
    console.error("GET /api/admin/refund-requests error:", err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to fetch refund requests" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const id = String(body?.id || "").trim();
    const status = String(body?.status || "").trim().toLowerCase() as RefundRequestStatus;
    const transaction_ref =
      body?.transaction_ref !== undefined ? String(body.transaction_ref) : undefined;
    const admin_notes =
      body?.admin_notes !== undefined ? String(body.admin_notes) : undefined;

    if (!id) {
      return NextResponse.json(
        { success: false, error: "Refund request ID is required." },
        { status: 400 }
      );
    }

    if (!VALID_STATUSES.includes(status)) {
      return NextResponse.json(
        { success: false, error: "Invalid refund request status." },
        { status: 400 }
      );
    }

    const result = await updateRefundRequestStatus(id, {
      status,
      transaction_ref,
      admin_notes,
    });

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error || "Failed to update refund request" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      request: result.request,
    });
  } catch (err: any) {
    console.error("PATCH /api/admin/refund-requests error:", err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to update refund request" },
      { status: 500 }
    );
  }
}
