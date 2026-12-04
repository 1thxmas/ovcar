import { loadLander, marketByPrefix } from "@/landers/load";
import { renderLander } from "@/landers/render";
import { captureClick, clickTokenFrom } from "./capture";
import type { Handler } from "./deps";
import { sign } from "@/tracking/token";

const html = (body: string, headers: Record<string, string> = {}, status = 200) =>
  new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", ...headers } });

/**
 * /{market}/{slug}: a lander. Arriving from /go it carries our signed click token; hit directly it
 * does the same capture /go does, so a lander URL pasted into an ad still records the click.
 */
export const handleLander: Handler = async (req, deps, params) => {
  const prefix = `/${params.market ?? ""}`;
  const data = await loadLander(deps.db, prefix, params.slug ?? "", deps.clock.now());
  if (!data || (data.market.status !== "live" && deps.origin !== "synthetic")) return html("<h1>404</h1>", {}, 404);
  const fromGo = clickTokenFrom(req, deps);
  let clickToken: string;
  const headers: Record<string, string> = {};
  if (fromGo) {
    clickToken = sign(deps.secret, "click", fromGo);
  } else {
    const c = await captureClick(req, deps, {
      marketCode: data.market.code,
      funnelSlug: null,
      slotVersionId: null,
      landerId: data.lander.id,
      captureAt: "lander",
    });
    clickToken = c.clickToken;
    headers["set-cookie"] = c.setCookie;
  }
  return html(renderLander(data, { shopOrigin: deps.shopOrigin, checkoutOrigin: deps.checkoutOrigin, clickToken }), headers);
};

export const handleLegal: Handler = async (_req, deps, params) => {
  const m = await marketByPrefix(deps.db, `/${params.market ?? ""}`);
  const page = params.page as "impressum" | "datenschutz" | "agb";
  const legal = m?.legal as Record<string, { title: string; body: string }> | undefined;
  const p = legal?.[page];
  if (!m || !p) return html("<h1>404</h1>", {}, 404);
  return html(`<!doctype html><html lang="${m.locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${p.title}</title></head><body><h1>${p.title}</h1><p>${p.body}</p></body></html>`);
};
