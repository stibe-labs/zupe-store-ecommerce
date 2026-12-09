import { NextRequest, NextResponse } from "next/server";
import { executeD1Query } from "@/lib/d1";
import {
  getERPOrders,
  getExpenses,
  getRemittances,
  getSuppliers,
} from "@/lib/erpStore";
import { getOrderPaymentBreakdown, isCodPaymentMethod } from "@/lib/payments";
import { fetchRazorpaySettlements } from "@/lib/razorpay";
import { roundCurrency } from "@/lib/currency";
import { parseUTCDate } from "@/lib/normalize";

export const dynamic = "force-dynamic";
export const revalidate = 0;

interface MonthCloseRecord {
  month: string;
  openingBalance: number;
  expectedClosing: number;
  actualBankBalance: number;
  difference: number;
  inflowsTotal: number;
  outflowsTotal: number;
  notes?: string;
  closedAt: string;
}

interface MonthCloseStore {
  openingBankBalance: number;
  history: MonthCloseRecord[];
}

function getISTMonthAndDate(raw?: string): { month: string; dateStr: string } | null {
  if (!raw) return null;
  const s = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    return { month: s.slice(0, 7), dateStr: s };
  }
  const d = parseUTCDate(s);
  if (!d) return null;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;
  if (!map.year || !map.month || !map.day) return null;
  return {
    month: `${map.year}-${map.month}`,
    dateStr: `${map.year}-${map.month}-${map.day}`,
  };
}

function getCurrentISTMonth(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;
  return `${map.year}-${map.month}`;
}

async function readMonthCloseStore(): Promise<MonthCloseStore> {
  try {
    const rows = await executeD1Query<{ config_data: string }>(
      "SELECT config_data FROM integrations_config WHERE provider = 'month_close' LIMIT 1"
    );
    if (rows && rows[0]?.config_data) {
      const parsed = JSON.parse(rows[0].config_data);
      return {
        openingBankBalance: Number(parsed?.openingBankBalance) || 0,
        history: Array.isArray(parsed?.history) ? parsed.history : [],
      };
    }
  } catch (err) {
    console.warn("D1 readMonthCloseStore error:", err);
  }
  return { openingBankBalance: 0, history: [] };
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const targetMonth = searchParams.get("month") || getCurrentISTMonth();

    const [store, orders, expenses, remittances, suppliers, settlements] = await Promise.all([
      readMonthCloseStore(),
      getERPOrders(),
      getExpenses(),
      getRemittances(),
      getSuppliers(),
      fetchRazorpaySettlements(100).catch(() => []),
    ]);

    const supplierById = new Map(suppliers.map((s) => [s.id, s]));

    // Determine previous closed month's actual bank balance if available
    const sortedPrev = store.history
      .filter((h) => h.month < targetMonth)
      .sort((a, b) => b.month.localeCompare(a.month));
    const existingForMonth = store.history.find((h) => h.month === targetMonth) || null;
    const defaultOpening =
      existingForMonth !== null
        ? existingForMonth.openingBalance
        : sortedPrev[0]
          ? sortedPrev[0].actualBankBalance
          : store.openingBankBalance;

    // 1. Inflows for targetMonth
    const monthSettlements = settlements.filter((s) => {
      const info = getISTMonthAndDate(s.created_at);
      return info?.month === targetMonth && s.status === "processed";
    });
    const razorpaySettledInflow = monthSettlements.reduce((sum, s) => sum + (Number(s.amount) || 0), 0);

    // Also include direct online receipts (if settlements API returned none for older/manual orders)
    const onlineOrderReceipts = orders.reduce((sum, o) => {
      const info = getISTMonthAndDate(o.created_at);
      if (info?.month !== targetMonth) return sum;
      if (o.status === "Cancelled" || o.delivery_status === "Cancelled") return sum;
      const bd = getOrderPaymentBreakdown(o, o.supplier_id ? supplierById.get(o.supplier_id) : undefined);
      if (bd.isCod) return sum + bd.onlinePaid;
      const ps = (o.payment_status || "").toLowerCase();
      return ps === "completed" || ps === "paid" || ps === "settled" ? sum + bd.onlinePaid : sum;
    }, 0);

    const monthRemittances = remittances.filter((r) => {
      const info = getISTMonthAndDate(r.remittance_date);
      return info?.month === targetMonth;
    });
    const codRemittanceInflow = monthRemittances.reduce((sum, r) => sum + (Number(r.net_remitted_amount) || 0), 0);

    const effectiveRazorpayInflow = razorpaySettledInflow > 0 ? razorpaySettledInflow : onlineOrderReceipts;
    const inflowsTotal = roundCurrency(effectiveRazorpayInflow + codRemittanceInflow);

    // 2. Outflows for targetMonth (actual recorded cash outflows from Expenses + Shiprocket wallet/shipping deductions)
    const monthExpenses = expenses.filter((e) => {
      const info = getISTMonthAndDate(e.date || e.created_at);
      return info?.month === targetMonth;
    });

    const expenseByCategory: Record<string, number> = {};
    for (const e of monthExpenses) {
      const label = e.category === "Product cost" ? "Supplier payment" : e.category;
      expenseByCategory[label] = roundCurrency((expenseByCategory[label] || 0) + (Number(e.amount) || 0));
    }
    const totalExpensesOut = monthExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

    // Non-expense upfront supplier costs (if supplier paid outside Expense ledger on orders)
    const recordedSupplierExpense = expenseByCategory["Supplier payment"] || 0;
    const orderProductCostOut = orders.reduce((sum, o) => {
      const info = getISTMonthAndDate(o.created_at);
      if (info?.month !== targetMonth) return sum;
      if (o.status === "Cancelled") return sum;
      const sup = o.supplier_id ? supplierById.get(o.supplier_id) : undefined;
      if (sup?.payout_model === "cod_minus_quote" && isCodPaymentMethod(o.payment_method)) {
        return sum + (Number(o.extra_cost) || Number(sup.cod_advance_amount) || 0);
      }
      return sum + (Number(o.product_cost) || 0);
    }, 0);
    const unloggedSupplierOutflow = Math.max(0, roundCurrency(orderProductCostOut - recordedSupplierExpense));

    const outflowsTotal = roundCurrency(totalExpensesOut + unloggedSupplierOutflow);
    const expectedClosing = roundCurrency(defaultOpening + inflowsTotal - outflowsTotal);

    return NextResponse.json({
      success: true,
      month: targetMonth,
      openingBalance: roundCurrency(defaultOpening),
      inflows: {
        razorpaySettled: roundCurrency(effectiveRazorpayInflow),
        razorpayUsingSettlementApi: razorpaySettledInflow > 0,
        codRemittances: roundCurrency(codRemittanceInflow),
        total: inflowsTotal,
      },
      outflows: {
        expensesTotal: roundCurrency(totalExpensesOut),
        expenseByCategory,
        unloggedSupplierOutflow,
        total: outflowsTotal,
      },
      expectedClosing,
      savedClose: existingForMonth,
      history: store.history.sort((a, b) => b.month.localeCompare(a.month)),
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const month = String(body.month || getCurrentISTMonth()).trim();
    const openingBalance = roundCurrency(Number(body.openingBalance) || 0);
    const expectedClosing = roundCurrency(Number(body.expectedClosing) || 0);
    const actualBankBalance = roundCurrency(Number(body.actualBankBalance) || 0);
    const inflowsTotal = roundCurrency(Number(body.inflowsTotal) || 0);
    const outflowsTotal = roundCurrency(Number(body.outflowsTotal) || 0);
    const difference = roundCurrency(actualBankBalance - expectedClosing);

    const store = await readMonthCloseStore();
    const entry: MonthCloseRecord = {
      month,
      openingBalance,
      expectedClosing,
      actualBankBalance,
      difference,
      inflowsTotal,
      outflowsTotal,
      notes: body.notes ? String(body.notes).trim() : "",
      closedAt: new Date().toISOString(),
    };

    const nextHistory = store.history.filter((h) => h.month !== month);
    nextHistory.push(entry);
    nextHistory.sort((a, b) => b.month.localeCompare(a.month));

    const nextStore: MonthCloseStore = {
      openingBankBalance: nextHistory[0]?.actualBankBalance ?? actualBankBalance,
      history: nextHistory,
    };

    await executeD1Query(
      `INSERT INTO integrations_config (provider, config_data, is_active, last_synced_at, updated_at)
       VALUES ('month_close', ?, 1, datetime('now'), datetime('now'))
       ON CONFLICT(provider) DO UPDATE SET
         config_data = excluded.config_data,
         updated_at = excluded.updated_at`,
      [JSON.stringify(nextStore)]
    );

    return NextResponse.json({
      success: true,
      entry,
      history: nextHistory,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
