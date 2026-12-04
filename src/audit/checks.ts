import { parseAdName } from "@/domain/adname";
import { formatMoney, type Currency } from "@/domain/money";
import { CLICK_TOKEN_PARAM } from "@/tracking/params";
import { checkoutUrl } from "@/tracking/urls";
import { CHECK_IDS, type AuditInput, type CheckId, type CheckResult } from "./types";

export const LEGAL_PAGES = ["impressum", "datenschutz", "agb"] as const;

export const decodeHtml = (s: string) =>
  s.replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(Number(n))).replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">");

const attr = (tag: string, name: string) => {
  const m = new RegExp(`\\b${name}="([^"]*)"`).exec(tag);
  return m ? decodeHtml(m[1] ?? "") : null;
};
const tags = (html: string, name: string) => [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, "g"))].map((m) => m[0]);

export const checkoutHrefs = (html: string) =>
  tags(html, "a")
    .filter((t) => /\sdata-checkout[\s>=]/.test(t))
    .map((t) => attr(t, "href") ?? "");

/** Visible body text, tags stripped and entities decoded. */
export const visibleText = (html: string) => {
  const body = /<body\b[^>]*>([\s\S]*)<\/body>/.exec(html)?.[1] ?? html;
  return decodeHtml(body.replace(/<[^>]+>/g, " "));
};

/** Money as a price list renders it, in any of the markets' formats. */
export const PRICE_LITERAL = /\d{1,3}(?:[.'’\s]\d{3})*,\d{2}\s?(?:€|CHF)|(?:CHF|€)\s?\d{1,3}(?:[.'’\s]\d{3})*[.,]\d{2}/g;
const norm = (s: string) => s.replace(/\s/g, "");

const result = (id: CheckId, ok: boolean, detail: string): CheckResult => ({ id, ok, detail });

const CHECKS: Record<CheckId, (i: AuditInput) => CheckResult> = {
  internal_links(i) {
    const shop = new URL(i.shopOrigin).origin;
    const internal = tags(i.html, "a")
      .filter((t) => !/\sdata-checkout[\s>=]/.test(t))
      .map((t) => attr(t, "href") ?? "")
      .filter((h) => h.startsWith("/") || h.startsWith(shop));
    const bad = internal.filter((h) => !new URL(h, shop).pathname.startsWith(`${i.market.pathPrefix}/`));
    return result(
      "internal_links",
      bad.length === 0,
      bad.length ? `${bad.length}/${internal.length} internal links leave ${i.market.pathPrefix}/: ${bad[0]}` : `${internal.length} internal links stay in ${i.market.pathPrefix}/`,
    );
  },

  checkout_links(i) {
    const links = checkoutHrefs(i.html);
    if (!i.clickToken) return result("checkout_links", false, "no click token reached the lander");
    const want = i.prices.map((p) =>
      checkoutUrl({ checkoutOrigin: i.checkoutOrigin, marketPath: i.market.pathPrefix, product: i.lander.productCode, pack: p.pack, clickToken: i.clickToken }),
    );
    const foreign = links.filter((l) => !want.includes(l));
    const missing = want.filter((w) => !links.includes(w));
    const why = (l: string) => {
      try {
        const u = new URL(l);
        if (!u.searchParams.get(CLICK_TOKEN_PARAM)) return "no click token";
        if (u.searchParams.get("m") !== i.market.pathPrefix.slice(1)) return `market ${u.searchParams.get("m")}`;
        return "not from checkoutUrl()";
      } catch {
        return "not a URL";
      }
    };
    if (links.length === 0) return result("checkout_links", false, "no checkout link");
    if (foreign.length) return result("checkout_links", false, `${foreign.length}/${links.length} links ${why(foreign[0] ?? "")}: ${foreign[0]}`);
    if (missing.length) return result("checkout_links", false, `no link for ${missing.length} pack(s) of the price list`);
    return result("checkout_links", true, `${links.length} links from checkoutUrl() carry market and click token`);
  },

  prices(i) {
    const want = i.prices.map((p) => formatMoney(p.minor, i.market.currency as Currency, i.market.locale));
    const found = [...visibleText(i.html).matchAll(PRICE_LITERAL)].map((m) => m[0]);
    const stale = found.filter((f) => !want.some((w) => norm(w) === norm(f)));
    const missing = want.filter((w) => !found.some((f) => norm(f) === norm(w)));
    if (stale.length) return result("prices", false, `price not in the ${i.market.currency} list: ${[...new Set(stale)].join(", ")}`);
    if (missing.length) return result("prices", false, `list price not shown: ${missing.join(", ")}`);
    return result("prices", true, `${found.length} prices match the list (${want.join(", ")})`);
  },

  lang_hreflang(i) {
    const lang = /<html\b[^>]*\blang="([^"]*)"/.exec(i.html)?.[1] ?? null;
    if (lang !== i.market.locale) return result("lang_hreflang", false, `html lang is ${lang ?? "missing"}, market locale ${i.market.locale}`);
    const all = [i.market, ...i.otherMarkets];
    const links = tags(i.html, "link")
      .filter((t) => /\brel="alternate"/.test(t))
      .map((t) => ({ hreflang: attr(t, "hreflang"), href: attr(t, "href") }));
    const url = (prefix: string) => `${i.shopOrigin}${prefix}/${i.lander.slug}`;
    if (!links.some((l) => l.hreflang === i.market.locale && l.href === url(i.market.pathPrefix)))
      return result("lang_hreflang", false, `no hreflang ${i.market.locale} pointing at this lander`);
    const bad = links.filter((l) => {
      const m = all.find((x) => x.locale === l.hreflang);
      return !m || l.href !== url(m.pathPrefix);
    });
    if (bad.length) return result("lang_hreflang", false, `hreflang ${bad[0]?.hreflang} points at ${bad[0]?.href}`);
    return result("lang_hreflang", true, `lang ${lang}, ${links.length} hreflang link(s)`);
  },

  pixel_ids(i) {
    const meta = (name: string) => {
      const t = tags(i.html, "meta").find((x) => attr(x, "name") === name);
      return t ? attr(t, "content") : null;
    };
    const pixel = meta("ovc-pixel");
    const dataset = meta("ovc-dataset");
    const ok = pixel === i.market.metaPixelId && dataset === i.market.metaDatasetId;
    const owner = (id: string | null) => [i.market, ...i.otherMarkets].find((m) => m.metaPixelId === id || m.metaDatasetId === id)?.code ?? "none";
    return result(
      "pixel_ids",
      ok,
      ok ? `pixel and dataset belong to ${i.market.code}` : `pixel ${pixel ?? "missing"} (${owner(pixel)}), dataset ${dataset ?? "missing"} (${owner(dataset)})`,
    );
  },

  unresolved_tokens(i) {
    const left = [...i.html.matchAll(/\{\{[^}]*\}\}|\{\{|\}\}/g)].map((m) => m[0]);
    return result("unresolved_tokens", left.length === 0, left.length ? `unresolved: ${[...new Set(left)].join(", ")}` : "no unresolved tokens");
  },

  source_residue(i) {
    const text = visibleText(i.html);
    const hits = i.residue.patterns.flatMap((p) => [...text.matchAll(new RegExp(p, "gu"))].map((m) => m[0]));
    if (hits.length) return result("source_residue", false, `source-locale residue left by the transform: ${[...new Set(hits)].join(", ")}`);
    const words = new Set(text.toLowerCase().split(/[^\p{L}]+/u));
    const foreign = i.residue.foreignWords.filter((w) => words.has(w));
    if (foreign.length >= 3) return result("source_residue", false, `copy in another language: ${foreign.join(", ")}`);
    return result("source_residue", true, i.residue.patterns.length ? `no residue for ${i.residue.patterns.length} transform rule(s)` : "copy is in the market language");
  },

  funnel_slot(i) {
    const f = i.funnel;
    if (!f) return result("funnel_slot", false, "no funnel slot points at this lander");
    if (!f.slotOpen) return result("funnel_slot", false, `funnel ${f.slug}: slot closed`);
    if (f.slotLanderId !== i.lander.id) return result("funnel_slot", false, `funnel ${f.slug}: current slot serves another lander`);
    return result("funnel_slot", true, `funnel ${f.slug}, slot ${f.slotVersionId.slice(0, 8)} open`);
  },

  tracking_redirect(i) {
    if (!i.go) return result("tracking_redirect", false, "no funnel, so no tracking URL");
    if (i.go.status < 300 || i.go.status >= 400 || !i.go.location) return result("tracking_redirect", false, `/go answered ${i.go.status}`);
    const u = new URL(i.go.location, i.shopOrigin);
    const want = `${i.market.pathPrefix}/${i.lander.slug}`;
    if (u.origin !== new URL(i.shopOrigin).origin || u.pathname !== want) return result("tracking_redirect", false, `/go redirects to ${u.origin}${u.pathname}, not ${want}`);
    if (!u.searchParams.get(CLICK_TOKEN_PARAM)) return result("tracking_redirect", false, "/go redirect carries no click token");
    return result("tracking_redirect", true, `/go → ${want} with click token`);
  },

  legal_pages(i) {
    const missing = LEGAL_PAGES.filter((p) => i.legal.find((l) => l.page === p)?.status !== 200);
    return result("legal_pages", missing.length === 0, missing.length ? `legal page missing: ${missing.join(", ")}` : `${LEGAL_PAGES.length} legal pages answer 200`);
  },

  click_to_order(i) {
    const o = i.order;
    if (!o) return result("click_to_order", false, "synthetic order was not placed");
    const m = i.market;
    const problems = [
      o.marketCode !== m.code && `order market ${o.marketCode}`,
      o.currency !== m.currency && `order currency ${o.currency}, market ${m.currency}`,
      o.capiCurrency !== m.currency && `CAPI currency ${o.capiCurrency}`,
      o.capiDatasetId !== m.metaDatasetId && `CAPI dataset ${o.capiDatasetId ?? "missing"}`,
      o.klaviyoListId !== m.klaviyoListId && `Klaviyo list ${o.klaviyoListId ?? "missing"}`,
      (o.attributionLevel !== "ad" || o.attributionReason !== "click_token") && `attribution ${o.attributionLevel}/${o.attributionReason}`,
      o.clickLanderId !== i.lander.id && "click recorded for another lander",
    ].filter((x): x is string => typeof x === "string");
    return result(
      "click_to_order",
      problems.length === 0,
      problems.length ? problems.join("; ") : `order in ${o.currency}, attributed to the ad click, CAPI dataset and Klaviyo list of ${m.code}`,
    );
  },

  ad_names(i) {
    if (i.adNames.length === 0) return result("ad_names", false, "no ad name for this lander");
    const breed = i.lander.breedCode ?? "ALL";
    for (const name of i.adNames) {
      const r = parseAdName(name, i.vocab);
      if (!r.ok) return result("ad_names", false, `"${name}": ${r.reason}${r.suggestion ? ` (fix: ${r.suggestion})` : ""}`);
      const p = r.parts;
      if (p.market !== i.market.code || p.product !== i.lander.productCode || p.breed !== breed || p.type !== i.lander.type)
        return result("ad_names", false, `"${name}" names ${p.market}/${p.product}/${p.type}/${p.breed}, lander is ${i.market.code}/${i.lander.productCode}/${i.lander.type}/${breed}`);
    }
    return result("ad_names", true, `${i.adNames.length} ad name(s) parse and carry ${breed}`);
  },
};

/** Pure: the full per-lander audit over one snapshot. */
export function runChecks(input: AuditInput): CheckResult[] {
  return CHECK_IDS.map((id) => CHECKS[id](input));
}
