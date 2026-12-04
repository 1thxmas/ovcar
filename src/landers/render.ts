import { checkoutUrl } from "@/tracking/urls";
import { formatMoney } from "@/domain/money";
import { resolvePriceTokens } from "./tokens";
import type { LanderData } from "./load";
import { LANDER_CSS } from "./style";

export interface RenderCtx {
  shopOrigin: string;
  checkoutOrigin: string;
  clickToken: string | null;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * Server-rendered lander HTML, text sales letter (TSL) structure. The audit reads exactly this output.
 * Semantic markup with the class hooks l-hero, l-breed, l-benefits, l-offer, l-cta, l-footer, styled by
 * the brand stylesheet inlined in the head. Every checkout link comes from checkoutUrl() and carries data-checkout.
 */
export function renderLander(d: LanderData, ctx: RenderCtx): string {
  const { market, lander, product } = d;
  const priceOf = (p: string, pack: number) => (p === product.code ? d.prices.find((x) => x.pack === pack)?.minor : undefined);
  const t = (k: string) => esc(resolvePriceTokens(d.copy[k] ?? "", priceOf, market.currency, market.locale));
  const has = (k: string) => (d.copy[k] ?? "") !== "";
  const href = (pack: number) =>
    esc(checkoutUrl({ checkoutOrigin: ctx.checkoutOrigin, marketPath: market.pathPrefix, product: product.code, pack, clickToken: ctx.clickToken }));
  const selfUrl = (prefix: string) => `${ctx.shopOrigin}${prefix}/${lander.slug}`;
  const alternates = [{ locale: market.locale, pathPrefix: market.pathPrefix }, ...d.alternates.filter((a) => a.locale !== market.locale)];
  const legal = (["impressum", "datenschutz", "agb"] as const)
    .map((k) => `<a href="${market.pathPrefix}/legal/${k}">${esc(market.legal[k].title)}</a>`)
    .join(" · ");
  const benefits = ["benefit_1", "benefit_2", "benefit_3"].filter(has);
  const firstPack = d.prices[0]?.pack;

  return `<!doctype html>
<html lang="${market.locale}">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(product.name)}${d.breedName ? ` · ${esc(d.breedName)}` : ""}</title>
${alternates.map((a) => `<link rel="alternate" hreflang="${a.locale}" href="${selfUrl(a.pathPrefix)}">`).join("\n")}
<meta name="ovc-pixel" content="${market.metaPixelId}"><meta name="ovc-dataset" content="${market.metaDatasetId}">
<style>${LANDER_CSS}</style>
</head>
<body data-lander="${lander.id}">
<div class="l-brand">Pfotik</div>
<header class="l-hero">
<h1>${t("headline")}</h1>
${has("lede") ? `<p>${t("lede")}</p>` : ""}
</header>
<main>
${has("breed_body") ? `<section class="l-breed">\n${d.breedName ? `<h2>${esc(d.breedName)}</h2>\n` : ""}<p>${t("breed_body")}</p>\n</section>` : ""}
${benefits.length ? `<section class="l-benefits">\n<ul>\n${benefits.map((k) => `<li>${t(k)}</li>`).join("\n")}\n</ul>\n</section>` : ""}
<section class="l-offer">
<ul>
${d.prices.map((p) => `<li><a data-checkout href="${href(p.pack)}">${p.pack} × ${esc(product.name)} · ${esc(formatMoney(p.minor, market.currency, market.locale))}</a></li>`).join("\n")}
</ul>
</section>
${has("cta") && firstPack !== undefined ? `<section class="l-cta">\n<a data-checkout href="${href(firstPack)}">${t("cta")}</a>\n</section>` : ""}
</main>
<footer class="l-footer">${legal}</footer>
</body>
</html>`;
}
