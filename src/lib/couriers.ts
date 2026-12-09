export const COURIER_PARTNERS = [
  "Delhivery",
  "Bluedart",
  "Xpressbees",
  "Shadowfax",
  "India Post",
  "Other",
] as const;

/**
 * Groups courier service variants (e.g. "Delhivery Surface", "Delhivery Air",
 * "Shadowfax Surface") under one canonical courier partner name for reports.
 */
export function normalizeCourierPartner(courier?: string, awb?: string): string {
  if (isIndiaPostShipment(courier, awb)) return "India Post";
  const c = (courier || "").trim();
  if (!c) return "Unassigned";
  const lower = c.toLowerCase();
  if (lower.includes("delhivery")) return "Delhivery";
  if (lower.includes("shadowfax")) return "Shadowfax";
  if (lower.includes("xpressbees")) return "Xpressbees";
  if (lower.includes("bluedart") || lower.includes("blue dart")) return "Bluedart";
  if (lower.includes("dtdc")) return "DTDC";
  if (lower.includes("ekart")) return "Ekart";
  if (lower.includes("ecom express")) return "Ecom Express";
  if (lower.includes("amazon")) return "Amazon Shipping";
  return c;
}

const STANDARD_COURIER_KEYWORDS = [
  "delhivery",
  "bluedart",
  "xpressbees",
  "shadowfax",
  "india post",
  "indiapost",
  "speed post",
];

/**
 * Matches an order's courier_partner against a courier filter value.
 * When filter is "Other", matches "Other" or any non-empty custom courier outside the standard list.
 */
export function matchesCourierFilter(courier: string | undefined, filter: string): boolean {
  if (!filter || filter === "all") return true;
  const cp = (courier || "").trim().toLowerCase();
  if (filter === "Other") {
    if (!cp) return false;
    return cp === "other" || !STANDARD_COURIER_KEYWORDS.some((kw) => cp.includes(kw));
  }
  return cp.includes(filter.toLowerCase());
}

export const INDIA_POST_TRACKING_URL =
  "https://www.indiapost.gov.in/#trackandtrace";

const INDIA_POST_AWB_REGEX = /^[A-Z]{2}\d{9}IN$/i;

/**
 * Identifies India Post shipments either by courier name or UPU S10 India Post AWB format (e.g. EL885608737IN).
 */
export function isIndiaPostShipment(courier?: string, awb?: string): boolean {
  const c = (courier || "").toLowerCase();
  const cleanAwb = (awb || "").trim();
  return (
    c.includes("india post") ||
    c.includes("indiapost") ||
    c.includes("speed post") ||
    INDIA_POST_AWB_REGEX.test(cleanAwb)
  );
}

/**
 * Returns the external tracking portal URL for a courier partner and AWB.
 */
export function getCourierTrackingUrl(courier?: string, awb?: string): string {
  if (!awb || awb.startsWith("SR-AWB-")) return "#";
  if (isIndiaPostShipment(courier, awb)) {
    return INDIA_POST_TRACKING_URL;
  }
  const c = (courier || "").toLowerCase();
  if (c.includes("dtdc")) {
    return "https://www.dtdc.in/";
  }
  if (c.includes("blue")) {
    return "https://www.bluedart.com/tracking";
  }
  if (c.includes("delhivery")) {
    return `https://www.delhivery.com/track/package/${encodeURIComponent(awb)}`;
  }
  if (c.includes("xpress")) {
    return `https://www.xpressbees.com/shipment/tracking?awb=${encodeURIComponent(awb)}`;
  }
  if (c.includes("shadow")) {
    return `https://tracker.shadowfax.in/#/track?awb=${encodeURIComponent(awb)}`;
  }
  return `https://shiprocket.co/tracking/${encodeURIComponent(awb)}`;
}
