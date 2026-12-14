import crypto from "crypto";
import { executeD1Query } from "@/lib/d1";

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const digest = crypto.scryptSync(password, salt, 32).toString("hex");
  return `scrypt$${salt}$${digest}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!password || !storedHash) return false;
  if (storedHash.startsWith("scrypt$")) {
    const parts = storedHash.split("$");
    if (parts.length !== 3) return false;
    const [, salt, expectedHex] = parts;
    try {
      const actualBuf = crypto.scryptSync(password, salt, 32);
      const expectedBuf = Buffer.from(expectedHex, "hex");
      if (actualBuf.length !== expectedBuf.length) return false;
      return crypto.timingSafeEqual(actualBuf, expectedBuf);
    } catch {
      return false;
    }
  }
  // Legacy Base64 fallback for existing accounts
  try {
    const legacy = Buffer.from(password).toString("base64");
    return legacy === storedHash;
  } catch {
    return false;
  }
}

export function validatePasswordStrength(password: string): { valid: boolean; error?: string } {
  if (!password || password.length < 8) {
    return { valid: false, error: "Password must be at least 8 characters long." };
  }
  if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
    return { valid: false, error: "Password must include at least one letter and one number." };
  }
  return { valid: true };
}

interface RateLimitEntry {
  count: number;
  resetAt: number;
}
const memoryRateLimits = new Map<string, RateLimitEntry>();

export async function checkRateLimit(
  key: string,
  maxAttempts = 8,
  windowMs = 15 * 60 * 1000
): Promise<{ allowed: boolean; retryAfterSec?: number }> {
  const now = Date.now();
  const entry = memoryRateLimits.get(key);
  if (entry && entry.resetAt > now) {
    if (entry.count >= maxAttempts) {
      return { allowed: false, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) };
    }
    entry.count += 1;
  } else {
    memoryRateLimits.set(key, { count: 1, resetAt: now + windowMs });
  }

  // Also check/track in D1 for multi-isolate consistency
  try {
    await executeD1Query(`
      CREATE TABLE IF NOT EXISTS rate_limits (
        rl_key TEXT PRIMARY KEY,
        attempts INTEGER DEFAULT 1,
        reset_at INTEGER NOT NULL
      )
    `);
    const rows = await executeD1Query<{ attempts: number; reset_at: number }>(
      `SELECT attempts, reset_at FROM rate_limits WHERE rl_key = ? LIMIT 1`,
      [key]
    );
    if (rows && rows.length > 0) {
      const row = rows[0];
      if (row.reset_at > now) {
        if (row.attempts >= maxAttempts) {
          return { allowed: false, retryAfterSec: Math.ceil((row.reset_at - now) / 1000) };
        }
        await executeD1Query(`UPDATE rate_limits SET attempts = attempts + 1 WHERE rl_key = ?`, [key]);
      } else {
        await executeD1Query(`UPDATE rate_limits SET attempts = 1, reset_at = ? WHERE rl_key = ?`, [
          now + windowMs,
          key,
        ]);
      }
    } else {
      await executeD1Query(`INSERT OR REPLACE INTO rate_limits (rl_key, attempts, reset_at) VALUES (?, 1, ?)`, [
        key,
        now + windowMs,
      ]);
    }
  } catch {
    // Fallback cleanly to memory tracker if D1 fails
  }

  return { allowed: true };
}

export async function resetRateLimit(key: string): Promise<void> {
  memoryRateLimits.delete(key);
  try {
    await executeD1Query(`DELETE FROM rate_limits WHERE rl_key = ?`, [key]);
  } catch {}
}
