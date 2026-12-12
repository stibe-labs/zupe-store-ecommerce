import { NextRequest, NextResponse } from "next/server";
import { getExpenses, addExpense, deleteExpense, isExpenseExcludedFromPL } from "@/lib/erpStore";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const category = searchParams.get("category") || undefined;
    const month = searchParams.get("month") || undefined;
    const startDate = searchParams.get("startDate") || undefined;
    const endDate = searchParams.get("endDate") || undefined;

    // Fetch all expenses for the selected period BEFORE category filtering so summary cards stay populated
    const periodExpenses = await getExpenses(undefined, { month, startDate, endDate });

    const totalExpense = periodExpenses.reduce((sum, e) => sum + Number(e.amount), 0);
    const plOverheadTotal = periodExpenses
      .filter((e) => !isExpenseExcludedFromPL(e.category))
      .reduce((sum, e) => sum + Number(e.amount), 0);
    const cashFlowOnlyTotal = periodExpenses
      .filter((e) => isExpenseExcludedFromPL(e.category))
      .reduce((sum, e) => sum + Number(e.amount), 0);
    const categoryTotals: Record<string, number> = {};
    periodExpenses.forEach((e) => {
      categoryTotals[e.category] = (categoryTotals[e.category] || 0) + Number(e.amount);
    });

    const expenses =
      category && category !== "all"
        ? periodExpenses.filter((e) => e.category === category)
        : periodExpenses;

    return NextResponse.json({
      success: true,
      expenses,
      totalExpense,
      plOverheadTotal,
      cashFlowOnlyTotal,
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
      product_id,
      paid_from,
    });

    return NextResponse.json({ success: true, expense: newExpense });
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
