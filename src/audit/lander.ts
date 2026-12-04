import { formatMoney, type Currency } from "@/domain/money";
import { CLICK_TOKEN_PARAM } from "@/tracking/params";
import type { CheckResult } from "./types";

export interface LanderAuditCtx {
  marketPath: string; // the market path prefix
  locale: string;
  currency: Currency;
  checkoutOrigin: string;
  prices: { pack: number; minor: number }[];
}

const decode = (s: string) => s.replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(Number(n))).replace(/&amp;/g, "&");
const hrefs = (html: string, attr: string) => [...html.matchAll(new RegExp(`<a[^>]*${attr}[^>]*href="([^"]*)"`, "g"))].map((m) => decode(m[1] ?? ""));

/** P1 core checks over server-rendered HTML. SL1-A extends the list; each id gets a mutant. */
export function auditLanderHtml(html: string, ctx: LanderAuditCtx): CheckResult[] {
  const out: CheckResult[] = [];
  const links = hrefs(html, "data-checkout");
  const bad = links.filter((h) => {
    try {
      const u = new URL(h);
      return u.origin !== new URL(ctx.checkoutOrigin).origin || u.searchParams.get("m") !== ctx.marketPath.slice(1) || !u.searchParams.get(CLICK_TOKEN_PARAM);
    } catch {
      return true;
    }
  });
  out.push({
    id: "checkout_links",
    ok: links.length > 0 && bad.length === 0,
    detail: links.length === 0 ? "no checkout link" : bad.length ? `${bad.length}/${links.length} without market or click token: ${bad[0]}` : `${links.length} links carry market and click token`,
  });
  const text = decode(html.replace(/<[^>]+>/g, " "));
  const want = ctx.prices.map((p) => formatMoney(p.minor, ctx.currency, ctx.locale));
  const found = [...text.matchAll(/\d{1,3}(?:[.'’ ]\d{3})*,\d{2}\s?(?:€|CHF)|(?:CHF|€)\s?\d{1,3}(?:[.'’ ]\d{3})*[.,]\d{2}/g)].map((m) => m[0].replace(/\s/g, " "));
  const norm = (s: string) => s.replace(/[\s  ]/g, "");
  const stale = found.filter((f) => !want.some((w) => norm(w) === norm(f)));
  out.push({
    id: "prices",
    ok: stale.length === 0 && found.length > 0,
    detail: stale.length ? `price not in the ${ctx.currency} list: ${stale.join(", ")}` : found.length ? `${found.length} prices match the list` : "no price shown",
  });
  return out;
}
