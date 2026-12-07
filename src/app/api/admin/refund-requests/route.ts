import { NextRequest, NextResponse } from "next/server";
import {
  getRefundRequests,
  updateRefundRequestStatus,
  RefundRequestStatus,
} from "@/lib/refundRequestStore";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status") || "all";
    const search = (searchParams.get("search") || "").trim().toLowerCase();

    const all = await getRefundRequests();
    const pendingCount = all.filter(
      (r) => r.status === "pending" || r.status === "under_review"
    ).length;
    const approvedCount = all.filter((r) => r.status === "approved").length;
    const refundedCount = all.filter((r) => r.status === "refunded").length;
    const rejectedCount = all.filter((r) => r.status === "rejected").length;
    const pendingAmount = all
      .filter((r) => r.status === "pending" || r.status === "under_review" || r.status === "approved")
      .reduce((sum, r) => sum + (Number(r.paid_amount) || 0), 0);
    const refundedAmount = all
      .filter((r) => r.status === "refunded")
      .reduce((sum, r) => sum + (Number(r.paid_amount) || 0), 0);

    const filtered = all.filter((r) => {
      if (status !== "all" && r.status !== status) return false;
      if (search) {
        const itemsText = (r.items || []).map((i) => i.name).join(" ").toLowerCase();
        const hit =
          (r.order_id || "").toLowerCase().includes(search) ||
          (r.display_order_id || "").toLowerCase().includes(search) ||
          (r.customer_name || "").toLowerCase().includes(search) ||
          (r.customer_phone || "").toLowerCase().includes(search) ||
          (r.upi_id || "").toLowerCase().includes(search) ||
          (r.transaction_ref || "").toLowerCase().includes(search) ||
          itemsText.includes(search);
        if (!hit) return false;
      }
      return true;
    });

    return NextResponse.json({
      success: true,
      requests: filtered,
      summary: {
        total: all.length,
        pendingCount,
        approvedCount,
        refundedCount,
        rejectedCount,
        pendingAmount,
        refundedAmount,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to fetch refund requests" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const id = String(body.id || "").trim();
    const status = String(body.status || "").trim() as RefundRequestStatus;

    if (!id || !status) {
      return NextResponse.json(
        { success: false, error: "Missing id or status" },
        { status: 400 }
      );
    }

    const validStatuses: RefundRequestStatus[] = [
      "pending",
      "under_review",
      "approved",
      "refunded",
      "rejected",
    ];
    if (!validStatuses.includes(status)) {
      return NextResponse.json(
        { success: false, error: "Invalid refund request status" },
        { status: 400 }
      );
    }

    const updated = await updateRefundRequestStatus(id, {
      status,
      admin_notes: body.admin_notes,
      transaction_ref: body.transaction_ref,
    });

    if (!updated) {
      return NextResponse.json(
        { success: false, error: `Refund request ${id} not found` },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      request: updated,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to update refund request" },
      { status: 500 }
    );
  }
}
