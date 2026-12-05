import { createHash } from "node:crypto";
import type { Clock } from "@/domain/clock";
import { DAY } from "@/domain/clock";
import { normEmail } from "@/orders/email";

/**
 * Email-hash stitching (stretch S6). A returning visitor's new click is joined to their earlier clicks
 * through a salted SHA-256 of the normalised email. The email itself is never returned or stored: only
 * the key leaves this module. Pure: no DB, time from the injected Clock.
 */

export const STITCH_WINDOW_MS = 7 * DAY;

/** Salted SHA-256 of the normalised email, hex. An empty salt is refused (an unsalted hash is reversible by dictionary). */
export function emailKey(rawEmail: string, salt: string): string {
  if (!salt) throw new Error("emailKey: salt required");
  return createHash("sha256").update(`${salt}\u0000${normEmail(rawEmail)}`).digest("hex");
}

export interface StitchClick {
  id: string;
  visitorId: string;
  ts: Date;
  paid: boolean;
}

/** A visitor known to have identified with an email; only the salted key is kept. */
export interface VisitorIdentity {
  visitorId: string;
  emailKey: string;
}

export interface StitchInput {
  clock: Clock;
  salt: string;
  /** Email typed by the returning visitor now; hashed here and dropped. */
  email: string;
  /** The visitor behind the new click. */
  visitorId: string;
  clicks: readonly StitchClick[];
  identities: readonly VisitorIdentity[];
  windowMs?: number;
}

export interface StitchResult {
  emailKey: string;
  /** The current visitor plus every earlier visitor with the same key, sorted. */
  visitorIds: string[];
  /** Clicks of those visitors inside the window and not in the future, oldest first. */
  clicks: StitchClick[];
  /** Latest paid click among them, or null. */
  latestPaid: StitchClick | null;
  /** The identity row to persist for this visitor (hash only). */
  identity: VisitorIdentity;
}

export function stitch(input: StitchInput): StitchResult {
  const key = emailKey(input.email, input.salt);
  const now = input.clock.now().getTime();
  const windowMs = input.windowMs ?? STITCH_WINDOW_MS;
  const linked = new Set<string>([input.visitorId]);
  for (const i of input.identities) if (i.emailKey === key) linked.add(i.visitorId);
  const clicks = input.clicks
    .filter((c) => linked.has(c.visitorId))
    .filter((c) => c.ts.getTime() <= now && now - c.ts.getTime() <= windowMs)
    .slice()
    .sort((a, b) => a.ts.getTime() - b.ts.getTime() || a.id.localeCompare(b.id));
  const paid = clicks.filter((c) => c.paid);
  return {
    emailKey: key,
    visitorIds: [...linked].sort(),
    clicks,
    latestPaid: paid.length ? paid[paid.length - 1]! : null,
    identity: { visitorId: input.visitorId, emailKey: key },
  };
}
