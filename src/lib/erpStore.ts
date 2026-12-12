// Vittal Lifestyle ERP Data Store & Business Logic Layer
import { executeD1Query } from "@/lib/d1";
import { decrementInventory, restockInventory } from "@/lib/inventoryService";
import { siteConfig } from "@/config/siteConfig";
import { DEFAULT_PRODUCTS } from "@/data/zupeProducts";

export interface Supplier {
  id: string;
  name: string;
  code: string;
  contact_person?: string;
  email?: string;
  phone?: string;
  address?: string;
  available_rto_balance: number;
  total_credits_added: number;
  total_credits_used: number;
  pending_credits: number;
  created_at?: string;
}

export interface RTOLedgerEntry {
  id: string;
  supplier_id: string;
  supplier_name?: string;
  order_id: string;
  product_id?: string;
  product_name: string;
  type: "RTO Credit" | "Credit Used";
  amount: number;
  running_balance: number;
  status: "Credited" | "Pending" | "Partially Used" | "Used";
  used_against_order_id?: string | null;
  date: string;
  notes?: string;
  created_at?: string;
}

export type ExpenseCategory =
  | "Meta Ads"
  | "Inventory / Supplier payment"
  | "Product cost"
  | "Shiprocket/shipping"
  | "RTO charges"
  | "Software/subscriptions"
  | "Transfer (wallet / ad-account top-up)"
  | "Owner withdrawal"
  | "Other";

export interface ExpenseRecord {
  id: string;
  category: ExpenseCategory;
  amount: number;
  date: string;
  vendor?: string;
  reference_no?: string;
  notes?: string;
  product_id?: string;
  product_name?: string;
  created_by?: string;
  created_at?: string;
}

export interface RemittanceRecord {
  id: string;
  crn_id: string;
  courier: string;
  total_cod_collected: number;
  courier_charges_deducted: number;
  net_remitted_amount: number;
  remittance_date: string;
  bank_utr?: string;
  status: "Pending" | "Remitted" | "Disputed";
  orders_count: number;
  created_at?: string;
}

export interface ERPOrder {
  id: string;
  shopify_order_id: string;
  customer_name: string;
  customer_phone?: string;
  guest_email?: string;
  total_amount: number;
  subtotal?: number;
  discount_amount?: number;
  promo_code?: string;
  product_cost: number;
  shipping_cost: number;
  rto_shipping_charge: number;
  ad_spend_attributed: number;
  net_profit: number;
  status: string;
  payment_method: string;
  payment_status: string;
  advance_paid?: number;
  balance_due?: number;
  shipping_address: string;
  shiprocket_awb?: string;
  tracking_number?: string;
  courier_partner?: string;
  delivery_status: "Processing" | "Awaiting Dispatch" | "Pickup Exception" | "In Transit" | "Out for Delivery" | "Delivered" | "NDR" | "RTO Initiated" | "RTO In Transit" | "RTO Delivered" | "Cancelled";
  ndr_status: string;
  rto_status: string;
  remittance_status: "Pending" | "Remitted" | "Settled" | "N/A";
  supplier_id?: string;
  whatsapp_confirm_status?: string;
  whatsapp_confirm_token?: string;
  whatsapp_token_used?: boolean;
  confirmation_email_sent?: boolean;
  razorpay_payment_id?: string;
  razorpay_order_id?: string;
  payout_owner?: string;
  extra_cost?: number;
  expected_payout?: number;
  gateway_fee?: number;
  gateway_tax?: number;
  net_settled?: number;
  settlement_date?: string;
  settlement_utr?: string;
  is_fee_estimated?: boolean | number;
  received_amount?: number;
  received_date?: string;
  received_utr?: string;
  settlement_batch_id?: string;
  order_source?: string;
  advance_via?: string;
  advance_utr?: string;
  order_group_id?: string;
  created_at: string;
  items?: {
    product_name: string;
    quantity: number;
    unit_price: number;
    product_id?: string;
    image?: string;
    original_price?: number;
    bundle_tier?: number;
    bundle_savings?: number;
    bundle_total?: number;
    offer_label?: string;
  }[];
}

let inMemorySuppliers: Supplier[] = [];
let inMemoryLedger: RTOLedgerEntry[] = [];
let inMemoryExpenses: ExpenseRecord[] = [];
let inMemoryRemittances: RemittanceRecord[] = [];
let inMemoryERPOrders: ERPOrder[] = [];

const IST_OFFSET_MS = 330 * 60 * 1000;

let erpTablesEnsured = false;
async function ensureERPTables(): Promise<void> {
  if (erpTablesEnsured) return;
  erpTablesEnsured = true;
  try {
    await executeD1Query(`CREATE TABLE IF NOT EXISTS suppliers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      code TEXT UNIQUE NOT NULL,
      contact_person TEXT,
      email TEXT,
      phone TEXT,
      address TEXT,
      available_rto_balance REAL DEFAULT 0,
      total_credits_added REAL DEFAULT 0,
      total_credits_used REAL DEFAULT 0,
      pending_credits REAL DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`).catch(() => {});
    await executeD1Query(`CREATE TABLE IF NOT EXISTS rto_credit_ledger (
      id TEXT PRIMARY KEY,
      supplier_id TEXT NOT NULL,
      order_id TEXT NOT NULL,
      product_id TEXT,
      product_name TEXT NOT NULL,
      type TEXT NOT NULL,
      amount REAL NOT NULL,
      running_balance REAL NOT NULL,
      status TEXT NOT NULL,
      used_against_order_id TEXT,
      date TEXT NOT NULL,
      notes TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`).catch(() => {});
    await executeD1Query(`CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      category TEXT NOT NULL,
      amount REAL NOT NULL,
      date TEXT NOT NULL,
      vendor TEXT,
      reference_no TEXT,
      notes TEXT,
      product_id TEXT,
      product_name TEXT,
      created_by TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`).catch(() => {});
    await executeD1Query(`ALTER TABLE expenses ADD COLUMN product_id TEXT`).catch(() => {});
    await executeD1Query(`ALTER TABLE expenses ADD COLUMN product_name TEXT`).catch(() => {});
    await executeD1Query(`CREATE TABLE IF NOT EXISTS remittances (
      id TEXT PRIMARY KEY,
      crn_id TEXT UNIQUE NOT NULL,
      courier TEXT NOT NULL,
      total_cod_collected REAL NOT NULL,
      courier_charges_deducted REAL NOT NULL,
      net_remitted_amount REAL NOT NULL,
      remittance_date TEXT NOT NULL,
      bank_utr TEXT,
      status TEXT DEFAULT 'Remitted',
      orders_count INTEGER DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`).catch(() => {});
    await executeD1Query(`ALTER TABLE orders ADD COLUMN advance_paid REAL DEFAULT 0`).catch(() => {});
    await executeD1Query(`ALTER TABLE orders ADD COLUMN balance_due REAL DEFAULT 0`).catch(() => {});
    await executeD1Query(`ALTER TABLE orders ADD COLUMN payout_owner TEXT`).catch(() => {});
    await executeD1Query(`ALTER TABLE orders ADD COLUMN extra_cost REAL DEFAULT 0`).catch(() => {});
    await executeD1Query(`ALTER TABLE orders ADD COLUMN expected_payout REAL DEFAULT 0`).catch(() => {});
    await executeD1Query(`ALTER TABLE orders ADD COLUMN gateway_fee REAL DEFAULT 0`).catch(() => {});
    await executeD1Query(`ALTER TABLE orders ADD COLUMN gateway_tax REAL DEFAULT 0`).catch(() => {});
    await executeD1Query(`ALTER TABLE orders ADD COLUMN net_settled REAL DEFAULT 0`).catch(() => {});
    await executeD1Query(`ALTER TABLE orders ADD COLUMN settlement_date TEXT`).catch(() => {});
    await executeD1Query(`ALTER TABLE orders ADD COLUMN settlement_utr TEXT`).catch(() => {});
    await executeD1Query(`ALTER TABLE orders ADD COLUMN is_fee_estimated INTEGER DEFAULT 1`).catch(() => {});
    await executeD1Query(`ALTER TABLE orders ADD COLUMN received_amount REAL DEFAULT 0`).catch(() => {});
    await executeD1Query(`ALTER TABLE orders ADD COLUMN received_date TEXT`).catch(() => {});
    await executeD1Query(`ALTER TABLE orders ADD COLUMN received_utr TEXT`).catch(() => {});
    await executeD1Query(`ALTER TABLE orders ADD COLUMN settlement_batch_id TEXT`).catch(() => {});
    await executeD1Query(`ALTER TABLE orders ADD COLUMN order_source TEXT`).catch(() => {});
    await executeD1Query(`ALTER TABLE orders ADD COLUMN advance_via TEXT`).catch(() => {});
    await executeD1Query(`ALTER TABLE orders ADD COLUMN advance_utr TEXT`).catch(() => {});
    await executeD1Query(`ALTER TABLE orders ADD COLUMN order_group_id TEXT`).catch(() => {});
    await executeD1Query(`CREATE TABLE IF NOT EXISTS month_closes (
      id TEXT PRIMARY KEY,
      month TEXT NOT NULL,
      closing_balance REAL NOT NULL,
      expected_balance REAL NOT NULL,
      difference REAL NOT NULL,
      notes TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`).catch(() => {});
  } catch {
    // Non-fatal if D1 is offline
  }
}

export function isPrepaidPaymentMethod(method?: string, paymentStatus?: string): boolean {
  const m = (method || "").trim().toLowerCase();
  if (m.includes("prepaid") || m.includes("online") || m.includes("upi") || m.includes("card") || m.includes("razorpay")) {
    return true;
  }
  if (!m && paymentStatus) {
    const ps = paymentStatus.trim().toLowerCase();
    return ps === "completed" || ps === "settled" || ps === "paid";
  }
  return false;
}

export function isCodPaymentMethod(method?: string): boolean {
  const m = (method || "").trim().toLowerCase();
  if (!m) return true;
  if (isPrepaidPaymentMethod(m)) {
    return false;
  }
  return m === "cod" || m.includes("cash");
}

export function normalizePaymentMethod(method?: string): string {
  const trimmed = (method || "").trim();
  if (!trimmed) return "Cash on Delivery";
  if (isCodPaymentMethod(trimmed)) return "Cash on Delivery";
  if (isPrepaidPaymentMethod(trimmed)) return "Prepaid";
  return trimmed;
}

export function isVerifiedCodRemitted(
  order: Partial<ERPOrder>,
  validBatchIds?: Set<string>
): boolean {
  if (!isCodPaymentMethod(order.payment_method)) return false;
  const st = (order.remittance_status || "").trim();
  if (st !== "Remitted" && st !== "Settled") return false;
  if (order.payout_owner === "Direct to me") {
    return Boolean((order.received_utr || "").trim() || (order.received_date || "").trim());
  }
  const batchId = (order.settlement_batch_id || "").trim();
  if (!batchId) return false;
  if (validBatchIds) return validBatchIds.has(batchId);
  return true;
}

const CASH_FLOW_ONLY_EXPENSE_CATEGORIES = new Set<string>([
  "Product cost",
  "Inventory / Supplier payment",
  "Shiprocket/shipping",
  "RTO charges",
  "Transfer (wallet / ad-account top-up)",
  "Owner withdrawal",
]);

export function isCashFlowOnlyExpense(category?: string): boolean {
  return CASH_FLOW_ONLY_EXPENSE_CATEGORIES.has((category || "").trim());
}

export function isPLOverheadExpense(category?: string): boolean {
  const c = (category || "").trim();
  if (!c || c === "Meta Ads") return false;
  return !CASH_FLOW_ONLY_EXPENSE_CATEGORIES.has(c);
}

export function normalizeCourierName(raw?: string): string {
  const c = (raw || "").trim();
  if (!c) return "";
  const lower = c.toLowerCase();
  if (lower.includes("delhivery")) return "Delhivery";
  if (lower.includes("bluedart") || lower.includes("blue dart")) return "Bluedart";
  if (lower.includes("xpressbees")) return "Xpressbees";
  if (lower.includes("shadowfax")) return "Shadowfax";
  if (lower.includes("ekart")) return "Ekart";
  if (lower.includes("dtdc")) return "DTDC";
  if (lower.includes("india post") || lower.includes("indiapost")) return "India Post";
  if (lower.includes("ecom express") || lower.includes("ecom")) return "Ecom Express";
  if (lower.includes("amazon")) return "Amazon Shipping";
  return c;
}

export function isAwaitingWhatsApp(o: Partial<ERPOrder>): boolean {
  return (
    o.whatsapp_confirm_status === "pending_whatsapp" ||
    (o as any).whatsapp_status === "pending_whatsapp" ||
    o.status === "Awaiting Confirmation"
  );
}

export function isOrderCancelled(o: Partial<ERPOrder>): boolean {
  return (
    o.status === "Cancelled" ||
    o.delivery_status === "Cancelled" ||
    o.whatsapp_confirm_status === "cancelled"
  );
}

export function isOrderRTO(o: Partial<ERPOrder>): boolean {
  const ds = (o.delivery_status || "").toLowerCase();
  const st = (o.status || "").toLowerCase();
  return st === "returned" || ds.includes("rto");
}

export function isOrderDelivered(o: Partial<ERPOrder>): boolean {
  return !isOrderCancelled(o) && o.delivery_status === "Delivered";
}

export function isOrderShipped(o: Partial<ERPOrder>): boolean {
  return (
    !isOrderCancelled(o) &&
    (o.delivery_status === "In Transit" || o.delivery_status === "Out for Delivery")
  );
}

export function isOrderConfirmed(o: Partial<ERPOrder>): boolean {
  return !isAwaitingWhatsApp(o) && !isOrderCancelled(o) && !isOrderRTO(o);
}

export function parseOrderTimestampMs(dateStr?: string): number {
  if (!dateStr) return NaN;
  const raw = String(dateStr).trim();
  if (!raw) return NaN;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    // Date-only (e.g. expense date): treat as IST midnight
    const [yy, mm, dd] = raw.split("-").map(Number);
    return Date.UTC(yy, mm - 1, dd, 0, 0, 0, 0) - IST_OFFSET_MS;
  }
  // Space-separated SQL timestamp without timezone -> treat as UTC (matches D1 CURRENT_TIMESTAMP)
  const normalized = raw.includes("T") ? raw : raw.replace(" ", "T");
  const withTz = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized) ? normalized : `${normalized}Z`;
  const t = new Date(withTz).getTime();
  return isNaN(t) ? new Date(raw).getTime() : t;
}

function getISTParts(ms: number) {
  const d = new Date(ms + IST_OFFSET_MS);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth(), // 0-indexed
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    dayOfWeek: d.getUTCDay(),
    dateStr: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`,
  };
}

function istDayStartMs(year: number, month: number, day: number): number {
  return Date.UTC(year, month, day, 0, 0, 0, 0) - IST_OFFSET_MS;
}

function istDayEndMs(year: number, month: number, day: number): number {
  return Date.UTC(year, month, day, 23, 59, 59, 999) - IST_OFFSET_MS;
}

export function extractISTDateStr(dateStr?: string): string {
  if (!dateStr) return "";
  const raw = String(dateStr).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const ms = parseOrderTimestampMs(raw);
  if (isNaN(ms)) return raw.split("T")[0].split(" ")[0];
  return getISTParts(ms).dateStr;
}

function getTimeframeBoundsMs(
  timeframe?: string,
  customRange?: { startDate?: string; endDate?: string }
): { startMs: number; endMs: number } | null {
  if (timeframe === "custom" && (customRange?.startDate || customRange?.endDate)) {
    let startMs = 0;
    let endMs = Infinity;
    if (customRange.startDate) {
      const [sy, sm, sd] = customRange.startDate.split("-").map(Number);
      startMs = istDayStartMs(sy, sm - 1, sd);
    }
    if (customRange.endDate) {
      const [ey, em, ed] = customRange.endDate.split("-").map(Number);
      endMs = istDayEndMs(ey, em - 1, ed);
    }
    return { startMs, endMs };
  }

  if (!timeframe || timeframe === "all") return null;

  const nowIST = getISTParts(Date.now());
  const { year: y, month: m, day: d } = nowIST;

  if (timeframe === "today") {
    return { startMs: istDayStartMs(y, m, d), endMs: istDayEndMs(y, m, d) };
  }
  if (timeframe === "yesterday") {
    const yest = getISTParts(Date.now() - 24 * 60 * 60 * 1000);
    return {
      startMs: istDayStartMs(yest.year, yest.month, yest.day),
      endMs: istDayEndMs(yest.year, yest.month, yest.day),
    };
  }
  if (timeframe === "weekly" || timeframe === "week" || timeframe === "last_7_days") {
    const weekStart = getISTParts(Date.now() - 6 * 24 * 60 * 60 * 1000);
    return {
      startMs: istDayStartMs(weekStart.year, weekStart.month, weekStart.day),
      endMs: istDayEndMs(y, m, d),
    };
  }
  if (timeframe === "monthly" || timeframe === "this_month") {
    const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return { startMs: istDayStartMs(y, m, 1), endMs: istDayEndMs(y, m, lastDay) };
  }
  if (timeframe === "last_month") {
    const prev = new Date(Date.UTC(y, m - 1, 1));
    const py = prev.getUTCFullYear();
    const pm = prev.getUTCMonth();
    const lastDayPrev = new Date(Date.UTC(py, pm + 1, 0)).getUTCDate();
    return { startMs: istDayStartMs(py, pm, 1), endMs: istDayEndMs(py, pm, lastDayPrev) };
  }
  if (timeframe === "yearly" || timeframe === "this_year") {
    return { startMs: istDayStartMs(y, 0, 1), endMs: istDayEndMs(y, 11, 31) };
  }

  return null;
}

// ==========================================
// 1. SUPPLIERS DATA SERVICES
// ==========================================
export async function getSuppliers(): Promise<Supplier[]> {
  await ensureERPTables();
  try {
    const rows = await executeD1Query<Supplier>(
      "SELECT * FROM suppliers ORDER BY available_rto_balance DESC"
    );
    if (rows !== null) return rows;
  } catch (err) {
    console.warn("D1 getSuppliers fallback:", err);
  }
  return inMemorySuppliers;
}

export async function getSupplierById(id: string): Promise<Supplier | null> {
  try {
    const rows = await executeD1Query<Supplier>(
      "SELECT * FROM suppliers WHERE id = ?",
      [id]
    );
    if (rows && rows.length > 0) return rows[0];
  } catch (err) {
    console.warn("D1 getSupplierById fallback:", err);
  }
  return inMemorySuppliers.find((s) => s.id === id) || null;
}

export async function addSupplier(payload: {
  name: string;
  code: string;
  contact_person?: string;
  email?: string;
  phone?: string;
  address?: string;
  initial_rto_balance?: number;
}): Promise<Supplier> {
  const newSupplier: Supplier = {
    id: `sup-${Date.now()}`,
    name: payload.name,
    code: payload.code.toUpperCase(),
    contact_person: payload.contact_person || "",
    email: payload.email || "",
    phone: payload.phone || "",
    address: payload.address || "",
    available_rto_balance: Number(payload.initial_rto_balance) || 0,
    total_credits_added: Number(payload.initial_rto_balance) || 0,
    total_credits_used: 0,
    pending_credits: 0,
    created_at: new Date().toISOString(),
  };

  inMemorySuppliers.unshift(newSupplier);

  try {
    await executeD1Query(
      `INSERT INTO suppliers (id, name, code, contact_person, email, phone, address, available_rto_balance, total_credits_added, total_credits_used, pending_credits)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        newSupplier.id,
        newSupplier.name,
        newSupplier.code,
        newSupplier.contact_person,
        newSupplier.email,
        newSupplier.phone,
        newSupplier.address,
        newSupplier.available_rto_balance,
        newSupplier.total_credits_added,
        newSupplier.total_credits_used,
        newSupplier.pending_credits,
      ]
    );
  } catch (err) {
    console.warn("D1 addSupplier error:", err);
  }

  return newSupplier;
}

export async function updateSupplier(
  id: string,
  payload: Partial<Supplier>
): Promise<Supplier | null> {
  const supMem = inMemorySuppliers.find((s) => s.id === id);
  if (supMem) {
    Object.assign(supMem, payload);
  }

  try {
    const fields: string[] = [];
    const values: any[] = [];
    for (const [k, v] of Object.entries(payload)) {
      if (v !== undefined && k !== "id") {
        fields.push(`${k} = ?`);
        values.push(v);
      }
    }
    if (fields.length > 0) {
      values.push(id);
      await executeD1Query(
        `UPDATE suppliers SET ${fields.join(", ")} WHERE id = ?`,
        values
      );
    }
  } catch (err) {
    console.warn("D1 updateSupplier error:", err);
  }

  return supMem || getSupplierById(id);
}

// ==========================================
// 2. RTO REFUND BALANCE & LEDGER SERVICES
// ==========================================
export async function getRTOLedger(
  supplierId?: string,
  status?: string,
  search?: string
): Promise<RTOLedgerEntry[]> {
  await ensureERPTables();
  try {
    let sql = `
      SELECT l.*, s.name as supplier_name 
      FROM rto_credit_ledger l 
      LEFT JOIN suppliers s ON l.supplier_id = s.id 
      WHERE 1=1
    `;
    const params: any[] = [];

    if (supplierId && supplierId !== "all") {
      sql += " AND l.supplier_id = ?";
      params.push(supplierId);
    }
    if (status && status !== "all") {
      sql += " AND l.status = ?";
      params.push(status);
    }
    if (search && search.trim()) {
      sql += " AND (l.order_id LIKE ? OR l.product_name LIKE ? OR s.name LIKE ?)";
      const term = `%${search.trim()}%`;
      params.push(term, term, term);
    }
    sql += " ORDER BY l.created_at DESC, l.id DESC";

    const rows = await executeD1Query<RTOLedgerEntry>(sql, params);
    if (rows !== null) return rows;
  } catch (err) {
    console.warn("D1 getRTOLedger fallback:", err);
  }

  // Fallback filtering on memory store
  let res = [...inMemoryLedger];
  if (supplierId && supplierId !== "all") {
    res = res.filter((item) => item.supplier_id === supplierId);
  }
  if (status && status !== "all") {
    res = res.filter((item) => item.status === status);
  }
  if (search && search.trim()) {
    const s = search.toLowerCase();
    res = res.filter(
      (item) =>
        item.order_id.toLowerCase().includes(s) ||
        item.product_name.toLowerCase().includes(s) ||
        (item.supplier_name && item.supplier_name.toLowerCase().includes(s))
    );
  }
  return res;
}

export async function addRTOCredit(payload: {
  supplier_id: string;
  order_id: string;
  product_id?: string;
  product_name: string;
  amount: number;
  date: string;
  status: "Credited" | "Pending";
  notes?: string;
}): Promise<RTOLedgerEntry> {
  const supplier = await getSupplierById(payload.supplier_id);
  const currentBal = supplier ? Number(supplier.available_rto_balance) : 0;
  const newBal = payload.status === "Credited" ? currentBal + Number(payload.amount) : currentBal;

  const newEntry: RTOLedgerEntry = {
    id: `rto-${Date.now()}`,
    supplier_id: payload.supplier_id,
    supplier_name: supplier?.name || "Supplier",
    order_id: payload.order_id,
    product_id: payload.product_id || "",
    product_name: payload.product_name,
    type: "RTO Credit",
    amount: Number(payload.amount),
    running_balance: newBal,
    status: payload.status,
    used_against_order_id: null,
    date: payload.date,
    notes: payload.notes || "RTO Product Credit from supplier",
    created_at: new Date().toISOString(),
  };

  // 1. Update in-memory
  inMemoryLedger.unshift(newEntry);
  const supMem = inMemorySuppliers.find((s) => s.id === payload.supplier_id);
  if (supMem) {
    if (payload.status === "Credited") {
      supMem.available_rto_balance += Number(payload.amount);
      supMem.total_credits_added += Number(payload.amount);
    } else {
      supMem.pending_credits += Number(payload.amount);
    }
  }

  // 2. Persist to D1
  try {
    await executeD1Query(
      `INSERT INTO rto_credit_ledger (id, supplier_id, order_id, product_id, product_name, type, amount, running_balance, status, used_against_order_id, date, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        newEntry.id,
        newEntry.supplier_id,
        newEntry.order_id,
        newEntry.product_id,
        newEntry.product_name,
        newEntry.type,
        newEntry.amount,
        newEntry.running_balance,
        newEntry.status,
        newEntry.used_against_order_id,
        newEntry.date,
        newEntry.notes,
      ]
    );

    if (payload.status === "Credited") {
      await executeD1Query(
        `UPDATE suppliers 
         SET available_rto_balance = available_rto_balance + ?, 
             total_credits_added = total_credits_added + ? 
         WHERE id = ?`,
        [newEntry.amount, newEntry.amount, newEntry.supplier_id]
      );
    } else {
      await executeD1Query(
        `UPDATE suppliers 
         SET pending_credits = pending_credits + ? 
         WHERE id = ?`,
        [newEntry.amount, newEntry.supplier_id]
      );
    }
  } catch (err) {
    console.warn("D1 addRTOCredit error:", err);
  }

  return newEntry;
}

export async function useRTOCredit(payload: {
  supplier_id: string;
  order_id: string;
  product_name: string;
  amount_to_use: number;
  used_against_order_id: string;
  date: string;
  notes?: string;
}): Promise<{ success: boolean; entry?: RTOLedgerEntry; message?: string }> {
  const supplier = await getSupplierById(payload.supplier_id);
  const currentBal = supplier ? Number(supplier.available_rto_balance) : 0;

  if (currentBal < payload.amount_to_use) {
    return {
      success: false,
      message: `Insufficient RTO balance. Available for ${supplier?.name || "this supplier"}: ₹${currentBal}`,
    };
  }

  const newBal = currentBal - Number(payload.amount_to_use);

  const newEntry: RTOLedgerEntry = {
    id: `rto-${Date.now()}`,
    supplier_id: payload.supplier_id,
    supplier_name: supplier?.name || "Supplier",
    order_id: payload.order_id,
    product_name: payload.product_name,
    type: "Credit Used",
    amount: -Number(payload.amount_to_use),
    running_balance: newBal,
    status: "Used",
    used_against_order_id: payload.used_against_order_id,
    date: payload.date,
    notes: payload.notes || `Applied against order ${payload.used_against_order_id}`,
    created_at: new Date().toISOString(),
  };

  // Update in-memory
  inMemoryLedger.unshift(newEntry);
  const supMem = inMemorySuppliers.find((s) => s.id === payload.supplier_id);
  if (supMem) {
    supMem.available_rto_balance = newBal;
    supMem.total_credits_used += Number(payload.amount_to_use);
  }

  // Persist to D1
  try {
    await executeD1Query(
      `INSERT INTO rto_credit_ledger (id, supplier_id, order_id, product_name, type, amount, running_balance, status, used_against_order_id, date, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        newEntry.id,
        newEntry.supplier_id,
        newEntry.order_id,
        newEntry.product_name,
        newEntry.type,
        newEntry.amount,
        newEntry.running_balance,
        newEntry.status,
        newEntry.used_against_order_id,
        newEntry.date,
        newEntry.notes,
      ]
    );

    await executeD1Query(
      `UPDATE suppliers 
       SET available_rto_balance = available_rto_balance - ?, 
           total_credits_used = total_credits_used + ? 
       WHERE id = ?`,
      [payload.amount_to_use, payload.amount_to_use, newEntry.supplier_id]
    );
  } catch (err) {
    console.warn("D1 useRTOCredit error:", err);
  }

  return { success: true, entry: newEntry };
}

// ==========================================
// 3. EXPENSES SERVICES
// ==========================================
export async function getExpenses(category?: string): Promise<ExpenseRecord[]> {
  await ensureERPTables();
  try {
    let sql = "SELECT * FROM expenses WHERE 1=1";
    const params: any[] = [];
    if (category && category !== "all") {
      sql += " AND category = ?";
      params.push(category);
    }
    sql += " ORDER BY date DESC, created_at DESC";
    const rows = await executeD1Query<ExpenseRecord>(sql, params);
    if (rows !== null) return rows;
  } catch (err) {
    console.warn("D1 getExpenses fallback:", err);
  }

  if (category && category !== "all") {
    return inMemoryExpenses.filter((e) => e.category === category);
  }
  return inMemoryExpenses;
}

export async function addExpense(payload: {
  category: ExpenseRecord["category"];
  amount: number;
  date: string;
  vendor?: string;
  reference_no?: string;
  notes?: string;
  product_id?: string;
  product_name?: string;
}): Promise<ExpenseRecord> {
  await ensureERPTables();
  const newExp: ExpenseRecord = {
    id: `exp-${Date.now()}`,
    category: payload.category,
    amount: Number(payload.amount),
    date: payload.date,
    vendor: payload.vendor || "",
    reference_no: payload.reference_no || "",
    notes: payload.notes || "",
    product_id: payload.product_id || undefined,
    product_name: payload.product_name || undefined,
    created_by: "Admin",
    created_at: new Date().toISOString(),
  };

  inMemoryExpenses.unshift(newExp);

  try {
    await executeD1Query(
      `INSERT INTO expenses (id, category, amount, date, vendor, reference_no, notes, product_id, product_name, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        newExp.id,
        newExp.category,
        newExp.amount,
        newExp.date,
        newExp.vendor,
        newExp.reference_no,
        newExp.notes,
        newExp.product_id || null,
        newExp.product_name || null,
        newExp.created_by,
      ]
    );
  } catch (err) {
    console.warn("D1 addExpense error:", err);
  }

  return newExp;
}

export async function deleteExpense(id: string): Promise<boolean> {
  const idx = inMemoryExpenses.findIndex((e) => e.id === id);
  if (idx !== -1) {
    inMemoryExpenses.splice(idx, 1);
  }

  try {
    await executeD1Query("DELETE FROM expenses WHERE id = ?", [id]);
  } catch (err) {
    console.warn("D1 deleteExpense error:", err);
  }
  return true;
}

// ==========================================
// 4. REMITTANCES & COD SETTLEMENT SERVICES
// ==========================================
export async function getRemittances(): Promise<RemittanceRecord[]> {
  await ensureERPTables();
  try {
    const rows = await executeD1Query<RemittanceRecord>(
      "SELECT * FROM remittances ORDER BY remittance_date DESC"
    );
    if (rows !== null) return rows;
  } catch (err) {
    console.warn("D1 getRemittances fallback:", err);
  }
  return inMemoryRemittances;
}

export async function addRemittance(payload: {
  crn_id: string;
  courier: string;
  total_cod_collected: number;
  courier_charges_deducted: number;
  remittance_date: string;
  bank_utr?: string;
  status: "Pending" | "Remitted";
  orders_count: number;
  order_ids?: string[];
  payout_owner?: string;
}): Promise<RemittanceRecord> {
  await ensureERPTables();
  const net = Number(payload.total_cod_collected) - Number(payload.courier_charges_deducted);
  const newRem: RemittanceRecord = {
    id: `rem-${Date.now()}`,
    crn_id: payload.crn_id,
    courier: payload.courier,
    total_cod_collected: Number(payload.total_cod_collected),
    courier_charges_deducted: Number(payload.courier_charges_deducted),
    net_remitted_amount: net,
    remittance_date: payload.remittance_date,
    bank_utr: payload.bank_utr || "Pending UTR",
    status: payload.status,
    orders_count: Number(payload.order_ids?.length || payload.orders_count || 1),
    created_at: new Date().toISOString(),
  };

  inMemoryRemittances.unshift(newRem);

  try {
    await executeD1Query(
      `INSERT INTO remittances (id, crn_id, courier, total_cod_collected, courier_charges_deducted, net_remitted_amount, remittance_date, bank_utr, status, orders_count)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        newRem.id,
        newRem.crn_id,
        newRem.courier,
        newRem.total_cod_collected,
        newRem.courier_charges_deducted,
        newRem.net_remitted_amount,
        newRem.remittance_date,
        newRem.bank_utr,
        newRem.status,
        newRem.orders_count,
      ]
    );
  } catch (err) {
    // Roll back in-memory batch so orders are never marked Remitted without a persisted batch
    inMemoryRemittances = inMemoryRemittances.filter((r) => r.id !== newRem.id);
    console.warn("D1 addRemittance error:", err);
    throw err;
  }

  // Link ticked orders in batch to this settlement & mark Received/Remitted
  if (Array.isArray(payload.order_ids) && payload.order_ids.length > 0) {
    const batchDeductionRatio =
      newRem.total_cod_collected > 0
        ? newRem.courier_charges_deducted / newRem.total_cod_collected
        : 0;
    for (const oid of payload.order_ids) {
      try {
        const ord = await getOrderById(oid);
        const expected = ord
          ? Number(ord.expected_payout) > 0
            ? Number(ord.expected_payout)
            : Number(ord.balance_due) > 0
            ? Number(ord.balance_due)
            : Math.max(0, (Number(ord.total_amount) || 0) - (Number(ord.advance_paid) || 0))
          : 0;
        const estReceived = Math.max(0, Number((expected * (1 - batchDeductionRatio)).toFixed(2)));
        await updateERPOrder(oid, {
          remittance_status: "Remitted",
          received_amount: estReceived,
          received_date: newRem.remittance_date,
          received_utr: newRem.bank_utr || newRem.crn_id,
          settlement_batch_id: newRem.id,
          ...(payload.payout_owner ? { payout_owner: payload.payout_owner } : {}),
        });
      } catch (linkErr) {
        console.warn(`Batch remittance order link warning for ${oid}:`, linkErr);
      }
    }
  }

  return newRem;
}

export interface MonthCloseRecord {
  id: string;
  month: string;
  closing_balance: number;
  expected_balance: number;
  difference: number;
  notes?: string;
  created_at?: string;
}

export async function getMonthCloses(): Promise<MonthCloseRecord[]> {
  await ensureERPTables();
  try {
    const rows = await executeD1Query<MonthCloseRecord>(
      "SELECT * FROM month_closes ORDER BY month DESC, created_at DESC"
    );
    if (rows !== null) return rows;
  } catch (err) {
    console.warn("D1 getMonthCloses fallback:", err);
  }
  return [];
}

export async function saveMonthClose(payload: {
  month: string;
  closing_balance: number;
  expected_balance: number;
  difference: number;
  notes?: string;
}): Promise<MonthCloseRecord> {
  await ensureERPTables();
  const record: MonthCloseRecord = {
    id: `mc-${Date.now()}`,
    month: payload.month,
    closing_balance: Number(payload.closing_balance),
    expected_balance: Number(payload.expected_balance),
    difference: Number(payload.difference),
    notes: payload.notes || "",
    created_at: new Date().toISOString(),
  };
  try {
    await executeD1Query(
      `INSERT INTO month_closes (id, month, closing_balance, expected_balance, difference, notes)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [record.id, record.month, record.closing_balance, record.expected_balance, record.difference, record.notes]
    );
  } catch (err) {
    console.warn("D1 saveMonthClose error:", err);
  }
  return record;
}

// ==========================================
// 5. ORDERS & 360 TRACKING SERVICES
// ==========================================
export async function getERPOrders(filters?: {
  delivery_status?: string;
  payment_method?: string;
  courier_partner?: string;
  search?: string;
  whatsapp_status?: string;
  timeframe?: string;
}): Promise<ERPOrder[]> {
  const timeframeBounds =
    filters?.timeframe && filters.timeframe !== "all"
      ? getTimeframeBoundsMs(filters.timeframe)
      : null;

  const matchesInMemoryFilters = (o: ERPOrder): boolean => {
    if (timeframeBounds) {
      const t = parseOrderTimestampMs(o.created_at);
      if (isNaN(t) || t < timeframeBounds.startMs || t > timeframeBounds.endMs) {
        return false;
      }
    }
    if (filters?.whatsapp_status && filters.whatsapp_status !== "all") {
      if (o.whatsapp_confirm_status !== filters.whatsapp_status) return false;
    }
    if (filters?.delivery_status && filters.delivery_status !== "all") {
      if (filters.delivery_status === "Pending WhatsApp") {
        if (!isAwaitingWhatsApp(o)) return false;
      } else if (filters.delivery_status === "NDR") {
        const isNdr =
          o.delivery_status === "NDR" ||
          o.status === "NDR" ||
          (Boolean(o.ndr_status) && o.ndr_status !== "None" && o.ndr_status !== "-");
        if (!isNdr) return false;
      } else if (filters.delivery_status === "RTO Delivered" || filters.delivery_status === "RTO") {
        const isRto =
          isOrderRTO(o) ||
          (Boolean(o.rto_status) && o.rto_status !== "None" && o.rto_status !== "-");
        if (!isRto) return false;
      } else if (
        o.delivery_status !== filters.delivery_status &&
        o.status !== filters.delivery_status
      ) {
        return false;
      }
    }
    if (filters?.payment_method && filters.payment_method !== "all") {
      if (filters.payment_method === "Prepaid") {
        if (isCodPaymentMethod(o.payment_method)) return false;
      } else if (
        filters.payment_method === "COD" ||
        filters.payment_method.toLowerCase().includes("cash")
      ) {
        if (!isCodPaymentMethod(o.payment_method)) return false;
      } else if (filters.payment_method === "Refunded") {
        if (o.payment_status?.toLowerCase() !== "refunded") return false;
      } else if (o.payment_method !== filters.payment_method) {
        return false;
      }
    }
    if (filters?.courier_partner && filters.courier_partner !== "all") {
      if (o.courier_partner !== filters.courier_partner) return false;
    }
    if (filters?.search && filters.search.trim()) {
      const s = filters.search.toLowerCase();
      const matchedSearch =
        o.id.toLowerCase().includes(s) ||
        (o.shopify_order_id || "").toLowerCase().includes(s) ||
        (o.customer_name || "").toLowerCase().includes(s) ||
        (o.customer_phone && o.customer_phone.toLowerCase().includes(s)) ||
        (o.shiprocket_awb && o.shiprocket_awb.toLowerCase().includes(s));
      if (!matchedSearch) return false;
    }
    return true;
  };

  try {
    let sql = `SELECT orders.*, 
                      COALESCE(orders.customer_name, users.name, 'Valued Customer') AS customer_name, 
                      COALESCE(orders.customer_phone, users.phone, '') AS customer_phone 
               FROM orders 
               LEFT JOIN users ON orders.user_id = users.id 
               WHERE 1=1`;
    const params: any[] = [];

    if (filters?.whatsapp_status && filters.whatsapp_status !== "all") {
      sql += " AND orders.whatsapp_confirm_status = ?";
      params.push(filters.whatsapp_status);
    }

    if (filters?.delivery_status && filters.delivery_status !== "all") {
      if (filters.delivery_status === "Pending WhatsApp") {
        sql += " AND orders.whatsapp_confirm_status = 'pending_whatsapp'";
      } else if (filters.delivery_status === "NDR") {
        sql += " AND (orders.delivery_status = 'NDR' OR orders.status = 'NDR' OR (orders.ndr_status IS NOT NULL AND orders.ndr_status != 'None' AND orders.ndr_status != '-'))";
      } else if (filters.delivery_status === "RTO Delivered" || filters.delivery_status === "RTO") {
        sql += " AND (orders.delivery_status LIKE '%RTO%' OR orders.status LIKE '%RTO%' OR (orders.rto_status IS NOT NULL AND orders.rto_status != 'None' AND orders.rto_status != '-'))";
      } else {
        sql += " AND (orders.delivery_status = ? OR orders.status = ?)";
        params.push(filters.delivery_status, filters.delivery_status);
      }
    }
    if (filters?.payment_method && filters.payment_method !== "all") {
      if (filters.payment_method === "Prepaid") {
        sql += " AND (orders.payment_method LIKE '%Prepaid%' OR orders.payment_method LIKE '%Razorpay%' OR orders.payment_method LIKE '%UPI%' OR orders.payment_method = 'Credit Card' OR orders.payment_method = 'Online')";
      } else if (filters.payment_method === "COD" || filters.payment_method.toLowerCase().includes("cash")) {
        sql += " AND (orders.payment_method = 'COD' OR orders.payment_method LIKE '%Cash%')";
      } else if (filters.payment_method === "Refunded") {
        sql += " AND (orders.payment_status = 'Refunded' OR orders.payment_status = 'refunded')";
      } else {
        sql += " AND orders.payment_method = ?";
        params.push(filters.payment_method);
      }
    }
    if (filters?.courier_partner && filters.courier_partner !== "all") {
      sql += " AND orders.courier_partner = ?";
      params.push(filters.courier_partner);
    }
    if (filters?.search && filters.search.trim()) {
      sql += " AND (orders.id LIKE ? OR orders.shopify_order_id LIKE ? OR orders.customer_name LIKE ? OR users.name LIKE ? OR orders.shiprocket_awb LIKE ? OR orders.customer_phone LIKE ? OR users.phone LIKE ?)";
      const term = `%${filters.search.trim()}%`;
      params.push(term, term, term, term, term, term, term);
    }
    sql += " ORDER BY orders.created_at DESC";

    const rows = await executeD1Query<ERPOrder>(sql, params);
    if (rows !== null) {
      const filteredRows = timeframeBounds
        ? rows.filter((r) => {
            const t = parseOrderTimestampMs(r.created_at);
            return !isNaN(t) && t >= timeframeBounds.startMs && t <= timeframeBounds.endMs;
          })
        : rows;

      const d1Ids = new Set(filteredRows.map((r) => r.id));
      const memoryOnly = inMemoryERPOrders.filter(
        (m) => !d1Ids.has(m.id) && matchesInMemoryFilters(m)
      );

      // Build a lightweight product image lookup so legacy/missing item images resolve to real catalog photos
      const productImageMap = new Map<string, string>();
      for (const dp of DEFAULT_PRODUCTS) {
        const img = dp.poster_image || (dp as any).image || dp.images?.[0];
        if (dp.id && img) productImageMap.set(String(dp.id), String(img));
        if (dp.slug && img) productImageMap.set(String(dp.slug), String(img));
      }
      try {
        const prodRows = await executeD1Query(`SELECT id, image, poster_image FROM products;`);
        if (Array.isArray(prodRows)) {
          for (const p of prodRows as any[]) {
            const img = p.poster_image || p.image;
            if (p.id && img) productImageMap.set(String(p.id), String(img));
          }
        }
      } catch {
        // Non-fatal
      }

      const combined = [...filteredRows, ...memoryOnly].map((row) => {
        let items = row.items;
        if (typeof items === "string") {
          try {
            items = JSON.parse(items);
          } catch {
            items = [];
          }
        }
        const mem = inMemoryERPOrders.find((m) => m.id === row.id);
        if ((!items || items.length === 0) && mem && mem.items) {
          items = mem.items;
        }
        const normalizedItems = (Array.isArray(items) ? items : []).map((it: any) => {
          const name = it.product_name || it.name || it.title || `${siteConfig.name} Product`;
          const quantity = Number(it.quantity || it.units || 1);
          const price = Number(it.unit_price ?? it.price ?? it.selling_price ?? (row.total_amount ? Math.round(row.total_amount / quantity) : 1099)) || 1099;
          const rawImg = it.image || it.poster_image;
          const isLegacyFallback = !rawImg || rawImg === "/tj/turkiye-jam-3-strips.png";
          const catalogImg = productImageMap.get(String(it.product_id || it.id || ""));
          const resolvedImage = !isLegacyFallback
            ? rawImg
            : (catalogImg || siteConfig.logoPng);
          return {
            ...it,
            name,
            product_name: name,
            quantity,
            price,
            unit_price: price,
            total_price: Number(it.total_price ?? (price * quantity)),
            image: resolvedImage,
          };
        });
        return { ...row, payment_method: normalizePaymentMethod(row.payment_method), items: normalizedItems };
      });

      combined.sort((a, b) => {
        const timeA = parseOrderTimestampMs(a.created_at) || 0;
        const timeB = parseOrderTimestampMs(b.created_at) || 0;
        return timeB - timeA;
      });

      return combined;
    }
  } catch (err) {
    console.warn("D1 getERPOrders fallback:", err);
  }

  return inMemoryERPOrders.filter(matchesInMemoryFilters);
}

export function registerERPOrderInMemory(order: ERPOrder) {
  const normShopifyId = (order.shopify_order_id || "").toLowerCase();
  const idx = inMemoryERPOrders.findIndex(
    (o) => o.id === order.id || (normShopifyId && o.shopify_order_id.toLowerCase() === normShopifyId)
  );
  if (idx >= 0) {
    inMemoryERPOrders[idx] = { ...inMemoryERPOrders[idx], ...order };
  } else {
    inMemoryERPOrders.unshift(order);
  }
}

export async function getOrderById(orderId: string): Promise<ERPOrder | null> {
  const normId = (orderId || "").trim();
  if (!normId) return null;
  const found = inMemoryERPOrders.find(
    (o) => o.id === normId || (Boolean(o.shopify_order_id) && o.shopify_order_id.toLowerCase() === normId.toLowerCase())
  );
  if (found) return found;

  try {
    const rows = await executeD1Query<any>(
      `SELECT orders.*, 
              COALESCE(orders.customer_name, users.name, 'Valued Customer') AS customer_name, 
              COALESCE(orders.customer_phone, users.phone, '') AS customer_phone 
       FROM orders 
       LEFT JOIN users ON orders.user_id = users.id 
       WHERE orders.id = ? OR orders.shopify_order_id = ? 
       LIMIT 1`,
      [normId, normId]
    );
    if (rows && rows.length > 0) {
      const row = rows[0];
      let items = row.items;
      if (typeof items === "string") {
        try {
          items = JSON.parse(items);
        } catch {
          items = [];
        }
      }
      let itemsList = Array.isArray(items) ? items : [];
      if (itemsList.length === 0 && row.id) {
        try {
          const oiRows = await executeD1Query<any>(
            `SELECT * FROM order_items WHERE order_id = ?`,
            [row.id]
          );
          if (oiRows && oiRows.length > 0) {
            itemsList = oiRows.map((it: any) => ({
              product_id: it.product_id,
              name: it.product_name || "Vittal Lifestyle",
              product_name: it.product_name || "Vittal Lifestyle",
              quantity: Number(it.quantity || 1),
              unit_price: Number(it.unit_price || it.total_price || 0),
              price: Number(it.unit_price || it.total_price || 0),
              total_price: Number(it.total_price || 0),
              image: it.poster_image || "",
            }));
          }
        } catch (oiErr) {
          console.warn("Failed to load order_items in getOrderById:", oiErr);
        }
      }
      const order = { ...row, payment_method: normalizePaymentMethod(row.payment_method), items: itemsList };
      inMemoryERPOrders.unshift(order);
      return order;
    }
  } catch (err) {
    console.warn("D1 getOrderById error:", err);
  }
  return null;
}

async function persistOrderSequence(lastOrderNumber: number): Promise<void> {
  try {
    await executeD1Query(
      `INSERT INTO integrations_config (provider, config_data, is_active, updated_at)
       VALUES ('order_sequence', ?, 1, datetime('now'))
       ON CONFLICT(provider) DO UPDATE SET
         config_data = excluded.config_data,
         updated_at = excluded.updated_at`,
      [JSON.stringify({ lastOrderNumber })]
    );
  } catch {
    // Non-fatal if D1 is offline
  }
}

export async function getNextOrderNumber(): Promise<string> {
  let seqLast = 1058;
  let dbMax = 1058;
  let memMax = 1058;

  for (const o of inMemoryERPOrders) {
    const m = (o.shopify_order_id || "").match(/^#(\d+)$/);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > memMax) memMax = n;
    }
  }

  try {
    const seqRows = await executeD1Query<{ config_data: string }>(
      "SELECT config_data FROM integrations_config WHERE provider = 'order_sequence' LIMIT 1"
    );
    if (seqRows && seqRows[0]?.config_data) {
      const parsed = JSON.parse(seqRows[0].config_data);
      const n = Number(parsed?.lastOrderNumber);
      if (!isNaN(n) && n > seqLast) seqLast = n;
    }
  } catch {}

  try {
    const maxRows = await executeD1Query<{ max_num: number | null }>(
      "SELECT MAX(CAST(SUBSTR(shopify_order_id, 2) AS INTEGER)) AS max_num FROM orders WHERE shopify_order_id GLOB '#[0-9]*'"
    );
    const n = Number(maxRows?.[0]?.max_num || 0);
    if (!isNaN(n) && n > dbMax) dbMax = n;
  } catch {}

  const nextNum = Math.max(1058, seqLast, dbMax, memMax) + 1;
  await persistOrderSequence(nextNum);
  return `#${nextNum}`;
}

async function resolveOrderProductCost(items: any[] | undefined, fallbackTotal: number): Promise<number> {
  if (!Array.isArray(items) || items.length === 0) {
    return Math.round(fallbackTotal * 0.42);
  }

  const costByKey = new Map<string, number>();
  for (const dp of DEFAULT_PRODUCTS) {
    const c = Number((dp as any).cost_price || 0);
    if (c > 0) {
      if (dp.id) costByKey.set(String(dp.id).toLowerCase(), c);
      if (dp.slug) costByKey.set(String(dp.slug).toLowerCase(), c);
      if (dp.name) costByKey.set(String(dp.name).toLowerCase().trim(), c);
    }
  }

  try {
    const rows = await executeD1Query<{ id: string; slug: string; name: string; cost_price: number }>(
      "SELECT id, slug, name, cost_price FROM products"
    );
    if (Array.isArray(rows)) {
      for (const r of rows) {
        const c = Number(r.cost_price || 0);
        if (c > 0) {
          if (r.id) costByKey.set(String(r.id).toLowerCase(), c);
          if (r.slug) costByKey.set(String(r.slug).toLowerCase(), c);
          if (r.name) costByKey.set(String(r.name).toLowerCase().trim(), c);
        }
      }
    }
  } catch {}

  let totalCost = 0;
  for (const it of items) {
    const qty = Math.max(1, Number(it?.quantity || it?.units || 1));
    const explicitCost = Number(it?.cost_price ?? it?.unit_cost ?? 0);
    if (explicitCost > 0) {
      totalCost += explicitCost * qty;
      continue;
    }

    const keys = [
      String(it?.product_id || it?.id || "").toLowerCase(),
      String(it?.slug || "").toLowerCase(),
      String(it?.product_name || it?.name || "").toLowerCase().trim(),
    ].filter(Boolean);

    let unitCost = 0;
    for (const k of keys) {
      const found = costByKey.get(k);
      if (found && found > 0) {
        unitCost = found;
        break;
      }
    }

    if (unitCost <= 0) {
      const unitPrice = Number(it?.unit_price ?? it?.price ?? 0);
      unitCost = unitPrice > 0 ? Math.round(unitPrice * 0.42) : 0;
    }

    totalCost += unitCost * qty;
  }

  return totalCost > 0 ? Math.round(totalCost) : Math.round(fallbackTotal * 0.42);
}

export async function createERPOrder(orderData: Partial<ERPOrder> & {
  customer_name: string;
  total_amount: number;
}): Promise<ERPOrder> {
  await ensureERPTables();
  const total = Number(orderData.total_amount) || 0;
  const prodCost = orderData.product_cost !== undefined
    ? Number(orderData.product_cost)
    : await resolveOrderProductCost(orderData.items, total);
  const shipCost = orderData.shipping_cost !== undefined
    ? Number(orderData.shipping_cost)
    : 0;
  const rtoCharge = Number(orderData.rto_shipping_charge || 0);
  const adSpend = orderData.ad_spend_attributed !== undefined
    ? Number(orderData.ad_spend_attributed)
    : 0;
  const paymentMethod = normalizePaymentMethod(orderData.payment_method);
  const isCodOrder = isCodPaymentMethod(paymentMethod);
  const advancePaid =
    orderData.advance_paid !== undefined
      ? Number(orderData.advance_paid)
      : isCodOrder
      ? 0
      : total;
  const balanceDue =
    orderData.balance_due !== undefined
      ? Number(orderData.balance_due)
      : isCodOrder
      ? Math.max(0, total - advancePaid)
      : 0;

  let displayOrderId = (orderData.shopify_order_id || "").trim();
  if (!displayOrderId) {
    displayOrderId = await getNextOrderNumber();
  } else {
    const m = displayOrderId.match(/^#(\d+)$/);
    if (m) {
      const n = parseInt(m[1], 10);
      if (!isNaN(n)) await persistOrderSequence(n);
    }
  }

  const chargesCfg = (await getSettings()).charges;
  const rzFeePct = Number(chargesCfg?.razorpayFeePct ?? 2);
  const rzGstPct = Number(chargesCfg?.razorpayGstPct ?? 18);
  const safeRzFeePct = Number.isFinite(rzFeePct) ? rzFeePct : 2;
  const safeRzGstPct = Number.isFinite(rzGstPct) ? rzGstPct : 18;
  const effectiveRzPct = (safeRzFeePct * (1 + safeRzGstPct / 100)) / 100;
  const onlineCollected = isCodOrder ? advancePaid : total;
  const estGatewayFee =
    orderData.gateway_fee !== undefined
      ? Number(orderData.gateway_fee)
      : onlineCollected > 0
      ? Number(((onlineCollected * safeRzFeePct) / 100).toFixed(2))
      : 0;
  const estGatewayTax =
    orderData.gateway_tax !== undefined
      ? Number(orderData.gateway_tax)
      : onlineCollected > 0
      ? Number(((estGatewayFee * safeRzGstPct) / 100).toFixed(2))
      : 0;
  const estNetSettled =
    orderData.net_settled !== undefined
      ? Number(orderData.net_settled)
      : onlineCollected > 0
      ? Number(Math.max(0, onlineCollected - onlineCollected * effectiveRzPct).toFixed(2))
      : 0;
  const payoutOwner = orderData.payout_owner || (isCodOrder ? "Shiprocket" : "Razorpay");
  const expectedPayout =
    orderData.expected_payout !== undefined
      ? Number(orderData.expected_payout)
      : isCodOrder
      ? balanceDue
      : 0;
  const netProfit = total - prodCost - shipCost - rtoCharge - estGatewayFee - estGatewayTax - adSpend;

  const newOrder: ERPOrder = {
    id: orderData.id || `ord_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    shopify_order_id: displayOrderId,
    customer_name: orderData.customer_name,
    customer_phone: orderData.customer_phone || "+91 98000 00000",
    guest_email: orderData.guest_email || "",
    total_amount: total,
    product_cost: prodCost,
    shipping_cost: shipCost,
    rto_shipping_charge: rtoCharge,
    ad_spend_attributed: adSpend,
    net_profit: netProfit,
    status: orderData.status || "Processing",
    payment_method: paymentMethod,
    payment_status: orderData.payment_status || (isCodOrder ? "Pending" : "Completed"),
    advance_paid: advancePaid,
    balance_due: balanceDue,
    shipping_address: orderData.shipping_address || "India",
    shiprocket_awb: orderData.shiprocket_awb || "",
    courier_partner: orderData.courier_partner || "",
    delivery_status: (orderData.delivery_status as any) || "Processing",
    ndr_status: orderData.ndr_status || "None",
    rto_status: orderData.rto_status || "None",
    remittance_status: (orderData.remittance_status as any) || (isCodOrder ? "Pending" : "Settled"),
    supplier_id: orderData.supplier_id || "sup-a",
    whatsapp_confirm_status: orderData.whatsapp_confirm_status || "pending_whatsapp",
    whatsapp_confirm_token: orderData.whatsapp_confirm_token || "",
    whatsapp_token_used: orderData.whatsapp_token_used || false,
    razorpay_payment_id: orderData.razorpay_payment_id || undefined,
    razorpay_order_id: orderData.razorpay_order_id || undefined,
    payout_owner: payoutOwner,
    extra_cost: Number(orderData.extra_cost || 0),
    expected_payout: expectedPayout,
    gateway_fee: estGatewayFee,
    gateway_tax: estGatewayTax,
    net_settled: estNetSettled,
    settlement_date: orderData.settlement_date || undefined,
    settlement_utr: orderData.settlement_utr || undefined,
    is_fee_estimated: orderData.is_fee_estimated !== undefined ? Boolean(orderData.is_fee_estimated) : true,
    received_amount: Number(orderData.received_amount || 0),
    received_date: orderData.received_date || undefined,
    received_utr: orderData.received_utr || undefined,
    settlement_batch_id: orderData.settlement_batch_id || undefined,
    order_source: orderData.order_source || "Website",
    advance_via: orderData.advance_via || undefined,
    advance_utr: orderData.advance_utr || undefined,
    order_group_id: orderData.order_group_id || undefined,
    created_at: orderData.created_at || new Date().toISOString(),
    items: orderData.items || [],
  };

  inMemoryERPOrders.unshift(newOrder);

  try {
    await executeD1Query(
      `INSERT OR REPLACE INTO orders (
        id, shopify_order_id, guest_email, customer_name, customer_phone,
        total_amount, subtotal, shipping_cost, status, payment_method,
        payment_status, advance_paid, balance_due, shipping_address, tracking_number, shiprocket_awb,
        courier_partner, delivery_status, ndr_status, rto_status, remittance_status,
        supplier_id, product_cost, rto_shipping_charge, ad_spend_attributed, net_profit, created_at, items,
        whatsapp_confirm_status, whatsapp_confirm_token, whatsapp_token_used,
        razorpay_payment_id, razorpay_order_id,
        payout_owner, extra_cost, expected_payout, gateway_fee, gateway_tax, net_settled, is_fee_estimated,
        order_source, advance_via, advance_utr, order_group_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        newOrder.id,
        newOrder.shopify_order_id,
        newOrder.guest_email || null,
        newOrder.customer_name,
        newOrder.customer_phone || null,
        newOrder.total_amount,
        newOrder.total_amount,
        newOrder.shipping_cost,
        newOrder.status,
        newOrder.payment_method,
        newOrder.payment_status,
        newOrder.advance_paid ?? 0,
        newOrder.balance_due ?? 0,
        newOrder.shipping_address,
        newOrder.shiprocket_awb,
        newOrder.shiprocket_awb,
        newOrder.courier_partner,
        newOrder.delivery_status,
        newOrder.ndr_status,
        newOrder.rto_status,
        newOrder.remittance_status,
        newOrder.supplier_id || null,
        newOrder.product_cost,
        newOrder.rto_shipping_charge,
        newOrder.ad_spend_attributed,
        newOrder.net_profit,
        newOrder.created_at,
        JSON.stringify(newOrder.items || []),
        newOrder.whatsapp_confirm_status || "pending_whatsapp",
        newOrder.whatsapp_confirm_token || null,
        newOrder.whatsapp_token_used ? 1 : 0,
        newOrder.razorpay_payment_id || null,
        newOrder.razorpay_order_id || null,
        newOrder.payout_owner || null,
        newOrder.extra_cost ?? 0,
        newOrder.expected_payout ?? 0,
        newOrder.gateway_fee ?? 0,
        newOrder.gateway_tax ?? 0,
        newOrder.net_settled ?? 0,
        newOrder.is_fee_estimated ? 1 : 0,
        newOrder.order_source || "Website",
        newOrder.advance_via || null,
        newOrder.advance_utr || null,
        newOrder.order_group_id || null,
      ]
    );
  } catch (err) {
    console.warn("D1 createERPOrder warning:", err);
  }

  // Atomically decrement inventory in D1 and runtime memory
  if (newOrder.items && newOrder.items.length > 0) {
    try {
      await decrementInventory(
        newOrder.items.map((it: any) => ({
          product_id: it.product_id || it.product_name,
          name: it.product_name,
          quantity: it.quantity,
        }))
      );
    } catch (invErr) {
      console.warn("Inventory decrement warning in createERPOrder:", invErr);
    }
  }

  // Outbound push to Shiprocket (asynchronously, non-blocking for confirmed prepaid orders)
  if (
    newOrder.payment_status === "Completed" ||
    newOrder.payment_status === "paid" ||
    newOrder.payment_method === "Prepaid" ||
    newOrder.payment_method === "Credit Card"
  ) {
    try {
      const { syncOrderToShiprocket } = await import("@/lib/shiprocketService");
      syncOrderToShiprocket(newOrder).catch((e) =>
        console.warn("Asynchronous Shiprocket prepaid order push warning:", e)
      );
    } catch (srErr) {
      console.warn("Shiprocket push loader warning:", srErr);
    }
  }

  // Auto-mark any abandoned carts for this customer phone or email as recovered
  if (newOrder.customer_phone || newOrder.guest_email) {
    try {
      const { markAbandonedCartsRecovered } = await import("@/lib/abandonedCartService");
      await markAbandonedCartsRecovered(newOrder.customer_phone, newOrder.id, newOrder.guest_email);
    } catch {}
  }

  return newOrder;
}

export async function updateERPOrder(
  orderId: string,
  updates: Partial<ERPOrder>
): Promise<ERPOrder | null> {
  const normId = (orderId || "").trim();
  if (!normId) return null;
  let index = inMemoryERPOrders.findIndex(
    (o) => o.id === normId || (Boolean(o.shopify_order_id) && o.shopify_order_id.toLowerCase() === normId.toLowerCase())
  );

  let targetOrder: ERPOrder | null = null;
  let wasAlreadyCancelled = false;
  let wasAlreadyRTODelivered = false;
  if (index >= 0) {
    const existing = inMemoryERPOrders[index];
    wasAlreadyCancelled = isOrderCancelled(existing);
    wasAlreadyRTODelivered = existing.delivery_status === "RTO Delivered";
    const normalizedUpdates: Partial<ERPOrder> = {
      ...updates,
      ...(updates.payment_method !== undefined
        ? { payment_method: normalizePaymentMethod(updates.payment_method) }
        : {}),
    };
    const merged: ERPOrder = {
      ...existing,
      ...normalizedUpdates,
      status:
        normalizedUpdates.status ||
        (normalizedUpdates.delivery_status === "Delivered"
          ? "Delivered"
          : normalizedUpdates.delivery_status === "RTO Delivered"
          ? "Returned"
          : normalizedUpdates.delivery_status === "Cancelled"
          ? "Cancelled"
          : existing.status),
    };

    // Recalculate profit & estimated gateway fees if financial fields changed
    const total = Number(merged.total_amount) || 0;
    const prodCost = Number(merged.product_cost) || 0;
    const shipCost = Number(merged.shipping_cost) || 0;
    const rtoCharge = Number(merged.rto_shipping_charge) || 0;
    const adSpend = Number(merged.ad_spend_attributed) || 0;
    if (
      normalizedUpdates.payment_method !== undefined ||
      normalizedUpdates.advance_paid !== undefined ||
      normalizedUpdates.total_amount !== undefined
    ) {
      const isCodNow = isCodPaymentMethod(merged.payment_method);
      const onlineAmt = isCodNow ? Number(merged.advance_paid || 0) : total;
      if (normalizedUpdates.gateway_fee === undefined) {
        const chargesCfg = (await getSettings()).charges;
        const rzFeePct = Number(chargesCfg?.razorpayFeePct ?? 2);
        const rzGstPct = Number(chargesCfg?.razorpayGstPct ?? 18);
        const safeFee = Number.isFinite(rzFeePct) ? rzFeePct : 2;
        const safeGst = Number.isFinite(rzGstPct) ? rzGstPct : 18;
        const gFee = onlineAmt > 0 ? Number(((onlineAmt * safeFee) / 100).toFixed(2)) : 0;
        const gTax = onlineAmt > 0 ? Number(((gFee * safeGst) / 100).toFixed(2)) : 0;
        merged.gateway_fee = gFee;
        merged.gateway_tax = gTax;
        merged.net_settled = onlineAmt > 0 ? Number(Math.max(0, onlineAmt - gFee - gTax).toFixed(2)) : 0;
        updates.gateway_fee = merged.gateway_fee;
        updates.gateway_tax = merged.gateway_tax;
        updates.net_settled = merged.net_settled;
      }
      if (normalizedUpdates.expected_payout === undefined && isCodNow) {
        const due =
          Number(merged.balance_due) > 0
            ? Number(merged.balance_due)
            : Math.max(0, total - Number(merged.advance_paid || 0));
        merged.expected_payout = due;
        updates.expected_payout = due;
      }
    }
    const gatewayCost = (Number(merged.gateway_fee) || 0) + (Number(merged.gateway_tax) || 0);
    const isDelivered = merged.delivery_status === "Delivered";
    const isRTO =
      merged.delivery_status === "RTO Delivered" ||
      merged.delivery_status === "RTO Initiated" ||
      merged.delivery_status === "RTO In Transit" ||
      merged.status === "Returned";
    const isCancelled = isOrderCancelled(merged);

    if (isDelivered) {
      merged.net_profit = total - prodCost - shipCost - gatewayCost - adSpend;
    } else if (isRTO) {
      // Realized formula: Revenue is 0, product cost is recovered via supplier credit
      merged.net_profit = 0 - shipCost - rtoCharge - gatewayCost - adSpend;
    } else if (isCancelled) {
      merged.net_profit = 0;
    } else {
      merged.net_profit = total - prodCost - shipCost - gatewayCost - adSpend;
    }

    inMemoryERPOrders[index] = merged;
    targetOrder = merged;
  } else {
    // If not in current worker isolate memory, query D1!
    try {
      const rows = await executeD1Query<any>(
        "SELECT * FROM orders WHERE id = ? OR shopify_order_id = ? LIMIT 1",
        [normId, normId]
      );
      if (rows && rows.length > 0) {
        const row = rows[0];
        let items = row.items;
        if (typeof items === "string") {
          try { items = JSON.parse(items); } catch { items = []; }
        }
        const existing: ERPOrder = {
          ...row,
          items: Array.isArray(items) ? items : [],
        };
        wasAlreadyCancelled = isOrderCancelled(existing);
        wasAlreadyRTODelivered = existing.delivery_status === "RTO Delivered";
        const normalizedUpdates: Partial<ERPOrder> = {
          ...updates,
          ...(updates.payment_method !== undefined
            ? { payment_method: normalizePaymentMethod(updates.payment_method) }
            : {}),
        };
        const merged: ERPOrder = {
          ...existing,
          ...normalizedUpdates,
          status:
            normalizedUpdates.status ||
            (normalizedUpdates.delivery_status === "Delivered"
              ? "Delivered"
              : normalizedUpdates.delivery_status === "RTO Delivered"
              ? "Returned"
              : normalizedUpdates.delivery_status === "Cancelled"
              ? "Cancelled"
              : existing.status),
        };
        const total = Number(merged.total_amount) || 0;
        const prodCost = Number(merged.product_cost) || 0;
        const shipCost = Number(merged.shipping_cost) || 0;
        const rtoCharge = Number(merged.rto_shipping_charge) || 0;
        const adSpend = Number(merged.ad_spend_attributed) || 0;
        if (
          normalizedUpdates.payment_method !== undefined ||
          normalizedUpdates.advance_paid !== undefined ||
          normalizedUpdates.total_amount !== undefined
        ) {
          const isCodNow = isCodPaymentMethod(merged.payment_method);
          const onlineAmt = isCodNow ? Number(merged.advance_paid || 0) : total;
          if (normalizedUpdates.gateway_fee === undefined) {
            const chargesCfg = (await getSettings()).charges;
            const rzFeePct = Number(chargesCfg?.razorpayFeePct ?? 2);
            const rzGstPct = Number(chargesCfg?.razorpayGstPct ?? 18);
            const safeFee = Number.isFinite(rzFeePct) ? rzFeePct : 2;
            const safeGst = Number.isFinite(rzGstPct) ? rzGstPct : 18;
            const gFee = onlineAmt > 0 ? Number(((onlineAmt * safeFee) / 100).toFixed(2)) : 0;
            const gTax = onlineAmt > 0 ? Number(((gFee * safeGst) / 100).toFixed(2)) : 0;
            merged.gateway_fee = gFee;
            merged.gateway_tax = gTax;
            merged.net_settled = onlineAmt > 0 ? Number(Math.max(0, onlineAmt - gFee - gTax).toFixed(2)) : 0;
            updates.gateway_fee = merged.gateway_fee;
            updates.gateway_tax = merged.gateway_tax;
            updates.net_settled = merged.net_settled;
          }
          if (normalizedUpdates.expected_payout === undefined && isCodNow) {
            const due =
              Number(merged.balance_due) > 0
                ? Number(merged.balance_due)
                : Math.max(0, total - Number(merged.advance_paid || 0));
            merged.expected_payout = due;
            updates.expected_payout = due;
          }
        }
        const gatewayCost = (Number(merged.gateway_fee) || 0) + (Number(merged.gateway_tax) || 0);
        const isDelivered = merged.delivery_status === "Delivered";
        const isRTO =
          merged.delivery_status === "RTO Delivered" ||
          merged.delivery_status === "RTO Initiated" ||
          merged.delivery_status === "RTO In Transit" ||
          merged.status === "Returned";
        const isCancelled = isOrderCancelled(merged);

        if (isDelivered) {
          merged.net_profit = total - prodCost - shipCost - gatewayCost - adSpend;
        } else if (isRTO) {
          merged.net_profit = 0 - shipCost - rtoCharge - gatewayCost - adSpend;
        } else if (isCancelled) {
          merged.net_profit = 0;
        } else {
          merged.net_profit = total - prodCost - shipCost - gatewayCost - adSpend;
        }

        inMemoryERPOrders.unshift(merged);
        targetOrder = merged;
      }
    } catch (d1FindErr) {
      console.warn("D1 updateERPOrder find error:", d1FindErr);
    }
  }

  try {
    const fieldsToUpdate: string[] = [];
    const values: any[] = [];

    if (updates.delivery_status !== undefined) {
      fieldsToUpdate.push("delivery_status = ?");
      values.push(updates.delivery_status);
      if (updates.status === undefined) {
        const syncedStatus =
          updates.delivery_status === "Delivered"
            ? "Delivered"
            : updates.delivery_status === "RTO Delivered"
            ? "Returned"
            : updates.delivery_status === "Cancelled"
            ? "Cancelled"
            : updates.delivery_status === "In Transit" || updates.delivery_status === "Out for Delivery"
            ? "Shipped"
            : "Processing";
        fieldsToUpdate.push("status = ?");
        values.push(syncedStatus);
      }
    }
    if (updates.status !== undefined) {
      fieldsToUpdate.push("status = ?");
      values.push(updates.status);
    }
    if (updates.courier_partner !== undefined) {
      fieldsToUpdate.push("courier_partner = ?");
      values.push(updates.courier_partner);
    }
    if (updates.shiprocket_awb !== undefined) {
      fieldsToUpdate.push("shiprocket_awb = ?");
      values.push(updates.shiprocket_awb);
      fieldsToUpdate.push("tracking_number = ?");
      values.push(updates.shiprocket_awb);
    }
    if (updates.payment_method !== undefined) {
      fieldsToUpdate.push("payment_method = ?");
      values.push(normalizePaymentMethod(updates.payment_method));
    }
    if (updates.payment_status !== undefined) {
      fieldsToUpdate.push("payment_status = ?");
      values.push(updates.payment_status);
    }
    if (updates.advance_paid !== undefined) {
      fieldsToUpdate.push("advance_paid = ?");
      values.push(updates.advance_paid);
    }
    if (updates.balance_due !== undefined) {
      fieldsToUpdate.push("balance_due = ?");
      values.push(updates.balance_due);
    }
    if (updates.total_amount !== undefined) {
      fieldsToUpdate.push("total_amount = ?");
      values.push(updates.total_amount);
    }
    if (updates.shipping_cost !== undefined) {
      fieldsToUpdate.push("shipping_cost = ?");
      values.push(updates.shipping_cost);
    }
    if (updates.remittance_status !== undefined) {
      fieldsToUpdate.push("remittance_status = ?");
      values.push(updates.remittance_status);
    }
    if (updates.ndr_status !== undefined) {
      fieldsToUpdate.push("ndr_status = ?");
      values.push(updates.ndr_status);
    }
    if (updates.rto_status !== undefined) {
      fieldsToUpdate.push("rto_status = ?");
      values.push(updates.rto_status);
    }
    if (updates.supplier_id !== undefined) {
      fieldsToUpdate.push("supplier_id = ?");
      values.push(updates.supplier_id);
    }
    if (targetOrder && targetOrder.net_profit !== undefined) {
      fieldsToUpdate.push("net_profit = ?");
      values.push(targetOrder.net_profit);
    }
    if (updates.discount_amount !== undefined) {
      fieldsToUpdate.push("discount_amount = ?");
      values.push(updates.discount_amount);
    }
    if (updates.subtotal !== undefined) {
      fieldsToUpdate.push("subtotal = ?");
      values.push(updates.subtotal);
    }
    if (updates.product_cost !== undefined) {
      fieldsToUpdate.push("product_cost = ?");
      values.push(updates.product_cost);
    }
    if (updates.rto_shipping_charge !== undefined) {
      fieldsToUpdate.push("rto_shipping_charge = ?");
      values.push(updates.rto_shipping_charge);
    }
    if (updates.ad_spend_attributed !== undefined) {
      fieldsToUpdate.push("ad_spend_attributed = ?");
      values.push(updates.ad_spend_attributed);
    }
    if (updates.whatsapp_confirm_status !== undefined) {
      fieldsToUpdate.push("whatsapp_confirm_status = ?");
      values.push(updates.whatsapp_confirm_status);
    }
    if (updates.whatsapp_token_used !== undefined) {
      fieldsToUpdate.push("whatsapp_token_used = ?");
      values.push(updates.whatsapp_token_used ? 1 : 0);
    }
    if (updates.payout_owner !== undefined) {
      fieldsToUpdate.push("payout_owner = ?");
      values.push(updates.payout_owner);
    }
    if (updates.extra_cost !== undefined) {
      fieldsToUpdate.push("extra_cost = ?");
      values.push(updates.extra_cost);
    }
    if (updates.expected_payout !== undefined) {
      fieldsToUpdate.push("expected_payout = ?");
      values.push(updates.expected_payout);
    }
    if (updates.gateway_fee !== undefined) {
      fieldsToUpdate.push("gateway_fee = ?");
      values.push(updates.gateway_fee);
    }
    if (updates.gateway_tax !== undefined) {
      fieldsToUpdate.push("gateway_tax = ?");
      values.push(updates.gateway_tax);
    }
    if (updates.net_settled !== undefined) {
      fieldsToUpdate.push("net_settled = ?");
      values.push(updates.net_settled);
    }
    if (updates.settlement_date !== undefined) {
      fieldsToUpdate.push("settlement_date = ?");
      values.push(updates.settlement_date);
    }
    if (updates.settlement_utr !== undefined) {
      fieldsToUpdate.push("settlement_utr = ?");
      values.push(updates.settlement_utr);
    }
    if (updates.is_fee_estimated !== undefined) {
      fieldsToUpdate.push("is_fee_estimated = ?");
      values.push(updates.is_fee_estimated ? 1 : 0);
    }
    if (updates.received_amount !== undefined) {
      fieldsToUpdate.push("received_amount = ?");
      values.push(updates.received_amount);
    }
    if (updates.received_date !== undefined) {
      fieldsToUpdate.push("received_date = ?");
      values.push(updates.received_date);
    }
    if (updates.received_utr !== undefined) {
      fieldsToUpdate.push("received_utr = ?");
      values.push(updates.received_utr);
    }
    if (updates.settlement_batch_id !== undefined) {
      fieldsToUpdate.push("settlement_batch_id = ?");
      values.push(updates.settlement_batch_id);
    }
    if (updates.order_source !== undefined) {
      fieldsToUpdate.push("order_source = ?");
      values.push(updates.order_source);
    }
    if (updates.advance_via !== undefined) {
      fieldsToUpdate.push("advance_via = ?");
      values.push(updates.advance_via);
    }
    if (updates.advance_utr !== undefined) {
      fieldsToUpdate.push("advance_utr = ?");
      values.push(updates.advance_utr);
    }
    if (updates.order_group_id !== undefined) {
      fieldsToUpdate.push("order_group_id = ?");
      values.push(updates.order_group_id);
    }

    if (fieldsToUpdate.length > 0) {
      values.push(normId, normId);
      await executeD1Query(
        `UPDATE orders SET ${fieldsToUpdate.join(", ")} WHERE id = ? OR shopify_order_id = ?`,
        values
      );
    }
  } catch (err) {
    console.warn("D1 updateERPOrder error:", err);
  }

  // If targetOrder is still null, fetch or reconstruct from D1 after UPDATE
  if (!targetOrder) {
    try {
      const rows = await executeD1Query<any>(
        "SELECT * FROM orders WHERE id = ? OR shopify_order_id = ? LIMIT 1",
        [normId, normId]
      );
      if (rows && rows.length > 0) {
        const row = rows[0];
        let items = row.items;
        if (typeof items === "string") {
          try { items = JSON.parse(items); } catch { items = []; }
        }
        targetOrder = { ...row, items: Array.isArray(items) ? items : [] };
        inMemoryERPOrders.unshift(targetOrder);
      }
    } catch {}
  }

  // Restock inventory only on first transition into Cancelled or RTO Delivered
  const transitioningToCancelled =
    (updates.status === "Cancelled" || updates.delivery_status === "Cancelled") &&
    !wasAlreadyCancelled;
  const transitioningToRTODelivered =
    updates.delivery_status === "RTO Delivered" && !wasAlreadyRTODelivered;

  if (
    targetOrder &&
    targetOrder.items &&
    (transitioningToCancelled || transitioningToRTODelivered)
  ) {
    try {
      await restockInventory(
        targetOrder.items.map((it: any) => ({
          product_id: it.product_id || it.product_name,
          name: it.product_name,
          quantity: it.quantity,
        }))
      );
    } catch (restockErr) {
      console.warn("Restock error in updateERPOrder:", restockErr);
    }
  }

  // Self-stocked store: on RTO Delivered, inventory is restocked above; mark rto_status without external sup-a credit
  if (transitioningToRTODelivered && targetOrder) {
    const curRto = (targetOrder.rto_status || "").trim();
    if (!curRto || curRto === "None" || curRto === "-") {
      targetOrder.rto_status = "Inventory Restocked";
      try {
        await executeD1Query(
          "UPDATE orders SET rto_status = 'Inventory Restocked' WHERE id = ? OR shopify_order_id = ?",
          [targetOrder.id, targetOrder.shopify_order_id || targetOrder.id]
        );
      } catch {}
    }
  }

  return targetOrder;
}

export async function clearAllOrders(): Promise<{ success: boolean; clearedCount: number }> {
  const previousCount = inMemoryERPOrders.length;
  inMemoryERPOrders = [];

  try {
    const { clearStorefrontOrders } = await import("@/lib/orderStore");
    clearStorefrontOrders();
  } catch (err) {
    console.warn("clearStorefrontOrders warning:", err);
  }

  // 1. Delete order line items and influencer links first (if tables exist)
  try {
    await executeD1Query("DELETE FROM order_items");
  } catch (err) {
    console.warn("D1 clear order_items warning:", err);
  }
  try {
    await executeD1Query("DELETE FROM influencer_orders");
  } catch {
    // Non-fatal if table does not exist
  }

  // 2. Delete all orders from D1 database
  try {
    await executeD1Query("DELETE FROM orders");
  } catch (err: any) {
    console.error("D1 clear orders error:", err);
    throw new Error(err?.message || "Failed to clear orders from database");
  }

  return { success: true, clearedCount: previousCount };
}

export async function deleteOrder(orderId: string): Promise<boolean> {
  const norm = (orderId || "").trim();
  if (!norm) return false;

  let resolvedId = norm;
  let resolvedShopifyId = norm;
  try {
    const existing = await executeD1Query<{ id: string; shopify_order_id?: string }>(
      "SELECT id, shopify_order_id FROM orders WHERE id = ? OR shopify_order_id = ? LIMIT 1",
      [norm, norm]
    );
    if (existing && existing.length > 0) {
      resolvedId = existing[0].id || norm;
      resolvedShopifyId = existing[0].shopify_order_id || norm;
    }
  } catch {}

  inMemoryERPOrders = inMemoryERPOrders.filter(
    (o) =>
      o.id !== norm &&
      o.shopify_order_id !== norm &&
      o.id !== resolvedId &&
      o.shopify_order_id !== resolvedShopifyId
  );

  try {
    const { deleteStorefrontOrder } = await import("@/lib/orderStore");
    deleteStorefrontOrder(resolvedId);
    if (resolvedShopifyId !== resolvedId) {
      deleteStorefrontOrder(resolvedShopifyId);
    }
  } catch {}

  try {
    await executeD1Query(
      "DELETE FROM order_items WHERE order_id = ? OR order_id = ?",
      [resolvedId, resolvedShopifyId]
    ).catch(() => {});
    await executeD1Query(
      "DELETE FROM influencer_orders WHERE order_id = ? OR order_id = ?",
      [resolvedId, resolvedShopifyId]
    ).catch(() => {});
    await executeD1Query(
      "DELETE FROM orders WHERE id = ? OR shopify_order_id = ? OR id = ?",
      [resolvedId, resolvedShopifyId, norm]
    );
    return true;
  } catch (err) {
    console.warn("D1 deleteOrder error:", err);
    return false;
  }
}

// ==========================================
// 6. EXECUTIVE DASHBOARD KPI ENGINE
// ==========================================
export async function getDashboardKPIs(
  timeframe?: string,
  customRange?: { startDate?: string; endDate?: string }
) {
  const allOrders = await getERPOrders();
  let orders = [...allOrders];
  let expenses = await getExpenses();
  const suppliers = await getSuppliers();
  const remittances = await getRemittances();
  const validBatchIds = new Set(remittances.map((r) => r.id));

  const pendingWhatsAppOrders = allOrders.filter(
    (o) => !isOrderCancelled(o) && isAwaitingWhatsApp(o)
  ).length;

  const bounds = getTimeframeBoundsMs(timeframe, customRange);
  if (bounds) {
    const isInBounds = (dateStr?: string) => {
      const t = parseOrderTimestampMs(dateStr);
      return !isNaN(t) && t >= bounds.startMs && t <= bounds.endMs;
    };
    orders = orders.filter((o) => isInBounds(o.created_at));
    expenses = expenses.filter((e) => isInBounds(e.date));
  }

  const totalOrders = orders.length;
  const confirmedOrders = orders.filter(isOrderConfirmed).length;
  const cancelledOrders = orders.filter(isOrderCancelled).length;
  const shippedOrders = orders.filter(isOrderShipped).length;
  const deliveredOrdList = orders.filter(isOrderDelivered);
  const deliveredOrders = deliveredOrdList.length;
  const ndrOrders = orders.filter(
    (o) => !isOrderCancelled(o) && (o.delivery_status === "NDR" || o.status === "NDR")
  ).length;
  const rtoOrders = orders.filter(
    (o) => !isOrderCancelled(o) && isOrderRTO(o)
  ).length;
  const isOrderDispatched = (o: ERPOrder) => !isOrderCancelled(o) && !isAwaitingWhatsApp(o);

  // Delivered-Only Realized Profit Formula:
  // Revenue = Delivered orders only (RTO earned ₹0)
  const totalSales = deliveredOrdList.reduce((sum, o) => sum + (Number(o.total_amount) || 0), 0);
  // COGS = Delivered orders only (RTO product cost recovered via supplier credit)
  const productCosts = deliveredOrdList.reduce((sum, o) => sum + (Number(o.product_cost) || 0), 0);
  // Shipping = ALL dispatched orders (forward freight paid for all confirmed/dispatched orders)
  const shippingCosts = orders.filter(isOrderDispatched).reduce((sum, o) => sum + (Number(o.shipping_cost) || 0), 0);
  const deliveredShippingCosts = deliveredOrdList.reduce((sum, o) => sum + (Number(o.shipping_cost) || 0), 0);
  const gatewayFees = orders
    .filter(isOrderDispatched)
    .reduce((sum, o) => sum + (Number(o.gateway_fee) || 0) + (Number(o.gateway_tax) || 0), 0);
  const deliveredGatewayFees = deliveredOrdList.reduce(
    (sum, o) => sum + (Number(o.gateway_fee) || 0) + (Number(o.gateway_tax) || 0),
    0
  );
  const rtoCharges = orders.reduce((sum, o) => sum + (Number(o.rto_shipping_charge) || 0), 0);
  const adSpend = expenses.filter((e) => e.category === "Meta Ads").reduce((sum, e) => sum + Number(e.amount), 0);
  const otherExpenses = expenses.filter((e) => isPLOverheadExpense(e.category)).reduce((sum, e) => sum + Number(e.amount), 0);

  // De-duplicated Cash-Flow-Only expenses so manual inventory/freight logs never double-count order COGS/shipping
  const manualProductOutflow = expenses
    .filter((e) => e.category === "Product cost" || e.category === "Inventory / Supplier payment")
    .reduce((s, e) => s + Number(e.amount), 0);
  const manualShippingOutflow = expenses
    .filter((e) => e.category === "Shiprocket/shipping")
    .reduce((s, e) => s + Number(e.amount), 0);
  const manualRtoOutflow = expenses
    .filter((e) => e.category === "RTO charges")
    .reduce((s, e) => s + Number(e.amount), 0);
  const otherCashOnlyExpenses = expenses
    .filter((e) => e.category === "Transfer (wallet / ad-account top-up)" || e.category === "Owner withdrawal")
    .reduce((s, e) => s + Number(e.amount), 0);

  const grossProfit = totalSales - productCosts;
  const netProfit = grossProfit - shippingCosts - rtoCharges - gatewayFees - adSpend - otherExpenses;
  const deliveredNetProfit = grossProfit - deliveredShippingCosts - deliveredGatewayFees;
  const deliveredMargin = totalSales > 0 ? (deliveredNetProfit / totalSales) * 100 : 0;
  const profitMargin = totalSales > 0 ? (netProfit / totalSales) * 100 : 0;
  const rtoPercentage = totalOrders > 0 ? (rtoOrders / totalOrders) * 100 : 0;

  // Cash Flow Calculations (includes paid prepaid orders + COD advances + verified remitted COD balances)
  const prepaidSettled =
    orders
      .filter((o) => !isOrderCancelled(o) && !isCodPaymentMethod(o.payment_method) && (o.payment_status === "Completed" || o.payment_status === "Settled" || o.payment_status === "paid"))
      .reduce((s, o) => s + (Number(o.total_amount) || 0), 0) +
    orders
      .filter((o) => !isOrderCancelled(o) && isCodPaymentMethod(o.payment_method) && Number(o.advance_paid) > 0)
      .reduce((s, o) => s + (Number(o.advance_paid) || 0), 0);
  const codRemitted = deliveredOrdList
    .filter((o) => isVerifiedCodRemitted(o, validBatchIds))
    .reduce((s, o) => {
      const due = Number(o.balance_due) > 0 ? Number(o.balance_due) : Math.max(0, (Number(o.total_amount) || 0) - (Number(o.advance_paid) || 0));
      return s + (Number(o.received_amount) > 0 ? Number(o.received_amount) : due);
    }, 0);
  const cashInflow = prepaidSettled + codRemitted;
  const totalProductInvoice = orders
    .filter(isOrderDispatched)
    .reduce((s, o) => s + (Number(o.product_cost) || 0), 0);
  const cashOutflow =
    Math.max(totalProductInvoice, manualProductOutflow) +
    Math.max(shippingCosts, manualShippingOutflow) +
    Math.max(rtoCharges, manualRtoOutflow) +
    gatewayFees +
    adSpend +
    otherExpenses +
    otherCashOnlyExpenses;
  const netCashFlow = cashInflow - cashOutflow;

  // Pending COD calculation: Delivered COD orders whose courier remittance is not verified against a batch/UTR
  const pendingCODRemittance = deliveredOrdList
    .filter((o) => isCodPaymentMethod(o.payment_method) && !isVerifiedCodRemitted(o, validBatchIds))
    .reduce((sum, o) => {
      const due =
        Number(o.balance_due) > 0
          ? Number(o.balance_due)
          : Math.max(0, (Number(o.total_amount) || 0) - (Number(o.advance_paid) || 0));
      return sum + due;
    }, 0);

  // Supplier RTO Balance total
  const totalRTOBalance = suppliers.reduce((sum, s) => sum + Number(s.available_rto_balance), 0);

  // Generate Time-series Chart Data aligned with Delivered-Only Realized P&L (IST)
  const computeBucketMetrics = (bucketOrders: ERPOrder[], bucketExpenses: ExpenseRecord[]) => {
    const bucketDelivered = bucketOrders.filter(isOrderDelivered);
    const sales = bucketDelivered.reduce((s, o) => s + (Number(o.total_amount) || 0), 0);
    const cogs = bucketDelivered.reduce((s, o) => s + (Number(o.product_cost) || 0), 0);
    const ship = bucketOrders.filter(isOrderDispatched).reduce((s, o) => s + (Number(o.shipping_cost) || 0), 0);
    const rto = bucketOrders.reduce((s, o) => s + (Number(o.rto_shipping_charge) || 0), 0);
    const exp = bucketExpenses
      .filter((e) => e.category === "Meta Ads" || isPLOverheadExpense(e.category))
      .reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const profit = sales - cogs - ship - rto - exp;
    return {
      sales,
      netProfit: profit,
      orders: bucketOrders.length,
      margin: sales > 0 ? Number(((profit / sales) * 100).toFixed(1)) : 0,
    };
  };

  const chartPoints: {
    label: string;
    sales: number;
    netProfit: number;
    orders: number;
    margin: number;
  }[] = [];

  const nowIST = getISTParts(Date.now());

  if (timeframe === "today" || timeframe === "yesterday") {
    const slots = [
      { label: "00:00 - 04:00", start: 0, end: 4 },
      { label: "04:00 - 08:00", start: 4, end: 8 },
      { label: "08:00 - 12:00", start: 8, end: 12 },
      { label: "12:00 - 16:00", start: 12, end: 16 },
      { label: "16:00 - 20:00", start: 16, end: 20 },
      { label: "20:00 - 24:00", start: 20, end: 24 },
    ];
    for (let idx = 0; idx < slots.length; idx++) {
      const slot = slots[idx];
      const slotOrders = orders.filter((o) => {
        const ms = parseOrderTimestampMs(o.created_at);
        if (isNaN(ms)) return false;
        const h = getISTParts(ms).hour;
        return h >= slot.start && h < slot.end;
      });
      const slotExpenses = idx === 0 ? expenses : [];
      const m = computeBucketMetrics(slotOrders, slotExpenses);
      chartPoints.push({ label: slot.label, ...m });
    }
  } else if (timeframe === "weekly") {
    const dayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    for (let i = 6; i >= 0; i--) {
      const p = getISTParts(Date.now() - i * 24 * 60 * 60 * 1000);
      const dayLabel = dayNames[(p.dayOfWeek + 6) % 7];
      const dayOrders = orders.filter((o) => extractISTDateStr(o.created_at) === p.dateStr);
      const dayExpenses = expenses.filter((e) => extractISTDateStr(e.date) === p.dateStr);
      const m = computeBucketMetrics(dayOrders, dayExpenses);
      chartPoints.push({ label: `${dayLabel} (${p.day})`, ...m });
    }
  } else if (timeframe === "yearly") {
    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const currentYear = nowIST.year;
    for (let m = 0; m < 12; m++) {
      const prefix = `${currentYear}-${String(m + 1).padStart(2, "0")}`;
      const mOrders = orders.filter((o) => extractISTDateStr(o.created_at).startsWith(prefix));
      const mExpenses = expenses.filter((e) => extractISTDateStr(e.date).startsWith(prefix));
      const metrics = computeBucketMetrics(mOrders, mExpenses);
      chartPoints.push({ label: monthNames[m], ...metrics });
    }
  } else {
    // "monthly", "last_month", "all", or "custom"
    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const prevMonth = new Date(Date.UTC(nowIST.year, nowIST.month - 1, 1));
    const ty = timeframe === "last_month" ? prevMonth.getUTCFullYear() : nowIST.year;
    const tm = timeframe === "last_month" ? prevMonth.getUTCMonth() : nowIST.month;
    const monthShort = monthNames[tm];
    const padM = String(tm + 1).padStart(2, "0");
    const lastDay = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();

    const intervals = [
      { label: `${monthShort} 01 - 05`, filter: (d: string) => d >= `${ty}-${padM}-01` && d <= `${ty}-${padM}-05` },
      { label: `${monthShort} 06 - 10`, filter: (d: string) => d >= `${ty}-${padM}-06` && d <= `${ty}-${padM}-10` },
      { label: `${monthShort} 11 - 15`, filter: (d: string) => d >= `${ty}-${padM}-11` && d <= `${ty}-${padM}-15` },
      { label: `${monthShort} 16 - 20`, filter: (d: string) => d >= `${ty}-${padM}-16` && d <= `${ty}-${padM}-20` },
      { label: `${monthShort} 21 - 25`, filter: (d: string) => d >= `${ty}-${padM}-21` && d <= `${ty}-${padM}-25` },
      { label: `${monthShort} 26 - ${lastDay}`, filter: (d: string) => d >= `${ty}-${padM}-26` && d <= `${ty}-${padM}-${lastDay}` },
    ];
    for (const intv of intervals) {
      const intvOrders = orders.filter((o) => intv.filter(extractISTDateStr(o.created_at)));
      const intvExpenses = expenses.filter((e) => intv.filter(extractISTDateStr(e.date)));
      const metrics = computeBucketMetrics(intvOrders, intvExpenses);
      chartPoints.push({ label: intv.label, ...metrics });
    }
  }

  // Per-Product breakdown (top 6 by revenue) for Dashboard "By Product" toggle
  const productChartMap = new Map<
    string,
    { label: string; sales: number; netProfit: number; orders: number }
  >();
  const productAdSpendMap = new Map<string, number>();
  for (const exp of expenses) {
    if (exp.category === "Meta Ads" && (exp.product_name || exp.product_id)) {
      const k = (exp.product_name || exp.product_id || "").toLowerCase().trim();
      if (k) productAdSpendMap.set(k, (productAdSpendMap.get(k) || 0) + (Number(exp.amount) || 0));
    }
  }

  for (const ord of orders) {
    if (isOrderCancelled(ord)) continue;
    const delivered = isOrderDelivered(ord);
    const rto = isOrderRTO(ord);
    const items =
      ord.items && ord.items.length > 0
        ? ord.items
        : [{ product_name: "Store Product", quantity: 1, unit_price: ord.total_amount }];
    const orderTotal = items.reduce(
      (s: number, it: any) => s + (Number(it.unit_price) || 0) * (it.quantity || 1),
      0
    );
    const orderCogs = Number(ord.product_cost) || 0;
    const orderShip = Number(ord.shipping_cost) || 0;
    const orderRto = Number(ord.rto_shipping_charge) || 0;
    const orderFees =
      (Number(ord.extra_cost) || 0) + (Number(ord.gateway_fee) || 0) + (Number(ord.gateway_tax) || 0);

    for (const it of items) {
      const pName = it.product_name || (it as any).name || "Product";
      const k = pName.toLowerCase().trim();
      const qty = Number(it.quantity) || 1;
      const itemRev = (Number(it.unit_price) || 0) * qty;
      const share = orderTotal > 0 ? itemRev / orderTotal : 1 / items.length;
      if (!productChartMap.has(k)) {
        const directAds = productAdSpendMap.get(k) || 0;
        productChartMap.set(k, {
          label: pName.length > 16 ? pName.slice(0, 15) + "…" : pName,
          sales: 0,
          netProfit: -Math.round(directAds),
          orders: 0,
        });
      }
      const entry = productChartMap.get(k)!;
      entry.orders += qty;
      if (delivered) {
        entry.sales += Math.round(itemRev);
        entry.netProfit += Math.round(itemRev - (orderCogs + orderShip + orderFees) * share);
      } else if (rto) {
        entry.netProfit -= Math.round((orderShip + orderRto + orderFees) * share);
      }
    }
  }

  const productChartData = Array.from(productChartMap.values())
    .sort((a, b) => b.sales - a.sales)
    .slice(0, 6)
    .map((p) => ({
      ...p,
      margin: p.sales > 0 ? Number(((p.netProfit / p.sales) * 100).toFixed(1)) : 0,
    }));

  return {
    totalOrders,
    confirmedOrders,
    cancelledOrders,
    pendingWhatsAppOrders,
    shippedOrders,
    deliveredOrders,
    ndrOrders,
    rtoOrders,
    totalSales,
    productCosts,
    shippingCosts,
    rtoCharges,
    adSpend,
    otherExpenses,
    grossProfit,
    netProfit,
    deliveredMargin: Number(deliveredMargin.toFixed(1)),
    profitMargin: Number(profitMargin.toFixed(1)),
    rtoPercentage: Number(rtoPercentage.toFixed(1)),
    pendingCODRemittance,
    totalRTOBalance,
    cashInflow,
    cashOutflow,
    netCashFlow,
    prepaidSettled,
    codRemitted,
    chartData: chartPoints,
    productChartData,
  };
}

// ==========================================
// 6. INTEGRATIONS & ERP SETTINGS CONFIG
// ==========================================
export interface ERPIntegrationsSettings {
  storeProfile: {
    storeName: string;
    supportEmail: string;
    supportPhone: string;
    currency: string;
    freeShippingThreshold: number;
    standardShippingFee: number;
  };
  shiprocket: {
    email: string;
    password?: string;
    token: string;
    pickup_location?: string;
    autoSync: boolean;
    preferredCourier: string;
    isActive: boolean;
    lastSyncedAt?: string;
  };
  meta: {
    accountId: string;
    token: string;
    pixelId?: string;
    isActive: boolean;
    lastSyncedAt?: string;
  };
  charges: {
    razorpayFeePct: number;
    razorpayGstPct: number;
    shiprocketRemittanceFeePct: number;
    shiprocketCodChargeMin: number;
    shiprocketCodChargePct: number;
    shiprocketRtoChargeEstimate: number;
    shiprocketWalletLowThreshold: number;
  };
}

let inMemorySettings: ERPIntegrationsSettings = {
  storeProfile: {
    storeName: "Vittal Lifestyle",
    supportEmail: "support@vittallifestyle.com",
    supportPhone: "+91 9747 19 5000",
    currency: "INR (₹)",
    freeShippingThreshold: 499,
    standardShippingFee: 49,
  },
  shiprocket: {
    email: "support@vittallifestyle.com",
    password: "",
    token: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    pickup_location: "Primary",
    autoSync: true,
    preferredCourier: "Delhivery Priority",
    isActive: true,
    lastSyncedAt: new Date().toISOString(),
  },
  meta: {
    accountId: "act_109283746552",
    token: "EAAK10928374...",
    pixelId: "982736451029384",
    isActive: true,
    lastSyncedAt: new Date().toISOString(),
  },
  charges: {
    razorpayFeePct: 2,
    razorpayGstPct: 18,
    shiprocketRemittanceFeePct: 0.99,
    shiprocketCodChargeMin: 47,
    shiprocketCodChargePct: 1.9,
    shiprocketRtoChargeEstimate: 52,
    shiprocketWalletLowThreshold: 300,
  },
};

export async function getSettings(): Promise<ERPIntegrationsSettings> {
  try {
    const rows = await executeD1Query<{ provider: string; config_data: string; is_active: number; last_synced_at?: string }>(
      "SELECT * FROM integrations_config"
    );
    if (rows && rows.length > 0) {
      for (const row of rows) {
        try {
          const parsed = JSON.parse(row.config_data);
          if (row.provider === "shiprocket") {
            inMemorySettings.shiprocket = { ...inMemorySettings.shiprocket, ...parsed, isActive: Boolean(row.is_active) };
          } else if (row.provider === "meta") {
            inMemorySettings.meta = { ...inMemorySettings.meta, ...parsed, isActive: Boolean(row.is_active) };
          } else if (row.provider === "storeProfile") {
            inMemorySettings.storeProfile = { ...inMemorySettings.storeProfile, ...parsed };
          } else if (row.provider === "charges") {
            inMemorySettings.charges = { ...inMemorySettings.charges, ...parsed };
          }
        } catch (e) {
          // ignore parsing error
        }
      }
    }
  } catch (err) {
    console.warn("D1 getSettings fallback:", err);
  }
  return inMemorySettings;
}

export async function saveSettings(updates: Partial<ERPIntegrationsSettings>): Promise<ERPIntegrationsSettings> {
  if (updates.storeProfile) {
    inMemorySettings.storeProfile = { ...inMemorySettings.storeProfile, ...updates.storeProfile };
  }
  if (updates.shiprocket) {
    inMemorySettings.shiprocket = { ...inMemorySettings.shiprocket, ...updates.shiprocket };
  }
  if (updates.meta) {
    inMemorySettings.meta = { ...inMemorySettings.meta, ...updates.meta };
  }
  if (updates.charges) {
    inMemorySettings.charges = { ...inMemorySettings.charges, ...updates.charges };
  }

  // Persist to D1
  try {
    const providers: (keyof ERPIntegrationsSettings)[] = ["storeProfile", "shiprocket", "meta", "charges"];
    for (const p of providers) {
      if (updates[p]) {
        const configData = JSON.stringify(inMemorySettings[p]);
        const isActive = (inMemorySettings[p] as any).isActive !== false ? 1 : 0;
        await executeD1Query(
          `INSERT INTO integrations_config (provider, config_data, is_active, last_synced_at, updated_at)
           VALUES (?, ?, ?, datetime('now'), datetime('now'))
           ON CONFLICT(provider) DO UPDATE SET 
             config_data = excluded.config_data,
             is_active = excluded.is_active,
             updated_at = excluded.updated_at`,
          [p, configData, isActive]
        );
      }
    }
  } catch (err) {
    console.warn("D1 saveSettings error:", err);
  }

  return inMemorySettings;
}

