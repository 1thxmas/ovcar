import { formatMoney, type Currency } from "@/domain/money";
import { CLICK_TOKEN_PARAM } from "@/tracking/params";
import type { AuditInput, CheckId, MarketSnap } from "@/audit/types";

/**
 * One mutant per audit check (memory/feedback_mutant_per_check.md). Each is a pure AuditInput →
 * AuditInput that breaks exactly what its check guards, the way a hand edit would. The by-hand arms
 * reuse them to inject their defects.
 */
export type Mutant = (input: AuditInput) => AuditInput;

const reEsc = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

/** Another market to leak into; a made-up one when only one market exists. */
const other = (i: AuditInput): MarketSnap =>
  i.otherMarkets[0] ?? { ...i.market, code: "ZZ", pathPrefix: "/zz", locale: "zz-ZZ", metaPixelId: "1", metaDatasetId: "2", klaviyoListId: "KL-ZZ" };

/** A hand-pasted checkout link: the click token is gone. */
export const dropClickToken: Mutant = (i) => ({
  ...i,
  html: i.html.replace(/(<a\b[^>]*\sdata-checkout\b[^>]*href="[^"]*?)(?:&#38;|&amp;|&)?\bovc=[^"&#]*/g, "$1"),
});

/** A price typed into the copy last month: a literal that is no longer on the price list. */
export const stalePrice: Mutant = (i) => {
  const p = i.prices[0];
  if (!p) return i;
  const cur = i.market.currency as Currency;
  const now = formatMoney(p.minor, cur, i.market.locale);
  const old = formatMoney(p.minor - 300, cur, i.market.locale);
  return { ...i, html: i.html.replace(now, old) };
};

export const MUTANTS: Record<CheckId, Mutant> = {
  internal_links: (i) => ({
    ...i,
    html: i.html.replace(new RegExp(`(<a\\b[^>]*href=")${reEsc(i.market.pathPrefix)}/`, "g"), `$1${other(i).pathPrefix}/`),
  }),
  checkout_links: dropClickToken,
  prices: stalePrice,
  lang_hreflang: (i) => ({ ...i, html: i.html.replace(/<link rel="alternate"[^>]*>\n?/g, "") }),
  pixel_ids: (i) => ({ ...i, html: i.html.replace(`content="${i.market.metaPixelId}"`, `content="${other(i).metaPixelId}"`) }),
  unresolved_tokens: (i) => ({ ...i, html: i.html.replace("</h1>", " {{breed_name}}</h1>") }),
  source_residue: (i) => {
    // Derived market: put back what its transform removes (ß on de-CH). Source market: paste another language.
    const sample = i.residue.patterns[0]?.replace(/\\b|\\B|[\^$]/g, "") ?? i.residue.foreignWords.slice(0, 4).join(" ");
    return { ...i, html: i.html.replace("</h1>", ` ${sample}</h1>`) };
  },
  funnel_slot: (i) => ({ ...i, funnel: i.funnel ? { ...i.funnel, slotOpen: false } : null }),
  tracking_redirect: (i) => ({ ...i, go: i.go ? { ...i.go, location: `${i.shopOrigin}/?${CLICK_TOKEN_PARAM}=x` } : null }),
  legal_pages: (i) => ({ ...i, legal: i.legal.map((l, n) => (n === 0 ? { ...l, status: 404 } : l)) }),
  click_to_order: (i) => {
    const elsewhere = [...i.otherMarkets.map((m) => m.currency), "XTS"].find((c) => c !== i.market.currency) ?? "XTS";
    return { ...i, order: i.order ? { ...i.order, currency: elsewhere } : null };
  },
  ad_names: (i) => ({ ...i, adNames: i.adNames.map((n, k) => (k === 0 ? n.replace(" - ", " – ") : n)) }),
};
