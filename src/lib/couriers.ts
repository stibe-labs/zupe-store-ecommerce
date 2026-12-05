export const COURIER_PARTNERS = [
  "Delhivery",
  "Bluedart",
  "Xpressbees",
  "Shadowfax",
  "India Post",
] as const;

/**
 * Returns the external tracking portal URL for a courier partner and AWB.
 */
export function getCourierTrackingUrl(courier?: string, awb?: string): string {
  if (!awb || awb.startsWith("SR-AWB-")) return "#";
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
  if (
    c.includes("india post") ||
    c.includes("indiapost") ||
    c.includes("speed post") ||
    (!c && /^[A-Z]{2}\d{9}IN$/i.test(awb.trim()))
  ) {
    return "https://www.indiapost.gov.in/#trackandtrace";
  }
  return `https://shiprocket.co/tracking/${encodeURIComponent(awb)}`;
}
