import { CLICK_TOKEN_PARAM, mergeRawQuery, rawQuery } from "@/tracking/params";
import { captureClick } from "./capture";
import type { Handler } from "./deps";
import { resolveFunnel } from "./routing";

/**
 * /go/{funnel}: record the click, mint our ID, set the visitor cookie, pick the lander from the
 * stream's current slot version, redirect with every incoming parameter intact plus our token.
 */
export const handleGo: Handler = async (req, deps, params) => {
  const slot = await resolveFunnel(deps, params.funnel ?? "");
  if (!slot) return new Response("Unknown funnel", { status: 404 });
  // A draft market takes no real clicks before its audit passes (code review SL3); the audit's own probe is synthetic.
  if (slot.marketStatus !== "live" && deps.origin === "real") return new Response("Unknown funnel", { status: 404 });
  const c = await captureClick(req, deps, {
    marketCode: slot.marketCode,
    funnelSlug: slot.funnelSlug,
    slotVersionId: slot.slotVersionId,
    landerId: slot.landerId,
    captureAt: "go",
  });
  const query = mergeRawQuery(rawQuery(req.url), `${CLICK_TOKEN_PARAM}=${c.clickToken}`);
  return new Response(null, {
    status: 302,
    headers: { location: `${deps.shopOrigin}${slot.path}${query}`, "set-cookie": c.setCookie, "cache-control": "no-store" },
  });
};
