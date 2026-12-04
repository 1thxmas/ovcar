import { eq } from "drizzle-orm";
import { clicks } from "@/db/schema";
import { latestPaidClick } from "@/http/capture";
import type { Deps } from "@/http/deps";

export type AttributionReason = "click_token" | "visitor_cookie" | "none";
export type AttributionLevel = "ad" | "channel" | "none";

export interface Attribution {
  clickId: string | null;
  reason: AttributionReason;
  level: AttributionLevel;
}

type ClickRow = typeof clicks.$inferSelect;

/** Ad level needs the ad id (sub3); a click with only UTMs or a bare platform ID is channel level. */
export function levelOf(c: ClickRow): AttributionLevel {
  if (c.sub3) return "ad";
  if (c.utmSource || c.fbclid || c.gclid || c.gbraid || c.wbraid || c.ttclid || c.msclkid) return "channel";
  return "none";
}

/** Last paid click, 7 days: the signed token in the checkout URL first, then the visitor cookie. */
export async function attribute(deps: Deps, input: { tokenClickId: string | null; visitorId: string | null }): Promise<Attribution> {
  if (input.tokenClickId) {
    const [c] = await deps.db.select().from(clicks).where(eq(clicks.id, input.tokenClickId));
    if (c && deps.clock.now().getTime() - c.ts.getTime() <= 7 * 86_400_000 && levelOf(c) !== "none")
      return { clickId: c.id, reason: "click_token", level: levelOf(c) };
  }
  if (input.visitorId) {
    const c = await latestPaidClick(deps, input.visitorId);
    if (c) return { clickId: c.id, reason: "visitor_cookie", level: levelOf(c) };
  }
  return { clickId: null, reason: "none", level: "none" };
}
