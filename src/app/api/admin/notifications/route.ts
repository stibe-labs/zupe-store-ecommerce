import { NextResponse } from "next/server";
import { getERPOrders } from "@/lib/erpStore";
import { getShiprocketWalletBalance } from "@/lib/shiprocketService";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [orders, wallet] = await Promise.all([
      getERPOrders(),
      getShiprocketWalletBalance().catch(() => ({
        success: false,
        balance: null,
        lowBalance: false,
        threshold: 300,
      })),
    ]);

    const alerts: {
      id: string;
      title: string;
      description: string;
      time: string;
      href: string;
      type: "wallet" | "ndr" | "whatsapp" | "order";
    }[] = [];

    if (wallet.lowBalance && wallet.balance !== null) {
      alerts.push({
        id: "sr-wallet-low",
        title: `Shiprocket Wallet Low (₹${wallet.balance.toFixed(0)})`,
        description: `Balance is below ₹${wallet.threshold}. Recharge Shiprocket wallet to avoid AWB failures.`,
        time: "Live",
        href: "/admin/settings",
        type: "wallet",
      });
    }

    const pendingWa = orders.filter((o) => o.whatsapp_confirm_status === "pending_whatsapp").length;
    if (pendingWa > 0) {
      alerts.push({
        id: "pending-wa",
        title: `${pendingWa} Order${pendingWa > 1 ? "s" : ""} Awaiting WhatsApp Confirm`,
        description: "Review pending COD orders on the Orders page.",
        time: "Active",
        href: "/admin/orders",
        type: "whatsapp",
      });
    }

    const ndrCount = orders.filter((o) => o.delivery_status === "NDR").length;
    if (ndrCount > 0) {
      alerts.push({
        id: "ndr-orders",
        title: `${ndrCount} NDR Shipment${ndrCount > 1 ? "s" : ""} Need Action`,
        description: "Follow up with customer/courier to prevent RTO.",
        time: "Action",
        href: "/admin/shipments",
        type: "ndr",
      });
    }

    return NextResponse.json({
      success: true,
      alerts,
      wallet,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, alerts: [], error: err?.message }, { status: 500 });
  }
}
