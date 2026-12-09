import { NextRequest, NextResponse } from "next/server";
import { executeD1Query } from "@/lib/d1";
import { sendAbandonedCartWhatsApp } from "@/lib/whatsappOrderConfirmation";
import { processOverdueAbandonedCarts } from "@/lib/abandonedCartService";
import { siteConfig } from "@/config/siteConfig";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    // Automatically trigger overdue 30-minute abandoned cart checks
    try {
      await processOverdueAbandonedCarts();
    } catch (e) {
      console.warn("Overdue cart auto-processor warning:", e);
    }

    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status") || "all";

    let query = "SELECT * FROM abandoned_checkouts ORDER BY created_at DESC LIMIT 100";
    let params: any[] = [];

    if (status !== "all") {
      query = "SELECT * FROM abandoned_checkouts WHERE status = ? ORDER BY created_at DESC LIMIT 100";
      params = [status];
    }

    const rows = (await executeD1Query<any>(query, params)) || [];

    const normalizeUtcIso = (val?: string): string => {
      if (!val) return new Date().toISOString();
      let s = String(val).trim();
      if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(s)) s = s.replace(" ", "T") + "Z";
      else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?$/.test(s)) s = s + "Z";
      const d = new Date(s);
      return isNaN(d.getTime()) ? String(val) : d.toISOString();
    };

    const DUMMY_PHONES = new Set(["9800000000", "0000000000", "1234567890", "9999999999", "9876543210"]);
    const isTestCart = (r: any) => {
      const name = String(r.customer_name || "").toLowerCase();
      const email = String(r.customer_email || "").toLowerCase();
      const digits = String(r.customer_phone || "").replace(/\D/g, "").slice(-10);
      if (DUMMY_PHONES.has(digits)) return true;
      if (/\b(test|dummy|demo|sample)\b/.test(name)) return true;
      if (email.includes("example.com") || email.startsWith("test@")) return true;
      return false;
    };

    // Fetch active non-cancelled orders to reconcile abandoned carts accurately
    const activeOrdersByPhone = new Map<string, { id: string; createdMs: number }>();
    try {
      const ordRows = await executeD1Query<{ id: string; customer_phone?: string; created_at?: string }>(
        `SELECT id, customer_phone, created_at FROM orders WHERE status != 'Cancelled' AND delivery_status != 'Cancelled'`
      );
      if (ordRows) {
        for (const o of ordRows) {
          const p10 = String(o.customer_phone || "").replace(/\D/g, "").slice(-10);
          if (!p10 || DUMMY_PHONES.has(p10)) continue;
          const ms = new Date(normalizeUtcIso(o.created_at)).getTime();
          const prev = activeOrdersByPhone.get(p10);
          if (!prev || ms > prev.createdMs) {
            activeOrdersByPhone.set(p10, { id: o.id, createdMs: ms });
          }
        }
      }
    } catch {}

    const seenAbandonedPhones = new Set<string>();
    const parsed: any[] = [];

    for (const r of rows) {
      if (isTestCart(r)) continue;
      let items = r.items;
      if (typeof items === "string") {
        try { items = JSON.parse(items); } catch { items = []; }
      }
      const p10 = String(r.customer_phone || "").replace(/\D/g, "").slice(-10);
      const createdAtIso = normalizeUtcIso(r.created_at);
      const updatedAtIso = normalizeUtcIso(r.updated_at || r.created_at);
      const cartMs = new Date(createdAtIso).getTime();

      let currentStatus = r.status;
      let recoveredOrderId = r.recovered_order_id;
      const matchingOrd = p10 ? activeOrdersByPhone.get(p10) : undefined;
      if (currentStatus === "abandoned" && matchingOrd && matchingOrd.createdMs >= cartMs - 5 * 60 * 1000) {
        currentStatus = "recovered";
        recoveredOrderId = matchingOrd.id;
        executeD1Query(
          `UPDATE abandoned_checkouts SET status = 'recovered', recovered_order_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
          [matchingOrd.id, r.id]
        ).catch(() => {});
      }

      if (status !== "all" && currentStatus !== status) continue;

      // Deduplicate active abandoned rows per normalized phone (keep newest, since sorted DESC)
      if (currentStatus === "abandoned" && p10) {
        if (seenAbandonedPhones.has(p10)) continue;
        seenAbandonedPhones.add(p10);
      }

      parsed.push({
        ...r,
        status: currentStatus,
        recovered_order_id: recoveredOrderId,
        created_at: createdAtIso,
        updated_at: updatedAtIso,
        last_whatsapp_sent_at: r.last_whatsapp_sent_at ? normalizeUtcIso(r.last_whatsapp_sent_at) : undefined,
        items: Array.isArray(items) ? items : [],
        total_amount: Number(r.total_amount) || 0,
        recovery_url: siteConfig.getRecoveryUrl(r.recovery_token),
      });
    }

    // Summary stats
    const totalCount = parsed.length;
    const abandonedCount = parsed.filter((p: any) => p.status === "abandoned").length;
    const recoveredCount = parsed.filter((p: any) => p.status === "recovered").length;
    const potentialRevenue = parsed
      .filter((p: any) => p.status === "abandoned")
      .reduce((sum: number, p: any) => sum + (Number(p.total_amount) || 0), 0);
    const recoveredRevenue = parsed
      .filter((p: any) => p.status === "recovered")
      .reduce((sum: number, p: any) => sum + (Number(p.total_amount) || 0), 0);

    return NextResponse.json({
      success: true,
      stats: {
        totalCount,
        abandonedCount,
        recoveredCount,
        potentialRevenue,
        recoveredRevenue,
        recoveryRate: totalCount > 0 ? Math.round((recoveredCount / totalCount) * 100) : 0,
      },
      checkouts: parsed,
    });
  } catch (err: any) {
    console.error("Error in admin abandoned checkouts GET:", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, action } = body;

    // Bulk broadcast reminder to all pending abandoned carts
    if (action === "remind_all") {
      const rows = (await executeD1Query<any>(
        "SELECT * FROM abandoned_checkouts WHERE status = 'abandoned' AND whatsapp_sent_count < 3 ORDER BY created_at DESC LIMIT 50"
      )) || [];

      let sentCount = 0;
      const now = new Date().toISOString();

      for (const row of rows) {
        // Skip if message was sent in the last 1 hour
        if (row.last_whatsapp_sent_at) {
          let s = String(row.last_whatsapp_sent_at).trim();
          if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(s)) s = s.replace(" ", "T") + "Z";
          const diffMs = Date.now() - new Date(s).getTime();
          if (diffMs < 60 * 60 * 1000) continue;
        }

        // Strict Order Protection: Check if customer already placed an order (normalized 10-digit match)
        const rawPhone = (row.customer_phone || "").replace(/\D/g, "");
        const phone10 = rawPhone.length > 10 ? rawPhone.slice(-10) : rawPhone;
        try {
          const existingOrders = phone10
            ? await executeD1Query<any>(
                `SELECT id FROM orders 
                 WHERE REPLACE(REPLACE(REPLACE(REPLACE(customer_phone, ' ', ''), '+', ''), '-', ''), '(', '') LIKE ? 
                   AND status != 'Cancelled' 
                   AND delivery_status != 'Cancelled'
                 LIMIT 1`,
                [`%${phone10}`]
              )
            : [];

          if (existingOrders && existingOrders.length > 0) {
            await executeD1Query(
              `UPDATE abandoned_checkouts 
               SET status = 'recovered', recovered_order_id = ?, updated_at = CURRENT_TIMESTAMP 
               WHERE id = ?`,
              [existingOrders[0].id, row.id]
            );
            continue; // Skip sending reminder
          }
        } catch (orderCheckErr) {}

        let items = row.items;
        if (typeof items === "string") {
          try { items = JSON.parse(items); } catch { items = []; }
        }

        const recoveryUrl = siteConfig.getRecoveryUrl(row.recovery_token);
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
          source: (row.source === "cart" ? "cart" : "checkout") as "checkout" | "cart",
        });

        if (sent) {
          sentCount++;
          await executeD1Query(
            `UPDATE abandoned_checkouts
             SET whatsapp_sent_count = whatsapp_sent_count + 1,
                 last_whatsapp_sent_at = ?
             WHERE id = ?`,
            [now, row.id]
          );
        }
      }

      return NextResponse.json({
        success: true,
        sentCount,
        message: sentCount > 0 ? `Sent recovery reminders to ${sentCount} customer${sentCount === 1 ? "" : "s"}!` : "All abandoned customers already received recent reminders.",
      });
    }

    if (!id) {
      return NextResponse.json({ success: false, error: "Missing abandoned checkout ID" }, { status: 400 });
    }

    const rows = await executeD1Query<any>(
      "SELECT * FROM abandoned_checkouts WHERE id = ? LIMIT 1",
      [id]
    );

    if (!rows || rows.length === 0) {
      return NextResponse.json({ success: false, error: "Abandoned checkout not found" }, { status: 404 });
    }

    const row = rows[0];

    // Check if this customer already completed an order
    const rawPhone = (row.customer_phone || "").replace(/\D/g, "");
    const phone10 = rawPhone.length > 10 ? rawPhone.slice(-10) : rawPhone;
    try {
      const existingOrders = phone10
        ? await executeD1Query<any>(
            `SELECT id FROM orders 
             WHERE REPLACE(REPLACE(REPLACE(REPLACE(customer_phone, ' ', ''), '+', ''), '-', ''), '(', '') LIKE ? 
               AND status != 'Cancelled' 
               AND delivery_status != 'Cancelled'
             ORDER BY created_at DESC 
             LIMIT 1`,
            [`%${phone10}`]
          )
        : [];

      if (existingOrders && existingOrders.length > 0) {
        await executeD1Query(
          `UPDATE abandoned_checkouts 
           SET status = 'recovered', recovered_order_id = ?, updated_at = CURRENT_TIMESTAMP 
           WHERE id = ?`,
          [existingOrders[0].id, id]
        );
        return NextResponse.json({
          success: false,
          error: `This customer already placed Order #${existingOrders[0].id.replace(/^#/, "")}! Marked as recovered.`,
          recovered: true,
        });
      }
    } catch (orderCheckErr) {}

    let items = row.items;
    if (typeof items === "string") {
      try { items = JSON.parse(items); } catch { items = []; }
    }

    const recoveryUrl = siteConfig.getRecoveryUrl(row.recovery_token);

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
      source: (row.source === "cart" ? "cart" : "checkout") as "checkout" | "cart",
    });

    const now = new Date().toISOString();
    await executeD1Query(
      `UPDATE abandoned_checkouts
       SET whatsapp_sent_count = whatsapp_sent_count + 1,
           last_whatsapp_sent_at = ?
       WHERE id = ?`,
      [now, id]
    );

    return NextResponse.json({
      success: true,
      message: sent ? "Recovery WhatsApp message sent via Cloud API!" : "WhatsApp recovery reminder logged & opened",
      sent: true,
      api_sent: Boolean(sent),
    });
  } catch (err: any) {
    console.error("Error in admin abandoned checkout POST:", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    const action = searchParams.get("action");

    if (action === "clear_recovered") {
      await executeD1Query(
        "DELETE FROM abandoned_checkouts WHERE status = 'recovered'"
      );
      return NextResponse.json({
        success: true,
        message: "All recovered cart sessions cleared from database",
      });
    }

    if (!id) {
      return NextResponse.json(
        { success: false, error: "Missing checkout ID" },
        { status: 400 }
      );
    }

    await executeD1Query(
      "DELETE FROM abandoned_checkouts WHERE id = ?",
      [id]
    );

    return NextResponse.json({
      success: true,
      message: "Cart session removed successfully",
    });
  } catch (err: any) {
    console.error("Error in admin abandoned checkout DELETE:", err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
