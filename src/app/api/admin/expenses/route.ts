import { NextRequest, NextResponse } from "next/server";
import {
  getExpenses,
  addExpense,
  updateExpense,
  deleteExpense,
  getNowISTParts,
  getRecordISTInfo,
} from "@/lib/erpStore";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const category = searchParams.get("category") || undefined;
    const timeframe = (searchParams.get("timeframe") || "all").toLowerCase();
    const customStart = searchParams.get("startDate") || "";
    const customEnd = searchParams.get("endDate") || "";

    const allExpenses = await getExpenses();

    const now = getNowISTParts();
    let startDate = "";
    let endDate = "";
    if (timeframe === "monthly" || timeframe === "thismonth") {
      startDate = `${now.year}-${String(now.month).padStart(2, "0")}-01`;
      const lastDay = new Date(now.year, now.month, 0).getDate();
      endDate = `${now.year}-${String(now.month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
    } else if (timeframe === "last_month" || timeframe === "lastmonth") {
      const prevYear = now.month === 1 ? now.year - 1 : now.year;
      const prevMonth = now.month === 1 ? 12 : now.month - 1;
      const lastDay = new Date(prevYear, prevMonth, 0).getDate();
      startDate = `${prevYear}-${String(prevMonth).padStart(2, "0")}-01`;
      endDate = `${prevYear}-${String(prevMonth).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
    } else if (timeframe === "yearly" || timeframe === "thisyear") {
      startDate = `${now.year}-01-01`;
      endDate = `${now.year}-12-31`;
    } else if (timeframe === "custom") {
      startDate = customStart;
      endDate = customEnd;
    }

    const periodExpenses = (startDate || endDate)
      ? allExpenses.filter((e) => {
          const info = getRecordISTInfo(e.date || e.created_at);
          if (!info) return false;
          if (startDate && info.dateStr < startDate) return false;
          if (endDate && info.dateStr > endDate) return false;
          return true;
        })
      : allExpenses;

    // Summary cards & totals always reflect the full selected period (not zeroed when a category filter is clicked)
    const totalExpense = periodExpenses.reduce((sum, e) => sum + Number(e.amount), 0);
    const categoryTotals: Record<string, number> = {};
    periodExpenses.forEach((e) => {
      categoryTotals[e.category] = (categoryTotals[e.category] || 0) + Number(e.amount);
    });

    const expenses =
      category && category !== "all"
        ? periodExpenses.filter((e) =>
            category === "Supplier payment"
              ? e.category === "Supplier payment" || e.category === "Product cost"
              : e.category === category
          )
        : periodExpenses;

    return NextResponse.json({
      success: true,
      expenses,
      totalExpense,
      categoryTotals,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { category, amount, date, vendor, reference_no, notes, product_id, paid_from } = body;

    if (!category || !amount || !date) {
      return NextResponse.json(
        { success: false, error: "Category, amount, and date are required" },
        { status: 400 }
      );
    }

    const newExpense = await addExpense({
      category,
      amount: Number(amount),
      date,
      vendor,
      reference_no,
      notes,
      product_id: product_id || "",
      paid_from: paid_from || undefined,
    });

    return NextResponse.json({ success: true, expense: newExpense });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, category, amount, date, vendor, reference_no, notes, product_id, paid_from } = body;

    if (!id) {
      return NextResponse.json(
        { success: false, error: "Expense ID is required" },
        { status: 400 }
      );
    }

    const updated = await updateExpense(id, {
      ...(category !== undefined ? { category } : {}),
      ...(amount !== undefined ? { amount: Number(amount) } : {}),
      ...(date !== undefined ? { date } : {}),
      ...(vendor !== undefined ? { vendor } : {}),
      ...(reference_no !== undefined ? { reference_no } : {}),
      ...(notes !== undefined ? { notes } : {}),
      ...(product_id !== undefined ? { product_id: product_id || "" } : {}),
      ...(paid_from !== undefined ? { paid_from } : {}),
    });

    if (!updated) {
      return NextResponse.json(
        { success: false, error: "Expense record not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, expense: updated });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json(
        { success: false, error: "Expense ID is required" },
        { status: 400 }
      );
    }

    await deleteExpense(id);
    return NextResponse.json({ success: true, message: "Expense deleted successfully" });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
