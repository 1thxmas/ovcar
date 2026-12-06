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

/** Label colour per product, so each product's tin reads as its own. */
const TIN: Record<string, { label: string; band: string }> = { JF: { label: "#2f5d3a", band: "#e9c46a" }, SV: { label: "#7a3b2e", band: "#f1dca7" } };

/**
 * The product, drawn inline: a powder tin with Pfotik's label. Inline SVG keeps the lander one self-contained
 * response (no image request). Holds only the brand and product name, never a price or a claim.
 */
function productTin(code: string, name: string): string {
  const c = TIN[code] ?? { label: "#2f5d3a", band: "#e9c46a" };
  return `<figure class="l-product"><svg viewBox="0 0 320 240" role="img" aria-label="Pfotik ${name}" xmlns="http://www.w3.org/2000/svg">
<ellipse cx="160" cy="222" rx="120" ry="12" fill="#e6dccd"/>
<rect x="92" y="54" width="136" height="164" rx="14" fill="${c.label}"/>
<rect x="92" y="54" width="136" height="164" rx="14" fill="url(#l-shade)"/>
<rect x="86" y="34" width="148" height="30" rx="8" fill="#d8cbb6"/><rect x="86" y="34" width="148" height="10" rx="5" fill="#efe6d8"/>
<rect x="92" y="150" width="136" height="22" fill="${c.band}"/>
<text x="160" y="104" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="24" fill="#fffdf9">Pfotik</text>
<text x="160" y="132" text-anchor="middle" font-family="system-ui,sans-serif" font-weight="600" font-size="16" fill="#fffdf9">${name}</text>
<g fill="${c.label}" transform="translate(160 161)"><ellipse cx="0" cy="3" rx="6" ry="5"/><circle cx="-8" cy="-4" r="2.6"/><circle cx="-3" cy="-8" r="2.6"/><circle cx="3" cy="-8" r="2.6"/><circle cx="8" cy="-4" r="2.6"/></g>
<defs><linearGradient id="l-shade" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".18"/><stop offset=".35" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient></defs>
</svg></figure>`;
}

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
${productTin(product.code, esc(product.name))}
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
