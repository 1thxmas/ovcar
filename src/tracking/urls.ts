import { CLICK_TOKEN_PARAM } from "./params";

/** The only ad destination shape (brief §9). The platform fills the {{macros}} and appends its click ID. */
export function adDestination(shopOrigin: string, funnelSlug: string): string {
  const q = [
    "sub1={{campaign.id}}",
    "sub2={{adset.id}}",
    "sub3={{ad.id}}",
    "sub4={{ad.name}}",
    "sub5={{placement}}",
  ].join("&");
  return `${shopOrigin}/go/${encodeURIComponent(funnelSlug)}?${q}`;
}

/** Lint for destinations: anything not produced by adDestination() is rejected (trap 2). */
export function lintDestination(url: string, shopOrigin: string): { ok: true } | { ok: false; reason: string } {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return { ok: false, reason: "not an absolute URL" };
  }
  if (u.origin !== new URL(shopOrigin).origin) return { ok: false, reason: `origin ${u.origin} is not the shop` };
  const m = /^\/go\/([^/]+)$/.exec(u.pathname);
  if (!m) return { ok: false, reason: `path ${u.pathname} skips /go, so the click is never recorded server-side` };
  if (url !== adDestination(shopOrigin, decodeURIComponent(m[1] ?? "")))
    return { ok: false, reason: "query differs from the builder's sub1..sub5 macros" };
  return { ok: true };
}

export interface CheckoutLink {
  checkoutOrigin: string;
  marketPath: string; // market path prefix, e.g. from config
  product: string;
  pack: number;
  clickToken: string | null;
}

/**
 * The single checkout URL builder (brief §8): every checkout link carries market and click token.
 * A null token still yields the token param name so the audit can tell "builder, no click" from "by hand".
 */
export function checkoutUrl(l: CheckoutLink): string {
  const q = new URLSearchParams({ m: l.marketPath.slice(1), p: l.product, pk: String(l.pack) });
  q.set(CLICK_TOKEN_PARAM, l.clickToken ?? "");
  return `${l.checkoutOrigin}/checkout?${q.toString()}`;
}
