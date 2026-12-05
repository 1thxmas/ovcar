/**
 * Account time vs store time. Meta reports a "day" in the ad account's timezone; the store keeps UTC
 * instants. A day is never joined by its label: the account day is turned into the UTC instant range
 * it covers, and store rows join on that range (brief §10, ingest).
 */
const fmt = new Map<string, Intl.DateTimeFormat>();
function partsIn(tz: string, t: number) {
  let f = fmt.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
    fmt.set(tz, f);
  }
  const p = Object.fromEntries(f.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return { y: Number(p.year), m: Number(p.month), d: Number(p.day), h: Number(p.hour), mi: Number(p.minute), s: Number(p.second) };
}

/** Offset of `tz` from UTC at instant t, in ms. */
function offsetAt(tz: string, t: number): number {
  const p = partsIn(tz, t);
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - (t - (t % 1000));
}

/** The account-local calendar day (YYYY-MM-DD) an instant falls on. */
export function accountDayOf(t: Date, tz: string): string {
  const p = partsIn(tz, t.getTime());
  return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
}

/** UTC instant of local midnight starting `day` in `tz`. */
export function localMidnight(day: string, tz: string): Date {
  const naive = Date.parse(`${day}T00:00:00Z`);
  let t = naive - offsetAt(tz, naive);
  t = naive - offsetAt(tz, t); // second pass settles a DST change between the guess and the answer
  return new Date(t);
}

/** The store-time (UTC) half-open range [from, to) an account day covers. 23 or 25 hours on DST days. */
export function accountDayRange(day: string, tz: string): { from: Date; to: Date } {
  const next = new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  return { from: localMidnight(day, tz), to: localMidnight(next, tz) };
}

export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Group store rows under the account day their instant falls in (never under their UTC date). */
export function joinByAccountDay<T>(rows: T[], tsOf: (r: T) => Date, tz: string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const r of rows) {
    const d = accountDayOf(tsOf(r), tz);
    out.set(d, [...(out.get(d) ?? []), r]);
  }
  return out;
}
