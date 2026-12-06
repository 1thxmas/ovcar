import { eq } from "drizzle-orm";
import { clicks } from "@/db/schema";
import { ATTRIBUTION_WINDOW_MS, latestPaidClick } from "@/http/capture";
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

/**
 * Last paid click, 7 days. The signed token in the checkout URL comes first. When its click is not a
 * paid one (a return visit straight to the lander), the vault still knows whose click it was, so the
 * visitor behind the cookie, or else behind the token, is looked up for their last paid click.
 */
export async function attribute(deps: Deps, input: { tokenClickId: string | null; visitorId: string | null; marketCode?: string }): Promise<Attribution> {
  // A click only counts for an order in its own market (code review SL3: a CH order was credited to a DE ad).
  const sameMarket = (c: { marketCode: string }) => !input.marketCode || c.marketCode === input.marketCode;
  let tokenVisitorId: string | null = null;
  if (input.tokenClickId) {
    const [c] = await deps.db.select().from(clicks).where(eq(clicks.id, input.tokenClickId));
    if (c && sameMarket(c) && deps.clock.now().getTime() - c.ts.getTime() <= ATTRIBUTION_WINDOW_MS && levelOf(c) !== "none") {
      // Last paid click (code review SL3 #5): an old tab's token loses to a newer paid click by the same visitor.
      const who = input.visitorId ?? c.visitorId; // checkout is cross-origin: the token's own visitor when no cookie
      const newer = who ? await latestPaidClick(deps, who) : null;
      if (newer && sameMarket(newer) && newer.ts > c.ts) return { clickId: newer.id, reason: "visitor_cookie", level: levelOf(newer) };
      return { clickId: c.id, reason: "click_token", level: levelOf(c) };
    }
    tokenVisitorId = c?.visitorId ?? null;
  }
  if (input.visitorId) {
    const c = await latestPaidClick(deps, input.visitorId);
    if (c && sameMarket(c)) return { clickId: c.id, reason: "visitor_cookie", level: levelOf(c) };
  }
  if (tokenVisitorId && tokenVisitorId !== input.visitorId) {
    const c = await latestPaidClick(deps, tokenVisitorId);
    if (c && sameMarket(c)) return { clickId: c.id, reason: "click_token", level: levelOf(c) };
  }
  return { clickId: null, reason: "none", level: "none" };
}
