/**
 * Rounds a monetary amount to 2 decimal places and avoids -0 / IEEE-754 noise
 * such as 196.27999999999997.
 */
export function roundCurrency(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  const rounded = (Math.sign(num) * Math.round((Math.abs(num) + Number.EPSILON) * 100)) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Formats an unsigned INR numeric value with up to 2 decimal places.
 */
export function formatINR(value: unknown): string {
  const rounded = roundCurrency(value);
  return rounded.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

/**
 * Formats a signed INR profit/loss value (e.g. +₹196.28 or -₹146.72).
 */
export function formatSignedINR(value: unknown): string {
  const rounded = roundCurrency(value);
  const absFormatted = Math.abs(rounded).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  });
  return rounded >= 0 ? `+₹${absFormatted}` : `-₹${absFormatted}`;
}
