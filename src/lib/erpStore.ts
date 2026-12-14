// Vittal Digital ERP Data Store & Business Logic Layer
import { executeD1Query } from "@/lib/d1";
import { decrementInventory, restockInventory } from "@/lib/inventoryService";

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
  | "Inventory Purchase"
  | "Product cost"
  | "Transfer (Wallet / Ad-Account Top-Up)"
  | "Owner withdrawal"
  | "Shiprocket/shipping"
  | "RTO charges"
  | "Software/subscriptions"
  | "Other";

const NON_PL_EXPENSE_CATEGORIES = new Set<string>([
  "Product cost",
  "Inventory Purchase",
  "Transfer (Wallet / Ad-Account Top-Up)",
  "Owner withdrawal",
]);

/** Returns true for cash movements / inventory buys that belong in Cash Flow only, never P&L. */
export function isExpenseExcludedFromPL(category?: string): boolean {
  return NON_PL_EXPENSE_CATEGORIES.has((category || "").trim());
}

/** Normalizes payment_method variations ("COD", "Cash on Delivery") uniformly. */
export function isCODOrder(paymentMethod?: string): boolean {
  const pm = (paymentMethod || "").trim().toLowerCase();
  return pm === "cod" || pm === "cash on delivery" || pm.includes("cash on delivery");
}

/** Parses SQLite CURRENT_TIMESTAMP ("YYYY-MM-DD HH:MM:SS") or ISO timestamp cleanly as UTC ms. */
export function parseUtcMs(dateStr?: string | null): number {
  if (!dateStr || typeof dateStr !== "string") return NaN;
  const trimmed = dateStr.trim();
  if (!trimmed) return NaN;
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d+)?$/.test(trimmed)) {
    return new Date(trimmed.replace(" ", "T") + "Z").getTime();
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?$/.test(trimmed)) {
    return new Date(trimmed + "Z").getTime();
  }
  return new Date(trimmed).getTime();
}

/** Computes net collectable COD amount due without falsy-0 fallback bugs. */
export function getOrderCodDue(o: {
  expected_payout?: number | null;
  total_amount?: number | null;
  advance_amount?: number | null;
}): number {
  if (
    o.expected_payout !== undefined &&
    o.expected_payout !== null &&
    Number.isFinite(Number(o.expected_payout)) &&
    Number(o.expected_payout) >= 0
  ) {
    // Only trust explicit 0 if advance covers total or payout was explicitly cleared; if unset/0 on unpaid COD with advance < total, compute total - advance
    const explicit = Number(o.expected_payout);
    const total = Number(o.total_amount) || 0;
    const adv = Number(o.advance_amount) || 0;
    if (explicit > 0 || adv >= total || total === 0) {
      return explicit;
    }
    return Math.max(0, total - adv);
  }
  return Math.max(0, (Number(o.total_amount) || 0) - (Number(o.advance_amount) || 0));
}

/** Ensures COD Remitted/Settled status actually has a settlement batch, UTR, or received amount. */
export function isOrderActuallyRemitted(o: {
  remittance_status?: string | null;
  remittance_batch_id?: string | null;
  received_utr?: string | null;
  received_amount?: number | null;
}): boolean {
  const status = (o.remittance_status || "").trim();
  if (status !== "Remitted" && status !== "Settled") return false;
  return (
    Boolean((o.remittance_batch_id || "").trim()) ||
    Boolean((o.received_utr || "").trim()) ||
    Number(o.received_amount || 0) > 0
  );
}

/** Unified realized unit profit formula including gateway, COD remittance, and extra fees. */
export function recalculateOrderNetProfit(order: Partial<ERPOrder>): number {
  const total = Number(order.total_amount) || 0;
  const prodCost = Number(order.product_cost) || 0;
  const shipCost = Number(order.shipping_cost) || 0;
  const rtoCharge = Number(order.rto_shipping_charge) || 0;
  const extraCost = Number(order.extra_cost) || 0;
  const gatewayFee = Number(order.payment_gateway_fee) || 0;
  const codFee = Number(order.cod_remittance_fee) || 0;
  const adSpend = Number(order.ad_spend_attributed) || 0;

  const isRTO =
    order.delivery_status === "RTO Delivered" ||
    order.delivery_status === "RTO Initiated" ||
    order.delivery_status === "RTO In Transit" ||
    order.status === "Returned";
  const isCancelled = order.status === "Cancelled" || order.delivery_status === "Cancelled";

  if (isCancelled) return 0;
  if (isRTO) return 0 - shipCost - rtoCharge - extraCost - gatewayFee - adSpend;
  return Number((total - prodCost - shipCost - extraCost - gatewayFee - codFee - adSpend).toFixed(2));
}

/** Groups courier service sub-variants (e.g. "Delhivery Surface") under one partner. */
export function normalizeCourierPartner(raw?: string): string {
  const c = (raw || "").trim();
  if (!c) return "Unassigned";
  const lower = c.toLowerCase();
  if (lower.includes("delhivery")) return "Delhivery";
  if (lower.includes("xpressbees")) return "Xpressbees";
  if (lower.includes("shadowfax")) return "Shadowfax";
  if (lower.includes("bluedart") || lower.includes("blue dart")) return "Blue Dart";
  if (lower.includes("dtdc")) return "DTDC";
  if (lower.includes("ecom")) return "Ecom Express";
  if (lower.includes("india post")) return "India Post";
  return c;
}

/** Sums total unit quantity across all line items of an order. */
export function getOrderTotalQuantity(order: { items?: { quantity?: number }[]; quantity?: number }): number {
  if (Array.isArray(order.items) && order.items.length > 0) {
    return order.items.reduce((sum, item) => sum + (Number(item.quantity) || 1), 0);
  }
  return Number(order.quantity) || 1;
}

export interface ExpenseRecord {
  id: string;
  category: ExpenseCategory;
  amount: number;
  date: string;
  vendor?: string;
  reference_no?: string;
  notes?: string;
  product_id?: string;
  paid_from?: "Bank / UPI" | "Ad Account / Wallet" | string;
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
  shipping_address: string;
  shiprocket_awb?: string;
  tracking_number?: string;
  courier_partner?: string;
  delivery_status: "Processing" | "In Transit" | "Out for Delivery" | "Delivered" | "NDR" | "RTO Initiated" | "RTO In Transit" | "RTO Delivered" | "Cancelled";
  ndr_status: string;
  rto_status: string;
  remittance_status: "Pending" | "Remitted" | "Settled" | "N/A";
  supplier_id?: string;
  payout_owner?: "Razorpay" | "Shiprocket" | "Direct to me" | string;
  order_source?: "Website" | "WhatsApp" | "Instagram" | "Other" | string;
  advance_amount?: number;
  advance_method?: "UPI to bank" | "Razorpay link" | "Cash" | string;
  advance_utr?: string;
  extra_cost?: number;
  expected_payout?: number;
  received_amount?: number;
  received_date?: string;
  received_utr?: string;
  remittance_batch_id?: string;
  payment_gateway_fee?: number;
  payment_fee_estimated?: boolean;
  cod_remittance_fee?: number;
  order_group_id?: string;
  is_test?: boolean;
  whatsapp_confirm_status?: string;
  whatsapp_confirm_token?: string;
  whatsapp_token_used?: boolean;
  confirmation_email_sent?: boolean;
  razorpay_payment_id?: string;
  razorpay_order_id?: string;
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

// ==========================================
// 1. SUPPLIERS DATA SERVICES
// ==========================================
export async function getSuppliers(): Promise<Supplier[]> {
  try {
    const rows = await executeD1Query<Supplier>(
      "SELECT * FROM suppliers ORDER BY available_rto_balance DESC"
    );
    if (rows && rows.length > 0) return rows;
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
    if (rows && rows.length > 0) return rows;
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
export async function getExpenses(
  category?: string,
  options?: { month?: string; startDate?: string; endDate?: string }
): Promise<ExpenseRecord[]> {
  let rows: ExpenseRecord[] = [];
  try {
    let sql = "SELECT * FROM expenses WHERE 1=1";
    const params: any[] = [];
    if (category && category !== "all") {
      sql += " AND category = ?";
      params.push(category);
    }
    sql += " ORDER BY date DESC, created_at DESC";
    const d1Rows = await executeD1Query<ExpenseRecord>(sql, params);
    if (d1Rows && d1Rows.length > 0) {
      rows = d1Rows;
    } else {
      rows =
        category && category !== "all"
          ? inMemoryExpenses.filter((e) => e.category === category)
          : [...inMemoryExpenses];
    }
  } catch (err) {
    console.warn("D1 getExpenses fallback:", err);
    rows =
      category && category !== "all"
        ? inMemoryExpenses.filter((e) => e.category === category)
        : [...inMemoryExpenses];
  }

  if (options?.month) {
    const monthPrefix = options.month.trim();
    rows = rows.filter((e) => (e.date || "").startsWith(monthPrefix));
  }
  if (options?.startDate) {
    const startMs = parseUtcMs(options.startDate);
    if (!isNaN(startMs)) {
      rows = rows.filter((e) => parseUtcMs(e.date) >= startMs);
    }
  }
  if (options?.endDate) {
    const endMs = parseUtcMs(options.endDate + (options.endDate.length <= 10 ? "T23:59:59.999Z" : ""));
    if (!isNaN(endMs)) {
      rows = rows.filter((e) => parseUtcMs(e.date) <= endMs);
    }
  }

  return rows;
}

export async function addExpense(payload: {
  category: ExpenseRecord["category"];
  amount: number;
  date: string;
  vendor?: string;
  reference_no?: string;
  notes?: string;
  product_id?: string;
  paid_from?: "Bank / UPI" | "Ad Account / Wallet" | string;
}): Promise<ExpenseRecord> {
  const defaultPaidFrom =
    payload.category === "Meta Ads" ? "Ad Account / Wallet" : "Bank / UPI";
  const newExp: ExpenseRecord = {
    id: `exp-${Date.now()}`,
    category: payload.category,
    amount: Number(payload.amount),
    date: payload.date,
    vendor: payload.vendor || "",
    reference_no: payload.reference_no || "",
    notes: payload.notes || "",
    product_id: payload.product_id || "",
    paid_from: payload.paid_from || defaultPaidFrom,
    created_by: "Admin",
    created_at: new Date().toISOString(),
  };

  inMemoryExpenses.unshift(newExp);

  try {
    await executeD1Query(
      `INSERT INTO expenses (id, category, amount, date, vendor, reference_no, notes, product_id, paid_from, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        newExp.id,
        newExp.category,
        newExp.amount,
        newExp.date,
        newExp.vendor,
        newExp.reference_no,
        newExp.notes,
        newExp.product_id,
        newExp.paid_from,
        newExp.created_by,
      ]
    );
  } catch (err) {
    // Fallback insert if paid_from/product_id columns don't exist yet on older schemas
    try {
      await executeD1Query(
        `INSERT INTO expenses (id, category, amount, date, vendor, reference_no, notes, product_id, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          newExp.id,
          newExp.category,
          newExp.amount,
          newExp.date,
          newExp.vendor,
          newExp.reference_no,
          newExp.notes,
          newExp.product_id,
          newExp.created_by,
        ]
      );
    } catch {
      try {
        await executeD1Query(
          `INSERT INTO expenses (id, category, amount, date, vendor, reference_no, notes, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            newExp.id,
            newExp.category,
            newExp.amount,
            newExp.date,
            newExp.vendor,
            newExp.reference_no,
            newExp.notes,
            newExp.created_by,
          ]
        );
      } catch (innerErr) {
        console.warn("D1 addExpense error:", innerErr, err);
      }
    }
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
  try {
    const rows = await executeD1Query<RemittanceRecord>(
      "SELECT * FROM remittances ORDER BY remittance_date DESC"
    );
    if (rows && rows.length > 0) return rows;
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
}): Promise<RemittanceRecord> {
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
    orders_count: Number(payload.orders_count),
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
    console.warn("D1 addRemittance error:", err);
  }

  return newRem;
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
}): Promise<ERPOrder[]> {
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
        sql += " AND (orders.payment_method = 'Prepaid' OR orders.payment_method LIKE '%UPI%' OR orders.payment_method = 'Credit Card' OR orders.payment_method = 'Online')";
      } else if (filters.payment_method === "COD" || filters.payment_method.toLowerCase().includes("cash")) {
        sql += " AND (orders.payment_method = 'COD' OR orders.payment_method LIKE '%Cash on Delivery%')";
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
    if (rows && rows.length > 0) {
      const d1Ids = new Set(rows.map((r) => r.id));
      let memoryOnly = inMemoryERPOrders.filter((m) => !d1Ids.has(m.id));

      if (filters?.delivery_status && filters.delivery_status !== "all") {
        if (filters.delivery_status === "NDR") {
          memoryOnly = memoryOnly.filter(
            (o) =>
              o.delivery_status === "NDR" ||
              o.status === "NDR" ||
              (Boolean(o.ndr_status) && o.ndr_status !== "None" && o.ndr_status !== "-")
          );
        } else if (filters.delivery_status === "RTO Delivered" || filters.delivery_status === "RTO") {
          memoryOnly = memoryOnly.filter(
            (o) =>
              o.delivery_status?.toLowerCase().includes("rto") ||
              o.status?.toLowerCase().includes("rto") ||
              (Boolean(o.rto_status) && o.rto_status !== "None" && o.rto_status !== "-")
          );
        } else {
          memoryOnly = memoryOnly.filter(
            (o) => o.delivery_status === filters.delivery_status || o.status === filters.delivery_status
          );
        }
      }
      if (filters?.payment_method && filters.payment_method !== "all") {
        if (filters.payment_method === "Prepaid") {
          memoryOnly = memoryOnly.filter((o) => !isCODOrder(o.payment_method));
        } else if (filters.payment_method === "COD" || filters.payment_method.toLowerCase().includes("cash")) {
          memoryOnly = memoryOnly.filter((o) => isCODOrder(o.payment_method));
        } else if (filters.payment_method === "Refunded") {
          memoryOnly = memoryOnly.filter((o) => o.payment_status?.toLowerCase() === "refunded");
        } else {
          memoryOnly = memoryOnly.filter((o) => o.payment_method === filters.payment_method);
        }
      }
      if (filters?.courier_partner && filters.courier_partner !== "all") {
        memoryOnly = memoryOnly.filter((o) => o.courier_partner === filters.courier_partner);
      }
      if (filters?.search && filters.search.trim()) {
        const s = filters.search.toLowerCase();
        memoryOnly = memoryOnly.filter(
          (o) =>
            o.id.toLowerCase().includes(s) ||
            o.shopify_order_id.toLowerCase().includes(s) ||
            o.customer_name.toLowerCase().includes(s) ||
            (o.customer_phone && o.customer_phone.toLowerCase().includes(s)) ||
            (o.shiprocket_awb && o.shiprocket_awb.toLowerCase().includes(s))
        );
      }

      const combined = [...rows, ...memoryOnly].map((row) => {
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
          const name = it.product_name || it.name || it.title || "Vittal Digital Product";
          const quantity = Number(it.quantity || it.units || 1);
          const price = Number(it.unit_price ?? it.price ?? it.selling_price ?? (row.total_amount ? Math.round(row.total_amount / quantity) : 999)) || 999;
          return {
            ...it,
            name,
            product_name: name,
            quantity,
            price,
            unit_price: price,
            total_price: Number(it.total_price ?? (price * quantity)),
            image: it.image || it.poster_image || "/vittal-digital-logo.png",
          };
        });
        return { ...row, items: normalizedItems };
      });

      combined.sort((a, b) => {
        const timeA = parseUtcMs(a.created_at) || 0;
        const timeB = parseUtcMs(b.created_at) || 0;
        return timeB - timeA;
      });

      return combined;
    }
  } catch (err) {
    console.warn("D1 getERPOrders fallback:", err);
  }

  let res = [...inMemoryERPOrders];
  if (filters?.whatsapp_status && filters.whatsapp_status !== "all") {
    res = res.filter((o) => o.whatsapp_confirm_status === filters.whatsapp_status);
  }
  if (filters?.delivery_status && filters.delivery_status !== "all") {
    if (filters.delivery_status === "Pending WhatsApp") {
      res = res.filter((o) => o.whatsapp_confirm_status === "pending_whatsapp");
    } else if (filters.delivery_status === "NDR") {
      res = res.filter(
        (o) =>
          o.delivery_status === "NDR" ||
          o.status === "NDR" ||
          (Boolean(o.ndr_status) && o.ndr_status !== "None" && o.ndr_status !== "-")
      );
    } else if (filters.delivery_status === "RTO Delivered" || filters.delivery_status === "RTO") {
      res = res.filter(
        (o) =>
          o.delivery_status?.toLowerCase().includes("rto") ||
          o.status?.toLowerCase().includes("rto") ||
          (Boolean(o.rto_status) && o.rto_status !== "None" && o.rto_status !== "-")
      );
    } else {
      res = res.filter(
        (o) => o.delivery_status === filters.delivery_status || o.status === filters.delivery_status
      );
    }
  }
  if (filters?.payment_method && filters.payment_method !== "all") {
    if (filters.payment_method === "Prepaid") {
      res = res.filter((o) => !isCODOrder(o.payment_method));
    } else if (filters.payment_method === "COD" || filters.payment_method.toLowerCase().includes("cash")) {
      res = res.filter((o) => isCODOrder(o.payment_method));
    } else if (filters.payment_method === "Refunded") {
      res = res.filter((o) => o.payment_status?.toLowerCase() === "refunded");
    } else {
      res = res.filter((o) => o.payment_method === filters.payment_method);
    }
  }
  if (filters?.courier_partner && filters.courier_partner !== "all") {
    res = res.filter((o) => o.courier_partner === filters.courier_partner);
  }
  if (filters?.search && filters.search.trim()) {
    const s = filters.search.toLowerCase();
    res = res.filter(
      (o) =>
        o.id.toLowerCase().includes(s) ||
        o.shopify_order_id.toLowerCase().includes(s) ||
        o.customer_name.toLowerCase().includes(s) ||
        (o.customer_phone && o.customer_phone.toLowerCase().includes(s)) ||
        (o.shiprocket_awb && o.shiprocket_awb.toLowerCase().includes(s))
    );
  }
  return res;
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
              name: it.product_name || "Vittal Digital",
              product_name: it.product_name || "Vittal Digital",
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
      const order = { ...row, items: itemsList };
      inMemoryERPOrders.unshift(order);
      return order;
    }
  } catch (err) {
    console.warn("D1 getOrderById error:", err);
  }
  return null;
}

export async function createERPOrder(orderData: Partial<ERPOrder> & {
  customer_name: string;
  total_amount: number;
}): Promise<ERPOrder> {
  const count = inMemoryERPOrders.length;
  const total = Number(orderData.total_amount) || 0;
  let prodCost: number;
  if (orderData.product_cost !== undefined) {
    prodCost = Number(orderData.product_cost);
  } else {
    // Resolve real supplier cost (cost_price * quantity) from catalog items instead of a fixed 42% fallback
    let catalogRows: { id: string; slug?: string; name?: string; cost_price?: number }[] = [];
    try {
      catalogRows = await executeD1Query<{ id: string; slug?: string; name?: string; cost_price?: number }>(
        "SELECT id, slug, name, cost_price FROM products"
      );
    } catch {
      catalogRows = [];
    }
    const items = Array.isArray(orderData.items) ? orderData.items : [];
    prodCost = items.reduce((sum: number, it: any) => {
      const qty = Math.max(1, Number(it.quantity || 1));
      const directCost = it.cost_price ?? it.supplier_cost;
      if (directCost !== undefined && directCost !== null && !isNaN(Number(directCost))) {
        return sum + Number(directCost) * qty;
      }
      const pid = String(it.product_id || "").toLowerCase().trim();
      const pName = String(it.product_name || it.name || "").toLowerCase().trim();
      const matched = catalogRows.find(
        (p) =>
          (pid && (String(p.id).toLowerCase() === pid || String(p.slug || "").toLowerCase() === pid)) ||
          (pName && String(p.name || "").toLowerCase() === pName)
      );
      return sum + (Number(matched?.cost_price) || 0) * qty;
    }, 0);
    prodCost = Number(prodCost.toFixed(2));
  }
  const shipCost = orderData.shipping_cost !== undefined
    ? Number(orderData.shipping_cost)
    : 75;
  const rtoCharge = Number(orderData.rto_shipping_charge || 0);
  const extraCost = Number(orderData.extra_cost || 0);
  const advanceAmount = Number(orderData.advance_amount || 0);
  const adSpend = orderData.ad_spend_attributed !== undefined
    ? Number(orderData.ad_spend_attributed)
    : 0;
  const paymentMethod = orderData.payment_method || "COD";
  const isCod = isCODOrder(paymentMethod);
  const payoutOwner = orderData.payout_owner || (isCod ? "Shiprocket" : "Razorpay");
  const expectedPayout =
    orderData.expected_payout !== undefined
      ? Math.max(0, Number(orderData.expected_payout))
      : isCod
      ? Math.max(0, total - advanceAmount)
      : total;
  let gatewayFeeRate = 0.0236;
  try {
    const settings = await getSettings();
    const feePct = settings.charges?.razorpayFeePercent ?? 2;
    const gstPct = settings.charges?.razorpayGstPercent ?? 18;
    gatewayFeeRate = (feePct * (1 + gstPct / 100)) / 100;
  } catch {
    gatewayFeeRate = 0.0236;
  }
  const gatewayFee =
    orderData.payment_gateway_fee !== undefined
      ? Number(orderData.payment_gateway_fee)
      : !isCod
      ? Number((total * gatewayFeeRate).toFixed(2))
      : advanceAmount > 0 && (orderData.advance_method === "Razorpay link" || advanceAmount > 0)
      ? Number((advanceAmount * gatewayFeeRate).toFixed(2))
      : 0;
  const codRemitFee = Number(orderData.cod_remittance_fee || 0);
  const netProfit = Number((total - prodCost - shipCost - rtoCharge - extraCost - gatewayFee - codRemitFee - adSpend).toFixed(2));

  const newOrder: ERPOrder = {
    id: orderData.id || `ord_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    shopify_order_id: orderData.shopify_order_id || `#VD-${Date.now().toString().slice(-4)}`,
    customer_name: orderData.customer_name,
    customer_phone: orderData.customer_phone || "",
    guest_email: orderData.guest_email || "",
    total_amount: total,
    product_cost: prodCost,
    shipping_cost: shipCost,
    rto_shipping_charge: rtoCharge,
    ad_spend_attributed: adSpend,
    net_profit: netProfit,
    status: orderData.status || "Processing",
    payment_method: paymentMethod,
    payment_status: orderData.payment_status || (isCod ? "Pending" : "Completed"),
    shipping_address: orderData.shipping_address || "India",
    shiprocket_awb: orderData.shiprocket_awb || "",
    courier_partner: orderData.courier_partner || "",
    delivery_status: (orderData.delivery_status as any) || "Processing",
    ndr_status: orderData.ndr_status || "None",
    rto_status: orderData.rto_status || "None",
    remittance_status: (orderData.remittance_status as any) || (isCod ? "Pending" : "Settled"),
    supplier_id: orderData.supplier_id || "sup-a",
    payout_owner: payoutOwner,
    order_source: orderData.order_source || "Website",
    advance_amount: advanceAmount,
    advance_method: orderData.advance_method,
    advance_utr: orderData.advance_utr,
    extra_cost: extraCost,
    expected_payout: expectedPayout,
    payment_gateway_fee: gatewayFee,
    payment_fee_estimated: true,
    order_group_id: orderData.order_group_id,
    whatsapp_confirm_status: orderData.whatsapp_confirm_status || "pending_whatsapp",
    whatsapp_confirm_token: orderData.whatsapp_confirm_token || "",
    whatsapp_token_used: orderData.whatsapp_token_used || false,
    razorpay_payment_id: orderData.razorpay_payment_id || undefined,
    razorpay_order_id: orderData.razorpay_order_id || undefined,
    created_at: orderData.created_at || new Date().toISOString().replace("T", " ").substring(0, 19),
    items: orderData.items || [],
  };

  inMemoryERPOrders.unshift(newOrder);

  try {
    await ensureExtendedERPSchema();
    await executeD1Query(
      `INSERT OR REPLACE INTO orders (
        id, shopify_order_id, guest_email, customer_name, customer_phone,
        total_amount, subtotal, shipping_cost, status, payment_method,
        payment_status, shipping_address, tracking_number, shiprocket_awb,
        courier_partner, delivery_status, ndr_status, rto_status, remittance_status,
        supplier_id, product_cost, rto_shipping_charge, ad_spend_attributed, net_profit, created_at, items,
        whatsapp_confirm_status, whatsapp_confirm_token, whatsapp_token_used,
        razorpay_payment_id, razorpay_order_id,
        payout_owner, order_source, advance_amount, advance_method, advance_utr,
        extra_cost, expected_payout, payment_gateway_fee, payment_fee_estimated, order_group_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
        newOrder.payout_owner || "Shiprocket",
        newOrder.order_source || "Website",
        newOrder.advance_amount || 0,
        newOrder.advance_method || null,
        newOrder.advance_utr || null,
        newOrder.extra_cost || 0,
        newOrder.expected_payout || 0,
        newOrder.payment_gateway_fee || 0,
        1,
        newOrder.order_group_id || null,
      ]
    );
  } catch (err) {
    console.warn("D1 createERPOrder warning:", err);
  }

  // Atomically decrement inventory in D1 and runtime memory (unless already reserved atomically by caller)
  if (!(orderData as any).stock_already_reserved && newOrder.items && newOrder.items.length > 0) {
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

  // Only push to Shopify if explicitly enabled in Settings
  try {
    const settings = await getSettings();
    if (settings.shopify?.isActive && settings.shopify?.autoPushOrders) {
      const { pushOrderToShopify } = await import("@/lib/shopifyOutbound");
      pushOrderToShopify(newOrder).catch((e) =>
        console.warn("Asynchronous Shopify order push warning:", e)
      );
    }
  } catch (pushErr) {
    console.warn("Shopify push loader warning:", pushErr);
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
  if (index >= 0) {
    const existing = inMemoryERPOrders[index];
    const derivedStatus =
      updates.status !== undefined
        ? updates.status
        : updates.delivery_status === "Delivered"
        ? "Delivered"
        : updates.delivery_status === "RTO Delivered"
        ? "Returned"
        : updates.delivery_status === "Cancelled"
        ? "Cancelled"
        : updates.delivery_status === "In Transit" || updates.delivery_status === "Out for Delivery"
        ? "Shipped"
        : updates.delivery_status === "Processing"
        ? "Processing"
        : existing.status;

    const merged: ERPOrder = {
      ...existing,
      ...updates,
      status: derivedStatus,
    };
    merged.net_profit = recalculateOrderNetProfit(merged);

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
        const derivedStatus =
          updates.status !== undefined
            ? updates.status
            : updates.delivery_status === "Delivered"
            ? "Delivered"
            : updates.delivery_status === "RTO Delivered"
            ? "Returned"
            : updates.delivery_status === "Cancelled"
            ? "Cancelled"
            : updates.delivery_status === "In Transit" || updates.delivery_status === "Out for Delivery"
            ? "Shipped"
            : updates.delivery_status === "Processing"
            ? "Processing"
            : existing.status;
        const merged: ERPOrder = {
          ...existing,
          ...updates,
          status: derivedStatus,
        };
        merged.net_profit = recalculateOrderNetProfit(merged);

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
      values.push(updates.payment_method);
    }
    if (updates.payment_status !== undefined) {
      fieldsToUpdate.push("payment_status = ?");
      values.push(updates.payment_status);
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
    if (updates.payout_owner !== undefined) {
      fieldsToUpdate.push("payout_owner = ?");
      values.push(updates.payout_owner);
    }
    if (updates.order_source !== undefined) {
      fieldsToUpdate.push("order_source = ?");
      values.push(updates.order_source);
    }
    if (updates.advance_amount !== undefined) {
      fieldsToUpdate.push("advance_amount = ?");
      values.push(updates.advance_amount);
    }
    if (updates.advance_method !== undefined) {
      fieldsToUpdate.push("advance_method = ?");
      values.push(updates.advance_method);
    }
    if (updates.advance_utr !== undefined) {
      fieldsToUpdate.push("advance_utr = ?");
      values.push(updates.advance_utr);
    }
    if (updates.extra_cost !== undefined) {
      fieldsToUpdate.push("extra_cost = ?");
      values.push(updates.extra_cost);
    }
    if (updates.expected_payout !== undefined) {
      fieldsToUpdate.push("expected_payout = ?");
      values.push(updates.expected_payout);
    }
    if (updates.order_group_id !== undefined) {
      fieldsToUpdate.push("order_group_id = ?");
      values.push(updates.order_group_id);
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

  // Restock inventory if order was cancelled or returned via RTO
  if (
    targetOrder &&
    targetOrder.items &&
    (updates.status === "Cancelled" || updates.delivery_status === "RTO Delivered")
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

  // Auto-record Supplier RTO Credit when an order status transitions to RTO Delivered
  if (updates.delivery_status === "RTO Delivered" && targetOrder) {
    try {
      const orderId = targetOrder.shopify_order_id || targetOrder.id;
      const existingEntries = await getRTOLedger(undefined, undefined, orderId);
      const hasCredit = existingEntries.some((e) => e.order_id === orderId && e.type === "RTO Credit");
      const rtoCost = Number(targetOrder.product_cost) || 0;
      if (!hasCredit && rtoCost > 0) {
        const supId = targetOrder.supplier_id || "sup-a";
        const pName = targetOrder.items?.[0]?.product_name || "RTO Product";
        await addRTOCredit({
          supplier_id: supId,
          order_id: orderId,
          product_name: pName,
          amount: rtoCost,
          date: new Date().toISOString().split("T")[0],
          status: "Credited",
          notes: `Auto-credited upon RTO Delivered status for ${orderId}`,
        });
      }
    } catch (rtoCreditErr) {
      console.warn("Auto RTO credit error in updateERPOrder:", rtoCreditErr);
    }
  }

  return targetOrder;
}

// ==========================================
// 6. EXECUTIVE DASHBOARD KPI ENGINE
// ==========================================
export async function getDashboardKPIs(
  timeframe?: string,
  customRange?: { startDate?: string; endDate?: string }
) {
  let orders = (await getERPOrders()).filter((o) => !o.is_test);
  let expenses = await getExpenses();
  const suppliers = await getSuppliers();

  if (timeframe === "custom" && (customRange?.startDate || customRange?.endDate)) {
    const startMs = customRange.startDate
      ? new Date(customRange.startDate + "T00:00:00+05:30").getTime()
      : 0;
    const endMs = customRange.endDate
      ? new Date(customRange.endDate + "T23:59:59+05:30").getTime()
      : Infinity;

    const isInCustomRange = (dateStr?: string) => {
      if (!dateStr) return false;
      const t = parseUtcMs(dateStr);
      return !isNaN(t) && t >= startMs && t <= endMs;
    };

    orders = orders.filter((o) => isInCustomRange(o.created_at));
    expenses = expenses.filter((e) => isInCustomRange(e.date));
  } else if (timeframe && timeframe !== "all") {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const d = now.getDate();

    let startMs = 0;
    let endMs = Infinity;

    if (timeframe === "today") {
      startMs = new Date(y, m, d, 0, 0, 0, 0).getTime();
      endMs = new Date(y, m, d, 23, 59, 59, 999).getTime();
    } else if (timeframe === "weekly") {
      const weekStart = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
      startMs = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate(), 0, 0, 0, 0).getTime();
      endMs = new Date(y, m, d, 23, 59, 59, 999).getTime();
    } else if (timeframe === "monthly") {
      startMs = new Date(y, m, 1, 0, 0, 0, 0).getTime();
      const lastDay = new Date(y, m + 1, 0).getDate();
      endMs = new Date(y, m, lastDay, 23, 59, 59, 999).getTime();
    } else if (timeframe === "yearly") {
      startMs = new Date(y, 0, 1, 0, 0, 0, 0).getTime();
      endMs = new Date(y, 11, 31, 23, 59, 59, 999).getTime();
    }

    if (startMs > 0) {
      const isInRange = (dateStr?: string) => {
        if (!dateStr) return false;
        const t = parseUtcMs(dateStr);
        return !isNaN(t) && t >= startMs && t <= endMs;
      };

      orders = orders.filter((o) => isInRange(o.created_at));
      expenses = expenses.filter((e) => isInRange(e.date));
    }
  }

  const activeOrders = orders.filter((o) => o.status !== "Cancelled" && o.delivery_status !== "Cancelled");
  const totalOrders = activeOrders.length;
  const confirmedOrders = orders.filter((o) => o.status !== "Cancelled" && o.status !== "Returned").length;
  const shippedOrders = orders.filter((o) => o.delivery_status === "In Transit" || o.delivery_status === "Out for Delivery").length;
  const deliveredOrdList = orders.filter((o) => o.delivery_status === "Delivered");
  const deliveredOrders = deliveredOrdList.length;
  const ndrOrders = orders.filter((o) => o.delivery_status === "NDR").length;
  const rtoOrders = orders.filter((o) => o.delivery_status === "RTO Delivered" || o.delivery_status === "RTO Initiated" || o.delivery_status === "RTO In Transit").length;
  // Count forward shipping only on actually shipped/dispatched orders (not unconfirmed Processing placeholders)
  const isOrderDispatched = (o: ERPOrder) =>
    o.status !== "Cancelled" &&
    o.delivery_status !== "Cancelled" &&
    (o.delivery_status !== "Processing" || Boolean((o.shiprocket_awb || "").trim()));

  // Delivered-Only Realized Revenue & Matched Costs (Avoid charging un-delivered orders' freight/fees against delivered sales)
  const totalSales = deliveredOrdList.reduce((sum, o) => sum + (Number(o.total_amount) || 0), 0);
  const productCosts = deliveredOrdList.reduce((sum, o) => sum + (Number(o.product_cost) || 0), 0);
  const shippingCosts = orders.filter(isOrderDispatched).reduce((sum, o) => sum + (Number(o.shipping_cost) || 0), 0);
  const rtoOrdList = orders.filter(
    (o) =>
      o.delivery_status === "RTO Delivered" ||
      o.delivery_status === "RTO Initiated" ||
      o.delivery_status === "RTO In Transit" ||
      o.status === "Returned"
  );
  const rtoCharges = activeOrders.reduce((sum, o) => sum + (Number(o.rto_shipping_charge) || 0), 0);
  const rtoLossCosts = rtoOrdList.reduce(
    (sum, o) =>
      sum +
      (Number(o.shipping_cost) || 0) +
      (Number(o.rto_shipping_charge) || 0) +
      (Number(o.payment_gateway_fee) || 0) +
      (Number(o.cod_remittance_fee) || 0) +
      (Number(o.extra_cost) || 0),
    0
  );
  const paymentCharges = activeOrders.reduce(
    (sum, o) => sum + (Number(o.payment_gateway_fee) || 0) + (Number(o.cod_remittance_fee) || 0),
    0
  );
  const extraCosts = activeOrders.reduce((sum, o) => sum + (Number(o.extra_cost) || 0), 0);

  const adSpend = expenses.filter((e) => e.category === "Meta Ads").reduce((sum, e) => sum + Number(e.amount), 0);
  const otherExpenses = expenses
    .filter((e) => e.category !== "Meta Ads" && !isExpenseExcludedFromPL(e.category))
    .reduce((sum, e) => sum + Number(e.amount), 0);
  const cashOnlyExpenses = expenses
    .filter((e) => isExpenseExcludedFromPL(e.category))
    .reduce((sum, e) => sum + Number(e.amount), 0);
  const inventoryPurchaseExpenses = expenses
    .filter((e) => e.category === "Inventory Purchase" || e.category === "Product cost")
    .reduce((sum, e) => sum + Number(e.amount), 0);

  // Delivered direct costs
  const deliveredShippingCosts = deliveredOrdList.reduce((sum, o) => sum + (Number(o.shipping_cost) || 0), 0);
  const deliveredPaymentCharges = deliveredOrdList.reduce(
    (sum, o) => sum + (Number(o.payment_gateway_fee) || 0) + (Number(o.cod_remittance_fee) || 0),
    0
  );
  const deliveredExtraCosts = deliveredOrdList.reduce((sum, o) => sum + (Number(o.extra_cost) || 0), 0);

  const grossProfit = totalSales - productCosts;
  // Realised Net Profit uses matched delivered orders + realized RTO losses + period overhead (consistent with Profit Margin %)
  const netProfit = Number(
    (
      grossProfit -
      deliveredShippingCosts -
      deliveredPaymentCharges -
      deliveredExtraCosts -
      rtoLossCosts -
      adSpend -
      otherExpenses
    ).toFixed(2)
  );
  const expectedProfit = Number(
    orders
      .filter((o) => o.delivery_status === "In Transit" || o.delivery_status === "Out for Delivery")
      .reduce((sum, o) => sum + (Number(o.net_profit) || 0), 0)
      .toFixed(2)
  );
  const profitMargin = totalSales > 0 ? Number(((netProfit / totalSales) * 100).toFixed(1)) : 0;
  const rtoPercentage = totalOrders > 0 ? (rtoOrders / totalOrders) * 100 : 0;

  // Cash Flow Calculations (Respects paid_from so ad-account expenses don't double-count against wallet top-ups)
  const prepaidSettled = deliveredOrdList
    .filter((o) => !isCODOrder(o.payment_method) && (o.payment_status === "Completed" || o.payment_status === "Settled"))
    .reduce((s, o) => s + (Number(o.received_amount) || Number(o.total_amount) || 0), 0);
  const codRemitted = deliveredOrdList
    .filter((o) => isCODOrder(o.payment_method) && isOrderActuallyRemitted(o))
    .reduce((s, o) => s + (Number(o.received_amount) || getOrderCodDue(o)), 0);
  const cashInflow = prepaidSettled + codRemitted;
  const activeOrdersCOGS = activeOrders.reduce((s, o) => s + (Number(o.product_cost) || 0), 0);
  const nonInventoryCashExpenses = cashOnlyExpenses - inventoryPurchaseExpenses;
  const effectiveInventoryOutflow =
    inventoryPurchaseExpenses > 0 ? inventoryPurchaseExpenses : activeOrdersCOGS;
  const cashMetaAds = expenses
    .filter((e) => e.category === "Meta Ads" && e.paid_from !== "Ad Account / Wallet")
    .reduce((sum, e) => sum + Number(e.amount), 0);
  const cashOtherExpenses = expenses
    .filter(
      (e) =>
        e.category !== "Meta Ads" &&
        !isExpenseExcludedFromPL(e.category) &&
        e.paid_from !== "Ad Account / Wallet"
    )
    .reduce((sum, e) => sum + Number(e.amount), 0);
  const cashOutflow =
    effectiveInventoryOutflow +
    shippingCosts +
    rtoCharges +
    paymentCharges +
    extraCosts +
    cashMetaAds +
    cashOtherExpenses +
    nonInventoryCashExpenses;
  const netCashFlow = cashInflow - cashOutflow;

  // Receivable COD = Delivered COD orders awaiting remittance
  const pendingCODRemittance = deliveredOrdList
    .filter((o) => isCODOrder(o.payment_method) && !isOrderActuallyRemitted(o))
    .reduce((sum, o) => sum + getOrderCodDue(o), 0);

  // Expected COD = Shipped / In-transit COD orders not yet delivered
  const expectedCODRemittance = orders
    .filter(
      (o) =>
        o.status !== "Cancelled" &&
        isCODOrder(o.payment_method) &&
        (o.delivery_status === "In Transit" || o.delivery_status === "Out for Delivery")
    )
    .reduce((sum, o) => sum + getOrderCodDue(o), 0);

  // Supplier RTO Balance total
  const totalRTOBalance = suppliers.reduce((sum, s) => sum + Number(s.available_rto_balance), 0);

  // Generate Time-series Chart Data for Sales & Profit Bar Graph
  const chartPoints: {
    label: string;
    sales: number;
    netProfit: number;
    orders: number;
    margin: number;
  }[] = [];

  if (timeframe === "today") {
    const slots = [
      { label: "00:00 - 04:00", start: 0, end: 4 },
      { label: "04:00 - 08:00", start: 4, end: 8 },
      { label: "08:00 - 12:00", start: 8, end: 12 },
      { label: "12:00 - 16:00", start: 12, end: 16 },
      { label: "16:00 - 20:00", start: 16, end: 20 },
      { label: "20:00 - 24:00", start: 20, end: 24 },
    ];
    for (const slot of slots) {
      const slotOrders = orders.filter((o) => {
        if (!o.created_at) return false;
        const hour = new Date(o.created_at.replace(" ", "T")).getHours();
        return hour >= slot.start && hour < slot.end;
      });
      const slotSales = slotOrders.reduce((s, o) => s + (Number(o.total_amount) || 0), 0);
      const slotProfit = slotOrders.reduce((s, o) => s + (Number(o.net_profit) || 0), 0);
      chartPoints.push({
        label: slot.label,
        sales: slotSales,
        netProfit: slotProfit,
        orders: slotOrders.length,
        margin: slotSales > 0 ? Number(((slotProfit / slotSales) * 100).toFixed(1)) : 0,
      });
    }
  } else if (timeframe === "weekly") {
    const dayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const dateStr = d.toISOString().split("T")[0];
      const dayLabel = dayNames[(d.getDay() + 6) % 7];
      const dayOrders = orders.filter((o) => (o.created_at || "").startsWith(dateStr));
      const daySales = dayOrders.reduce((s, o) => s + (Number(o.total_amount) || 0), 0);
      const dayProfit = dayOrders.reduce((s, o) => s + (Number(o.net_profit) || 0), 0);
      chartPoints.push({
        label: `${dayLabel} (${d.getDate()})`,
        sales: daySales,
        netProfit: dayProfit,
        orders: dayOrders.length,
        margin: daySales > 0 ? Number(((dayProfit / daySales) * 100).toFixed(1)) : 0,
      });
    }
  } else if (timeframe === "yearly") {
    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const currentYear = new Date().getFullYear();
    for (let m = 0; m < 12; m++) {
      const prefix = `${currentYear}-${String(m + 1).padStart(2, "0")}`;
      const mOrders = orders.filter((o) => (o.created_at || "").startsWith(prefix));
      const mSales = mOrders.reduce((s, o) => s + (Number(o.total_amount) || 0), 0);
      const mProfit = mOrders.reduce((s, o) => s + (Number(o.net_profit) || 0), 0);
      chartPoints.push({
        label: monthNames[m],
        sales: mSales,
        netProfit: mProfit,
        orders: mOrders.length,
        margin: mSales > 0 ? Number(((mProfit / mSales) * 100).toFixed(1)) : 0,
      });
    }
  } else {
    // "monthly" or "custom" — bucket across the current month's 5-day intervals
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const shortMonth = now.toLocaleDateString("en-US", { month: "short" });
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const intervals = [
      { label: `${shortMonth} 01 - 05`, filter: (d: string) => d >= `${ym}-01` && d <= `${ym}-05` },
      { label: `${shortMonth} 06 - 10`, filter: (d: string) => d >= `${ym}-06` && d <= `${ym}-10` },
      { label: `${shortMonth} 11 - 15`, filter: (d: string) => d >= `${ym}-11` && d <= `${ym}-15` },
      { label: `${shortMonth} 16 - 20`, filter: (d: string) => d >= `${ym}-16` && d <= `${ym}-20` },
      { label: `${shortMonth} 21 - 25`, filter: (d: string) => d >= `${ym}-21` && d <= `${ym}-25` },
      { label: `${shortMonth} 26 - ${lastDay}`, filter: (d: string) => d >= `${ym}-26` && d <= `${ym}-${String(lastDay).padStart(2, "0")}` },
    ];
    for (const intv of intervals) {
      const intvOrders = orders.filter((o) => {
        const dStr = (o.created_at || "").split("T")[0].split(" ")[0] || "";
        return intv.filter(dStr);
      });
      const intvSales = intvOrders.reduce((s, o) => s + (Number(o.total_amount) || 0), 0);
      const intvProfit = intvOrders.reduce((s, o) => s + (Number(o.net_profit) || 0), 0);
      chartPoints.push({
        label: intv.label,
        sales: intvSales,
        netProfit: intvProfit,
        orders: intvOrders.length,
        margin: intvSales > 0 ? Number(((intvProfit / intvSales) * 100).toFixed(1)) : 0,
      });
    }
  }

  // Product-wise Profitability (for Dashboard "By Product" view)
  const productAdSpendMap = new Map<string, number>();
  for (const exp of expenses) {
    if (exp.category === "Meta Ads" && exp.product_id) {
      const k = exp.product_id.toLowerCase().trim();
      productAdSpendMap.set(k, (productAdSpendMap.get(k) || 0) + (Number(exp.amount) || 0));
    }
  }
  try {
    const metaSpendRows = await executeD1Query<{ campaign_name: string; spend: number }>(
      "SELECT campaign_name, spend FROM meta_ad_spend"
    );
    if (Array.isArray(metaSpendRows)) {
      for (const mr of metaSpendRows) {
        const cn = (mr.campaign_name || "").toLowerCase();
        // Match campaigns formatted like "SKU | Product Name"
        const skuPart = cn.split("|")[0]?.trim();
        if (skuPart) {
          productAdSpendMap.set(skuPart, (productAdSpendMap.get(skuPart) || 0) + (Number(mr.spend) || 0));
        }
      }
    }
  } catch {
    // Non-fatal if meta_ad_spend table not present
  }

  const prodStatsMap = new Map<
    string,
    {
      name: string;
      productId: string;
      deliveredOrders: number;
      revenue: number;
      cogs: number;
      shipping: number;
      extraCosts: number;
      paymentCharges: number;
      adSpend: number;
      netProfit: number;
      rtoCount: number;
    }
  >();

  for (const ord of orders) {
    const isDel = ord.delivery_status === "Delivered";
    const isRto =
      ord.delivery_status === "RTO Delivered" ||
      ord.delivery_status === "RTO Initiated" ||
      ord.delivery_status === "RTO In Transit" ||
      ord.status === "Returned";
    const isDispatched = ord.status !== "Cancelled";
    const items =
      ord.items && ord.items.length > 0
        ? ord.items
        : [{ product_name: "Store Item", quantity: 1, unit_price: ord.total_amount }];
    const orderTotal = items.reduce(
      (s: number, it: any) => s + (Number(it.unit_price) || 0) * (Number(it.quantity) || 1),
      0
    );
    const ordPayFee = (Number(ord.payment_gateway_fee) || 0) + (Number(ord.cod_remittance_fee) || 0);
    const ordExtra = Number(ord.extra_cost) || 0;

    for (const it of items) {
      const pName = it.product_name || "Store Item";
      const pKey = pName.toLowerCase().trim();
      const pid = (it.product_id || "").toLowerCase().trim();
      const qty = Number(it.quantity) || 1;
      const rev = (Number(it.unit_price) || 0) * qty;
      const share = orderTotal > 0 ? rev / orderTotal : 1 / items.length;
      const cogsShare = Math.round((Number(ord.product_cost) || 0) * share);
      const shipShare = Math.round((Number(ord.shipping_cost) || 0) * share);
      const rtoShare = Math.round((Number(ord.rto_shipping_charge) || 0) * share);
      const feeShare = Number((ordPayFee * share).toFixed(2));
      const extraShare = Number((ordExtra * share).toFixed(2));

      if (!prodStatsMap.has(pKey)) {
        const matchedAdSpend =
          (pid && productAdSpendMap.get(pid)) ||
          Array.from(productAdSpendMap.entries()).find(([k]) => pKey.includes(k) || k.includes(pKey.slice(0, 8)))?.[1] ||
          0;
        prodStatsMap.set(pKey, {
          name: pName,
          productId: it.product_id || pKey,
          deliveredOrders: 0,
          revenue: 0,
          cogs: 0,
          shipping: 0,
          extraCosts: 0,
          paymentCharges: 0,
          adSpend: matchedAdSpend,
          netProfit: 0 - matchedAdSpend,
          rtoCount: 0,
        });
      }
      const st = prodStatsMap.get(pKey)!;
      if (isDispatched) st.shipping += shipShare;
      st.paymentCharges = Number((st.paymentCharges + feeShare).toFixed(2));
      st.extraCosts = Number((st.extraCosts + extraShare).toFixed(2));
      if (isDel) {
        st.deliveredOrders += qty;
        st.revenue += rev;
        st.cogs += cogsShare;
        st.netProfit += rev - cogsShare - shipShare - feeShare - extraShare;
      } else if (isRto) {
        st.rtoCount += 1;
        st.netProfit -= shipShare + rtoShare + feeShare + extraShare;
      }
    }
  }

  const productBreakdown = Array.from(prodStatsMap.values()).sort((a, b) => b.revenue - a.revenue);

  return {
    totalOrders,
    confirmedOrders,
    shippedOrders,
    deliveredOrders,
    ndrOrders,
    rtoOrders,
    totalSales,
    productCosts,
    shippingCosts,
    rtoCharges,
    paymentCharges,
    extraCosts,
    adSpend,
    otherExpenses,
    grossProfit,
    netProfit,
    expectedProfit,
    profitMargin: Number(profitMargin.toFixed(1)),
    rtoPercentage: Number(rtoPercentage.toFixed(1)),
    pendingCODRemittance,
    expectedCODRemittance,
    totalRTOBalance,
    cashInflow,
    cashOutflow,
    netCashFlow,
    prepaidSettled,
    codRemitted,
    chartData: chartPoints,
    productBreakdown,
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
  shopify: {
    domain: string;
    token: string;
    webhookSecret: string;
    autoPushOrders?: boolean;
    apiVersion?: string;
    isActive: boolean;
    lastSyncedAt?: string;
  };
  shiprocket: {
    email: string;
    password?: string;
    token: string;
    pickup_location?: string;
    pickupLocations?: string[];
    autoSync: boolean;
    preferredCourier: string;
    isActive: boolean;
    lastSyncedAt?: string;
  };
  razorpay?: {
    isActive: boolean;
    webhookSecret?: string;
    lastSyncedAt?: string;
  };
  charges?: {
    razorpayFeePercent: number;
    razorpayGstPercent: number;
    shiprocketCodRemittancePercent: number;
    shiprocketCodMinFee: number;
    shiprocketCodPercent: number;
    shiprocketRtoEstimate: number;
    shiprocketLowWalletThreshold: number;
  };
  meta: {
    accountId: string;
    token: string;
    pixelId?: string;
    isActive: boolean;
    lastSyncedAt?: string;
  };
}

let extendedSchemaEnsured = false;
export async function ensureExtendedERPSchema(): Promise<void> {
  if (extendedSchemaEnsured) return;
  extendedSchemaEnsured = true;
  const alterOrders = [
    "ALTER TABLE orders ADD COLUMN payout_owner TEXT DEFAULT 'Shiprocket'",
    "ALTER TABLE orders ADD COLUMN order_source TEXT DEFAULT 'Website'",
    "ALTER TABLE orders ADD COLUMN advance_amount REAL DEFAULT 0",
    "ALTER TABLE orders ADD COLUMN advance_method TEXT",
    "ALTER TABLE orders ADD COLUMN advance_utr TEXT",
    "ALTER TABLE orders ADD COLUMN extra_cost REAL DEFAULT 0",
    "ALTER TABLE orders ADD COLUMN expected_payout REAL DEFAULT 0",
    "ALTER TABLE orders ADD COLUMN received_amount REAL DEFAULT 0",
    "ALTER TABLE orders ADD COLUMN received_date TEXT",
    "ALTER TABLE orders ADD COLUMN received_utr TEXT",
    "ALTER TABLE orders ADD COLUMN remittance_batch_id TEXT",
    "ALTER TABLE orders ADD COLUMN payment_gateway_fee REAL DEFAULT 0",
    "ALTER TABLE orders ADD COLUMN payment_fee_estimated INTEGER DEFAULT 1",
    "ALTER TABLE orders ADD COLUMN cod_remittance_fee REAL DEFAULT 0",
    "ALTER TABLE orders ADD COLUMN order_group_id TEXT",
    "ALTER TABLE orders ADD COLUMN is_test INTEGER DEFAULT 0",
    "ALTER TABLE expenses ADD COLUMN product_id TEXT",
    "ALTER TABLE expenses ADD COLUMN paid_from TEXT DEFAULT 'Bank / UPI'",
  ];
  for (const sql of alterOrders) {
    try {
      await executeD1Query(sql);
    } catch {
      // Column already exists
    }
  }
  const createTables = [
    `CREATE TABLE IF NOT EXISTS razorpay_settlements (
      id TEXT PRIMARY KEY,
      settlement_id TEXT UNIQUE,
      amount REAL NOT NULL DEFAULT 0,
      fees REAL NOT NULL DEFAULT 0,
      tax REAL NOT NULL DEFAULT 0,
      utr TEXT,
      status TEXT,
      settled_at TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS shiprocket_passbook (
      id TEXT PRIMARY KEY,
      awb TEXT,
      order_id TEXT,
      tx_type TEXT,
      amount REAL NOT NULL DEFAULT 0,
      description TEXT,
      tx_date TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS month_close_records (
      id TEXT PRIMARY KEY,
      period TEXT NOT NULL,
      opening_balance REAL NOT NULL DEFAULT 0,
      money_received REAL NOT NULL DEFAULT 0,
      money_paid REAL NOT NULL DEFAULT 0,
      expected_closing REAL NOT NULL DEFAULT 0,
      actual_closing REAL NOT NULL DEFAULT 0,
      difference REAL NOT NULL DEFAULT 0,
      notes TEXT,
      closed_at TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`,
  ];
  for (const sql of createTables) {
    try {
      await executeD1Query(sql);
    } catch {
      // Ignore
    }
  }
}

let inMemorySettings: ERPIntegrationsSettings = {
  storeProfile: {
    storeName: "Vittal Digital",
    supportEmail: "support@vittaldigital.com",
    supportPhone: "+91 9744 17 5000",
    currency: "INR (₹)",
    freeShippingThreshold: 499,
    standardShippingFee: 49,
  },
  shopify: {
    domain: "",
    token: "",
    webhookSecret: "",
    autoPushOrders: false,
    apiVersion: "2024-01",
    isActive: false,
    lastSyncedAt: new Date().toISOString(),
  },
  shiprocket: {
    email: "support@vittaldigital.com",
    password: "",
    token: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    pickup_location: "work",
    pickupLocations: ["work"],
    autoSync: true,
    preferredCourier: "Delhivery Priority",
    isActive: true,
    lastSyncedAt: new Date().toISOString(),
  },
  razorpay: {
    isActive: true,
    webhookSecret: "",
    lastSyncedAt: new Date().toISOString(),
  },
  charges: {
    razorpayFeePercent: 2,
    razorpayGstPercent: 18,
    shiprocketCodRemittancePercent: 0.99,
    shiprocketCodMinFee: 47,
    shiprocketCodPercent: 1.9,
    shiprocketRtoEstimate: 52,
    shiprocketLowWalletThreshold: 300,
  },
  meta: {
    accountId: "act_109283746552",
    token: "EAAK10928374...",
    pixelId: "982736451029384",
    isActive: true,
    lastSyncedAt: new Date().toISOString(),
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
          if (row.provider === "shopify") {
            inMemorySettings.shopify = { ...inMemorySettings.shopify, ...parsed, isActive: Boolean(row.is_active) };
          } else if (row.provider === "shiprocket") {
            inMemorySettings.shiprocket = { ...inMemorySettings.shiprocket, ...parsed, isActive: Boolean(row.is_active) };
          } else if (row.provider === "meta") {
            inMemorySettings.meta = { ...inMemorySettings.meta, ...parsed, isActive: Boolean(row.is_active) };
          } else if (row.provider === "storeProfile") {
            inMemorySettings.storeProfile = { ...inMemorySettings.storeProfile, ...parsed };
          } else if (row.provider === "razorpay") {
            inMemorySettings.razorpay = { ...inMemorySettings.razorpay, ...parsed, isActive: Boolean(row.is_active) };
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
  if (updates.shopify) {
    inMemorySettings.shopify = { ...inMemorySettings.shopify, ...updates.shopify };
  }
  if (updates.shiprocket) {
    inMemorySettings.shiprocket = { ...inMemorySettings.shiprocket, ...updates.shiprocket };
  }
  if (updates.meta) {
    inMemorySettings.meta = { ...inMemorySettings.meta, ...updates.meta };
  }
  if (updates.razorpay) {
    inMemorySettings.razorpay = { ...inMemorySettings.razorpay, ...updates.razorpay };
  }
  if (updates.charges) {
    inMemorySettings.charges = { ...inMemorySettings.charges, ...updates.charges };
  }

  // Persist to D1
  try {
    const providers: (keyof ERPIntegrationsSettings)[] = [
      "storeProfile",
      "shopify",
      "shiprocket",
      "razorpay",
      "charges",
      "meta",
    ];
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

