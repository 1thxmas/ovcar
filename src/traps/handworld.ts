import { z } from "zod";
import { captureClick } from "@/http/capture";
import { placeOrder } from "@/http/checkout";
import { readCookie } from "@/http/cookies";
import type { Deps } from "@/http/deps";
import type { Route } from "@/http/router";
import { hasPlatformClickId } from "@/tracking/params";
import { orderOutcome, type Arm, type GenericFunnel } from "./kit";
import type { Browser } from "./browser";

/**
 * The world as it is built by hand, scenario-local: a hand-made lander, a hand checkout and a link
 * shortener. They run through the same dispatcher as the real handlers and write the same tables.
 */

/** The lander script's own cookie, on the lander's origin. */
export const HAND_COOKIE = "pf_click";
export const HAND_LANDER_PATH = "/sim/hand-lander";

const HandOrder = z.object({
  m: z.string().regex(/^[a-z]{2}$/),
  p: z.string().regex(/^[A-Z]{2}$/),
  pk: z.coerce.number().int().positive(),
  key: z.string().min(8).max(80),
});

export function handRoutes(f: GenericFunnel, shortener: Record<string, string> = {}): (deps: Deps) => Route[] {
  return (deps) => [
    {
      // A hand-made lander: no server-side capture, a checkout link typed as a literal (no token), and
      // a script that keeps the landing query in a cookie on the lander's own origin.
      method: "GET",
      pattern: /^\/sim\/hand-lander$/,
      handler: async () => {
        const checkout = `${deps.checkoutOrigin}/checkout?m=${f.marketPath.slice(1)}&p=${f.productCode}&pk=${f.pack}`;
        const html = `<!doctype html><html><body><h1>${f.productCode}</h1><p><a data-checkout href="${checkout.replace(/&/g, "&#38;")}">Buy</a></p><script data-stores-query="${HAND_COOKIE}">document.cookie = "${HAND_COOKIE}=" + location.search.slice(1)</script></body></html>`;
        return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
      },
    },
    {
      // A hand checkout: it knows only the lander script's cookie, and only when the browser sends it.
      method: "POST",
      pattern: /^\/sim\/hand-checkout$/,
      handler: async (req) => {
        const parsed = HandOrder.safeParse(await req.json().catch(() => null));
        if (!parsed.success) return Response.json({ error: "invalid order" }, { status: 400 });
        const stored = readCookie(req, HAND_COOKIE);
        let ovc = "";
        if (stored) {
          // The cookie is all it has: record that click now and attribute the order to it.
          const c = await captureClick(new Request(`${new URL(req.url).origin}${HAND_LANDER_PATH}?${stored}`, { headers: req.headers }), deps, {
            marketCode: f.marketCode,
            funnelSlug: null,
            slotVersionId: null,
            landerId: null,
            captureAt: "lander",
          });
          ovc = c.clickToken;
        }
        const r = await placeOrder(deps, { ...parsed.data, ovc }, null);
        return Response.json(r, { status: "error" in r ? 422 : 200 });
      },
    },
    {
      // A third-party shortener: redirects to its target and drops the query it was called with.
      method: "GET",
      pattern: /^\/sim\/shortener\/(?<code>[^/]+)$/,
      handler: async (_req, _deps, params) => {
        const target = shortener[params.code ?? ""];
        if (!target) return new Response("Unknown link", { status: 404 });
        return new Response(null, { status: 302, headers: { location: `${deps.shopOrigin}${target}` } });
      },
    },
  ];
}

/** Run the hand lander's script: store the landing query in a lander-origin cookie. */
export function runHandLanderScript(arm: Arm, browser: Browser, landingUrl: string) {
  const u = new URL(landingUrl);
  if (!u.search) return;
  const hadClickId = hasPlatformClickId(u.searchParams);
  browser.setScriptCookie(u.host, HAND_COOKIE, u.search.slice(1), hadClickId);
  arm.log(`script cookie ${HAND_COOKIE} set by the page${hadClickId && browser.activeProfile.name === "safari-itp" ? " (Safari caps it at 24 h)" : ""}`, u.host);
}

/** Pay through the hand checkout on the origin of the hand lander's literal checkout link. */
export async function payAtHandCheckout(arm: Arm, browser: Browser, href: string, key: string) {
  const u = new URL(href);
  arm.log(`open hand checkout, cookie ${HAND_COOKIE} sent: ${browser.getCookie(u.host, HAND_COOKIE) ? "yes" : "no"}`, u.host);
  const res = await browser.request(`${u.origin}/sim/hand-checkout`, {
    method: "POST",
    body: { m: u.searchParams.get("m"), p: u.searchParams.get("p"), pk: u.searchParams.get("pk"), key },
  });
  return orderOutcome(arm, res, u.host);
}
