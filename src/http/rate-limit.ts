import { createHash } from "node:crypto";

/**
 * Best-effort token bucket per instance (D10): keyed by a hash of IP and day, nothing persisted,
 * no raw IP kept even in memory. On serverless each instance has its own buckets.
 */
const buckets = new Map<string, { tokens: number; at: number }>();
const CAPACITY = 20;
const REFILL_PER_MS = 20 / 60_000; // 20 a minute

export function clientKey(req: Request, now: Date): string {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
  return createHash("sha256").update(`${ip}|${now.toISOString().slice(0, 10)}`).digest("base64url").slice(0, 16);
}

/** True when the request may go ahead; takes one token. */
export function allow(key: string, nowMs: number, cost = 1): boolean {
  if (buckets.size > 10_000) buckets.clear();
  const b = buckets.get(key) ?? { tokens: CAPACITY, at: nowMs };
  b.tokens = Math.min(CAPACITY, b.tokens + (nowMs - b.at) * REFILL_PER_MS);
  b.at = nowMs;
  const ok = b.tokens >= cost;
  if (ok) b.tokens -= cost;
  buckets.set(key, b);
  return ok;
}

export const tooMany = () => Response.json({ error: "rate_limited" }, { status: 429, headers: { "retry-after": "10" } });
