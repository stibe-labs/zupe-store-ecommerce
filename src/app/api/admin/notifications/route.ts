import { NextResponse } from "next/server";
import { getERPOrders, getSettings } from "@/lib/erpStore";
import { fetchShiprocketWalletBalance } from "@/lib/shiprocketService";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function formatRelativeTime(dateStr?: string): string {
  if (!dateStr) return "Recent";
  const d = new Date(dateStr.includes("T") ? dateStr : dateStr.replace(" ", "T") + "Z");
  if (isNaN(d.getTime())) return "Recent";
  const diffMin = Math.max(0, Math.floor((Date.now() - d.getTime()) / 60000));
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

export async function GET() {
  try {
    const [orders, settings, walletBalance] = await Promise.all([
      getERPOrders(),
      getSettings(),
      fetchShiprocketWalletBalance().catch(() => null),
    ]);

    const walletThreshold = Number((settings as any)?.charges?.shiprocketWalletMin ?? 300);
    const isWalletLow = walletBalance !== null && walletBalance < walletThreshold;

    const alerts: Array<{
      id: string;
      type: "wallet" | "ndr" | "pickup_exception" | "new_order";
      title: string;
      description: string;
      time: string;
      href: string;
    }> = [];

    if (isWalletLow) {
      alerts.push({
        id: "sr-wallet-low",
        type: "wallet",
        title: "Shiprocket Wallet Low",
        description: `Balance is ₹${walletBalance?.toFixed(2)} (below ₹${walletThreshold} threshold). Recharge to avoid pickup holds.`,
        time: "Live",
        href: "/admin/settings",
      });
    }

    for (const ord of orders) {
      const ds = (ord.delivery_status || "").toLowerCase();
      const ndr = (ord.ndr_status || "").toLowerCase();
      const orderNum = ord.shopify_order_id || ord.id;

      if (ds === "ndr") {
        alerts.push({
          id: `ndr-${ord.id}`,
          type: "ndr",
          title: `NDR Alert: ${orderNum}`,
          description: `${ord.customer_name} • AWB ${ord.shiprocket_awb || "Pending"}${
            ord.ndr_status && ord.ndr_status !== "None" ? ` (${ord.ndr_status})` : ""
          }`,
          time: formatRelativeTime(ord.created_at),
          href: `/admin/orders?search=${encodeURIComponent(orderNum)}`,
        });
      } else if (ds.includes("exception") || ndr.includes("exception")) {
        alerts.push({
          id: `exc-${ord.id}`,
          type: "pickup_exception",
          title: `Pickup Exception: ${orderNum}`,
          description: `${ord.customer_name} • ${ord.courier_partner || "Courier"} reported a pickup exception.`,
          time: formatRelativeTime(ord.created_at),
          href: `/admin/shipments`,
        });
      }
    }

    // Recent active orders (last 48h, max 3)
    const nowMs = Date.now();
    const recentOrders = orders
      .filter((o) => {
        if ((o.delivery_status || "") === "Cancelled" || o.status === "Cancelled") return false;
        const d = new Date(
          (o.created_at || "").includes("T")
            ? o.created_at
            : (o.created_at || "").replace(" ", "T") + "Z"
        );
        return !isNaN(d.getTime()) && nowMs - d.getTime() <= 48 * 3600 * 1000;
      })
      .slice(0, 3);

    for (const ord of recentOrders) {
      const orderNum = ord.shopify_order_id || ord.id;
      const firstItem = ord.items?.[0]?.product_name || "Order item";
      alerts.push({
        id: `ord-${ord.id}`,
        type: "new_order",
        title: `New Order ${orderNum}`,
        description: `${ord.customer_name} • ₹${Number(ord.total_amount || 0).toLocaleString("en-IN")} (${firstItem})`,
        time: formatRelativeTime(ord.created_at),
        href: `/admin/orders?search=${encodeURIComponent(orderNum)}`,
      });
    }

    return NextResponse.json({
      success: true,
      alerts,
      walletBalance,
      walletThreshold,
      isWalletLow,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, alerts: [], error: err.message }, { status: 500 });
  }
}
