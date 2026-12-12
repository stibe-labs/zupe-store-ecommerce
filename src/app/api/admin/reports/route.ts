import { NextRequest, NextResponse } from "next/server";
import {
  getERPOrders,
  getExpenses,
  getSuppliers,
  getRTOLedger,
  getRemittances,
  isCodPaymentMethod,
  isVerifiedCodRemitted,
  normalizePaymentMethod,
  isAwaitingWhatsApp,
  isOrderCancelled,
  isOrderRTO,
  isOrderDelivered,
  isPLOverheadExpense,
  isCashFlowOnlyExpense,
  normalizeCourierName,
  extractISTDateStr,
  parseOrderTimestampMs,
} from "@/lib/erpStore";
import { executeD1Query } from "@/lib/d1";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: NextRequest) {
  try {
    const [orders, expenses, suppliers, ledger, remittances] = await Promise.all([
      getERPOrders(),
      getExpenses(),
      getSuppliers(),
      getRTOLedger(),
      getRemittances(),
    ]);
    const validBatchIds = new Set(remittances.map((r) => r.id));

    // =========================================================
    // HELPER: Determine order fulfillment status
    // =========================================================
    const isOrderDispatched = (ord: any) => !isOrderCancelled(ord) && !isAwaitingWhatsApp(ord);

    // Helper to format date into "Month Year" in IST (e.g., "December 2026")
    const getPeriodKey = (dateStr?: string) => {
      const istDate = extractISTDateStr(dateStr);
      if (!istDate) return "Unknown";
      const ms = parseOrderTimestampMs(istDate);
      if (isNaN(ms)) return "Unknown";
      return new Date(ms + 330 * 60 * 1000).toLocaleDateString("en-US", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      });
    };

    // =========================================================
    // 1. MONTHLY P&L (Delivered-Only Realized Revenue & Costs)
    //
    // Revenue = Delivered orders' selling price ONLY
    // COGS = Delivered orders' product cost ONLY (RTO cost recovered via supplier credit)
    // Shipping = ALL dispatched orders (including those that become RTO)
    // RTO Charges = Additional reverse freight surcharge
    // =========================================================
    const monthlyMap = new Map<
      string,
      {
        period: string;
        grossSales: number;
        cogs: number;
        shipping: number;
        rtoCharges: number;
        adSpend: number;
        other: number;
        netProfit: number;
        margin: string;
        // Extended fields for dashboard analytics
        totalOrders: number;
        deliveredOrders: number;
        rtoOrders: number;
        totalProductInvoice: number;
        newSupplierCredit: number;
      }
    >();

    // Aggregate orders into months using delivered-only formula
    for (const ord of orders) {
      const period = getPeriodKey(ord.created_at);
      if (!monthlyMap.has(period)) {
        monthlyMap.set(period, {
          period,
          grossSales: 0,
          cogs: 0,
          shipping: 0,
          rtoCharges: 0,
          adSpend: 0,
          other: 0,
          netProfit: 0,
          margin: "0.0%",
          totalOrders: 0,
          deliveredOrders: 0,
          rtoOrders: 0,
          totalProductInvoice: 0,
          newSupplierCredit: 0,
        });
      }
      const p = monthlyMap.get(period)!;

      p.totalOrders += 1;

      // Revenue: ONLY count delivered orders (RTO orders earned ₹0)
      if (isOrderDelivered(ord)) {
        p.grossSales += Number(ord.total_amount) || 0;
        p.deliveredOrders += 1;
      }

      // COGS: ONLY deduct product cost for delivered orders
      // RTO product cost is recovered via supplier credit, not a loss
      if (isOrderDelivered(ord)) {
        p.cogs += Number(ord.product_cost) || 0;
      }

      // Track total product invoice (confirmed/dispatched orders paid to supplier upfront)
      if (isOrderDispatched(ord)) {
        p.totalProductInvoice += Number(ord.product_cost) || 0;
      }

      // Track RTO supplier credit earned
      if (isOrderRTO(ord)) {
        p.rtoOrders += 1;
        p.newSupplierCredit += Number(ord.product_cost) || 0;
      }

      // Shipping: ALL dispatched orders pay forward shipping
      if (isOrderDispatched(ord)) {
        p.shipping += Number(ord.shipping_cost) || 0;
      }

      // RTO reverse freight: additional charge on RTO orders
      p.rtoCharges += Number(ord.rto_shipping_charge) || 0;
    }

    // Allocate expenses into months
    for (const exp of expenses) {
      const period = getPeriodKey(exp.date);
      if (!monthlyMap.has(period)) {
        monthlyMap.set(period, {
          period,
          grossSales: 0,
          cogs: 0,
          shipping: 0,
          rtoCharges: 0,
          adSpend: 0,
          other: 0,
          netProfit: 0,
          margin: "0.0%",
          totalOrders: 0,
          deliveredOrders: 0,
          rtoOrders: 0,
          totalProductInvoice: 0,
          newSupplierCredit: 0,
        });
      }
      const p = monthlyMap.get(period)!;
      if (exp.category === "Meta Ads") {
        p.adSpend += Number(exp.amount) || 0;
      } else if (isPLOverheadExpense(exp.category)) {
        p.other += Number(exp.amount) || 0;
      }
    }

    // Finalize P&L rows with delivered-only realized profit formula
    const plData = Array.from(monthlyMap.values()).map((row) => {
      // Net Profit = Delivered Revenue - Delivered COGS - ALL Shipping - RTO Charges - Ad Spend - Overheads
      const net = row.grossSales - row.cogs - row.shipping - row.rtoCharges - row.adSpend - row.other;
      const margin = row.grossSales > 0 ? ((net / row.grossSales) * 100).toFixed(1) + "%" : "0.0%";
      return {
        ...row,
        netProfit: net,
        margin,
      };
    });

    // =========================================================
    // 2. PRODUCT-WISE PROFITABILITY (Using Actual COGS + Shipping + Extra/Fees + Product Ad Spend)
    // =========================================================
    const catalogSkuByKey = new Map<string, string>();
    const productAdSpendMap = new Map<string, number>();

    try {
      const prodRows = await executeD1Query<{ id: string; name: string; sku?: string }>(
        "SELECT id, name, sku FROM products"
      );
      if (prodRows) {
        for (const p of prodRows) {
          const sku = (p.sku || "").trim();
          if (sku) {
            if (p.id) catalogSkuByKey.set(p.id.toLowerCase(), sku);
            if (p.name) catalogSkuByKey.set(p.name.toLowerCase().trim(), sku);
          }
        }
      }
    } catch {}

    // Direct Meta Ads expenses linked to a product
    for (const exp of expenses) {
      if (exp.category === "Meta Ads" && (exp.product_name || exp.product_id)) {
        const key = (exp.product_name || exp.product_id || "").toLowerCase().trim();
        if (key) {
          productAdSpendMap.set(key, (productAdSpendMap.get(key) || 0) + (Number(exp.amount) || 0));
        }
      }
    }

    // Synced Meta campaigns auto-attributed to products
    try {
      const adRows = await executeD1Query<{ product_id?: string; product_name?: string; spend: number }>(
        "SELECT product_id, product_name, spend FROM meta_ad_spend WHERE product_name IS NOT NULL OR product_id IS NOT NULL"
      );
      if (adRows) {
        for (const ad of adRows) {
          const key = (ad.product_name || ad.product_id || "").toLowerCase().trim();
          if (key) {
            productAdSpendMap.set(key, (productAdSpendMap.get(key) || 0) + (Number(ad.spend) || 0));
          }
        }
      }
    } catch {}

    const productStats = new Map<
      string,
      {
        name: string;
        sku: string;
        orders: number;
        deliveredOrders: number;
        revenue: number;
        cogs: number;
        shipping: number;
        extraAndFees: number;
        adSpend: number;
        netProfit: number;
        rtoCount: number;
        rtoRate: string;
        supplierCreditEarned: number;
      }
    >();

    for (const ord of orders) {
      if (isOrderCancelled(ord)) continue;
      const delivered = isOrderDelivered(ord);
      const rto = isOrderRTO(ord);
      const dispatched = isOrderDispatched(ord);

      const items =
        ord.items && ord.items.length > 0
          ? ord.items
          : [{ product_name: "Store Product", quantity: 1, unit_price: ord.total_amount }];

      // Calculate order total for proportional shipping/fee allocation
      const orderTotal = items.reduce(
        (sum: number, it: any) => sum + (Number(it.unit_price) || 0) * (it.quantity || 1),
        0
      );
      const orderShipping = Number(ord.shipping_cost) || 0;
      const orderRTOCharge = Number(ord.rto_shipping_charge) || 0;
      const orderProductCost = Number(ord.product_cost) || 0;
      const orderExtraAndFees =
        (Number(ord.extra_cost) || 0) +
        (Number(ord.gateway_fee) || 0) +
        (Number(ord.gateway_tax) || 0);

      for (const it of items) {
        const pName = it.product_name || (it as any).name || "General Product";
        const key = pName.toLowerCase().trim();
        const pidKey = (it.product_id || "").toLowerCase().trim();
        const qty = Number(it.quantity) || 1;
        const itemRev = (Number(it.unit_price) || 0) * qty;

        if (!productStats.has(key)) {
          const matchedSku =
            catalogSkuByKey.get(key) ||
            (pidKey ? catalogSkuByKey.get(pidKey) : undefined) ||
            (it as any).sku ||
            `VL-${key.substring(0, 4).toUpperCase()}-01`;
          const directAds = Math.round(
            (productAdSpendMap.get(key) || 0) + (pidKey && pidKey !== key ? productAdSpendMap.get(pidKey) || 0 : 0)
          );
          productStats.set(key, {
            name: pName,
            sku: matchedSku,
            orders: 0,
            deliveredOrders: 0,
            revenue: 0,
            cogs: 0,
            shipping: 0,
            extraAndFees: 0,
            adSpend: directAds,
            netProfit: -directAds,
            rtoCount: 0,
            rtoRate: "0.0%",
            supplierCreditEarned: 0,
          });
        }

        const stat = productStats.get(key)!;
        stat.orders += qty;

        // Proportional allocation of shared order-level costs to each item
        const revenueShare = orderTotal > 0 ? itemRev / orderTotal : 1 / items.length;
        const itemCostShare = Math.round(orderProductCost * revenueShare);
        const itemShippingShare = Math.round(orderShipping * revenueShare);
        const itemRTOChargeShare = Math.round(orderRTOCharge * revenueShare);
        const itemFeeShare = Math.round(orderExtraAndFees * revenueShare);

        // Revenue & COGS: Only for delivered orders
        if (delivered) {
          stat.deliveredOrders += qty;
          stat.revenue += itemRev;
          stat.cogs += itemCostShare;
          stat.extraAndFees += itemFeeShare;
          stat.netProfit += itemRev - itemCostShare - itemShippingShare - itemFeeShare;
        } else if (rto) {
          // RTO: Loss = forward shipping + reverse freight + gateway fee (inventory restocked)
          stat.extraAndFees += itemFeeShare;
          stat.netProfit -= (itemShippingShare + itemRTOChargeShare + itemFeeShare);
          stat.supplierCreditEarned += itemCostShare;
        }

        // Shipping is paid for ALL dispatched orders
        if (dispatched) {
          stat.shipping += itemShippingShare;
        }

        if (rto) {
          stat.rtoCount += 1;
        }
      }
    }

    const productData = Array.from(productStats.values()).map((p) => ({
      ...p,
      rtoRate: p.orders > 0 ? ((p.rtoCount / p.orders) * 100).toFixed(1) + "%" : "0.0%",
    }));

    // =========================================================
    // 3. RTO DIAGNOSTICS & COURIER ANALYSIS
    // =========================================================
    const rtoOrders = orders.filter(
      (o) =>
        o.delivery_status === "RTO Delivered" ||
        o.delivery_status === "RTO Initiated" ||
        o.status === "Returned"
    );

    // Reason frequency
    const reasonsMap: Record<string, number> = {};
    for (const ord of rtoOrders) {
      const r = ord.ndr_status && ord.ndr_status !== "None" ? ord.ndr_status : "Customer Refused at Doorstep";
      reasonsMap[r] = (reasonsMap[r] || 0) + 1;
    }

    let topReason = rtoOrders.length > 0 ? "Customer Refused at Doorstep" : "No RTO yet";
    let topReasonCount = 0;
    for (const [r, cnt] of Object.entries(reasonsMap)) {
      if (cnt > topReasonCount) {
        topReason = r;
        topReasonCount = cnt;
      }
    }
    const reasonPercent = rtoOrders.length > 0 ? Math.round((topReasonCount / rtoOrders.length) * 100) : 0;

    // Best delivering partner (normalized courier partner names)
    const courierDelivered: Record<string, { total: number; delivered: number; rto: number }> = {};
    for (const ord of orders) {
      const c = normalizeCourierName(ord.courier_partner);
      if (!c) continue;
      if (!courierDelivered[c]) courierDelivered[c] = { total: 0, delivered: 0, rto: 0 };
      courierDelivered[c].total += 1;
      if (ord.delivery_status === "Delivered") {
        courierDelivered[c].delivered += 1;
      }
      if (isOrderRTO(ord)) {
        courierDelivered[c].rto += 1;
      }
    }

    let bestCourier = "No dispatches yet";
    let bestCourierRate = 0;
    for (const [c, data] of Object.entries(courierDelivered)) {
      const rate = data.total > 0 ? (data.delivered / data.total) * 100 : 0;
      if (rate >= bestCourierRate) {
        bestCourierRate = rate;
        bestCourier = c;
      }
    }

    // Recovery / restock rate from actual RTO orders & supplier credits
    const totalCreditsAdded = suppliers.reduce((sum, s) => sum + Number(s.total_credits_added || 0), 0);
    const totalRTOProductValue = rtoOrders.reduce((sum, o) => sum + Number(o.product_cost || 0), 0);
    const restockedRtoCount = rtoOrders.filter(
      (o) => o.rto_status === "Inventory Restocked" || o.rto_status === "Supplier Credited" || o.delivery_status === "RTO Delivered"
    ).length;
    const recoveryRate =
      rtoOrders.length === 0
        ? 0
        : totalCreditsAdded > 0 && totalRTOProductValue > 0
        ? Math.min(100, Math.round((totalCreditsAdded / totalRTOProductValue) * 100))
        : Math.round((restockedRtoCount / rtoOrders.length) * 100);

    const courierBreakdown = Object.entries(courierDelivered).map(([courier, data]) => {
      const rate = data.total > 0 ? ((data.delivered / data.total) * 100).toFixed(1) + "%" : "0.0%";
      return {
        courier,
        total: data.total,
        delivered: data.delivered,
        rto: data.rto,
        rate,
      };
    });

    const reasonsList = Object.entries(reasonsMap).map(([reason, count]) => ({
      reason,
      count,
      percentage: rtoOrders.length > 0 ? `${Math.round((count / rtoOrders.length) * 100)}%` : "0%",
    }));

    // =========================================================
    // 4. SUMMARY KPIs (Delivered-Only Method)
    // =========================================================
    const deliveredOrders = orders.filter(isOrderDelivered);
    const dispatchedOrders = orders.filter(isOrderDispatched);

    // Revenue = Delivered orders only
    const totalRevenue = deliveredOrders.reduce((sum, o) => sum + (Number(o.total_amount) || 0), 0);
    // COGS = Delivered orders' product cost only
    const totalDeliveredCOGS = deliveredOrders.reduce((sum, o) => sum + (Number(o.product_cost) || 0), 0);
    // Shipping = ALL dispatched orders
    const totalShipping = dispatchedOrders.reduce((sum, o) => sum + (Number(o.shipping_cost) || 0), 0);
    // RTO reverse freight charges
    const totalRTOCharges = orders.reduce((sum, o) => sum + (Number(o.rto_shipping_charge) || 0), 0);
    // Razorpay / gateway fees across dispatched orders
    const totalGatewayFees = dispatchedOrders.reduce(
      (sum, o) => sum + (Number(o.gateway_fee) || 0) + (Number(o.gateway_tax) || 0),
      0
    );

    // Expenses (only genuine operating overhead enters P&L; transfers/inventory/shipping expenses stay Cash Flow only)
    const metaExpenses = expenses.filter((e) => e.category === "Meta Ads");
    const otherExpenses = expenses.filter((e) => isPLOverheadExpense(e.category));
    const totalAdSpend = metaExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const totalOtherExpenses = otherExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

    const manualProductOutflow = expenses
      .filter((e) => e.category === "Product cost" || e.category === "Inventory / Supplier payment")
      .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const manualShippingOutflow = expenses
      .filter((e) => e.category === "Shiprocket/shipping")
      .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const manualRtoOutflow = expenses
      .filter((e) => e.category === "RTO charges")
      .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const otherCashOnlyExpenses = expenses
      .filter((e) => e.category === "Transfer (wallet / ad-account top-up)" || e.category === "Owner withdrawal")
      .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

    // Net Profit = Delivered Revenue - Delivered COGS - ALL Shipping - RTO Charges - Gateway Fees - Ads - Overheads
    const totalNetProfit =
      totalRevenue -
      totalDeliveredCOGS -
      totalShipping -
      totalRTOCharges -
      totalGatewayFees -
      totalAdSpend -
      totalOtherExpenses;
    const avgMargin = totalRevenue > 0 ? ((totalNetProfit / totalRevenue) * 100).toFixed(1) + "%" : "0.0%";

    // ROAS & CPA
    const overallROAS = totalAdSpend > 0 ? (totalRevenue / totalAdSpend).toFixed(2) + "x" : "No spend data";
    const avgCPA = orders.length > 0 && totalAdSpend > 0 ? Math.round(totalAdSpend / orders.length) : 0;

    // =========================================================
    // 5. CASH FLOW CALCULATION (Bank Movement Framework)
    // =========================================================
    const nonCancelledOrders = orders.filter((o) => !isOrderCancelled(o));
    const prepaidSettled =
      nonCancelledOrders
        .filter((o) => !isCodPaymentMethod(o.payment_method) && (o.payment_status === "Completed" || o.payment_status === "Settled" || o.payment_status === "paid"))
        .reduce((s, o) => s + (Number(o.total_amount) || 0), 0) +
      nonCancelledOrders
        .filter((o) => isCodPaymentMethod(o.payment_method) && Number(o.advance_paid) > 0)
        .reduce((s, o) => s + (Number(o.advance_paid) || 0), 0);
    const codRemitted = deliveredOrders
      .filter((o) => isVerifiedCodRemitted(o, validBatchIds))
      .reduce((s, o) => {
        const due =
          Number(o.balance_due) > 0
            ? Number(o.balance_due)
            : Math.max(0, (Number(o.total_amount) || 0) - (Number(o.advance_paid) || 0));
        return s + (Number(o.received_amount) > 0 ? Number(o.received_amount) : due);
      }, 0);
    const codPendingRemittance = deliveredOrders
      .filter((o) => isCodPaymentMethod(o.payment_method) && !isVerifiedCodRemitted(o, validBatchIds))
      .reduce((s, o) => {
        const due =
          Number(o.balance_due) > 0
            ? Number(o.balance_due)
            : Math.max(0, (Number(o.total_amount) || 0) - (Number(o.advance_paid) || 0));
        return s + due;
      }, 0);
    const totalCashInflow = prepaidSettled + codRemitted;

    // Cash Outflow: De-duplicated money paid out (inventory purchases, courier freight, ads, gateway fees & withdrawals)
    const totalProductInvoice = Math.max(
      dispatchedOrders.reduce((s, o) => s + (Number(o.product_cost) || 0), 0),
      manualProductOutflow
    );
    const totalShippingPaid = Math.max(totalShipping, manualShippingOutflow);
    const totalRTOChargesPaid = Math.max(totalRTOCharges, manualRtoOutflow);
    const totalCashOutflow =
      totalProductInvoice +
      totalShippingPaid +
      totalRTOChargesPaid +
      totalGatewayFees +
      totalAdSpend +
      totalOtherExpenses +
      otherCashOnlyExpenses;

    const netCashFlow = totalCashInflow - totalCashOutflow;

    // =========================================================
    // 6. SUPPLIER CREDIT CALCULATION (Asset Recovery Model)
    //
    // Ending Credit = Opening Credit + New Eligible RTO Credit - Credit Used
    // =========================================================
    const totalCreditsUsed = suppliers.reduce((sum, s) => sum + Number(s.total_credits_used || 0), 0);
    const availableBalance = suppliers.reduce((sum, s) => sum + Number(s.available_rto_balance || 0), 0);
    const pendingCredits = suppliers.reduce((sum, s) => sum + Number(s.pending_credits || 0), 0);
    
    // New RTO credit earned = product cost of RTO orders (supplier gives credit for returned items)
    const newRTOCreditEarned = rtoOrders.reduce((sum, o) => sum + (Number(o.product_cost) || 0), 0);

    const supplierCredit = {
      totalCreditsAdded,
      totalCreditsUsed,
      availableBalance,
      pendingCredits,
      newRTOCreditEarned,
    };

    // =========================================================
    // 7. ORDER-WISE UNIT ECONOMICS (Order-Level Realized Margin)
    // =========================================================
    const orderWiseData = orders.map((ord) => {
      const sellingPrice = Number(ord.total_amount) || 0;
      const cogs = Number(ord.product_cost) || 0;
      const shipping = Number(ord.shipping_cost) || 0;
      const rtoShipping = Number(ord.rto_shipping_charge) || 0;
      const adSpend = Number(ord.ad_spend_attributed) || 0;

      const delivered = isOrderDelivered(ord);
      const rto = isOrderRTO(ord);
      const cancelled = isOrderCancelled(ord);

      let netProfit = 0;
      if (delivered) {
        // Delivered: Revenue - COGS - Shipping - Ad Spend
        netProfit = sellingPrice - cogs - shipping - adSpend;
      } else if (rto) {
        // RTO: Loss = Forward shipping + Reverse freight + Ad spend (product cost recovered via credit)
        netProfit = 0 - shipping - rtoShipping - adSpend;
      } else if (cancelled) {
        // Cancelled before dispatch: No cost incurred
        netProfit = 0;
      } else {
        // In Transit / Processing: Tentative profit (delivery pending)
        netProfit = sellingPrice - cogs - shipping - adSpend;
      }

      const margin = sellingPrice > 0 ? ((netProfit / sellingPrice) * 100).toFixed(1) + "%" : "0.0%";

      const itemCount = Array.isArray(ord.items) && ord.items.length > 0
        ? ord.items.reduce((s: number, it: any) => s + (Number(it?.quantity) || 1), 0)
        : 1;
      const firstProd = ord.items?.[0]?.product_name || "Store Item";
      const productLabel = Array.isArray(ord.items) && ord.items.length > 1
        ? `${firstProd} (+${ord.items.length - 1} more)`
        : firstProd;

      return {
        id: ord.id,
        orderId: ord.shopify_order_id || ord.id,
        date: extractISTDateStr(ord.created_at) || "-",
        customer: ord.customer_name,
        customerPhone: ord.customer_phone || "-",
        product: productLabel,
        quantity: itemCount,
        paymentMethod: normalizePaymentMethod(ord.payment_method),
        sellingPrice,
        cogs,
        shipping,
        rtoShipping,
        adSpend,
        netProfit,
        margin,
        deliveryStatus: ord.delivery_status || "Processing",
        status: ord.status,
      };
    });

    // =========================================================
    // 8. AD SPEND & ROAS REPORT
    // =========================================================
    const adMap = new Map<string, { date: string; spend: number; notes: string }>();
    for (const exp of metaExpenses) {
      const d = extractISTDateStr(exp.date);
      if (!d) continue;
      if (!adMap.has(d)) {
        adMap.set(d, { date: d, spend: 0, notes: exp.notes || "Meta Ads Campaign" });
      }
      const curr = adMap.get(d)!;
      curr.spend += Number(exp.amount) || 0;
      if (exp.notes && !curr.notes.includes(exp.notes)) {
        curr.notes += `, ${exp.notes}`;
      }
    }

    const allDates = new Set<string>();
    adMap.forEach((_, d) => allDates.add(d));
    orders.forEach((o) => {
      const d = extractISTDateStr(o.created_at);
      if (d) allDates.add(d);
    });

    const adSpendData = Array.from(allDates)
      .sort((a, b) => b.localeCompare(a))
      .map((dateStr) => {
        const spend = adMap.get(dateStr)?.spend || 0;
        const campaign = adMap.get(dateStr)?.notes || "No campaign logged";

        const dateOrders = orders.filter((o) => extractISTDateStr(o.created_at) === dateStr);
        const ordersCount = dateOrders.length;
        const dateDelivered = dateOrders.filter(isOrderDelivered);
        // Use delivered revenue for ROAS calculation
        const grossRev = dateOrders.reduce((sum, o) => sum + (Number(o.total_amount) || 0), 0);
        const deliveredRev = dateDelivered.reduce((sum, o) => sum + (Number(o.total_amount) || 0), 0);

        const roas = spend > 0 ? (deliveredRev / spend).toFixed(2) + "x" : "No spend data";
        const cpa = ordersCount > 0 && spend > 0 ? Math.round(spend / ordersCount) : 0;
        const orderNetProfits = dateOrders.reduce((sum, o) => sum + (Number(o.net_profit) || 0), 0);

        return {
          date: dateStr,
          campaign,
          spend,
          ordersCount,
          deliveredCount: dateDelivered.length,
          revenue: grossRev,
          deliveredRevenue: deliveredRev,
          roas,
          cpa,
          netProfit: orderNetProfits - (ordersCount === 0 ? spend : 0),
        };
      })
      .filter((r) => r.spend > 0 || r.ordersCount > 0);

    // =========================================================
    // 9. ASSEMBLE FINAL RESPONSE
    // =========================================================
    const summaryKPIs = {
      // Profit Calculation
      totalRevenue,
      totalDeliveredCOGS,
      totalNetProfit,
      totalOrdersCount: orders.length,
      dispatchedOrdersCount: dispatchedOrders.length,
      deliveredOrdersCount: deliveredOrders.length,
      avgMargin,
      totalRTOOrders: rtoOrders.length,
      totalAdSpend,
      overallROAS,
      avgCPA,
      totalShipping,
      totalRTOCharges,
      totalGatewayFees,
      totalOtherExpenses,
      otherCashOnlyExpenses,
      // Cash Flow
      cashInflow: totalCashInflow,
      cashOutflow: totalCashOutflow,
      netCashFlow,
      prepaidSettled,
      codRemitted,
      codPendingRemittance,
      totalProductInvoice,
      // Supplier Credit
      supplierCredit,
    };

    const rtoDiagnostics = {
      topReason: rtoOrders.length > 0 ? topReason : "No RTO yet",
      topReasonPercent: rtoOrders.length > 0 ? `${reasonPercent}%` : "0%",
      bestCourier: bestCourier !== "No dispatches yet" ? `${bestCourier}` : "No dispatches yet",
      bestCourierRate: `${bestCourierRate.toFixed(1)}%`,
      recoveryRate: `${recoveryRate}%`,
      courierBreakdown,
      reasonsList,
    };

    return NextResponse.json({
      success: true,
      summaryKPIs,
      plData,
      productData,
      rtoDiagnostics,
      orderWiseData,
      adSpendData,
      rawOrders: orders,
      rawExpenses: expenses,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
