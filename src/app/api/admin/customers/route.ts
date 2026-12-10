import { NextRequest, NextResponse } from "next/server";
import { getERPOrders, ERPOrder } from "@/lib/erpStore";
import { executeD1Query } from "@/lib/d1";

export interface CustomerProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  shipping_address: string;
  ordersCount: number;
  totalSpend: number;
  rtoCount: number;
  rtoRate: number;
  lastOrderDate: string;
  recentOrders: {
    id: string;
    shopify_order_id: string;
    total_amount: number;
    delivery_status: string;
    created_at: string;
  }[];
}

export async function GET(req: NextRequest) {
  try {
    const orders = await getERPOrders();

    // Also fetch registered users if D1 is active
    let registeredUsers: any[] = [];
    try {
      const uRows = await executeD1Query("SELECT * FROM users");
      if (uRows && Array.isArray(uRows)) {
        registeredUsers = uRows;
      }
    } catch (err) {
      console.warn("D1 users query warning:", err);
    }

    const normalizePhone10 = (raw?: string): string => {
      const digits = (raw || "").replace(/\D/g, "");
      return digits.length >= 10 ? digits.slice(-10) : "";
    };

    const formatPhoneDisplay = (raw?: string): string => {
      const p10 = normalizePhone10(raw);
      return p10 ? `+91 ${p10}` : (raw || "").trim();
    };

    const isTestRecord = (name?: string, email?: string, phone?: string, isTest?: boolean): boolean => {
      if (isTest) return true;
      const n = (name || "").toLowerCase();
      const e = (email || "").toLowerCase();
      const p10 = normalizePhone10(phone);
      if (e.endsWith("@example.com") || e.includes(".test@")) return true;
      if (p10 === "9999999999" || p10 === "9876543210") return true;
      if (/\btest\b/.test(n) && !n.includes("latest")) return true;
      return false;
    };

    // Map customers by normalized 10-digit phone first, falling back to email
    const customerMap = new Map<string, CustomerProfile & { _purchaseKeys: Set<string> }>();

    for (const ord of orders) {
      if (isTestRecord(ord.customer_name, ord.guest_email, ord.customer_phone, ord.is_test)) {
        continue;
      }

      const p10 = normalizePhone10(ord.customer_phone);
      const cleanEmail = (ord.guest_email || "").toLowerCase().trim();
      const isSynthetic = cleanEmail.includes("@customer.");
      const key = p10 ? `ph_${p10}` : cleanEmail || (ord.customer_name || "").toLowerCase().trim();
      if (!key) continue;

      let profile = customerMap.get(key);
      const isRTO =
        ord.delivery_status === "RTO Delivered" ||
        ord.delivery_status === "RTO Initiated" ||
        ord.delivery_status === "RTO In Transit" ||
        ord.status === "Returned";

      // Attempt to extract city from address
      let city = "India";
      if (ord.shipping_address) {
        const parts = ord.shipping_address.split(",");
        if (parts.length >= 2) {
          city = parts.slice(-3, -1).join(", ").trim() || parts[parts.length - 1].trim();
        } else {
          city = ord.shipping_address.trim();
        }
      }

      if (!profile) {
        profile = {
          id: `cust_${key.replace(/[^a-z0-9]/g, "")}`,
          name: ord.customer_name,
          email: isSynthetic ? "" : ord.guest_email || "",
          phone: formatPhoneDisplay(ord.customer_phone),
          city: city,
          shipping_address: ord.shipping_address || "",
          ordersCount: 0,
          totalSpend: 0,
          rtoCount: 0,
          rtoRate: 0,
          lastOrderDate: ord.created_at,
          recentOrders: [],
          _purchaseKeys: new Set<string>(),
        };
        customerMap.set(key, profile);
      } else {
        if ((!profile.email || profile.email.includes("@customer.")) && cleanEmail && !isSynthetic) {
          profile.email = ord.guest_email || "";
        }
        if ((!profile.name || /^User\d{4}$|^Customer/i.test(profile.name)) && ord.customer_name) {
          profile.name = ord.customer_name;
        }
      }

      // Linked split orders share order_group_id and count as one purchase
      const purchaseKey = ord.order_group_id ? `grp_${ord.order_group_id}` : ord.id;
      if (!profile._purchaseKeys.has(purchaseKey)) {
        profile._purchaseKeys.add(purchaseKey);
        profile.ordersCount += 1;
      }
      profile.totalSpend += Number(ord.total_amount) || 0;
      if (isRTO) {
        profile.rtoCount += 1;
      }

      if (profile.recentOrders.length < 5) {
        profile.recentOrders.push({
          id: ord.id,
          shopify_order_id: ord.shopify_order_id,
          total_amount: Number(ord.total_amount) || 0,
          delivery_status: ord.delivery_status,
          created_at: ord.created_at,
        });
      }

      if (ord.created_at && (!profile.lastOrderDate || ord.created_at > profile.lastOrderDate)) {
        profile.lastOrderDate = ord.created_at;
      }
    }

    // Include registered users who haven't ordered yet (deduplicated by normalized phone)
    for (const u of registeredUsers) {
      if (isTestRecord(u.name, u.email, u.phone)) continue;
      const p10 = normalizePhone10(u.phone);
      const cleanEmail = (u.email || "").toLowerCase().trim();
      const key = p10 ? `ph_${p10}` : cleanEmail || (u.name || "").toLowerCase().trim();
      if (key && !customerMap.has(key)) {
        customerMap.set(key, {
          id: u.id || `cust_${key.replace(/[^a-z0-9]/g, "")}`,
          name: u.name || (p10 ? `User${p10.slice(-4)}` : "User"),
          email: cleanEmail.includes("@customer.") ? "" : u.email || "",
          phone: formatPhoneDisplay(u.phone),
          city: "Registered User",
          shipping_address: "",
          ordersCount: 0,
          totalSpend: 0,
          rtoCount: 0,
          rtoRate: 0,
          lastOrderDate: u.created_at || "New",
          recentOrders: [],
          _purchaseKeys: new Set<string>(),
        });
      }
    }

    const customers = Array.from(customerMap.values()).map(({ _purchaseKeys, ...c }) => ({
      ...c,
      rtoRate: c.ordersCount > 0 ? Math.round((c.rtoCount / c.ordersCount) * 100) : 0,
    }));

    // Sort by total spend descending
    customers.sort((a, b) => b.totalSpend - a.totalSpend);

    // Compute top metrics
    const totalCustomers = customers.length;
    const repeatCustomers = customers.filter((c) => c.ordersCount > 1).length;
    const repeatRate =
      totalCustomers > 0 ? ((repeatCustomers / totalCustomers) * 100).toFixed(1) : "0.0";
    const totalSpendAll = customers.reduce((sum, c) => sum + c.totalSpend, 0);
    const avgLtv = totalCustomers > 0 ? Math.round(totalSpendAll / totalCustomers) : 0;
    const cleanCustomers = customers.filter((c) => c.rtoCount === 0).length;
    const rtoRiskCustomers = customers.filter((c) => c.rtoRate > 25).length;

    return NextResponse.json({
      success: true,
      customers,
      metrics: {
        totalCustomers,
        repeatCustomers,
        repeatRate: Number(repeatRate),
        avgLtv,
        cleanCustomers,
        rtoRiskCustomers,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
