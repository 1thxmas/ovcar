import { createHash } from "node:crypto";

/**
 * Best-effort token bucket per instance (D10): keyed by a hash of IP and day, nothing persisted,
 * no raw IP kept even in memory. On serverless each instance has its own buckets.
 */
const buckets = new Map<string, { tokens: number; at: number }>();
/** Per route group, so a Task 1 job's step calls never use up the traps' budget. Refill: capacity a minute. */
const CAPACITY = { traps: 45, task1: 60, task2: 20, checkout: 20, admin: 20, mock: 60, rentgen: 60 } as const;
export type Group = keyof typeof CAPACITY;

export function clientKey(req: Request, now: Date): string {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
  return createHash("sha256").update(`${ip}|${now.toISOString().slice(0, 10)}`).digest("base64url").slice(0, 16);
}

/** True when the request may go ahead; takes `cost` tokens from the client's bucket for this group. */
export function allow(group: Group, key: string, nowMs: number, cost = 1): boolean {
  if (buckets.size > 10_000) buckets.clear();
  const cap = CAPACITY[group];
  const k = `${group}:${key}`;
  const b = buckets.get(k) ?? { tokens: cap, at: nowMs };
  b.tokens = Math.min(cap, b.tokens + ((nowMs - b.at) * cap) / 60_000);
  b.at = nowMs;
  const ok = b.tokens >= cost;
  if (ok) b.tokens -= cost;
  buckets.set(k, b);
  return ok;
}

export const tooMany = () => Response.json({ error: "rate_limited" }, { status: 429, headers: { "retry-after": "10" } });
