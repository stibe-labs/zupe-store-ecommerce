import { NextRequest, NextResponse } from "next/server";
import { getERPOrders, isOrderCancelled, isOrderRTO } from "@/lib/erpStore";
import { executeD1Query } from "@/lib/d1";

export const dynamic = "force-dynamic";
export const revalidate = 0;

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
  isTest?: boolean;
  recentOrders: {
    id: string;
    shopify_order_id: string;
    total_amount: number;
    delivery_status: string;
    created_at: string;
  }[];
}

const DUMMY_PHONES = new Set(["9800000000", "0000000000", "1234567890", "9999999999"]);

function normalizeIndianPhone10(phone?: string): string {
  const digits = (phone || "").replace(/\D/g, "");
  if (digits.length < 10) return "";
  return digits.slice(-10);
}

function formatIndianPhoneDisplay(phone?: string): string {
  const phone10 = normalizeIndianPhone10(phone);
  return phone10.length === 10 ? `+91 ${phone10}` : (phone || "").trim();
}

function isTestCustomerProfile(name?: string, email?: string, phoneDigits?: string): boolean {
  const n = (name || "").toLowerCase();
  const e = (email || "").toLowerCase();
  if (phoneDigits && DUMMY_PHONES.has(phoneDigits)) return true;
  if (/\b(test|dummy|demo|sample)\b/.test(n)) return true;
  if (e.includes("example.com") || e.startsWith("test@")) return true;
  return false;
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

    // Map customers by normalized 10-digit phone (excluding dummy numbers), email, or name, merging email <-> phone
    const customerMap = new Map<string, CustomerProfile & { _seenGroups: Set<string> }>();
    const emailToKey = new Map<string, string>();

    for (const ord of orders) {
      const rawPhoneDigits = normalizeIndianPhone10(ord.customer_phone);
      const isDummyPhone = Boolean(rawPhoneDigits && DUMMY_PHONES.has(rawPhoneDigits));
      const phoneDigits = isDummyPhone ? "" : rawPhoneDigits;
      const normEmail = (ord.guest_email || "").toLowerCase().trim();
      const validEmail = normEmail && !normEmail.includes("guest.") && !normEmail.includes("no-email");

      let key =
        phoneDigits ||
        (validEmail ? emailToKey.get(normEmail) || normEmail : "") ||
        (isDummyPhone ? `dummy_${(ord.customer_name || ord.id).toLowerCase().trim()}` : (ord.customer_name || "").toLowerCase().trim());
      if (!key) continue;

      // If this customer previously appeared with email-only key and now has a phone key, merge them!
      if (phoneDigits && validEmail) {
        const prevEmailKey = emailToKey.get(normEmail);
        if (prevEmailKey && prevEmailKey !== phoneDigits && customerMap.has(prevEmailKey)) {
          const emailOnlyProfile = customerMap.get(prevEmailKey)!;
          if (!customerMap.has(phoneDigits)) {
            emailOnlyProfile.id = `cust_${phoneDigits}`;
            emailOnlyProfile.phone = formatIndianPhoneDisplay(ord.customer_phone);
            customerMap.set(phoneDigits, emailOnlyProfile);
          } else {
            const target = customerMap.get(phoneDigits)!;
            target.ordersCount += emailOnlyProfile.ordersCount;
            target.totalSpend += emailOnlyProfile.totalSpend;
            target.rtoCount += emailOnlyProfile.rtoCount;
            target.recentOrders = [...target.recentOrders, ...emailOnlyProfile.recentOrders].slice(0, 5);
          }
          customerMap.delete(prevEmailKey);
        }
        emailToKey.set(normEmail, phoneDigits);
      } else if (validEmail && !emailToKey.has(normEmail)) {
        emailToKey.set(normEmail, key);
      }

      let profile = customerMap.get(key);
      const isRTO = isOrderRTO(ord);
      const isCancelled = isOrderCancelled(ord);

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
          email: ord.guest_email || "",
          phone: formatIndianPhoneDisplay(ord.customer_phone),
          city: city,
          shipping_address: ord.shipping_address || "",
          ordersCount: 0,
          totalSpend: 0,
          rtoCount: 0,
          rtoRate: 0,
          lastOrderDate: ord.created_at,
          isTest: isTestCustomerProfile(ord.customer_name, ord.guest_email, rawPhoneDigits),
          recentOrders: [],
          _seenGroups: new Set<string>(),
        };
        customerMap.set(key, profile);
      } else {
        if (!profile.phone && ord.customer_phone) profile.phone = formatIndianPhoneDisplay(ord.customer_phone);
        if (!profile.email && ord.guest_email) profile.email = ord.guest_email;
      }

      if (!isCancelled) {
        const groupId = ord.order_group_id?.trim();
        if (groupId) {
          if (!profile._seenGroups.has(groupId)) {
            profile._seenGroups.add(groupId);
            profile.ordersCount += 1;
          }
        } else {
          profile.ordersCount += 1;
        }
        profile.totalSpend += Number(ord.total_amount) || 0;
      }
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

    // Include registered users who haven't ordered yet (flagged cleanly; excluded from buyer LTV)
    for (const u of registeredUsers) {
      const rawPhoneDigits = normalizeIndianPhone10(u.phone);
      const isDummyPhone = Boolean(rawPhoneDigits && DUMMY_PHONES.has(rawPhoneDigits));
      const phoneDigits = isDummyPhone ? "" : rawPhoneDigits;
      const normEmail = (u.email || "").toLowerCase().trim();
      const key =
        phoneDigits ||
        (normEmail ? emailToKey.get(normEmail) || normEmail : "") ||
        (u.name || "").toLowerCase().trim();
      if (key && !customerMap.has(key)) {
        customerMap.set(key, {
          id: u.id || `cust_${key.replace(/[^a-z0-9]/g, "")}`,
          name: u.name || "Customer",
          email: u.email || "",
          phone: formatIndianPhoneDisplay(u.phone),
          city: "Registered User",
          shipping_address: "",
          ordersCount: 0,
          totalSpend: 0,
          rtoCount: 0,
          rtoRate: 0,
          lastOrderDate: u.created_at || "New",
          isTest: isTestCustomerProfile(u.name, u.email, rawPhoneDigits),
          recentOrders: [],
          _seenGroups: new Set<string>(),
        });
      }
    }

    // Strip internal helper field and exclude test profiles from main customer view
    const customers: CustomerProfile[] = Array.from(customerMap.values())
      .filter((c) => !c.isTest)
      .map(({ _seenGroups, ...c }) => ({
        ...c,
        rtoRate: c.ordersCount > 0 ? Math.round((c.rtoCount / c.ordersCount) * 100) : 0,
      }));

    // Sort by total spend descending
    customers.sort((a, b) => b.totalSpend - a.totalSpend);

    // Compute top metrics on real paying buyers (exclude 0-order users & test accounts from LTV/repeat rate)
    const activeBuyers = customers.filter((c) => c.ordersCount > 0);
    const totalCustomers = customers.length;
    const buyersCount = activeBuyers.length;
    const repeatCustomers = activeBuyers.filter((c) => c.ordersCount > 1).length;
    const repeatRate =
      buyersCount > 0 ? ((repeatCustomers / buyersCount) * 100).toFixed(1) : "0.0";
    const totalSpendAll = activeBuyers.reduce((sum, c) => sum + c.totalSpend, 0);
    const avgLtv = buyersCount > 0 ? Math.round(totalSpendAll / buyersCount) : 0;
    const cleanCustomers = activeBuyers.filter((c) => c.rtoCount === 0).length;
    const rtoRiskCustomers = activeBuyers.filter((c) => c.rtoRate > 25).length;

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
