import { executeD1Query } from "@/lib/d1";
import { updateERPOrder } from "@/lib/erpStore";
import { updateStorefrontOrder } from "@/lib/orderStore";

export type RefundRequestStatus =
  | "pending"
  | "under_review"
  | "approved"
  | "refunded"
  | "rejected";

export interface RefundRequestItem {
  product_id?: string;
  name: string;
  quantity: number;
  price: number;
  image?: string;
}

export interface RefundRequestRecord {
  id: string;
  order_id: string;
  display_order_id: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  customer_email: string | null;
  shipping_address: string | null;
  payment_method: string | null;
  payment_status: string | null;
  total_amount: number;
  paid_amount: number;
  razorpay_payment_id: string | null;
  razorpay_order_id: string | null;
  items: RefundRequestItem[];
  upi_id: string;
  cancellation_reason: string | null;
  status: RefundRequestStatus;
  admin_notes: string | null;
  transaction_ref: string | null;
  created_at: string;
  reviewed_at: string | null;
}

export interface RefundRequestSummary {
  pendingCount: number;
  underReviewCount: number;
  approvedCount: number;
  refundedCount: number;
  rejectedCount: number;
  totalCount: number;
  pendingAmount: number;
  refundedAmount: number;
}

export interface CreateRefundRequestInput {
  order_id: string;
  display_order_id?: string | null;
  customer_name?: string | null;
  customer_phone?: string | null;
  customer_email?: string | null;
  shipping_address?: string | null;
  payment_method?: string | null;
  payment_status?: string | null;
  total_amount?: number;
  paid_amount?: number;
  razorpay_payment_id?: string | null;
  razorpay_order_id?: string | null;
  items?: RefundRequestItem[];
  upi_id: string;
  cancellation_reason?: string | null;
}

let inMemoryRefundRequests: RefundRequestRecord[] = [];
let tableEnsured = false;

export async function ensureRefundRequestsTable(): Promise<void> {
  if (tableEnsured) return;
  try {
    await executeD1Query(`
      CREATE TABLE IF NOT EXISTS refund_requests (
        id TEXT PRIMARY KEY,
        order_id TEXT NOT NULL,
        display_order_id TEXT,
        customer_name TEXT,
        customer_phone TEXT,
        customer_email TEXT,
        shipping_address TEXT,
        payment_method TEXT,
        payment_status TEXT,
        total_amount REAL DEFAULT 0,
        paid_amount REAL DEFAULT 0,
        razorpay_payment_id TEXT,
        razorpay_order_id TEXT,
        items TEXT,
        upi_id TEXT NOT NULL,
        cancellation_reason TEXT,
        status TEXT DEFAULT 'pending',
        admin_notes TEXT,
        transaction_ref TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        reviewed_at TEXT
      )
    `);
    await executeD1Query(
      `CREATE INDEX IF NOT EXISTS idx_refund_requests_order_id ON refund_requests(order_id)`
    ).catch(() => {});
    await executeD1Query(
      `CREATE INDEX IF NOT EXISTS idx_refund_requests_status ON refund_requests(status)`
    ).catch(() => {});
    tableEnsured = true;
  } catch (err) {
    console.warn("ensureRefundRequestsTable warning:", err);
  }
}

function parseItems(raw: any): RefundRequestItem[] {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function normalizeRow(row: any): RefundRequestRecord {
  const validStatuses: RefundRequestStatus[] = [
    "pending",
    "under_review",
    "approved",
    "refunded",
    "rejected",
  ];
  const rawStatus = String(row.status || "pending").toLowerCase() as RefundRequestStatus;
  const status = validStatuses.includes(rawStatus) ? rawStatus : "pending";

  return {
    id: String(row.id),
    order_id: String(row.order_id),
    display_order_id: row.display_order_id ?? null,
    customer_name: row.customer_name ?? null,
    customer_phone: row.customer_phone ?? null,
    customer_email: row.customer_email ?? null,
    shipping_address: row.shipping_address ?? null,
    payment_method: row.payment_method ?? null,
    payment_status: row.payment_status ?? null,
    total_amount: Number(row.total_amount || 0),
    paid_amount: Number(row.paid_amount || 0),
    razorpay_payment_id: row.razorpay_payment_id ?? null,
    razorpay_order_id: row.razorpay_order_id ?? null,
    items: parseItems(row.items),
    upi_id: String(row.upi_id || ""),
    cancellation_reason: row.cancellation_reason ?? null,
    status,
    admin_notes: row.admin_notes ?? null,
    transaction_ref: row.transaction_ref ?? null,
    created_at: String(row.created_at || new Date().toISOString()),
    reviewed_at: row.reviewed_at ?? null,
  };
}

export function computeRefundSummary(
  records: RefundRequestRecord[]
): RefundRequestSummary {
  let pendingCount = 0;
  let underReviewCount = 0;
  let approvedCount = 0;
  let refundedCount = 0;
  let rejectedCount = 0;
  let pendingAmount = 0;
  let refundedAmount = 0;

  for (const r of records) {
    const amt = Number(r.paid_amount || r.total_amount || 0);
    if (r.status === "pending") {
      pendingCount += 1;
      pendingAmount += amt;
    } else if (r.status === "under_review") {
      pendingCount += 1;
      underReviewCount += 1;
      pendingAmount += amt;
    } else if (r.status === "approved") {
      approvedCount += 1;
      pendingAmount += amt;
    } else if (r.status === "refunded") {
      refundedCount += 1;
      refundedAmount += amt;
    } else if (r.status === "rejected") {
      rejectedCount += 1;
    }
  }

  return {
    pendingCount,
    underReviewCount,
    approvedCount,
    refundedCount,
    rejectedCount,
    totalCount: records.length,
    pendingAmount,
    refundedAmount,
  };
}

async function loadAllRefundRequests(): Promise<RefundRequestRecord[]> {
  await ensureRefundRequestsTable();
  const d1Rows = await executeD1Query<any>(
    `SELECT * FROM refund_requests ORDER BY datetime(created_at) DESC`
  );
  if (d1Rows !== null) {
    const normalized = d1Rows.map(normalizeRow);
    inMemoryRefundRequests = normalized;
    return normalized;
  }
  return [...inMemoryRefundRequests];
}

export async function createRefundRequest(
  input: CreateRefundRequestInput
): Promise<{
  success: boolean;
  duplicate?: boolean;
  request?: RefundRequestRecord;
  error?: string;
}> {
  await ensureRefundRequestsTable();

  const orderId = (input.order_id || "").trim();
  const displayOrderId = (input.display_order_id || orderId).trim();

  const REFUND_COOLDOWN_MS = 24 * 60 * 60 * 1000;
  const nowIso = new Date().toISOString();

  // Duplicate & 24-hour cooldown check:
  // - If refunded: never allow re-submit
  // - If rejected: allow immediate re-submit
  // - If pending/under_review/approved: block for 24h; after 24h allow re-request by updating timestamp
  const existingRows = await executeD1Query<any>(
    `SELECT * FROM refund_requests
     WHERE (order_id = ? OR display_order_id = ? OR order_id = ? OR display_order_id = ?)
       AND LOWER(status) != 'rejected'
     ORDER BY datetime(created_at) DESC
     LIMIT 1`,
    [orderId, orderId, displayOrderId, displayOrderId]
  );

  const memExisting = inMemoryRefundRequests.find(
    (r) =>
      (r.order_id === orderId ||
        r.display_order_id === orderId ||
        r.order_id === displayOrderId ||
        r.display_order_id === displayOrderId) &&
      r.status !== "rejected"
  );

  const existingReq =
    existingRows && existingRows.length > 0
      ? normalizeRow(existingRows[0])
      : memExisting;

  if (existingReq) {
    if (existingReq.status === "refunded") {
      return {
        success: false,
        duplicate: true,
        request: existingReq,
        error: "This order has already been marked as refunded.",
      };
    }

    const createdMs = new Date(existingReq.created_at).getTime();
    const elapsedMs = Number.isNaN(createdMs) ? 0 : Date.now() - createdMs;

    if (elapsedMs < REFUND_COOLDOWN_MS) {
      return {
        success: false,
        duplicate: true,
        request: existingReq,
        error:
          "Refund already requested within the last 24 hours. You can request again after 24 hours if not yet refunded.",
      };
    }

    // 24 hours have passed and still not refunded -> refresh request with updated UPI/reason & new 24h cooldown
    const updatedUpi = input.upi_id.trim();
    const updatedReason = input.cancellation_reason?.trim() || existingReq.cancellation_reason;
    const refreshedRecord: RefundRequestRecord = {
      ...existingReq,
      upi_id: updatedUpi,
      cancellation_reason: updatedReason ?? null,
      status: "pending",
      created_at: nowIso,
      reviewed_at: null,
    };

    await executeD1Query(
      `UPDATE refund_requests
       SET upi_id = ?, cancellation_reason = ?, status = 'pending', created_at = ?, reviewed_at = NULL
       WHERE id = ?`,
      [updatedUpi, updatedReason ?? null, nowIso, existingReq.id]
    );

    inMemoryRefundRequests = inMemoryRefundRequests.map((r) =>
      r.id === existingReq.id ? refreshedRecord : r
    );

    return { success: true, request: refreshedRecord };
  }

  const id = `rr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const itemsArray = Array.isArray(input.items) ? input.items : [];
  const itemsJson = JSON.stringify(itemsArray);

  const newRecord: RefundRequestRecord = {
    id,
    order_id: orderId,
    display_order_id: displayOrderId || null,
    customer_name: input.customer_name ?? null,
    customer_phone: input.customer_phone ?? null,
    customer_email: input.customer_email ?? null,
    shipping_address: input.shipping_address ?? null,
    payment_method: input.payment_method ?? null,
    payment_status: input.payment_status ?? null,
    total_amount: Number(input.total_amount || 0),
    paid_amount: Number(input.paid_amount || 0),
    razorpay_payment_id: input.razorpay_payment_id ?? null,
    razorpay_order_id: input.razorpay_order_id ?? null,
    items: itemsArray,
    upi_id: input.upi_id.trim(),
    cancellation_reason: input.cancellation_reason?.trim() || null,
    status: "pending",
    admin_notes: null,
    transaction_ref: null,
    created_at: nowIso,
    reviewed_at: null,
  };

  await executeD1Query(
    `INSERT INTO refund_requests (
      id, order_id, display_order_id, customer_name, customer_phone, customer_email,
      shipping_address, payment_method, payment_status, total_amount, paid_amount,
      razorpay_payment_id, razorpay_order_id, items, upi_id, cancellation_reason,
      status, admin_notes, transaction_ref, created_at, reviewed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      newRecord.id,
      newRecord.order_id,
      newRecord.display_order_id,
      newRecord.customer_name,
      newRecord.customer_phone,
      newRecord.customer_email,
      newRecord.shipping_address,
      newRecord.payment_method,
      newRecord.payment_status,
      newRecord.total_amount,
      newRecord.paid_amount,
      newRecord.razorpay_payment_id,
      newRecord.razorpay_order_id,
      itemsJson,
      newRecord.upi_id,
      newRecord.cancellation_reason,
      newRecord.status,
      newRecord.admin_notes,
      newRecord.transaction_ref,
      newRecord.created_at,
      newRecord.reviewed_at,
    ]
  );

  inMemoryRefundRequests = [newRecord, ...inMemoryRefundRequests];
  return { success: true, request: newRecord };
}

export async function listRefundRequests(filters?: {
  orderIds?: string[];
  orderId?: string;
  phone?: string;
  email?: string;
  status?: string;
  search?: string;
}): Promise<{ requests: RefundRequestRecord[]; summary: RefundRequestSummary }> {
  const all = await loadAllRefundRequests();
  const summary = computeRefundSummary(all);

  let filtered = all;

  if (filters?.orderIds && filters.orderIds.length > 0) {
    const idSet = new Set(filters.orderIds.map((x) => x.trim().toLowerCase()));
    filtered = filtered.filter(
      (r) =>
        idSet.has(r.order_id.toLowerCase()) ||
        (r.display_order_id ? idSet.has(r.display_order_id.toLowerCase()) : false)
    );
  }

  if (filters?.orderId) {
    const target = filters.orderId.trim().toLowerCase();
    filtered = filtered.filter(
      (r) =>
        r.order_id.toLowerCase() === target ||
        (r.display_order_id || "").toLowerCase() === target
    );
  }

  if (filters?.phone) {
    const digits = filters.phone.replace(/\D/g, "").slice(-10);
    if (digits) {
      filtered = filtered.filter((r) => {
        const rDigits = (r.customer_phone || "").replace(/\D/g, "").slice(-10);
        return Boolean(rDigits && rDigits === digits);
      });
    }
  }

  if (filters?.email) {
    const targetEmail = filters.email.trim().toLowerCase();
    filtered = filtered.filter(
      (r) => (r.customer_email || "").trim().toLowerCase() === targetEmail
    );
  }

  if (filters?.status && filters.status !== "all") {
    const st = filters.status.toLowerCase();
    filtered = filtered.filter((r) => r.status === st);
  }

  if (filters?.search && filters.search.trim()) {
    const q = filters.search.trim().toLowerCase();
    filtered = filtered.filter((r) => {
      const itemsText = r.items.map((i) => i.name || "").join(" ").toLowerCase();
      return (
        r.order_id.toLowerCase().includes(q) ||
        (r.display_order_id || "").toLowerCase().includes(q) ||
        (r.customer_name || "").toLowerCase().includes(q) ||
        (r.customer_phone || "").toLowerCase().includes(q) ||
        (r.customer_email || "").toLowerCase().includes(q) ||
        r.upi_id.toLowerCase().includes(q) ||
        (r.transaction_ref || "").toLowerCase().includes(q) ||
        itemsText.includes(q)
      );
    });
  }

  return { requests: filtered, summary };
}

export async function updateRefundRequestStatus(
  id: string,
  updates: {
    status: RefundRequestStatus;
    transaction_ref?: string | null;
    admin_notes?: string | null;
  }
): Promise<{ success: boolean; request?: RefundRequestRecord; error?: string }> {
  await ensureRefundRequestsTable();

  const existingRows = await executeD1Query<any>(
    `SELECT * FROM refund_requests WHERE id = ? LIMIT 1`,
    [id]
  );

  let existing: RefundRequestRecord | null =
    existingRows && existingRows.length > 0 ? normalizeRow(existingRows[0]) : null;

  if (!existing) {
    existing = inMemoryRefundRequests.find((r) => r.id === id) || null;
  }

  if (!existing) {
    return { success: false, error: "Refund request not found" };
  }

  const reviewedAt = new Date().toISOString();
  const nextTxRef =
    updates.transaction_ref !== undefined
      ? updates.transaction_ref?.trim() || null
      : existing.transaction_ref;
  const nextNotes =
    updates.admin_notes !== undefined
      ? updates.admin_notes?.trim() || null
      : existing.admin_notes;

  await executeD1Query(
    `UPDATE refund_requests
     SET status = ?,
         transaction_ref = ?,
         admin_notes = ?,
         reviewed_at = ?
     WHERE id = ?`,
    [updates.status, nextTxRef, nextNotes, reviewedAt, id]
  );

  const updated: RefundRequestRecord = {
    ...existing,
    status: updates.status,
    transaction_ref: nextTxRef,
    admin_notes: nextNotes,
    reviewed_at: reviewedAt,
  };

  inMemoryRefundRequests = inMemoryRefundRequests.map((r) =>
    r.id === id ? updated : r
  );

  // Automatic Order Sync on refunded
  if (updates.status === "refunded") {
    const orderIdsToSync = Array.from(
      new Set([existing.order_id, existing.display_order_id].filter(Boolean) as string[])
    );

    for (const oid of orderIdsToSync) {
      try {
        await updateERPOrder(oid, {
          payment_status: "Refunded",
          remittance_status: "Settled",
        });
      } catch (erpErr) {
        console.warn("updateERPOrder sync error on refund:", erpErr);
      }

      try {
        updateStorefrontOrder(oid, { payment_status: "refunded" });
      } catch (sfErr) {
        console.warn("updateStorefrontOrder sync error on refund:", sfErr);
      }
    }

    try {
      await executeD1Query(
        `UPDATE orders
         SET payment_status = 'Refunded',
             remittance_status = 'Settled'
         WHERE id = ? OR shopify_order_id = ?`,
        [existing.order_id, existing.display_order_id || existing.order_id]
      );
    } catch (d1Err) {
      console.warn("D1 orders sync error on refund:", d1Err);
    }
  }

  return { success: true, request: updated };
}
