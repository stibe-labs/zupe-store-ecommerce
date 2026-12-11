import { executeD1Query } from "@/lib/d1";
import { sendAbandonedCartWhatsApp } from "@/lib/whatsappOrderConfirmation";
import { parseUtcMs } from "@/lib/erpStore";
import { siteConfig } from "@/config/siteConfig";

/**
 * Marks any open abandoned checkouts matching a customer's 10-digit phone suffix as recovered.
 * Handles +91, 91, 0-prefixed 11-digit, and 10-digit formats uniformly.
 */
export async function markAbandonedCartsRecoveredByPhone(
  phone?: string | null,
  orderId?: string | null
): Promise<void> {
  const rawDigits = (phone || "").replace(/\D/g, "");
  const last10 = rawDigits.slice(-10);
  if (last10.length < 10 || !orderId) return;

  try {
    const norm91 = `91${last10}`;
    const nowIso = new Date().toISOString();
    await executeD1Query(
      `UPDATE abandoned_checkouts
       SET status = 'recovered', recovered_order_id = ?, updated_at = ?
       WHERE status = 'abandoned'
         AND (customer_phone = ? OR customer_phone = ? OR customer_phone LIKE ?)`,
      [orderId, nowIso, norm91, last10, `%${last10}`]
    );
  } catch (err) {
    console.warn("Error marking abandoned checkout as recovered:", err);
  }
}

/**
 * Reconciles open abandoned checkouts against non-cancelled orders in D1 using UTC timestamps.
 */
export async function reconcileAbandonedCheckoutsWithOrders(): Promise<void> {
  try {
    const orderPhones =
      (await executeD1Query<{ customer_phone?: string; id: string; created_at?: string }>(
        "SELECT id, customer_phone, created_at FROM orders WHERE status != 'Cancelled'"
      )) || [];
    const orderPhoneMap = new Map<string, { id: string; createdMs: number }>();
    for (const op of orderPhones) {
      const p10 = (op.customer_phone || "").replace(/\D/g, "").slice(-10);
      if (p10.length < 10) continue;
      const ms = parseUtcMs(op.created_at) || 0;
      const prev = orderPhoneMap.get(p10);
      if (!prev || ms > prev.createdMs) {
        orderPhoneMap.set(p10, { id: op.id, createdMs: ms });
      }
    }

    const openCarts =
      (await executeD1Query<{ id: string; customer_phone?: string; created_at?: string }>(
        "SELECT id, customer_phone, created_at FROM abandoned_checkouts WHERE status = 'abandoned'"
      )) || [];
    const nowIso = new Date().toISOString();
    for (const c of openCarts) {
      const p10 = (c.customer_phone || "").replace(/\D/g, "").slice(-10);
      if (p10.length < 10) continue;
      const match = orderPhoneMap.get(p10);
      const cartMs = parseUtcMs(c.created_at) || 0;
      if (match && (!match.createdMs || !cartMs || match.createdMs >= cartMs - 5 * 60 * 1000)) {
        await executeD1Query(
          "UPDATE abandoned_checkouts SET status = 'recovered', recovered_order_id = ?, updated_at = ? WHERE id = ?",
          [match.id, nowIso, c.id]
        );
      }
    }
  } catch (reconcileErr) {
    console.warn("Abandoned checkout reconcile warning:", reconcileErr);
  }
}

/**
 * Checks for any abandoned carts that:
 * 1. Have status = 'abandoned'
 * 2. Have whatsapp_sent_count = 0
 * 3. Were created at least 30 minutes ago (1800 seconds)
 *
 * Reconciles with completed orders first, then sends personalized WhatsApp reminders.
 */
export async function processOverdueAbandonedCarts(): Promise<number> {
  let dispatchedCount = 0;
  try {
    await reconcileAbandonedCheckoutsWithOrders();

    const overdue = await executeD1Query<any>(
      `SELECT * FROM abandoned_checkouts 
       WHERE status = 'abandoned' 
         AND whatsapp_sent_count = 0 
         AND (strftime('%s', 'now') - strftime('%s', created_at)) >= 1800
       ORDER BY created_at ASC
       LIMIT 25`
    );

    if (overdue && overdue.length > 0) {
      const nowIso = new Date().toISOString();
      for (const row of overdue) {
        let items = row.items;
        if (typeof items === "string") {
          try {
            items = JSON.parse(items);
          } catch {
            items = [];
          }
        }

        const recoveryUrl = siteConfig.getRecoveryUrl(row.recovery_token);
        const source = (row.source === "checkout" ? "checkout" : "cart") as "checkout" | "cart";

        const sent = await sendAbandonedCartWhatsApp({
          customerName: row.customer_name || "",
          customerPhone: row.customer_phone,
          items: (items || []).map((it: any) => ({
            name: it.name || it.product_name || "Cart Product",
            quantity: Number(it.quantity || 1),
            price: Number(it.price || it.unit_price || 0),
          })),
          totalAmount: Number(row.total_amount) || 0,
          recoveryUrl,
          source,
        });

        if (sent) {
          dispatchedCount++;
          await executeD1Query(
            `UPDATE abandoned_checkouts 
             SET whatsapp_sent_count = whatsapp_sent_count + 1, 
                 last_whatsapp_sent_at = ? 
             WHERE id = ?`,
            [nowIso, row.id]
          );
        }
      }
    }
  } catch (e) {
    console.warn("[30m Abandoned Cart Auto-Check] Error:", e);
  }
  return dispatchedCount;
}
