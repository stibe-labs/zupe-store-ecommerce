import { NextRequest, NextResponse } from "next/server";
import { getERPOrders } from "@/lib/erpStore";
import { executeD1Query } from "@/lib/d1";
import {
  extractIndianPhone10,
  isTestCustomerRecord,
  normalizeIndianPhone,
} from "@/lib/normalize";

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
  _purchaseGroups?: Set<string>;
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

    // Map customers by normalized 10-digit phone first, then email, merging duplicates & excluding test accounts
    const customerMap = new Map<string, CustomerProfile>();
    const emailToKey = new Map<string, string>();

    const resolveCustomerKey = (phone?: string | null, email?: string | null, name?: string | null) => {
      const d10 = extractIndianPhone10(phone);
      if (d10.length === 10) return `ph:${d10}`;
      const em = (email || "").trim().toLowerCase();
      if (em && !em.endsWith("@customer.zupestore.com")) {
        return emailToKey.get(em) || `em:${em}`;
      }
      const nm = (name || "").trim().toLowerCase();
      return nm ? `nm:${nm}` : "";
    };

    for (const ord of orders) {
      if (isTestCustomerRecord(ord)) continue;
      if ((ord.shopify_order_id || "").toUpperCase().startsWith("TEST-")) continue;

      const key = resolveCustomerKey(ord.customer_phone, ord.guest_email, ord.customer_name);
      if (!key) continue;

      const em = (ord.guest_email || "").trim().toLowerCase();
      if (em && !em.endsWith("@customer.zupestore.com")) {
        emailToKey.set(em, key);
      }

      let profile = customerMap.get(key);
      const isRTO =
        ord.delivery_status === "RTO Delivered" ||
        ord.delivery_status === "RTO Initiated" ||
        ord.delivery_status === "RTO In Transit" ||
        ord.status === "Returned";

      let city = "India";
      if (ord.shipping_address) {
        const parts = ord.shipping_address.split(",");
        if (parts.length >= 2) {
          city = parts.slice(-3, -1).join(", ").trim() || parts[parts.length - 1].trim();
        } else {
          city = ord.shipping_address.trim();
        }
      }

      const normPhone = normalizeIndianPhone(ord.customer_phone);

      if (!profile) {
        profile = {
          id: `cust_${key.replace(/[^a-z0-9]/g, "")}`,
          name: ord.customer_name,
          email: ord.guest_email || "",
          phone: normPhone,
          city,
          shipping_address: ord.shipping_address || "",
          ordersCount: 0,
          totalSpend: 0,
          rtoCount: 0,
          rtoRate: 0,
          lastOrderDate: ord.created_at,
          recentOrders: [],
          _purchaseGroups: new Set<string>(),
        };
        customerMap.set(key, profile);
      } else {
        if ((!profile.phone || profile.phone.length < 10) && normPhone) profile.phone = normPhone;
        if ((!profile.city || profile.city === "Registered User" || profile.city === "India") && city) {
          profile.city = city;
        }
        if (
          (!profile.email || profile.email.endsWith("@customer.zupestore.com")) &&
          ord.guest_email &&
          !ord.guest_email.endsWith("@customer.zupestore.com")
        ) {
          profile.email = ord.guest_email;
        }
      }

      // Count linked split orders (same order_group_id) as one purchase
      const purchaseKey = ord.order_group_id ? `grp:${ord.order_group_id}` : `ord:${ord.id}`;
      profile._purchaseGroups!.add(purchaseKey);
      profile.ordersCount = profile._purchaseGroups!.size;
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

    // Merge registered users who haven't ordered yet (deduplicated by normalized phone / email)
    for (const u of registeredUsers) {
      if (isTestCustomerRecord(u)) continue;
      const key = resolveCustomerKey(u.phone, u.email, u.name);
      if (!key) continue;

      const uEm = (u.email || "").trim().toLowerCase();
      if (uEm && emailToKey.has(uEm)) continue; // already merged via phone

      if (!customerMap.has(key)) {
        customerMap.set(key, {
          id: u.id || `cust_${key.replace(/[^a-z0-9]/g, "")}`,
          name: u.name || "Customer",
          email: u.email || "",
          phone: normalizeIndianPhone(u.phone),
          city: "Registered User",
          shipping_address: "",
          ordersCount: 0,
          totalSpend: 0,
          rtoCount: 0,
          rtoRate: 0,
          lastOrderDate: u.created_at || "New",
          recentOrders: [],
        });
      }
    }

    const customers = Array.from(customerMap.values()).map(({ _purchaseGroups, ...c }) => ({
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
