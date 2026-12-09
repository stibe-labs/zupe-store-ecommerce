import { NextRequest, NextResponse } from "next/server";
import { getSuppliers, addSupplier, updateSupplier, deleteSupplier } from "@/lib/erpStore";

export async function GET(req: NextRequest) {
  try {
    const suppliers = await getSuppliers();
    return NextResponse.json({ success: true, suppliers });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      name,
      code,
      contact_person,
      email,
      phone,
      address,
      initial_rto_balance,
      cod_collector,
      payout_model,
      cod_advance_amount,
      cod_advance_refundable,
      payout_days,
      rto_policy,
    } = body;

    if (!name || !code) {
      return NextResponse.json(
        { success: false, error: "Supplier Name and Supplier Code are required" },
        { status: 400 }
      );
    }

    const supplier = await addSupplier({
      name,
      code,
      contact_person,
      email,
      phone,
      address,
      initial_rto_balance: Number(initial_rto_balance) || 0,
      cod_collector,
      payout_model,
      cod_advance_amount: Number(cod_advance_amount) || 0,
      cod_advance_refundable: Boolean(cod_advance_refundable),
      payout_days: payout_days !== undefined ? Number(payout_days) : 7,
      rto_policy,
    });

    return NextResponse.json({ success: true, supplier });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, ...updates } = body;

    if (!id) {
      return NextResponse.json(
        { success: false, error: "Supplier ID is required" },
        { status: 400 }
      );
    }

    const sanitizedUpdates: Record<string, any> = { ...updates };
    for (const numField of [
      "available_rto_balance",
      "total_credits_added",
      "total_credits_used",
      "pending_credits",
      "cod_advance_amount",
      "payout_days",
    ]) {
      if (sanitizedUpdates[numField] !== undefined) {
        const val = Number(sanitizedUpdates[numField]);
        if (Number.isNaN(val) || val < 0) {
          return NextResponse.json(
            { success: false, error: `${numField} must be a non-negative number.` },
            { status: 400 }
          );
        }
        sanitizedUpdates[numField] = val;
      }
    }

    const updated = await updateSupplier(id, sanitizedUpdates);
    return NextResponse.json({ success: true, supplier: updated });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    let id = (searchParams.get("id") || "").trim();

    if (!id) {
      try {
        const body = await req.json();
        id = (body?.id || "").trim();
      } catch {
        // No JSON body provided
      }
    }

    if (!id) {
      return NextResponse.json(
        { success: false, error: "Supplier ID is required." },
        { status: 400 }
      );
    }

    const result = await deleteSupplier(id);
    if (!result.deleted) {
      return NextResponse.json(
        { success: false, error: "Supplier not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, deleted: true, supplier: result.supplier });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
