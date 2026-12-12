// Zupe Store ERP Data Store & Business Logic Layer
import { executeD1Query } from "@/lib/d1";
import { decrementInventory, restockInventory } from "@/lib/inventoryService";
import {
  buildBatchedOrderIdSet,
  canonicalizePaymentMethod,
  getOrderPaymentBreakdown,
  isCodPaymentMethod,
  isNonPLExpenseCategory,
  isOrderCancelled,
  isOrderRTO,
  isSupplierPaymentExpenseCategory,
} from "@/lib/payments";
import { normalizeIndianPhone } from "@/lib/normalize";
import { roundCurrency } from "@/lib/currency";
import { matchesCourierFilter } from "@/lib/couriers";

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
  cod_collector?: "shiprocket" | "supplier_courier" | "direct_upi";
  payout_model?: "full_cod" | "cod_minus_quote" | "nothing";
  cod_advance_amount?: number;
  cod_advance_refundable?: boolean | number;
  payout_days?: number;
  rto_policy?: "credit_balance" | "refund_to_bank" | "swap_next_order" | "none";
  created_at?: string;
}

export interface RTOLedgerEntry {
  id: string;
  supplier_id: string;
  supplier_name?: string;
  order_id: string;
  product_id?: string;
  product_name: string;
  type: "RTO Credit" | "Credit Used" | "Opening Balance";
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
  | "Supplier payment"
  | "Product cost"
  | "Transfer (wallet / ad-account top-up)"
  | "Shiprocket/shipping"
  | "RTO charges"
  | "Software/subscriptions"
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
  paid_from?: "Bank" | "Ad-account balance";
  created_by?: string;
  created_at?: string;
}

export interface RemittanceRecord {
  id: string;
  crn_id: string;
  courier: string;
  source?: "shiprocket" | "supplier";
  order_ids?: string[];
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
  shiprocket_shipment_id?: string;
  tracking_number?: string;
  courier_partner?: string;
  delivery_status: "Processing" | "Pickup Exception" | "In Transit" | "Out for Delivery" | "Delivered" | "NDR" | "RTO Initiated" | "RTO In Transit" | "RTO Delivered" | "Cancelled";
  ndr_status: string;
  rto_status: string;
  remittance_status: "Pending" | "Remitted" | "Settled" | "N/A";
  supplier_id?: string;
  supplier_order_id?: string;
  admin_note?: string;
  payout_owner?: string;
  payout_model?: string;
  rto_policy?: string;
  supplier_quote?: number;
  extra_cost?: number;
  cod_charge?: number;
  razorpay_fee?: number;
  remittance_date?: string;
  remittance_utr?: string;
  order_group_id?: string;
  order_source?: string;
  advance_method?: string;
  advance_utr?: string;
  whatsapp_confirm_status?: string;
  whatsapp_confirm_token?: string;
  whatsapp_token_used?: boolean;
  confirmation_email_sent?: boolean;
  whatsapp_confirmation_sent?: boolean;
  sent_to_customer?: boolean | number;
  razorpay_payment_id?: string;
  razorpay_order_id?: string;
  advance_paid?: number;
  is_cod_partial?: boolean;
  order_status?: string;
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

// In-Memory Baseline Fallbacks (starts clean for store owner handover)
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
  cod_collector?: Supplier["cod_collector"];
  payout_model?: Supplier["payout_model"];
  cod_advance_amount?: number;
  cod_advance_refundable?: boolean;
  payout_days?: number;
  rto_policy?: Supplier["rto_policy"];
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
    cod_collector: payload.cod_collector || "shiprocket",
    payout_model: payload.payout_model || "full_cod",
    cod_advance_amount: Number(payload.cod_advance_amount) || 0,
    cod_advance_refundable: Boolean(payload.cod_advance_refundable),
    payout_days: Number(payload.payout_days) || 7,
    rto_policy: payload.rto_policy || "credit_balance",
    created_at: new Date().toISOString(),
  };

  inMemorySuppliers.unshift(newSupplier);

  try {
    await executeD1Query(`ALTER TABLE suppliers ADD COLUMN cod_collector TEXT DEFAULT 'shiprocket'`).catch(() => {});
    await executeD1Query(`ALTER TABLE suppliers ADD COLUMN payout_model TEXT DEFAULT 'full_cod'`).catch(() => {});
    await executeD1Query(`ALTER TABLE suppliers ADD COLUMN cod_advance_amount REAL DEFAULT 0`).catch(() => {});
    await executeD1Query(`ALTER TABLE suppliers ADD COLUMN cod_advance_refundable INTEGER DEFAULT 0`).catch(() => {});
    await executeD1Query(`ALTER TABLE suppliers ADD COLUMN payout_days INTEGER DEFAULT 7`).catch(() => {});
    await executeD1Query(`ALTER TABLE suppliers ADD COLUMN rto_policy TEXT DEFAULT 'credit_balance'`).catch(() => {});

    await executeD1Query(
      `INSERT INTO suppliers (id, name, code, contact_person, email, phone, address, available_rto_balance, total_credits_added, total_credits_used, pending_credits, cod_collector, payout_model, cod_advance_amount, cod_advance_refundable, payout_days, rto_policy)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
        newSupplier.cod_collector,
        newSupplier.payout_model,
        newSupplier.cod_advance_amount,
        newSupplier.cod_advance_refundable ? 1 : 0,
        newSupplier.payout_days,
        newSupplier.rto_policy,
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
    await executeD1Query(`ALTER TABLE suppliers ADD COLUMN cod_collector TEXT DEFAULT 'shiprocket'`).catch(() => {});
    await executeD1Query(`ALTER TABLE suppliers ADD COLUMN payout_model TEXT DEFAULT 'full_cod'`).catch(() => {});
    await executeD1Query(`ALTER TABLE suppliers ADD COLUMN cod_advance_amount REAL DEFAULT 0`).catch(() => {});
    await executeD1Query(`ALTER TABLE suppliers ADD COLUMN cod_advance_refundable INTEGER DEFAULT 0`).catch(() => {});
    await executeD1Query(`ALTER TABLE suppliers ADD COLUMN payout_days INTEGER DEFAULT 7`).catch(() => {});
    await executeD1Query(`ALTER TABLE suppliers ADD COLUMN rto_policy TEXT DEFAULT 'credit_balance'`).catch(() => {});

    const fields: string[] = [];
    const values: any[] = [];
    for (const [k, v] of Object.entries(payload)) {
      if (v !== undefined && k !== "id") {
        fields.push(`${k} = ?`);
        values.push(k === "cod_advance_refundable" ? (v ? 1 : 0) : v);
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

export async function deleteSupplier(
  id: string
): Promise<{ deleted: boolean; supplier?: Supplier }> {
  const existing = await getSupplierById(id);
  if (!existing) return { deleted: false };

  inMemorySuppliers = inMemorySuppliers.filter((s) => s.id !== id);
  inMemoryLedger = inMemoryLedger.filter((item) => item.supplier_id !== id);

  try {
    await executeD1Query(`DELETE FROM rto_credit_ledger WHERE supplier_id = ?`, [id]);
    await executeD1Query(`DELETE FROM suppliers WHERE id = ?`, [id]);
  } catch (err) {
    console.warn("D1 deleteSupplier error:", err);
  }

  return { deleted: true, supplier: existing };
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
  type?: "RTO Credit" | "Opening Balance";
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
    type: payload.type || "RTO Credit",
    amount: Number(payload.amount),
    running_balance: newBal,
    status: payload.status,
    used_against_order_id: null,
    date: payload.date,
    notes: payload.notes || (payload.type === "Opening Balance" ? "Opening balance entry" : "RTO Product Credit from supplier"),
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

interface SupplierBalanceDelta {
  availableDelta: number;
  addedDelta: number;
  usedDelta: number;
  pendingDelta: number;
}

function getSupplierDeltaForRTOEntry(
  type: RTOLedgerEntry["type"],
  status: RTOLedgerEntry["status"],
  amount: number,
  sign: 1 | -1 = 1
): SupplierBalanceDelta {
  const absAmt = Math.abs(Number(amount) || 0);
  if (type === "Credit Used") {
    return {
      availableDelta: -absAmt * sign,
      addedDelta: 0,
      usedDelta: absAmt * sign,
      pendingDelta: 0,
    };
  }
  if (status === "Pending") {
    return {
      availableDelta: 0,
      addedDelta: 0,
      usedDelta: 0,
      pendingDelta: absAmt * sign,
    };
  }
  return {
    availableDelta: absAmt * sign,
    addedDelta: absAmt * sign,
    usedDelta: 0,
    pendingDelta: 0,
  };
}

async function applySupplierBalanceDelta(
  supplierId: string,
  delta: SupplierBalanceDelta
): Promise<void> {
  if (
    delta.availableDelta === 0 &&
    delta.addedDelta === 0 &&
    delta.usedDelta === 0 &&
    delta.pendingDelta === 0
  ) {
    return;
  }

  const supMem = inMemorySuppliers.find((s) => s.id === supplierId);
  if (supMem) {
    supMem.available_rto_balance = Math.max(0, Number(supMem.available_rto_balance || 0) + delta.availableDelta);
    supMem.total_credits_added = Math.max(0, Number(supMem.total_credits_added || 0) + delta.addedDelta);
    supMem.total_credits_used = Math.max(0, Number(supMem.total_credits_used || 0) + delta.usedDelta);
    supMem.pending_credits = Math.max(0, Number(supMem.pending_credits || 0) + delta.pendingDelta);
  }

  try {
    await executeD1Query(
      `UPDATE suppliers
       SET available_rto_balance = MAX(0, available_rto_balance + ?),
           total_credits_added = MAX(0, total_credits_added + ?),
           total_credits_used = MAX(0, total_credits_used + ?),
           pending_credits = MAX(0, pending_credits + ?)
       WHERE id = ?`,
      [
        delta.availableDelta,
        delta.addedDelta,
        delta.usedDelta,
        delta.pendingDelta,
        supplierId,
      ]
    );
  } catch (err) {
    console.warn("D1 applySupplierBalanceDelta error:", err);
  }
}

export async function getRTOLedgerEntryById(id: string): Promise<RTOLedgerEntry | null> {
  try {
    const rows = await executeD1Query<RTOLedgerEntry>(
      `SELECT l.*, s.name as supplier_name
       FROM rto_credit_ledger l
       LEFT JOIN suppliers s ON l.supplier_id = s.id
       WHERE l.id = ?
       LIMIT 1`,
      [id]
    );
    if (rows && rows.length > 0) return rows[0];
  } catch (err) {
    console.warn("D1 getRTOLedgerEntryById fallback:", err);
  }
  return inMemoryLedger.find((item) => item.id === id) || null;
}

export async function updateRTOCreditEntry(
  id: string,
  updates: {
    order_id?: string;
    product_name?: string;
    amount?: number;
    status?: RTOLedgerEntry["status"];
    used_against_order_id?: string | null;
    date?: string;
    notes?: string;
  }
): Promise<RTOLedgerEntry | null> {
  const existing = await getRTOLedgerEntryById(id);
  if (!existing) return null;

  const nextStatus = updates.status || existing.status;
  const rawNewAmount =
    updates.amount !== undefined ? Math.abs(Number(updates.amount) || 0) : Math.abs(Number(existing.amount) || 0);
  const nextStoredAmount = existing.type === "Credit Used" ? -rawNewAmount : rawNewAmount;

  const oldDelta = getSupplierDeltaForRTOEntry(existing.type, existing.status, existing.amount, -1);
  const newDelta = getSupplierDeltaForRTOEntry(existing.type, nextStatus, nextStoredAmount, 1);
  const netDelta: SupplierBalanceDelta = {
    availableDelta: oldDelta.availableDelta + newDelta.availableDelta,
    addedDelta: oldDelta.addedDelta + newDelta.addedDelta,
    usedDelta: oldDelta.usedDelta + newDelta.usedDelta,
    pendingDelta: oldDelta.pendingDelta + newDelta.pendingDelta,
  };

  await applySupplierBalanceDelta(existing.supplier_id, netDelta);

  const nextRunningBalance = Math.max(
    0,
    Number(existing.running_balance || 0) + netDelta.availableDelta
  );

  const updatedEntry: RTOLedgerEntry = {
    ...existing,
    order_id: updates.order_id !== undefined ? updates.order_id : existing.order_id,
    product_name: updates.product_name !== undefined ? updates.product_name : existing.product_name,
    amount: nextStoredAmount,
    running_balance: nextRunningBalance,
    status: nextStatus,
    used_against_order_id:
      updates.used_against_order_id !== undefined
        ? updates.used_against_order_id
        : existing.used_against_order_id,
    date: updates.date !== undefined ? updates.date : existing.date,
    notes: updates.notes !== undefined ? updates.notes : existing.notes,
  };

  const memIdx = inMemoryLedger.findIndex((item) => item.id === id);
  if (memIdx >= 0) {
    inMemoryLedger[memIdx] = updatedEntry;
  }

  try {
    await executeD1Query(
      `UPDATE rto_credit_ledger
       SET order_id = ?,
           product_name = ?,
           amount = ?,
           running_balance = ?,
           status = ?,
           used_against_order_id = ?,
           date = ?,
           notes = ?
       WHERE id = ?`,
      [
        updatedEntry.order_id,
        updatedEntry.product_name,
        updatedEntry.amount,
        updatedEntry.running_balance,
        updatedEntry.status,
        updatedEntry.used_against_order_id || null,
        updatedEntry.date,
        updatedEntry.notes || "",
        id,
      ]
    );
  } catch (err) {
    console.warn("D1 updateRTOCreditEntry error:", err);
  }

  return updatedEntry;
}

export async function deleteRTOCreditEntry(
  id: string
): Promise<{ deleted: boolean; entry?: RTOLedgerEntry }> {
  const existing = await getRTOLedgerEntryById(id);
  if (!existing) return { deleted: false };

  const reverseDelta = getSupplierDeltaForRTOEntry(existing.type, existing.status, existing.amount, -1);
  await applySupplierBalanceDelta(existing.supplier_id, reverseDelta);

  inMemoryLedger = inMemoryLedger.filter((item) => item.id !== id);

  try {
    await executeD1Query(`DELETE FROM rto_credit_ledger WHERE id = ?`, [id]);
  } catch (err) {
    console.warn("D1 deleteRTOCreditEntry error:", err);
  }

  return { deleted: true, entry: existing };
}

// ==========================================
// 3. EXPENSES SERVICES
// ==========================================
export async function getExpenses(category?: string): Promise<ExpenseRecord[]> {
  try {
    let sql = "SELECT * FROM expenses WHERE 1=1";
    const params: any[] = [];
    if (category && category !== "all") {
      if (category === "Supplier payment") {
        sql += " AND category IN ('Supplier payment', 'Product cost')";
      } else {
        sql += " AND category = ?";
        params.push(category);
      }
    }
    sql += " ORDER BY date DESC, created_at DESC";
    const rows = await executeD1Query<ExpenseRecord>(sql, params);
    if (rows && rows.length > 0) return rows;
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
  paid_from?: "Bank" | "Ad-account balance";
}): Promise<ExpenseRecord> {
  const defaultPaidFrom: "Bank" | "Ad-account balance" =
    payload.paid_from ||
    (payload.category === "Meta Ads" ? "Ad-account balance" : "Bank");
  const newExp: ExpenseRecord = {
    id: `exp-${Date.now()}`,
    category: payload.category,
    amount: Number(payload.amount),
    date: payload.date,
    vendor: payload.vendor || "",
    reference_no: payload.reference_no || "",
    notes: payload.notes || "",
    product_id: payload.product_id || "",
    paid_from: defaultPaidFrom,
    created_by: "Admin",
    created_at: new Date().toISOString(),
  };

  inMemoryExpenses.unshift(newExp);

  try {
    await executeD1Query(`ALTER TABLE expenses ADD COLUMN product_id TEXT DEFAULT ''`).catch(() => {});
    await executeD1Query(`ALTER TABLE expenses ADD COLUMN paid_from TEXT DEFAULT 'Bank'`).catch(() => {});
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
        newExp.product_id || "",
        newExp.paid_from || "Bank",
        newExp.created_by,
      ]
    );
  } catch (err) {
    console.warn("D1 addExpense error:", err);
  }

  return newExp;
}

export async function updateExpense(
  id: string,
  updates: Partial<{
    category: ExpenseRecord["category"];
    amount: number;
    date: string;
    vendor: string;
    reference_no: string;
    notes: string;
    product_id: string;
    paid_from: "Bank" | "Ad-account balance";
  }>
): Promise<ExpenseRecord | null> {
  let updatedRecord: ExpenseRecord | null = null;
  const idx = inMemoryExpenses.findIndex((e) => e.id === id);
  if (idx !== -1) {
    inMemoryExpenses[idx] = {
      ...inMemoryExpenses[idx],
      ...(updates.category !== undefined ? { category: updates.category } : {}),
      ...(updates.amount !== undefined ? { amount: Number(updates.amount) } : {}),
      ...(updates.date !== undefined ? { date: updates.date } : {}),
      ...(updates.vendor !== undefined ? { vendor: updates.vendor } : {}),
      ...(updates.reference_no !== undefined ? { reference_no: updates.reference_no } : {}),
      ...(updates.notes !== undefined ? { notes: updates.notes } : {}),
      ...(updates.product_id !== undefined ? { product_id: updates.product_id } : {}),
      ...(updates.paid_from !== undefined ? { paid_from: updates.paid_from } : {}),
    };
    updatedRecord = inMemoryExpenses[idx];
  }

  try {
    await executeD1Query(`ALTER TABLE expenses ADD COLUMN product_id TEXT DEFAULT ''`).catch(() => {});
    await executeD1Query(`ALTER TABLE expenses ADD COLUMN paid_from TEXT DEFAULT 'Bank'`).catch(() => {});
    const fields: string[] = [];
    const values: any[] = [];
    if (updates.category !== undefined) { fields.push("category = ?"); values.push(updates.category); }
    if (updates.amount !== undefined) { fields.push("amount = ?"); values.push(Number(updates.amount)); }
    if (updates.date !== undefined) { fields.push("date = ?"); values.push(updates.date); }
    if (updates.vendor !== undefined) { fields.push("vendor = ?"); values.push(updates.vendor); }
    if (updates.reference_no !== undefined) { fields.push("reference_no = ?"); values.push(updates.reference_no); }
    if (updates.notes !== undefined) { fields.push("notes = ?"); values.push(updates.notes); }
    if (updates.product_id !== undefined) { fields.push("product_id = ?"); values.push(updates.product_id); }
    if (updates.paid_from !== undefined) { fields.push("paid_from = ?"); values.push(updates.paid_from); }

    if (fields.length > 0) {
      values.push(id);
      await executeD1Query(`UPDATE expenses SET ${fields.join(", ")} WHERE id = ?`, values);
    }
    if (!updatedRecord) {
      const rows = await executeD1Query<ExpenseRecord>("SELECT * FROM expenses WHERE id = ? LIMIT 1", [id]);
      if (rows && rows.length > 0) updatedRecord = rows[0];
    }
  } catch (err) {
    console.warn("D1 updateExpense error:", err);
  }

  return updatedRecord;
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
    const rows = await executeD1Query<any>(
      "SELECT * FROM remittances ORDER BY remittance_date DESC"
    );
    if (rows && rows.length > 0) {
      return rows.map((row) => {
        let parsedIds: string[] | undefined;
        if (typeof row.order_ids === "string" && row.order_ids.trim()) {
          try {
            const arr = JSON.parse(row.order_ids);
            if (Array.isArray(arr)) parsedIds = arr;
          } catch {}
        } else if (Array.isArray(row.order_ids)) {
          parsedIds = row.order_ids;
        }
        return {
          ...row,
          source:
            row.source === "supplier" ||
            (row.courier || "").toLowerCase().includes("supplier") ||
            (row.courier || "").toLowerCase().includes("india post")
              ? "supplier"
              : "shiprocket",
          order_ids: parsedIds,
        };
      });
    }
  } catch (err) {
    console.warn("D1 getRemittances fallback:", err);
  }
  return inMemoryRemittances;
}

export async function addRemittance(payload: {
  crn_id: string;
  courier: string;
  source?: "shiprocket" | "supplier";
  order_ids?: string[];
  total_cod_collected: number;
  courier_charges_deducted: number;
  remittance_date: string;
  bank_utr?: string;
  status: "Pending" | "Remitted";
  orders_count: number;
}): Promise<RemittanceRecord> {
  const net = Number(payload.total_cod_collected) - Number(payload.courier_charges_deducted);
  const source: "shiprocket" | "supplier" =
    payload.source === "supplier" ? "supplier" : "shiprocket";
  const orderIds = Array.isArray(payload.order_ids)
    ? payload.order_ids.filter(Boolean)
    : [];
  const newRem: RemittanceRecord = {
    id: `rem-${Date.now()}`,
    crn_id: payload.crn_id,
    courier: payload.courier,
    source,
    order_ids: orderIds,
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
    await executeD1Query(`ALTER TABLE remittances ADD COLUMN source TEXT DEFAULT 'shiprocket'`).catch(() => {});
    await executeD1Query(`ALTER TABLE remittances ADD COLUMN order_ids TEXT`).catch(() => {});
    await executeD1Query(
      `INSERT INTO remittances (id, crn_id, courier, source, order_ids, total_cod_collected, courier_charges_deducted, net_remitted_amount, remittance_date, bank_utr, status, orders_count)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        newRem.id,
        newRem.crn_id,
        newRem.courier,
        source,
        JSON.stringify(orderIds),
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

  // If specific COD orders were selected in this batch and batch is Remitted, mark them Remitted with date & UTR
  if (newRem.status === "Remitted" && orderIds.length > 0) {
    for (const oid of orderIds) {
      await updateERPOrder(oid, {
        remittance_status: "Remitted",
        remittance_date: newRem.remittance_date,
        remittance_utr: newRem.bank_utr || newRem.crn_id,
      }).catch(() => {});
    }
  }

  return newRem;
}

// ==========================================
// 5. ORDERS & 360 TRACKING SERVICES
// ==========================================
function matchesERPOrderFilters(
  o: ERPOrder,
  filters?: {
    delivery_status?: string;
    payment_method?: string;
    courier_partner?: string;
    search?: string;
    whatsapp_status?: string;
  }
): boolean {
  if (!filters) return true;

  if (filters.whatsapp_status && filters.whatsapp_status !== "all") {
    if (o.whatsapp_confirm_status !== filters.whatsapp_status) return false;
  }

  if (filters.delivery_status && filters.delivery_status !== "all") {
    const effectiveStatus = o.delivery_status || o.status || "Processing";
    const isPendingWa = o.whatsapp_confirm_status === "pending_whatsapp";
    const isCancelled =
      o.whatsapp_confirm_status === "cancelled" ||
      o.delivery_status === "Cancelled" ||
      o.status === "Cancelled";

    if (filters.delivery_status === "Pending WhatsApp") {
      if (!isPendingWa) return false;
    } else if (filters.delivery_status === "Cancelled") {
      if (!isCancelled) return false;
    } else if (filters.delivery_status === "RTO Delivered" || filters.delivery_status === "RTO") {
      if (isPendingWa || isCancelled || !effectiveStatus.toLowerCase().includes("rto")) {
        return false;
      }
    } else {
      if (isPendingWa || isCancelled || effectiveStatus !== filters.delivery_status) {
        return false;
      }
    }
  }

  if (filters.payment_method && filters.payment_method !== "all") {
    const pm = (o.payment_method || "").toLowerCase();
    const ps = (o.payment_status || "").toLowerCase();
    const isCodMethod = pm.includes("cod") || pm.includes("cash on delivery");

    if (filters.payment_method === "Prepaid") {
      const isPrepaidMethod =
        !isCodMethod &&
        (pm.includes("prepaid") ||
          pm.includes("upi") ||
          pm.includes("online") ||
          pm.includes("card") ||
          pm.includes("razorpay") ||
          pm.includes("net"));
      if (!isPrepaidMethod) return false;
    } else if (
      filters.payment_method === "COD" ||
      filters.payment_method.toLowerCase().includes("cash")
    ) {
      if (!isCodMethod) return false;
    } else if (filters.payment_method === "Refunded") {
      if (ps !== "refunded") return false;
    } else if (o.payment_method !== filters.payment_method) {
      return false;
    }
  }

  if (filters.courier_partner && filters.courier_partner !== "all") {
    if (!matchesCourierFilter(o.courier_partner, filters.courier_partner)) return false;
  }

  if (filters.search && filters.search.trim()) {
    const s = filters.search.trim().toLowerCase();
    const matched =
      o.id.toLowerCase().includes(s) ||
      o.shopify_order_id.toLowerCase().includes(s) ||
      o.customer_name.toLowerCase().includes(s) ||
      (o.customer_phone && o.customer_phone.toLowerCase().includes(s)) ||
      (o.guest_email && o.guest_email.toLowerCase().includes(s)) ||
      (o.shiprocket_awb && o.shiprocket_awb.toLowerCase().includes(s)) ||
      (o.supplier_order_id && o.supplier_order_id.toLowerCase().includes(s)) ||
      (o.admin_note && o.admin_note.toLowerCase().includes(s));
    if (!matched) return false;
  }

  return true;
}

export async function getERPOrders(filters?: {
  delivery_status?: string;
  payment_method?: string;
  courier_partner?: string;
  search?: string;
  whatsapp_status?: string;
}): Promise<ERPOrder[]> {
  try {
    let sql = "SELECT * FROM orders WHERE 1=1";
    const params: any[] = [];

    if (filters?.whatsapp_status && filters.whatsapp_status !== "all") {
      sql += " AND whatsapp_confirm_status = ?";
      params.push(filters.whatsapp_status);
    }

    if (filters?.delivery_status && filters.delivery_status !== "all") {
      if (filters.delivery_status === "Pending WhatsApp") {
        sql += " AND whatsapp_confirm_status = 'pending_whatsapp'";
      } else if (filters.delivery_status === "Cancelled") {
        sql += " AND (whatsapp_confirm_status = 'cancelled' OR delivery_status = 'Cancelled' OR status = 'Cancelled')";
      } else if (filters.delivery_status === "RTO Delivered" || filters.delivery_status === "RTO") {
        sql += " AND COALESCE(whatsapp_confirm_status, '') NOT IN ('pending_whatsapp', 'cancelled') AND COALESCE(NULLIF(delivery_status, ''), status) LIKE '%RTO%'";
      } else {
        sql += " AND COALESCE(whatsapp_confirm_status, '') NOT IN ('pending_whatsapp', 'cancelled') AND COALESCE(NULLIF(delivery_status, ''), status) = ?";
        params.push(filters.delivery_status);
      }
    }
    if (filters?.payment_method && filters.payment_method !== "all") {
      if (filters.payment_method === "Prepaid") {
        sql +=
          " AND LOWER(COALESCE(payment_method, '')) NOT LIKE '%cod%' AND LOWER(COALESCE(payment_method, '')) NOT LIKE '%cash on delivery%' AND (LOWER(COALESCE(payment_method, '')) LIKE '%prepaid%' OR LOWER(COALESCE(payment_method, '')) LIKE '%upi%' OR LOWER(COALESCE(payment_method, '')) LIKE '%online%' OR LOWER(COALESCE(payment_method, '')) LIKE '%card%' OR LOWER(COALESCE(payment_method, '')) LIKE '%razorpay%' OR LOWER(COALESCE(payment_method, '')) LIKE '%net%')";
      } else if (filters.payment_method === "COD" || filters.payment_method.toLowerCase().includes("cash")) {
        sql += " AND (LOWER(COALESCE(payment_method, '')) LIKE '%cod%' OR LOWER(COALESCE(payment_method, '')) LIKE '%cash on delivery%')";
      } else if (filters.payment_method === "Refunded") {
        sql += " AND LOWER(COALESCE(payment_status, '')) = 'refunded'";
      } else {
        sql += " AND payment_method = ?";
        params.push(filters.payment_method);
      }
    }
    if (filters?.courier_partner && filters.courier_partner !== "all") {
      if (filters.courier_partner === "Other") {
        sql +=
          " AND TRIM(COALESCE(courier_partner, '')) != '' AND (LOWER(courier_partner) = 'other' OR (LOWER(courier_partner) NOT LIKE '%delhivery%' AND LOWER(courier_partner) NOT LIKE '%bluedart%' AND LOWER(courier_partner) NOT LIKE '%xpressbees%' AND LOWER(courier_partner) NOT LIKE '%shadowfax%' AND LOWER(courier_partner) NOT LIKE '%india post%' AND LOWER(courier_partner) NOT LIKE '%indiapost%' AND LOWER(courier_partner) NOT LIKE '%speed post%'))";
      } else {
        sql += " AND LOWER(COALESCE(courier_partner, '')) LIKE ?";
        params.push(`%${filters.courier_partner.trim().toLowerCase()}%`);
      }
    }
    if (filters?.search && filters.search.trim()) {
      sql += " AND (id LIKE ? OR shopify_order_id LIKE ? OR customer_name LIKE ? OR shiprocket_awb LIKE ? OR customer_phone LIKE ? OR guest_email LIKE ? OR supplier_order_id LIKE ? OR admin_note LIKE ?)";
      const term = `%${filters.search.trim()}%`;
      params.push(term, term, term, term, term, term, term, term);
    }
    sql += " ORDER BY created_at DESC";

    const rows = await executeD1Query<ERPOrder>(sql, params);
    if (rows && rows.length > 0) {
      const d1Ids = new Set(rows.map((r) => r.id));
      const memoryOnly = inMemoryERPOrders.filter(
        (m) => !d1Ids.has(m.id) && matchesERPOrderFilters(m, filters)
      );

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

        const isCancelled =
          row.delivery_status === "Cancelled" ||
          row.status === "Cancelled" ||
          (row as any).order_status === "cancelled" ||
          row.whatsapp_confirm_status === "cancelled";

        const netProfit = isCancelled ? 0 : roundCurrency(row.net_profit || 0);

        return {
          ...row,
          sent_to_customer: Number(row.sent_to_customer) === 1 || row.sent_to_customer === true,
          net_profit: netProfit,
          items: Array.isArray(items) ? items : [],
        };
      });

      combined.sort((a, b) => {
        const timeA = new Date((a.created_at || "").replace(" ", "T")).getTime() || 0;
        const timeB = new Date((b.created_at || "").replace(" ", "T")).getTime() || 0;
        return timeB - timeA;
      });

      return combined;
    }
  } catch (err) {
    console.warn("D1 getERPOrders fallback:", err);
  }

  return inMemoryERPOrders.filter((o) => matchesERPOrderFilters(o, filters));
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
  const cleanId = normId.replace(/^#/, "");
  const hashId = `#${cleanId}`;

  const found = inMemoryERPOrders.find(
    (o) =>
      o.id === normId ||
      (Boolean(o.shopify_order_id) &&
        (o.shopify_order_id.toLowerCase() === normId.toLowerCase() ||
         o.shopify_order_id.toLowerCase() === cleanId.toLowerCase() ||
         o.shopify_order_id.toLowerCase() === hashId.toLowerCase()))
  );
  if (found) return found;

  try {
    const rows = await executeD1Query<ERPOrder>(
      "SELECT * FROM orders WHERE id = ? OR shopify_order_id = ? OR shopify_order_id = ? LIMIT 1",
      [normId, cleanId, hashId]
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
      const order = { ...row, items: Array.isArray(items) ? items : [] };
      inMemoryERPOrders.unshift(order);
      return order;
    }
  } catch (err) {
    console.warn("D1 getOrderById error:", err);
  }
  return null;
}

export async function resolveOrderProductCostFromCatalog(
  items: any[],
  preloadedProducts?: Array<{ id: string; slug?: string; name?: string; supplier_cost?: number }>
): Promise<number> {
  if (!Array.isArray(items) || items.length === 0) return 0;
  let products = preloadedProducts;
  if (!products) {
    try {
      products = await executeD1Query<{ id: string; slug?: string; name?: string; supplier_cost?: number }>(
        "SELECT id, slug, name, supplier_cost FROM products"
      );
    } catch {
      products = [];
    }
  }
  if (!products || products.length === 0) return 0;

  const byId = new Map<string, number>();
  const bySlug = new Map<string, number>();
  const byName = new Map<string, number>();
  for (const p of products) {
    const cost = Number(p.supplier_cost) || 0;
    if (p.id) byId.set(String(p.id).trim().toLowerCase(), cost);
    if (p.slug) bySlug.set(String(p.slug).trim().toLowerCase(), cost);
    if (p.name) byName.set(String(p.name).trim().toLowerCase(), cost);
  }

  let totalCost = 0;
  for (const it of items) {
    const qty = Math.max(1, Number(it?.quantity) || 1);
    const pid = String(it?.product_id || "").trim().toLowerCase();
    const pname = String(it?.product_name || it?.name || "").trim().toLowerCase();
    let unitCost = 0;
    if (pid && byId.has(pid)) unitCost = byId.get(pid)!;
    else if (pid && bySlug.has(pid)) unitCost = bySlug.get(pid)!;
    else if (pname && byName.has(pname)) unitCost = byName.get(pname)!;
    totalCost += unitCost * qty;
  }
  return roundCurrency(totalCost);
}

export function computeOrderNetProfit(
  order: Partial<ERPOrder>,
  razorpayFee: number = Number(order.razorpay_fee) || 0,
  adSpend: number = Number(order.ad_spend_attributed) || 0
): number {
  if (isOrderCancelled(order as any)) return 0;
  const total = Number(order.total_amount) || 0;
  const prodCost = Number(order.product_cost) || 0;
  const shipCost = Number(order.shipping_cost) || 0;
  const rtoCharge = Number(order.rto_shipping_charge) || 0;
  const extraCost = Number(order.extra_cost) || 0;
  if (isOrderRTO(order as any)) {
    return roundCurrency(0 - shipCost - rtoCharge - extraCost - razorpayFee - adSpend);
  }
  return roundCurrency(total - prodCost - shipCost - extraCost - razorpayFee - adSpend);
}

export async function getERPOrdersWithMetrics(filters?: {
  delivery_status?: string;
  payment_method?: string;
  courier_partner?: string;
  search?: string;
  whatsapp_status?: string;
}): Promise<ERPOrder[]> {
  const [filteredOrders, allOrders, expenses, suppliers, remittances, settings, catalogProducts] = await Promise.all([
    getERPOrders(filters),
    filters && Object.values(filters).some(Boolean) ? getERPOrders() : Promise.resolve(null as ERPOrder[] | null),
    getExpenses(),
    getSuppliers(),
    getRemittances(),
    getSettings(),
    executeD1Query<{ id: string; slug?: string; name?: string }>("SELECT id, slug, name FROM products").catch(() => []),
  ]);

  const baseOrders = allOrders || filteredOrders;
  const supplierById = new Map(suppliers.map((s) => [s.id, s]));
  const batchedOrderIds = buildBatchedOrderIdSet(remittances);
  const chargesCfg = settings.charges;

  // Map product slug/name/id -> canonical product.id
  const canonicalPidMap = new Map<string, string>();
  for (const p of catalogProducts || []) {
    const cid = String(p.id).trim();
    canonicalPidMap.set(cid.toLowerCase(), cid);
    if (p.slug) canonicalPidMap.set(String(p.slug).trim().toLowerCase(), cid);
    if (p.name) canonicalPidMap.set(String(p.name).trim().toLowerCase(), cid);
  }

  const resolveItemCanonicalPid = (it: any): string => {
    const pid = String(it?.product_id || "").trim().toLowerCase();
    if (pid && canonicalPidMap.has(pid)) return canonicalPidMap.get(pid)!;
    const pname = String(it?.product_name || it?.name || "").trim().toLowerCase();
    if (pname && canonicalPidMap.has(pname)) return canonicalPidMap.get(pname)!;
    return String(it?.product_id || "").trim();
  };

  // Sum product-linked Meta Ads expenses by (canonicalProductId, YYYY-MM)
  const metaSpendByProdMonth = new Map<string, number>();
  for (const exp of expenses) {
    if (exp.category !== "Meta Ads" || !exp.product_id || !String(exp.product_id).trim()) continue;
    const info = getRecordISTInfo(exp.date || exp.created_at);
    const monthKey = info ? info.dateStr.slice(0, 7) : "all";
    const rawPid = String(exp.product_id).trim();
    const cid = canonicalPidMap.get(rawPid.toLowerCase()) || rawPid;
    const key = `${cid}__${monthKey}`;
    metaSpendByProdMonth.set(key, (metaSpendByProdMonth.get(key) || 0) + (Number(exp.amount) || 0));
  }

  // Count non-cancelled orders per (canonicalProductId, YYYY-MM)
  const orderCountByProdMonth = new Map<string, number>();
  for (const ord of baseOrders) {
    if (isOrderCancelled(ord)) continue;
    const info = getRecordISTInfo(ord.created_at || (ord as any).date);
    const monthKey = info ? info.dateStr.slice(0, 7) : "all";
    const distinctPids = new Set<string>();
    for (const it of ord.items || []) {
      const cid = resolveItemCanonicalPid(it);
      if (cid) distinctPids.add(cid);
    }
    for (const cid of distinctPids) {
      const key = `${cid}__${monthKey}`;
      orderCountByProdMonth.set(key, (orderCountByProdMonth.get(key) || 0) + 1);
    }
  }

  return filteredOrders.map((ord) => {
    const sup = ord.supplier_id ? supplierById.get(ord.supplier_id) : undefined;
    const bd = getOrderPaymentBreakdown(ord, sup, chargesCfg, batchedOrderIds);
    const rzpFee = roundCurrency(bd.razorpayFee || 0);

    let adSpend = 0;
    if (!isOrderCancelled(ord)) {
      const info = getRecordISTInfo(ord.created_at || (ord as any).date);
      const monthKey = info ? info.dateStr.slice(0, 7) : "all";
      const distinctPids = new Set<string>();
      for (const it of ord.items || []) {
        const cid = resolveItemCanonicalPid(it);
        if (cid) distinctPids.add(cid);
      }
      for (const cid of distinctPids) {
        const key = `${cid}__${monthKey}`;
        const spend = metaSpendByProdMonth.get(key) || 0;
        const cnt = orderCountByProdMonth.get(key) || 0;
        if (spend > 0 && cnt > 0) {
          adSpend += spend / cnt;
        }
      }
    }
    adSpend = roundCurrency(adSpend);

    return {
      ...ord,
      ad_spend_attributed: adSpend,
      razorpay_fee: rzpFee,
      net_profit: computeOrderNetProfit(ord, rzpFee, adSpend),
    };
  });
}

export async function recalculateAllOrdersCOGS(): Promise<{ updatedCount: number }> {
  const [orders, products] = await Promise.all([
    getERPOrders(),
    executeD1Query<{ id: string; slug?: string; name?: string; supplier_cost?: number }>(
      "SELECT id, slug, name, supplier_cost FROM products"
    ).catch(() => []),
  ]);

  let updatedCount = 0;
  for (const ord of orders) {
    const newCost = await resolveOrderProductCostFromCatalog(ord.items || [], products);
    if (newCost > 0 && Math.abs(newCost - (Number(ord.product_cost) || 0)) > 0.001) {
      await updateERPOrder(ord.id, { product_cost: newCost });
      updatedCount++;
    }
  }
  return { updatedCount };
}

export async function createERPOrder(orderData: Partial<ERPOrder> & {
  customer_name: string;
  total_amount: number;
}): Promise<ERPOrder> {
  const count = inMemoryERPOrders.length;
  const total = Number(orderData.total_amount) || 0;
  const prodCost = orderData.product_cost !== undefined
    ? Number(orderData.product_cost)
    : await resolveOrderProductCostFromCatalog(orderData.items || []);
  const shipCost = orderData.shipping_cost !== undefined
    ? Number(orderData.shipping_cost)
    : 0;
  const rtoCharge = Number(orderData.rto_shipping_charge || 0);
  const adSpend = orderData.ad_spend_attributed !== undefined
    ? Number(orderData.ad_spend_attributed)
    : 0;
  const paymentMethod = canonicalizePaymentMethod(orderData.payment_method || "COD");
  const isCodOrder = isCodPaymentMethod(paymentMethod);

  let shopifyOrderId = orderData.shopify_order_id;
  if (!shopifyOrderId) {
    try {
      const maxRows = await executeD1Query<{ max_num: number }>(
        "SELECT MAX(CAST(SUBSTR(shopify_order_id, 2) AS INTEGER)) as max_num FROM orders WHERE shopify_order_id LIKE '#%'"
      );
      if (maxRows && maxRows[0] && typeof maxRows[0].max_num === "number" && maxRows[0].max_num >= 1000) {
        shopifyOrderId = `#${maxRows[0].max_num + 1}`;
      }
    } catch {
      // Fallback
    }
    if (!shopifyOrderId) {
      shopifyOrderId = `#${1941 + count}`;
    }
  }

  // Auto-resolve supplier from product if not provided or defaulted
  let finalSupplierId = orderData.supplier_id;
  if (!finalSupplierId || finalSupplierId === "sup-a") {
    if (orderData.items && orderData.items.length > 0) {
      const pid = (orderData.items[0] as any).product_id;
      if (pid) {
        try {
          const pRow = await executeD1Query<{ supplier_id: string }>(
            "SELECT supplier_id FROM products WHERE id = ? OR slug = ? LIMIT 1",
            [pid, pid]
          );
          if (pRow && pRow[0]?.supplier_id) {
            finalSupplierId = pRow[0].supplier_id;
          }
        } catch {}
      }
    }
  }

  if (!finalSupplierId || finalSupplierId === "sup-a") {
    try {
      const sRow = await executeD1Query<{ id: string }>(
        "SELECT id FROM suppliers ORDER BY created_at ASC LIMIT 1"
      );
      if (sRow && sRow[0]?.id) {
        finalSupplierId = sRow[0].id;
      }
    } catch {}
    if (!finalSupplierId || finalSupplierId === "sup-a") {
      finalSupplierId = inMemorySuppliers[0]?.id || "sup-a";
    }
  }

  // Snapshot supplier payout profile at order creation time (later profile changes never alter past orders)
  const matchedSup = finalSupplierId ? await getSupplierById(finalSupplierId) : null;
  const snapshotPayoutOwner =
    orderData.payout_owner ||
    (matchedSup?.cod_collector === "direct_upi"
      ? "direct_to_me"
      : matchedSup?.cod_collector === "supplier_courier"
        ? "supplier"
        : matchedSup?.cod_collector === "shiprocket"
          ? "shiprocket"
          : undefined);
  const snapshotPayoutModel = orderData.payout_model || matchedSup?.payout_model || undefined;
  const snapshotRtoPolicy = orderData.rto_policy || matchedSup?.rto_policy || undefined;
  const snapshotExtraCost =
    orderData.extra_cost !== undefined
      ? Number(orderData.extra_cost) || 0
      : isCodOrder && matchedSup?.cod_advance_amount
        ? Number(matchedSup.cod_advance_amount) || 0
        : 0;
  const snapshotRzpFee = Number(orderData.razorpay_fee) || 0;
  const netProfit = computeOrderNetProfit(
    {
      total_amount: total,
      product_cost: prodCost,
      shipping_cost: shipCost,
      rto_shipping_charge: rtoCharge,
      extra_cost: snapshotExtraCost,
      delivery_status: (orderData.delivery_status as any) || "Processing",
      status: orderData.status || "Processing",
      whatsapp_confirm_status: orderData.whatsapp_confirm_status || "pending_whatsapp",
    },
    snapshotRzpFee,
    adSpend
  );

  const newOrder: ERPOrder = {
    id: orderData.id || `ord_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    shopify_order_id: shopifyOrderId,
    customer_name: orderData.customer_name,
    customer_phone: normalizeIndianPhone(orderData.customer_phone || "+919800000000"),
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
    shipping_address: orderData.shipping_address || "India",
    shiprocket_awb: orderData.shiprocket_awb || "",
    courier_partner: orderData.courier_partner || "",
    delivery_status: (orderData.delivery_status as any) || "Processing",
    ndr_status: orderData.ndr_status || "None",
    rto_status: orderData.rto_status || "None",
    remittance_status: (orderData.remittance_status as any) || (isCodOrder ? "Pending" : "Settled"),
    supplier_id: finalSupplierId || "sup-a",
    payout_owner: snapshotPayoutOwner,
    payout_model: snapshotPayoutModel,
    rto_policy: snapshotRtoPolicy,
    supplier_quote: orderData.supplier_quote !== undefined ? Number(orderData.supplier_quote) || 0 : undefined,
    extra_cost: snapshotExtraCost,
    whatsapp_confirm_status: orderData.whatsapp_confirm_status || "pending_whatsapp",
    whatsapp_confirm_token: orderData.whatsapp_confirm_token || "",
    whatsapp_token_used: orderData.whatsapp_token_used || false,
    razorpay_payment_id: orderData.razorpay_payment_id || undefined,
    razorpay_order_id: orderData.razorpay_order_id || undefined,
    advance_paid: orderData.advance_paid !== undefined ? Number(orderData.advance_paid) : 0,
    is_cod_partial: Boolean(orderData.is_cod_partial || Number(orderData.advance_paid || 0) > 0),
    order_group_id: orderData.order_group_id || undefined,
    order_source: orderData.order_source || "Website",
    advance_method: orderData.advance_method || undefined,
    advance_utr: orderData.advance_utr || undefined,
    whatsapp_confirmation_sent: Boolean(orderData.whatsapp_confirmation_sent),
    created_at: orderData.created_at || new Date().toISOString().replace("T", " ").substring(0, 19),
    items: orderData.items || [],
  };

  inMemoryERPOrders.unshift(newOrder);

  try {
    await executeD1Query(
      `INSERT OR REPLACE INTO orders (
        id, shopify_order_id, guest_email, customer_name, customer_phone,
        total_amount, subtotal, shipping_cost, status, payment_method,
        payment_status, shipping_address, tracking_number, shiprocket_awb,
        courier_partner, delivery_status, ndr_status, rto_status, remittance_status,
        supplier_id, product_cost, rto_shipping_charge, ad_spend_attributed, net_profit, created_at, items,
        whatsapp_confirm_status, whatsapp_confirm_token, whatsapp_token_used,
        razorpay_payment_id, razorpay_order_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
      ]
    );
    if (
      newOrder.advance_paid ||
      newOrder.is_cod_partial ||
      newOrder.order_group_id ||
      newOrder.order_source ||
      newOrder.advance_method ||
      newOrder.advance_utr ||
      newOrder.payout_owner ||
      newOrder.payout_model ||
      newOrder.rto_policy ||
      newOrder.extra_cost ||
      newOrder.supplier_quote ||
      newOrder.whatsapp_confirmation_sent !== undefined
    ) {
      await executeD1Query(`ALTER TABLE orders ADD COLUMN advance_paid REAL DEFAULT 0`).catch(() => {});
      await executeD1Query(`ALTER TABLE orders ADD COLUMN is_cod_partial INTEGER DEFAULT 0`).catch(() => {});
      await executeD1Query(`ALTER TABLE orders ADD COLUMN order_group_id TEXT`).catch(() => {});
      await executeD1Query(`ALTER TABLE orders ADD COLUMN order_source TEXT`).catch(() => {});
      await executeD1Query(`ALTER TABLE orders ADD COLUMN advance_method TEXT`).catch(() => {});
      await executeD1Query(`ALTER TABLE orders ADD COLUMN advance_utr TEXT`).catch(() => {});
      await executeD1Query(`ALTER TABLE orders ADD COLUMN payout_owner TEXT`).catch(() => {});
      await executeD1Query(`ALTER TABLE orders ADD COLUMN payout_model TEXT`).catch(() => {});
      await executeD1Query(`ALTER TABLE orders ADD COLUMN rto_policy TEXT`).catch(() => {});
      await executeD1Query(`ALTER TABLE orders ADD COLUMN extra_cost REAL DEFAULT 0`).catch(() => {});
      await executeD1Query(`ALTER TABLE orders ADD COLUMN supplier_quote REAL DEFAULT 0`).catch(() => {});
      await executeD1Query(
        `UPDATE orders SET advance_paid = ?, is_cod_partial = ?, order_group_id = ?, order_source = ?, advance_method = ?, advance_utr = ?, payout_owner = COALESCE(?, payout_owner), payout_model = COALESCE(?, payout_model), rto_policy = COALESCE(?, rto_policy), extra_cost = COALESCE(NULLIF(?, 0), extra_cost), supplier_quote = COALESCE(NULLIF(?, 0), supplier_quote), whatsapp_confirmation_sent = ? WHERE id = ?`,
        [
          Number(newOrder.advance_paid || 0),
          newOrder.is_cod_partial ? 1 : 0,
          newOrder.order_group_id || null,
          newOrder.order_source || "Website",
          newOrder.advance_method || null,
          newOrder.advance_utr || null,
          newOrder.payout_owner || null,
          newOrder.payout_model || null,
          newOrder.rto_policy || null,
          Number(newOrder.extra_cost || 0),
          Number(newOrder.supplier_quote || 0),
          newOrder.whatsapp_confirmation_sent ? 1 : 0,
          newOrder.id,
        ]
      ).catch(() => {});
    }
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

  // Only push to Shopify if explicitly enabled in settings (disabled after store migrated off Shopify)
  try {
    const s = await getSettings();
    if (s.shopify?.autoPushOrders && s.shopify?.isActive) {
      const { pushOrderToShopify } = await import("@/lib/shopifyOutbound");
      pushOrderToShopify(newOrder).catch((e) =>
        console.warn("Asynchronous Shopify order push warning:", e)
      );
    }
  } catch {}

  return newOrder;
}

export async function updateERPOrder(
  orderId: string,
  updates: Partial<ERPOrder>
): Promise<ERPOrder | null> {
  const normId = (orderId || "").trim();
  if (!normId) return null;

  const effectiveUpdates: Partial<ERPOrder> = { ...updates };
  if (effectiveUpdates.supplier_id !== undefined && effectiveUpdates.supplier_id) {
    const matchedSup = await getSupplierById(effectiveUpdates.supplier_id);
    if (matchedSup) {
      if (effectiveUpdates.payout_model === undefined && matchedSup.payout_model) {
        effectiveUpdates.payout_model = matchedSup.payout_model;
      }
      if (effectiveUpdates.rto_policy === undefined && matchedSup.rto_policy) {
        effectiveUpdates.rto_policy = matchedSup.rto_policy;
      }
      if (effectiveUpdates.payout_owner === undefined && matchedSup.cod_collector) {
        effectiveUpdates.payout_owner =
          matchedSup.cod_collector === "direct_upi"
            ? "direct_to_me"
            : matchedSup.cod_collector === "supplier_courier"
              ? "supplier"
              : "shiprocket";
      }
    }
  }

  let index = inMemoryERPOrders.findIndex(
    (o) => o.id === normId || (Boolean(o.shopify_order_id) && o.shopify_order_id.toLowerCase() === normId.toLowerCase())
  );

  let targetOrder: ERPOrder | null = null;
  if (index >= 0) {
    const existing = inMemoryERPOrders[index];
    const merged: ERPOrder = {
      ...existing,
      ...effectiveUpdates,
      status: effectiveUpdates.status || (effectiveUpdates.delivery_status === "Delivered" ? "Delivered" : effectiveUpdates.delivery_status === "RTO Delivered" ? "Returned" : existing.status),
    };

    merged.net_profit = computeOrderNetProfit(
      merged,
      Number(merged.razorpay_fee) || 0,
      Number(merged.ad_spend_attributed) || 0
    );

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
        const merged: ERPOrder = {
          ...existing,
          ...effectiveUpdates,
          status: effectiveUpdates.status || (effectiveUpdates.delivery_status === "Delivered" ? "Delivered" : effectiveUpdates.delivery_status === "RTO Delivered" ? "Returned" : existing.status),
        };
        merged.net_profit = computeOrderNetProfit(
          merged,
          Number(merged.razorpay_fee) || 0,
          Number(merged.ad_spend_attributed) || 0
        );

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

    if (effectiveUpdates.delivery_status !== undefined) {
      fieldsToUpdate.push("delivery_status = ?");
      values.push(effectiveUpdates.delivery_status);
      if (effectiveUpdates.status === undefined) {
        const syncedStatus =
          effectiveUpdates.delivery_status === "Delivered"
            ? "Delivered"
            : effectiveUpdates.delivery_status === "RTO Delivered"
            ? "Returned"
            : effectiveUpdates.delivery_status === "Cancelled"
            ? "Cancelled"
            : "Processing";
        fieldsToUpdate.push("status = ?");
        values.push(syncedStatus);
      }
    }
    if (effectiveUpdates.status !== undefined) {
      fieldsToUpdate.push("status = ?");
      values.push(effectiveUpdates.status);
    }
    if (effectiveUpdates.courier_partner !== undefined) {
      fieldsToUpdate.push("courier_partner = ?");
      values.push(effectiveUpdates.courier_partner);
    }
    if (effectiveUpdates.shiprocket_awb !== undefined) {
      fieldsToUpdate.push("shiprocket_awb = ?");
      values.push(effectiveUpdates.shiprocket_awb);
      fieldsToUpdate.push("tracking_number = ?");
      values.push(effectiveUpdates.shiprocket_awb);
    }
    if (effectiveUpdates.shiprocket_shipment_id !== undefined) {
      await executeD1Query(`ALTER TABLE orders ADD COLUMN shiprocket_shipment_id TEXT`).catch(() => {});
      fieldsToUpdate.push("shiprocket_shipment_id = ?");
      values.push(effectiveUpdates.shiprocket_shipment_id);
    }
    if (effectiveUpdates.payment_method !== undefined) {
      fieldsToUpdate.push("payment_method = ?");
      values.push(canonicalizePaymentMethod(effectiveUpdates.payment_method));
    }
    if (effectiveUpdates.payout_owner !== undefined) {
      await executeD1Query(`ALTER TABLE orders ADD COLUMN payout_owner TEXT`).catch(() => {});
      fieldsToUpdate.push("payout_owner = ?");
      values.push(effectiveUpdates.payout_owner);
    }
    if ((effectiveUpdates as any).payout_model !== undefined) {
      await executeD1Query(`ALTER TABLE orders ADD COLUMN payout_model TEXT`).catch(() => {});
      fieldsToUpdate.push("payout_model = ?");
      values.push((effectiveUpdates as any).payout_model);
    }
    if ((effectiveUpdates as any).rto_policy !== undefined) {
      await executeD1Query(`ALTER TABLE orders ADD COLUMN rto_policy TEXT`).catch(() => {});
      fieldsToUpdate.push("rto_policy = ?");
      values.push((effectiveUpdates as any).rto_policy);
    }
    if (effectiveUpdates.supplier_quote !== undefined) {
      await executeD1Query(`ALTER TABLE orders ADD COLUMN supplier_quote REAL DEFAULT 0`).catch(() => {});
      fieldsToUpdate.push("supplier_quote = ?");
      values.push(Number(effectiveUpdates.supplier_quote) || 0);
    }
    if (effectiveUpdates.extra_cost !== undefined) {
      await executeD1Query(`ALTER TABLE orders ADD COLUMN extra_cost REAL DEFAULT 0`).catch(() => {});
      fieldsToUpdate.push("extra_cost = ?");
      values.push(Number(effectiveUpdates.extra_cost) || 0);
    }
    if (effectiveUpdates.razorpay_fee !== undefined) {
      await executeD1Query(`ALTER TABLE orders ADD COLUMN razorpay_fee REAL DEFAULT 0`).catch(() => {});
      fieldsToUpdate.push("razorpay_fee = ?");
      values.push(Number(effectiveUpdates.razorpay_fee) || 0);
    }
    if (effectiveUpdates.cod_charge !== undefined) {
      await executeD1Query(`ALTER TABLE orders ADD COLUMN cod_charge REAL DEFAULT 0`).catch(() => {});
      fieldsToUpdate.push("cod_charge = ?");
      values.push(Number(effectiveUpdates.cod_charge) || 0);
    }
    if (effectiveUpdates.remittance_date !== undefined) {
      await executeD1Query(`ALTER TABLE orders ADD COLUMN remittance_date TEXT`).catch(() => {});
      fieldsToUpdate.push("remittance_date = ?");
      values.push(effectiveUpdates.remittance_date);
    }
    if (effectiveUpdates.remittance_utr !== undefined) {
      await executeD1Query(`ALTER TABLE orders ADD COLUMN remittance_utr TEXT`).catch(() => {});
      fieldsToUpdate.push("remittance_utr = ?");
      values.push(effectiveUpdates.remittance_utr);
    }
    if (effectiveUpdates.advance_paid !== undefined) {
      await executeD1Query(`ALTER TABLE orders ADD COLUMN advance_paid REAL DEFAULT 0`).catch(() => {});
      await executeD1Query(`ALTER TABLE orders ADD COLUMN is_cod_partial INTEGER DEFAULT 0`).catch(() => {});
      const adv = Number(effectiveUpdates.advance_paid) || 0;
      fieldsToUpdate.push("advance_paid = ?");
      values.push(adv);
      fieldsToUpdate.push("is_cod_partial = ?");
      values.push(adv > 0 ? 1 : 0);
    }
    if (effectiveUpdates.order_group_id !== undefined) {
      await executeD1Query(`ALTER TABLE orders ADD COLUMN order_group_id TEXT`).catch(() => {});
      fieldsToUpdate.push("order_group_id = ?");
      values.push(effectiveUpdates.order_group_id);
    }
    if (effectiveUpdates.order_source !== undefined) {
      await executeD1Query(`ALTER TABLE orders ADD COLUMN order_source TEXT`).catch(() => {});
      fieldsToUpdate.push("order_source = ?");
      values.push(effectiveUpdates.order_source);
    }
    if (effectiveUpdates.advance_method !== undefined) {
      await executeD1Query(`ALTER TABLE orders ADD COLUMN advance_method TEXT`).catch(() => {});
      fieldsToUpdate.push("advance_method = ?");
      values.push(effectiveUpdates.advance_method);
    }
    if (effectiveUpdates.advance_utr !== undefined) {
      await executeD1Query(`ALTER TABLE orders ADD COLUMN advance_utr TEXT`).catch(() => {});
      fieldsToUpdate.push("advance_utr = ?");
      values.push(effectiveUpdates.advance_utr);
    }
    if (effectiveUpdates.whatsapp_confirmation_sent !== undefined) {
      fieldsToUpdate.push("whatsapp_confirmation_sent = ?");
      values.push(effectiveUpdates.whatsapp_confirmation_sent ? 1 : 0);
    }
    if (effectiveUpdates.payment_status !== undefined) {
      fieldsToUpdate.push("payment_status = ?");
      values.push(effectiveUpdates.payment_status);
    }
    if (effectiveUpdates.total_amount !== undefined) {
      fieldsToUpdate.push("total_amount = ?");
      values.push(effectiveUpdates.total_amount);
    }
    if (effectiveUpdates.shipping_cost !== undefined) {
      fieldsToUpdate.push("shipping_cost = ?");
      values.push(effectiveUpdates.shipping_cost);
    }
    if (effectiveUpdates.remittance_status !== undefined) {
      fieldsToUpdate.push("remittance_status = ?");
      values.push(effectiveUpdates.remittance_status);
    }
    if (effectiveUpdates.ndr_status !== undefined) {
      fieldsToUpdate.push("ndr_status = ?");
      values.push(effectiveUpdates.ndr_status);
    }
    if (effectiveUpdates.rto_status !== undefined) {
      fieldsToUpdate.push("rto_status = ?");
      values.push(effectiveUpdates.rto_status);
    }
    if (effectiveUpdates.supplier_id !== undefined) {
      fieldsToUpdate.push("supplier_id = ?");
      values.push(effectiveUpdates.supplier_id);
    }
    if (targetOrder && targetOrder.net_profit !== undefined) {
      fieldsToUpdate.push("net_profit = ?");
      values.push(targetOrder.net_profit);
    }
    if (effectiveUpdates.discount_amount !== undefined) {
      fieldsToUpdate.push("discount_amount = ?");
      values.push(effectiveUpdates.discount_amount);
    }
    if (effectiveUpdates.subtotal !== undefined) {
      fieldsToUpdate.push("subtotal = ?");
      values.push(effectiveUpdates.subtotal);
    }
    if (effectiveUpdates.product_cost !== undefined) {
      fieldsToUpdate.push("product_cost = ?");
      values.push(effectiveUpdates.product_cost);
    }
    if (effectiveUpdates.rto_shipping_charge !== undefined) {
      fieldsToUpdate.push("rto_shipping_charge = ?");
      values.push(effectiveUpdates.rto_shipping_charge);
    }
    if (effectiveUpdates.ad_spend_attributed !== undefined) {
      fieldsToUpdate.push("ad_spend_attributed = ?");
      values.push(effectiveUpdates.ad_spend_attributed);
    }
    if (effectiveUpdates.whatsapp_confirm_status !== undefined) {
      fieldsToUpdate.push("whatsapp_confirm_status = ?");
      values.push(effectiveUpdates.whatsapp_confirm_status);
    }
    if (effectiveUpdates.whatsapp_token_used !== undefined) {
      fieldsToUpdate.push("whatsapp_token_used = ?");
      values.push(effectiveUpdates.whatsapp_token_used ? 1 : 0);
    }
    if (effectiveUpdates.sent_to_customer !== undefined) {
      await executeD1Query(`ALTER TABLE orders ADD COLUMN sent_to_customer INTEGER DEFAULT 0`).catch(() => {});
      fieldsToUpdate.push("sent_to_customer = ?");
      values.push(effectiveUpdates.sent_to_customer ? 1 : 0);
    }
    if (effectiveUpdates.supplier_order_id !== undefined) {
      await executeD1Query(`ALTER TABLE orders ADD COLUMN supplier_order_id TEXT`).catch(() => {});
      fieldsToUpdate.push("supplier_order_id = ?");
      values.push(effectiveUpdates.supplier_order_id);
    }
    if (effectiveUpdates.admin_note !== undefined) {
      await executeD1Query(`ALTER TABLE orders ADD COLUMN admin_note TEXT`).catch(() => {});
      fieldsToUpdate.push("admin_note = ?");
      values.push(effectiveUpdates.admin_note);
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

export async function clearAllOrders(): Promise<{ success: boolean; clearedCount: number }> {
  const previousCount = inMemoryERPOrders.length;
  inMemoryERPOrders = [];

  try {
    const { clearStorefrontOrders } = await import("@/lib/orderStore");
    clearStorefrontOrders();
  } catch (err) {
    console.warn("clearStorefrontOrders warning:", err);
  }

  // 1. Delete order line items first (if table exists)
  try {
    await executeD1Query("DELETE FROM order_items");
  } catch (err) {
    console.warn("D1 clear order_items warning:", err);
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

export function getRecordISTInfo(dateVal?: string): { dateStr: string; hour: number; timestamp: number } | null {
  if (!dateVal) return null;
  const s = String(dateVal).trim();
  if (!s) return null;

  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    return {
      dateStr: s,
      hour: 12,
      timestamp: new Date(`${s}T12:00:00+05:30`).getTime(),
    };
  }

  let d: Date;
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(s)) {
    d = new Date(s.replace(" ", "T") + "Z");
  } else {
    d = new Date(s);
  }

  if (isNaN(d.getTime())) return null;

  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hour12: false,
  });
  const parts = formatter.formatToParts(d);
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;

  const dateStr = `${map.year}-${map.month}-${map.day}`;
  const hour = parseInt(map.hour || "0", 10);
  return { dateStr, hour, timestamp: d.getTime() };
}

function getISTDateOffset(offsetDays: number): string {
  const d = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000);
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = formatter.formatToParts(d);
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;
  return `${map.year}-${map.month}-${map.day}`;
}

export function getNowISTParts() {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const parts = formatter.formatToParts(new Date());
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;

  return {
    year: parseInt(map.year, 10),
    month: parseInt(map.month, 10),
    day: parseInt(map.day, 10),
    todayStr: `${map.year}-${map.month}-${map.day}`,
  };
}

export async function getDashboardKPIs(
  timeframe?: string,
  customRange?: { startDate?: string; endDate?: string }
) {
  const allOrders = await getERPOrders();
  const allExpenses = await getExpenses();
  const suppliers = await getSuppliers();
  const allRemittances = await getRemittances();
  const settings = await getSettings();
  const chargesCfg = settings.charges;
  const batchedOrderIds = buildBatchedOrderIdSet(allRemittances);
  let orders = allOrders;
  let expenses = allExpenses;

  const now = getNowISTParts();
  const tf = (timeframe || "monthly").toLowerCase();

  let startDate = "";
  let endDate = "";

  if (tf === "today") {
    startDate = now.todayStr;
    endDate = now.todayStr;
  } else if (tf === "yesterday") {
    const yestStr = getISTDateOffset(-1);
    startDate = yestStr;
    endDate = yestStr;
  } else if (tf === "weekly" || tf === "last7days" || tf === "week") {
    startDate = getISTDateOffset(-6);
    endDate = now.todayStr;
  } else if (tf === "monthly" || tf === "thismonth") {
    startDate = `${now.year}-${String(now.month).padStart(2, "0")}-01`;
    const lastDayNum = new Date(now.year, now.month, 0).getDate();
    endDate = `${now.year}-${String(now.month).padStart(2, "0")}-${String(lastDayNum).padStart(2, "0")}`;
  } else if (tf === "last_month" || tf === "lastmonth") {
    const prevYear = now.month === 1 ? now.year - 1 : now.year;
    const prevMonth = now.month === 1 ? 12 : now.month - 1;
    const lastDayPrev = new Date(prevYear, prevMonth, 0).getDate();
    startDate = `${prevYear}-${String(prevMonth).padStart(2, "0")}-01`;
    endDate = `${prevYear}-${String(prevMonth).padStart(2, "0")}-${String(lastDayPrev).padStart(2, "0")}`;
  } else if (tf === "yearly" || tf === "thisyear") {
    startDate = `${now.year}-01-01`;
    endDate = `${now.year}-12-31`;
  } else if (tf === "custom") {
    startDate = customRange?.startDate || "";
    endDate = customRange?.endDate || "";
  } else if (tf === "all") {
    startDate = "";
    endDate = "";
  }

  // Filter orders and expenses strictly by date window when specified
  if (startDate || endDate) {
    const isRecordInRange = (dateVal?: string) => {
      const info = getRecordISTInfo(dateVal);
      if (!info) return false;
      if (startDate && info.dateStr < startDate) return false;
      if (endDate && info.dateStr > endDate) return false;
      return true;
    };

    orders = orders.filter((o) => isRecordInRange(o.created_at || (o as any).date));
    expenses = expenses.filter((e) => isRecordInRange(e.date || e.created_at));
  }

  const totalOrders = orders.length;
  const isOrderCancelled = (o: any) =>
    o.status === "Cancelled" ||
    o.delivery_status === "Cancelled" ||
    o.order_status === "cancelled" ||
    o.whatsapp_confirm_status === "cancelled";
  const activeNonCancelledOrders = orders.filter((o) => !isOrderCancelled(o));
  const confirmedOrders = orders.filter((o) => o.status !== "Cancelled" && o.status !== "Returned").length;
  const shippedOrders = orders.filter((o) => o.delivery_status === "In Transit" || o.delivery_status === "Out for Delivery").length;
  const deliveredOrdList = orders.filter((o) => o.delivery_status === "Delivered");
  const deliveredOrders = deliveredOrdList.length;
  const ndrOrders = orders.filter((o) => o.delivery_status === "NDR").length;
  const rtoOrders = orders.filter((o) => o.delivery_status === "RTO Delivered" || o.delivery_status === "RTO Initiated" || o.delivery_status === "RTO In Transit").length;
  const isOrderDispatched = (o: any) => !isOrderCancelled(o);

  // Gross Booked Sales (all non-cancelled orders in timeframe) + Prepaid/COD split
  const grossSales = activeNonCancelledOrders.reduce((sum, o) => sum + (Number(o.total_amount) || 0), 0);
  const prepaidSales = activeNonCancelledOrders
    .filter((o) => !isCodPaymentMethod(o.payment_method))
    .reduce((sum, o) => sum + (Number(o.total_amount) || 0), 0);
  const codSales = activeNonCancelledOrders
    .filter((o) => isCodPaymentMethod(o.payment_method))
    .reduce((sum, o) => sum + (Number(o.total_amount) || 0), 0);
  const inTransitSales = activeNonCancelledOrders
    .filter(
      (o) =>
        o.delivery_status !== "Delivered" &&
        o.delivery_status !== "RTO Delivered" &&
        o.delivery_status !== "RTO Initiated" &&
        o.delivery_status !== "RTO In Transit" &&
        o.status !== "Returned"
    )
    .reduce((sum, o) => sum + (Number(o.total_amount) || 0), 0);

  // Delivered-Only Realized Profit Formula (same set of orders for revenue, COGS, shipping, extra cost, gateway fees):
  const supplierById = new Map(suppliers.map((s) => [s.id, s]));
  const getOrderFees = (o: ERPOrder) => {
    const bd = getOrderPaymentBreakdown(
      o,
      o.supplier_id ? supplierById.get(o.supplier_id) : undefined,
      chargesCfg,
      batchedOrderIds
    );
    return bd.razorpayFee || 0;
  };

  // Revenue = Delivered orders only (RTO earned ₹0)
  const totalSales = deliveredOrdList.reduce((sum, o) => sum + (Number(o.total_amount) || 0), 0);
  // COGS = Delivered orders only
  const productCosts = deliveredOrdList.reduce((sum, o) => sum + (Number(o.product_cost) || 0), 0);
  // Shipping, Extra Cost, Gateway Fees = Delivered orders only (matched to delivered revenue)
  const deliveredShippingCosts = deliveredOrdList.reduce((sum, o) => sum + (Number(o.shipping_cost) || 0), 0);
  const deliveredExtraCosts = deliveredOrdList.reduce((sum, o) => sum + (Number(o.extra_cost) || 0), 0);
  const deliveredGatewayFees = deliveredOrdList.reduce((sum, o) => sum + getOrderFees(o), 0);

  // Realised RTO losses (forward shipping + reverse RTO charge + extra + gateway fees on RTO orders)
  const rtoOrdList = orders.filter((o) => !isOrderCancelled(o) && isOrderRTO(o));
  const rtoShippingLoss = rtoOrdList.reduce((sum, o) => sum + (Number(o.shipping_cost) || 0), 0);
  const rtoCharges = rtoOrdList.reduce((sum, o) => sum + (Number(o.rto_shipping_charge) || 0), 0);
  const rtoExtraLoss = rtoOrdList.reduce((sum, o) => sum + (Number(o.extra_cost) || 0), 0);
  const rtoFeesLoss = rtoOrdList.reduce((sum, o) => sum + getOrderFees(o), 0);
  const totalRtoLoss = rtoShippingLoss + rtoCharges + rtoExtraLoss + rtoFeesLoss;

  const shippingCosts = deliveredShippingCosts + rtoShippingLoss;
  const adSpend = expenses.filter((e) => e.category === "Meta Ads").reduce((sum, e) => sum + Number(e.amount), 0);
  // Exclude cash movements ("Product cost" / "Supplier payment", "Transfer ...", "Owner withdrawal") from P&L overhead
  const otherExpenses = expenses
    .filter((e) => e.category !== "Meta Ads" && !isNonPLExpenseCategory(e.category))
    .reduce((sum, e) => sum + Number(e.amount), 0);

  const grossProfit = totalSales - productCosts;
  const netProfit =
    grossProfit -
    deliveredShippingCosts -
    deliveredExtraCosts -
    deliveredGatewayFees -
    totalRtoLoss -
    adSpend -
    otherExpenses;

  // Expected Profit = all active non-cancelled, non-RTO orders (delivered + confirmed/in-transit) - period expenses
  const expectedOrdList = activeNonCancelledOrders.filter((o) => !isOrderRTO(o));
  const expectedContribution = expectedOrdList.reduce(
    (sum, o) =>
      sum +
      (Number(o.total_amount) || 0) -
      (Number(o.product_cost) || 0) -
      (Number(o.shipping_cost) || 0) -
      (Number(o.extra_cost) || 0) -
      getOrderFees(o),
    0
  );
  const expectedProfit = expectedContribution - totalRtoLoss - adSpend - otherExpenses;

  const profitMargin = totalSales > 0 ? (netProfit / totalSales) * 100 : 0;
  const rtoPercentage = totalOrders > 0 ? (rtoOrders / totalOrders) * 100 : 0;

  // Cash Flow Calculations (Prepaid + COD Online Advances + COD Doorstep Remittances)
  const isPaidFromAdAccount = (e: ExpenseRecord) =>
    e.paid_from === "Ad-account balance" || (!e.paid_from && e.category === "Meta Ads");

  const prepaidSettled = activeNonCancelledOrders.reduce((s, o) => {
    const bd = getOrderPaymentBreakdown(
      o,
      o.supplier_id ? supplierById.get(o.supplier_id) : undefined,
      chargesCfg,
      batchedOrderIds
    );
    if (bd.isCod) return s + bd.onlinePaid;
    const ps = (o.payment_status || "").toLowerCase();
    return ps === "completed" || ps === "settled" || ps === "paid" ? s + bd.onlinePaid : s;
  }, 0);
  const periodRemittances = allRemittances.filter((r) => {
    if (!startDate && !endDate) return true;
    const info = getRecordISTInfo(r.remittance_date || r.created_at);
    if (!info) return false;
    if (startDate && info.dateStr < startDate) return false;
    if (endDate && info.dateStr > endDate) return false;
    return true;
  });
  const codRemitted = periodRemittances.reduce((s, r) => s + (Number(r.net_remitted_amount) || 0), 0);
  const cashInflow = prepaidSettled + codRemitted;
  const totalProductInvoice = expenses
    .filter((e) => isSupplierPaymentExpenseCategory(e.category) && !isPaidFromAdAccount(e))
    .reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const periodAllShippingOut = activeNonCancelledOrders.reduce((sum, o) => sum + (Number(o.shipping_cost) || 0), 0);
  const periodAllRtoOut = orders.reduce((sum, o) => sum + (Number(o.rto_shipping_charge) || 0), 0);
  const periodNonProductCashOut = expenses
    .filter((e) => !isSupplierPaymentExpenseCategory(e.category) && !isPaidFromAdAccount(e))
    .reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const cashOutflow = totalProductInvoice + periodAllShippingOut + periodAllRtoOut + periodNonProductCashOut;
  const netCashFlow = cashInflow - cashOutflow;

  // Pending COD calculation: active/delivered non-cancelled, non-RTO COD orders awaiting remittance
  const pendingCODRemittance = orders.reduce((sum, o) => {
    const bd = getOrderPaymentBreakdown(
      o,
      o.supplier_id ? supplierById.get(o.supplier_id) : undefined,
      chargesCfg,
      batchedOrderIds
    );
    if (!bd.isCod || bd.effectiveRemittanceStatus !== "Pending") return sum;
    return sum + bd.expectedPayout;
  }, 0);

  // Supplier RTO Balance total
  const totalRTOBalance = suppliers.reduce((sum, s) => sum + Number(s.available_rto_balance), 0);

  // Executive Running Balances (All-Time Bank Cash + Receivable + Real Profit This Month)
  const monthStartStr = `${now.year}-${String(now.month).padStart(2, "0")}-01`;
  const monthLastDayNum = new Date(now.year, now.month, 0).getDate();
  const monthEndStr = `${now.year}-${String(now.month).padStart(2, "0")}-${String(monthLastDayNum).padStart(2, "0")}`;
  const isInCurrentMonth = (dateVal?: string) => {
    const info = getRecordISTInfo(dateVal);
    return Boolean(info && info.dateStr >= monthStartStr && info.dateStr <= monthEndStr);
  };
  const thisMonthOrders = allOrders.filter((o) => isInCurrentMonth(o.created_at || (o as any).date));
  const thisMonthExpenses = allExpenses.filter((e) => isInCurrentMonth(e.date || e.created_at));
  const thisMonthDelivered = thisMonthOrders.filter((o) => o.delivery_status === "Delivered");
  const thisMonthRtoOrders = thisMonthOrders.filter((o) => !isOrderCancelled(o) && isOrderRTO(o));
  const thisMonthRevenue = thisMonthDelivered.reduce((s, o) => s + (Number(o.total_amount) || 0), 0);
  const thisMonthCogs = thisMonthDelivered.reduce((s, o) => s + (Number(o.product_cost) || 0) + (Number(o.extra_cost) || 0), 0);
  const thisMonthShipping = thisMonthDelivered.reduce((s, o) => s + (Number(o.shipping_cost) || 0), 0);
  const thisMonthPayFees = thisMonthDelivered.reduce((s, o) => s + getOrderFees(o), 0);
  const thisMonthRtoLoss = thisMonthRtoOrders.reduce(
    (s, o) =>
      s +
      (Number(o.shipping_cost) || 0) +
      (Number(o.rto_shipping_charge) || 0) +
      (Number(o.extra_cost) || 0) +
      getOrderFees(o),
    0
  );
  const thisMonthAdSpend = thisMonthExpenses.filter((e) => e.category === "Meta Ads").reduce((s, e) => s + Number(e.amount), 0);
  const thisMonthOverhead = thisMonthExpenses
    .filter((e) => e.category !== "Meta Ads" && !isNonPLExpenseCategory(e.category))
    .reduce((s, e) => s + Number(e.amount), 0);
  const realProfitThisMonth =
    thisMonthRevenue - thisMonthCogs - thisMonthShipping - thisMonthPayFees - thisMonthRtoLoss - thisMonthAdSpend - thisMonthOverhead;

  const allPendingCOD = allOrders.reduce((sum, o) => {
    const bd = getOrderPaymentBreakdown(
      o,
      o.supplier_id ? supplierById.get(o.supplier_id) : undefined,
      chargesCfg,
      batchedOrderIds
    );
    if (!bd.isCod || bd.effectiveRemittanceStatus !== "Pending") return sum;
    return sum + bd.expectedPayout;
  }, 0);
  // Total Receivable shows only COD/cash due (supplier RTO credit is not cash)
  const totalReceivable = allPendingCOD;

  // Cash in Bank follows the selected period: Opening balance (Payments > Month Close) + money in - money out in that period
  let openingBankBalance = 0;
  try {
    const mcRows = await executeD1Query<{ config_data: string }>(
      "SELECT config_data FROM integrations_config WHERE provider = 'month_close' LIMIT 1"
    );
    if (mcRows && mcRows[0]?.config_data) {
      const parsed = JSON.parse(mcRows[0].config_data);
      openingBankBalance = Number(parsed?.openingBankBalance) || 0;
    }
  } catch {}
  const cashInBank = openingBankBalance + netCashFlow;

  // Per-Product Breakdown for Sales & Profit Velocity "By Product" tab
  const productChartMap = new Map<
    string,
    { name: string; orders: number; sales: number; netProfit: number; adSpend: number }
  >();
  const pidToProductKey = new Map<string, string>();
  const catalogProducts = await executeD1Query<{ id: string; name: string }>("SELECT id, name FROM products").catch(() => []);
  const catalogNameMap = new Map((catalogProducts || []).map((p) => [String(p.id), String(p.name)]));

  for (const o of activeNonCancelledOrders) {
    const delivered = o.delivery_status === "Delivered";
    const rto = o.delivery_status === "RTO Delivered" || o.delivery_status === "RTO Initiated" || o.delivery_status === "RTO In Transit";
    const items = o.items && o.items.length > 0 ? o.items : [{ product_name: "Store Product", quantity: 1, unit_price: o.total_amount }];
    const ordTotal = items.reduce((sum: number, it: any) => sum + (Number(it.unit_price) || 0) * (it.quantity || 1), 0);
    const ordCost = Number(o.product_cost) || 0;
    const ordExtra = Number(o.extra_cost) || 0;
    const ordShip = Number(o.shipping_cost) || 0;
    const ordRto = Number(o.rto_shipping_charge) || 0;
    const bd = getOrderPaymentBreakdown(
      o,
      o.supplier_id ? supplierById.get(o.supplier_id) : undefined,
      chargesCfg,
      batchedOrderIds
    );
    const ordFees = bd.razorpayFee || 0;

    for (const it of items) {
      const pName = it.product_name || "General Product";
      const key = pName.toLowerCase().trim();
      if (it.product_id) pidToProductKey.set(String(it.product_id), key);
      const qty = it.quantity || 1;
      const rev = (Number(it.unit_price) || 0) * qty;
      const share = ordTotal > 0 ? rev / ordTotal : 1 / items.length;
      if (!productChartMap.has(key)) {
        productChartMap.set(key, { name: pName, orders: 0, sales: 0, netProfit: 0, adSpend: 0 });
      }
      const row = productChartMap.get(key)!;
      row.orders += qty;
      row.sales += rev;
      if (delivered) {
        row.netProfit += rev - (ordCost + ordExtra) * share - ordShip * share - ordFees * share;
      } else if (rto) {
        row.netProfit -= ordShip * share + ordRto * share + ordFees * share;
      }
    }
  }
  for (const exp of expenses) {
    if (exp.category === "Meta Ads" && exp.product_id) {
      const pid = String(exp.product_id).trim();
      const cName = catalogNameMap.get(pid);
      const key = pidToProductKey.get(pid) || (cName ? cName.toLowerCase().trim() : pid.toLowerCase());
      if (!productChartMap.has(key)) {
        productChartMap.set(key, { name: cName || pid, orders: 0, sales: 0, netProfit: 0, adSpend: 0 });
      }
      const row = productChartMap.get(key)!;
      const amt = Number(exp.amount) || 0;
      row.adSpend += amt;
      row.netProfit -= amt;
    }
  }
  const productChartData = Array.from(productChartMap.values())
    .sort((a, b) => b.sales - a.sales)
    .slice(0, 8)
    .map((r) => ({
      name: r.name,
      orders: r.orders,
      sales: roundCurrency(r.sales),
      netProfit: roundCurrency(r.netProfit),
      adSpend: roundCurrency(r.adSpend),
      margin: r.sales > 0 ? Number(((r.netProfit / r.sales) * 100).toFixed(1)) : 0,
    }));

  // Generate Time-series Chart Data for Sales & Profit Bar Graph
  const chartPoints: {
    label: string;
    sales: number;
    netProfit: number;
    orders: number;
    margin: number;
  }[] = [];

  if (tf === "today" || tf === "yesterday") {
    const slots = [
      { label: "00:00 - 04:00", start: 0, end: 4 },
      { label: "04:00 - 08:00", start: 4, end: 8 },
      { label: "08:00 - 12:00", start: 8, end: 12 },
      { label: "12:00 - 16:00", start: 12, end: 16 },
      { label: "16:00 - 20:00", start: 16, end: 20 },
      { label: "20:00 - 24:00", start: 20, end: 24 },
    ];
    for (const slot of slots) {
      const slotOrders = activeNonCancelledOrders.filter((o) => {
        const info = getRecordISTInfo(o.created_at || (o as any).date);
        if (!info) return false;
        return info.hour >= slot.start && info.hour < slot.end;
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
  } else if (tf === "weekly" || tf === "last7days" || tf === "week") {
    const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    for (let i = 6; i >= 0; i--) {
      const dateStr = getISTDateOffset(-i);
      const d = new Date(`${dateStr}T12:00:00+05:30`);
      const dayLabel = dayNames[d.getDay()];
      const dayOrders = activeNonCancelledOrders.filter((o) => {
        const info = getRecordISTInfo(o.created_at || (o as any).date);
        return info?.dateStr === dateStr;
      });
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
  } else if (tf === "yearly" || tf === "thisyear") {
    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    for (let m = 0; m < 12; m++) {
      const prefix = `${now.year}-${String(m + 1).padStart(2, "0")}`;
      const mOrders = activeNonCancelledOrders.filter((o) => {
        const info = getRecordISTInfo(o.created_at || (o as any).date);
        return info?.dateStr.startsWith(prefix);
      });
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
    // "monthly", "last_month", "all", or "custom"
    const monthShortNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    let targetYear = now.year;
    let targetMonth = now.month;
    if (tf === "last_month" || tf === "lastmonth") {
      targetYear = now.month === 1 ? now.year - 1 : now.year;
      targetMonth = now.month === 1 ? 12 : now.month - 1;
    }
    const mName = monthShortNames[targetMonth - 1];
    const lastDay = new Date(targetYear, targetMonth, 0).getDate();
    const targetMonthStr = String(targetMonth).padStart(2, "0");

    const intervals = [
      { label: `${mName} 01 - 05`, start: "01", end: "05" },
      { label: `${mName} 06 - 10`, start: "06", end: "10" },
      { label: `${mName} 11 - 15`, start: "11", end: "15" },
      { label: `${mName} 16 - 20`, start: "16", end: "20" },
      { label: `${mName} 21 - 25`, start: "21", end: "25" },
      { label: `${mName} 26 - ${lastDay}`, start: "26", end: String(lastDay).padStart(2, "0") },
    ];

    for (const intv of intervals) {
      const startFull = `${targetYear}-${targetMonthStr}-${intv.start}`;
      const endFull = `${targetYear}-${targetMonthStr}-${intv.end}`;
      const intvOrders = activeNonCancelledOrders.filter((o) => {
        const info = getRecordISTInfo(o.created_at || (o as any).date);
        return info && info.dateStr >= startFull && info.dateStr <= endFull;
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

  return {
    totalOrders,
    confirmedOrders,
    shippedOrders,
    deliveredOrders,
    ndrOrders,
    rtoOrders,
    grossSales: roundCurrency(grossSales),
    prepaidSales: roundCurrency(prepaidSales),
    codSales: roundCurrency(codSales),
    inTransitSales: roundCurrency(inTransitSales),
    totalSales: roundCurrency(totalSales),
    productCosts: roundCurrency(productCosts),
    shippingCosts: roundCurrency(shippingCosts),
    rtoCharges: roundCurrency(rtoCharges),
    adSpend: roundCurrency(adSpend),
    otherExpenses: roundCurrency(otherExpenses),
    grossProfit: roundCurrency(grossProfit),
    netProfit: roundCurrency(netProfit),
    expectedProfit: roundCurrency(expectedProfit),
    deliveredExtraCosts: roundCurrency(deliveredExtraCosts),
    deliveredGatewayFees: roundCurrency(deliveredGatewayFees),
    profitMargin: Number(profitMargin.toFixed(1)),
    rtoPercentage: Number(rtoPercentage.toFixed(1)),
    pendingCODRemittance: roundCurrency(pendingCODRemittance),
    totalRTOBalance: roundCurrency(totalRTOBalance),
    cashInflow: roundCurrency(cashInflow),
    cashOutflow: roundCurrency(cashOutflow),
    netCashFlow: roundCurrency(netCashFlow),
    prepaidSettled: roundCurrency(prepaidSettled),
    codRemitted: roundCurrency(codRemitted),
    cashInBank: roundCurrency(cashInBank),
    totalReceivable: roundCurrency(totalReceivable),
    allPendingCOD: roundCurrency(allPendingCOD),
    realProfitThisMonth: roundCurrency(realProfitThisMonth),
    shiprocketWalletMin: Number(settings?.charges?.shiprocketWalletMin ?? 300),
    productChartData,
    chartData: chartPoints.map((pt) => ({
      ...pt,
      sales: roundCurrency(pt.sales),
      netProfit: roundCurrency(pt.netProfit),
    })),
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
    underThresholdShippingFee?: number;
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
    pickup_locations?: string[];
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
  razorpay: {
    keyId?: string;
    mode?: string;
    webhookUrl?: string;
    isActive: boolean;
    lastSyncedAt?: string;
  };
  charges: {
    razorpayFeePct: number;
    razorpayGstPct: number;
    shiprocketCodRemittancePct: number;
    shiprocketCodMinFee: number;
    shiprocketCodPct: number;
    shiprocketRtoEstimate: number;
    shiprocketWalletMin: number;
  };
}

let inMemorySettings: ERPIntegrationsSettings = {
  storeProfile: {
    storeName: "Zupestore",
    supportEmail: "zupestoreonline@gmail.com",
    supportPhone: "+91 97441 22853",
    currency: "INR (₹)",
    freeShippingThreshold: 500,
    underThresholdShippingFee: 19,
    standardShippingFee: 49,
  },
  shopify: {
    domain: "",
    token: "",
    webhookSecret: "",
    autoPushOrders: false,
    apiVersion: "2024-01",
    isActive: false,
  },
  shiprocket: {
    email: "",
    password: "",
    token: "",
    pickup_location: "Primary",
    pickup_locations: [],
    autoSync: true,
    preferredCourier: "Delhivery Priority",
    isActive: true,
  },
  meta: {
    accountId: "",
    token: "",
    pixelId: "",
    isActive: false,
  },
  razorpay: {
    keyId: "",
    mode: "live",
    webhookUrl: "https://zupe-store.stibelabs.workers.dev/api/razorpay/webhook",
    isActive: true,
  },
  charges: {
    razorpayFeePct: 2,
    razorpayGstPct: 18,
    shiprocketCodRemittancePct: 0.99,
    shiprocketCodMinFee: 47,
    shiprocketCodPct: 1.9,
    shiprocketRtoEstimate: 52,
    shiprocketWalletMin: 300,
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
    const providers: (keyof ERPIntegrationsSettings)[] = ["storeProfile", "shopify", "shiprocket", "meta", "razorpay", "charges"];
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

