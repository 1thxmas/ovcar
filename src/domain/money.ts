/** Money is integer minor units plus an ISO currency. Never a float (memory/feedback_money_integer.md). */
export type Currency = "EUR" | "CHF";
export interface Money {
  minor: number;
  currency: Currency;
}

const MINOR_DIGITS: Record<Currency, number> = { EUR: 2, CHF: 2 };

export function money(minor: number, currency: Currency): Money {
  if (!Number.isSafeInteger(minor)) throw new Error(`money: ${minor} is not an integer of minor units`);
  return { minor, currency };
}

/**
 * Parse a vendor decimal string ("12.34", "-0.5", "1234") into integer minor units.
 * Rounds half away from zero past the currency's digits. Rejects anything that is not a plain decimal.
 */
export function parseDecimal(input: string, digits = 2): number {
  const m = /^(-)?(\d+)(?:\.(\d+))?$/.exec(input.trim());
  if (!m) throw new Error(`parseDecimal: not a decimal: ${JSON.stringify(input)}`);
  const [, sign, whole = "0", frac = ""] = m;
  const kept = (frac + "0".repeat(digits)).slice(0, digits);
  const next = frac.length > digits ? Number(frac[digits]) : 0;
  let minor = BigInt(whole) * 10n ** BigInt(digits) + BigInt(kept || "0");
  if (next >= 5) minor += 1n;
  const out = Number(sign ? -minor : minor);
  if (!Number.isSafeInteger(out)) throw new Error(`parseDecimal: out of range: ${input}`);
  return out;
}

export const minorDigits = (c: Currency) => MINOR_DIGITS[c];

/** Split a VAT-inclusive gross amount. net + vat === gross, always. */
export function vatFromGross(grossMinor: number, vatRateBp: number): { netMinor: number; vatMinor: number } {
  const netMinor = Math.round((grossMinor * 10_000) / (10_000 + vatRateBp));
  return { netMinor, vatMinor: grossMinor - netMinor };
}

export function formatMoney(minor: number, currency: Currency, locale: string): string {
  const digits = MINOR_DIGITS[currency];
  const whole = Math.trunc(minor / 10 ** digits);
  const frac = Math.abs(minor % 10 ** digits);
  // Intl only sees an exact decimal string's parts; build the number from integers.
  return new Intl.NumberFormat(locale, { style: "currency", currency, minimumFractionDigits: digits }).format(
    Number(`${minor < 0 && whole === 0 ? "-" : ""}${whole}.${String(frac).padStart(digits, "0")}`),
  );
}
