// OTP service with Cloudflare D1 + in-memory storage (single-use, expiring)
import { executeD1Query } from "@/lib/d1";

interface OTPRecord {
  code: string;
  expiresAt: number;
}

const otpMap = new Map<string, OTPRecord>();

async function ensureOtpTable() {
  try {
    await executeD1Query(`
      CREATE TABLE IF NOT EXISTS email_otps (
        email TEXT PRIMARY KEY,
        code TEXT NOT NULL,
        expires_at INTEGER NOT NULL
      )
    `);
  } catch {}
}

export async function generateOTPAsync(email: string): Promise<string> {
  const normalizedEmail = email.toLowerCase().trim();
  const code = Math.floor(100000 + Math.random() * 900000).toString();
  const expiresAt = Date.now() + 15 * 60 * 1000; // 15 minutes
  otpMap.set(normalizedEmail, { code, expiresAt });

  await ensureOtpTable();
  try {
    await executeD1Query(
      `INSERT OR REPLACE INTO email_otps (email, code, expires_at) VALUES (?, ?, ?)`,
      [normalizedEmail, code, expiresAt]
    );
  } catch {}

  return code;
}

export async function verifyOTPAsync(
  email: string,
  inputCode: string
): Promise<{ valid: boolean; message: string }> {
  const normalizedEmail = email.toLowerCase().trim();
  const code = (inputCode || "").trim();

  let record = otpMap.get(normalizedEmail);
  if (!record) {
    try {
      await ensureOtpTable();
      const rows = await executeD1Query<{ code: string; expires_at: number }>(
        `SELECT code, expires_at FROM email_otps WHERE email = ? LIMIT 1`,
        [normalizedEmail]
      );
      if (rows && rows.length > 0) {
        record = { code: rows[0].code, expiresAt: Number(rows[0].expires_at) };
      }
    } catch {}
  }

  if (!record) {
    return {
      valid: false,
      message: "No verification code found. Please request a new code.",
    };
  }

  if (Date.now() > record.expiresAt) {
    otpMap.delete(normalizedEmail);
    try {
      await executeD1Query(`DELETE FROM email_otps WHERE email = ?`, [normalizedEmail]);
    } catch {}
    return { valid: false, message: "Verification code expired. Please request a new one." };
  }

  if (record.code !== code) {
    return { valid: false, message: "Invalid verification code. Please try again." };
  }

  // Consume code on success (single-use)
  otpMap.delete(normalizedEmail);
  try {
    await executeD1Query(`DELETE FROM email_otps WHERE email = ?`, [normalizedEmail]);
  } catch {}
  return { valid: true, message: "Code verified successfully." };
}

export function generateOTP(email: string): string {
  const normalizedEmail = email.toLowerCase().trim();
  const code = Math.floor(100000 + Math.random() * 900000).toString();
  const expiresAt = Date.now() + 15 * 60 * 1000;
  otpMap.set(normalizedEmail, { code, expiresAt });
  void ensureOtpTable().then(() =>
    executeD1Query(`INSERT OR REPLACE INTO email_otps (email, code, expires_at) VALUES (?, ?, ?)`, [
      normalizedEmail,
      code,
      expiresAt,
    ]).catch(() => {})
  );
  return code;
}

export function verifyOTP(
  email: string,
  inputCode: string
): { valid: boolean; message: string } {
  const normalizedEmail = email.toLowerCase().trim();
  const code = (inputCode || "").trim();
  const record = otpMap.get(normalizedEmail);

  if (!record) {
    return { valid: false, message: "No verification code found. Please request a new code." };
  }
  if (Date.now() > record.expiresAt) {
    otpMap.delete(normalizedEmail);
    return { valid: false, message: "Verification code expired. Please request a new one." };
  }
  if (record.code !== code) {
    return { valid: false, message: "Invalid verification code. Please try again." };
  }
  otpMap.delete(normalizedEmail);
  return { valid: true, message: "Code verified successfully." };
}
