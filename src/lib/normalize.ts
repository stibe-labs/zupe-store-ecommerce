/**
 * Shared phone normalization, test-account detection, and UTC->IST date parsing utilities.
 */

export function extractIndianPhone10(raw?: string | null): string {
  const digits = (raw || "").replace(/\D/g, "");
  if (digits.length >= 10) {
    return digits.slice(-10);
  }
  return digits;
}

/**
 * Formats any Indian phone number canonically as "+91 9876543210" (or "+91" + 10 digits without extra internal spaces).
 */
export function normalizeIndianPhone(raw?: string | null): string {
  const d10 = extractIndianPhone10(raw);
  if (d10.length === 10) {
    return `+91 ${d10}`;
  }
  const trimmed = (raw || "").trim();
  return trimmed;
}

const TEST_PHONES = new Set(["9999999999", "9876543210", "0000000000", "1234567890"]);

export function isTestCustomerRecord(record: {
  name?: string | null;
  customer_name?: string | null;
  email?: string | null;
  guest_email?: string | null;
  customer_email?: string | null;
  phone?: string | null;
  customer_phone?: string | null;
}): boolean {
  const name = (record.name || record.customer_name || "").trim().toLowerCase();
  const email = (record.email || record.guest_email || record.customer_email || "").trim().toLowerCase();
  const d10 = extractIndianPhone10(record.phone || record.customer_phone);

  if (TEST_PHONES.has(d10)) return true;
  if (email.endsWith("@example.com") || email.includes(".test@")) return true;
  if (
    name === "test" ||
    name === "nihal test" ||
    name.startsWith("test customer") ||
    name.includes("via creator")
  ) {
    return true;
  }
  return false;
}

/**
 * Parses SQLite CURRENT_TIMESTAMP ("YYYY-MM-DD HH:MM:SS") or ISO strings reliably as UTC.
 */
export function parseUTCDate(dateStr?: string | null): Date | null {
  if (!dateStr) return null;
  const s = String(dateStr).trim();
  if (!s) return null;
  const hasTz = s.endsWith("Z") || /[+-]\d{2}:?\d{2}$/.test(s);
  const iso = s.includes("T") ? (hasTz ? s : `${s}Z`) : `${s.replace(" ", "T")}${hasTz ? "" : "Z"}`;
  const d = new Date(iso);
  return isNaN(d.getTime()) ? null : d;
}
