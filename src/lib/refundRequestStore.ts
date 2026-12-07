import { executeD1Query } from "@/lib/d1";
import { getOrderById, updateERPOrder } from "@/lib/erpStore";
import { updateStorefrontOrder } from "@/lib/orderStore";

export type RefundRequestStatus =
  | "pending"
  | "under_review"
  | "approved"
  | "refunded"
  | "rejected";

export interface RefundRequestRecord {
  id: string;
  order_id: string;
  display_order_id?: string;
  customer_name: string;
  customer_phone: string;
  customer_email?: string;
  shipping_address?: string;
  payment_method: string;
  payment_status: string;
  total_amount: number;
  paid_amount: number;
  razorpay_payment_id?: string;
  razorpay_order_id?: string;
  items: Array<{
    product_id?: string;
    name: string;
    quantity: number;
    price: number;
    image?: string;
  }>;
  upi_id: string;
  cancellation_reason?: string;
  status: RefundRequestStatus;
  admin_notes?: string;
  transaction_ref?: string;
  created_at: string;
  reviewed_at?: string;
}

let inMemoryRefundRequests: RefundRequestRecord[] = [];
let refundTableEnsured = false;

export async function ensureRefundRequestsTable(): Promise<void> {
  if (refundTableEnsured) return;
  try {
    await executeD1Query(`CREATE TABLE IF NOT EXISTS refund_requests (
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
    )`);
    refundTableEnsured = true;
  } catch (err) {
    console.warn("ensureRefundRequestsTable warning:", err);
  }
}

function parseItems(raw: any): RefundRequestRecord["items"] {
  let list: any[] = [];
  if (Array.isArray(raw)) list = raw;
  else if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      list = [];
    }
  }
  return list.map((it: any) => ({
    product_id: it.product_id || it.id,
    name: it.product_name || it.name || "Order Item",
    quantity: Number(it.quantity || 1),
    price: Number(it.unit_price ?? it.price ?? 0),
    image: it.image || it.poster_image,
  }));
}

function mapD1Row(row: any): RefundRequestRecord {
  return {
    id: row.id,
    order_id: row.order_id,
    display_order_id: row.display_order_id || row.order_id,
    customer_name: row.customer_name || "Customer",
    customer_phone: row.customer_phone || "",
    customer_email: row.customer_email || "",
    shipping_address: row.shipping_address || "",
    payment_method: row.payment_method || "Prepaid",
    payment_status: row.payment_status || "Completed",
    total_amount: Number(row.total_amount || 0),
    paid_amount: Number(row.paid_amount || 0),
    razorpay_payment_id: row.razorpay_payment_id || undefined,
    razorpay_order_id: row.razorpay_order_id || undefined,
    items: parseItems(row.items),
    upi_id: row.upi_id,
    cancellation_reason: row.cancellation_reason || "",
    status: (row.status || "pending") as RefundRequestStatus,
    admin_notes: row.admin_notes || "",
    transaction_ref: row.transaction_ref || "",
    created_at: row.created_at || new Date().toISOString(),
    reviewed_at: row.reviewed_at || undefined,
  };
}

export async function createRefundRequest(input: {
  order_id: string;
  upi_id: string;
  cancellation_reason?: string;
  customer_name?: string;
  customer_phone?: string;
  customer_email?: string;
  paid_amount?: number;
}): Promise<RefundRequestRecord> {
  await ensureRefundRequestsTable();

  const orderLookup = (input.order_id || "").trim();
  const erpOrder = await getOrderById(orderLookup);
  const resolvedOrderId = erpOrder?.id || orderLookup;
  const displayOrderId = erpOrder?.shopify_order_id || resolvedOrderId;

  // Check for existing active (non-rejected) refund request for this order
  try {
    const existingRows = await executeD1Query<any>(
      `SELECT * FROM refund_requests
       WHERE (order_id = ? OR display_order_id = ?) AND status != 'rejected'
       ORDER BY created_at DESC LIMIT 1`,
      [resolvedOrderId, displayOrderId]
    );
    if (existingRows && existingRows.length > 0) {
      return mapD1Row(existingRows[0]);
    }
  } catch {}

  const memExisting = inMemoryRefundRequests.find(
    (r) =>
      (r.order_id === resolvedOrderId || r.display_order_id === displayOrderId) &&
      r.status !== "rejected"
  );
  if (memExisting) return memExisting;

  const totalAmount = Number(erpOrder?.total_amount || input.paid_amount || 0);
  const paymentMethod = erpOrder?.payment_method || "Prepaid";
  const paymentStatus = erpOrder?.payment_status || "Completed";
  const isPaidFull =
    paymentStatus.toLowerCase() === "completed" ||
    paymentStatus.toLowerCase() === "paid" ||
    paymentStatus.toLowerCase() === "settled" ||
    paymentMethod.toLowerCase().includes("prepaid");
  const advancePaid = Number((erpOrder as any)?.advance_paid || 0);
  const computedPaidAmount =
    input.paid_amount && input.paid_amount > 0
      ? Number(input.paid_amount)
      : isPaidFull
      ? totalAmount
      : advancePaid > 0
      ? advancePaid
      : totalAmount;

  const items = parseItems(erpOrder?.items);
  const record: RefundRequestRecord = {
    id: `ref_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    order_id: resolvedOrderId,
    display_order_id: displayOrderId,
    customer_name: erpOrder?.customer_name || input.customer_name || "Customer",
    customer_phone: erpOrder?.customer_phone || input.customer_phone || "",
    customer_email: erpOrder?.guest_email || input.customer_email || "",
    shipping_address: erpOrder?.shipping_address || "",
    payment_method: paymentMethod,
    payment_status: paymentStatus,
    total_amount: totalAmount,
    paid_amount: computedPaidAmount,
    razorpay_payment_id: (erpOrder as any)?.razorpay_payment_id || undefined,
    razorpay_order_id: (erpOrder as any)?.razorpay_order_id || undefined,
    items,
    upi_id: input.upi_id.trim(),
    cancellation_reason: (input.cancellation_reason || "").trim(),
    status: "pending",
    admin_notes: "",
    transaction_ref: "",
    created_at: new Date().toISOString(),
  };

  inMemoryRefundRequests.unshift(record);

  try {
    await executeD1Query(
      `INSERT INTO refund_requests (
        id, order_id, display_order_id, customer_name, customer_phone, customer_email,
        shipping_address, payment_method, payment_status, total_amount, paid_amount,
        razorpay_payment_id, razorpay_order_id, items, upi_id, cancellation_reason,
        status, admin_notes, transaction_ref, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        record.id,
        record.order_id,
        record.display_order_id || record.order_id,
        record.customer_name,
        record.customer_phone,
        record.customer_email || "",
        record.shipping_address || "",
        record.payment_method,
        record.payment_status,
        record.total_amount,
        record.paid_amount,
        record.razorpay_payment_id || null,
        record.razorpay_order_id || null,
        JSON.stringify(record.items),
        record.upi_id,
        record.cancellation_reason || "",
        record.status,
        "",
        "",
        record.created_at,
      ]
    );
  } catch (err) {
    console.warn("D1 createRefundRequest error:", err);
  }

  return record;
}

export async function getRefundRequests(filters?: {
  orderIds?: string[];
  phone?: string;
  email?: string;
  status?: string;
}): Promise<RefundRequestRecord[]> {
  await ensureRefundRequestsTable();

  let records: RefundRequestRecord[] = [];
  try {
    const rows = await executeD1Query<any>(
      "SELECT * FROM refund_requests ORDER BY created_at DESC"
    );
    if (Array.isArray(rows)) {
      records = rows.map(mapD1Row);
    }
  } catch (err) {
    console.warn("D1 getRefundRequests error:", err);
  }

  const seenIds = new Set(records.map((r) => r.id));
  for (const mem of inMemoryRefundRequests) {
    if (!seenIds.has(mem.id)) {
      records.push(mem);
    }
  }

  return records.filter((r) => {
    if (filters?.status && filters.status !== "all" && r.status !== filters.status) {
      return false;
    }
    if (filters?.orderIds && filters.orderIds.length > 0) {
      const set = new Set(filters.orderIds.map((x) => x.toLowerCase()));
      const matchOrd =
        set.has((r.order_id || "").toLowerCase()) ||
        set.has((r.display_order_id || "").toLowerCase());
      if (!matchOrd) return false;
    }
    if (filters?.phone) {
      const targetLast10 = filters.phone.replace(/\D/g, "").slice(-10);
      const recLast10 = (r.customer_phone || "").replace(/\D/g, "").slice(-10);
      if (targetLast10 && recLast10 !== targetLast10) return false;
    }
    if (filters?.email) {
      if ((r.customer_email || "").toLowerCase().trim() !== filters.email.toLowerCase().trim()) {
        return false;
      }
    }
    return true;
  });
}

export async function updateRefundRequestStatus(
  id: string,
  updates: {
    status: RefundRequestStatus;
    admin_notes?: string;
    transaction_ref?: string;
  }
): Promise<RefundRequestRecord | null> {
  await ensureRefundRequestsTable();

  const reviewedAt = new Date().toISOString();
  let target: RefundRequestRecord | null = null;

  try {
    const rows = await executeD1Query<any>(
      "SELECT * FROM refund_requests WHERE id = ? LIMIT 1",
      [id]
    );
    if (rows && rows.length > 0) {
      target = mapD1Row(rows[0]);
    }
  } catch {}

  if (!target) {
    target = inMemoryRefundRequests.find((r) => r.id === id) || null;
  }
  if (!target) return null;

  const updated: RefundRequestRecord = {
    ...target,
    status: updates.status,
    admin_notes: updates.admin_notes !== undefined ? updates.admin_notes : target.admin_notes,
    transaction_ref:
      updates.transaction_ref !== undefined ? updates.transaction_ref : target.transaction_ref,
    reviewed_at: reviewedAt,
  };

  inMemoryRefundRequests = inMemoryRefundRequests.map((r) => (r.id === id ? updated : r));

  try {
    await executeD1Query(
      `UPDATE refund_requests
       SET status = ?,
           admin_notes = ?,
           transaction_ref = ?,
           reviewed_at = ?
       WHERE id = ?`,
      [
        updated.status,
        updated.admin_notes || "",
        updated.transaction_ref || "",
        reviewedAt,
        id,
      ]
    );
  } catch (err) {
    console.warn("D1 updateRefundRequestStatus error:", err);
  }

  // When admin marks refund request as refunded, mark the underlying order as Refunded everywhere
  if (updates.status === "refunded") {
    try {
      await updateERPOrder(updated.order_id, {
        payment_status: "Refunded",
        remittance_status: "Settled",
      });
    } catch {}
    try {
      updateStorefrontOrder(updated.order_id, {
        payment_status: "refunded" as any,
      });
    } catch {}
    try {
      await executeD1Query(
        `UPDATE orders
         SET payment_status = 'Refunded',
             remittance_status = 'Settled'
         WHERE id = ? OR shopify_order_id = ?`,
        [updated.order_id, updated.display_order_id || updated.order_id]
      );
    } catch {}
  }

  return updated;
}
