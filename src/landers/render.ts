import { checkoutUrl } from "@/tracking/urls";
import { formatMoney } from "@/domain/money";
import { resolvePriceTokens } from "./tokens";
import type { LanderData } from "./load";

export interface RenderCtx {
  shopOrigin: string;
  checkoutOrigin: string;
  clickToken: string | null;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Server-rendered lander HTML. The audit reads exactly this output. (P1: unstyled skeleton.) */
export function renderLander(d: LanderData, ctx: RenderCtx): string {
  const { market, lander, product } = d;
  const priceOf = (p: string, pack: number) => (p === product.code ? d.prices.find((x) => x.pack === pack)?.minor : undefined);
  const t = (k: string) => esc(resolvePriceTokens(d.copy[k] ?? "", priceOf, market.currency, market.locale));
  const href = (pack: number) =>
    checkoutUrl({ checkoutOrigin: ctx.checkoutOrigin, marketPath: market.pathPrefix, product: product.code, pack, clickToken: ctx.clickToken });
  const legal = (["impressum", "datenschutz", "agb"] as const)
    .map((k) => `<a href="${market.pathPrefix}/legal/${k}">${esc(market.legal[k].title)}</a>`)
    .join(" · ");
  return `<!doctype html>
<html lang="${market.locale}">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(product.name)}${d.breedName ? ` · ${esc(d.breedName)}` : ""}</title>
${d.alternates.map((a) => `<link rel="alternate" hreflang="${a.locale}" href="${ctx.shopOrigin}${a.pathPrefix}/${lander.slug}">`).join("\n")}
<meta name="ovc-pixel" content="${market.metaPixelId}"><meta name="ovc-dataset" content="${market.metaDatasetId}">
</head>
<body data-lander="${lander.id}">
<h1>${t("headline")}</h1>
<p>${t("lede")}</p>
${d.prices
  .map((p) => `<p><a data-checkout href="${esc(href(p.pack))}">${p.pack} × ${esc(product.name)} · ${esc(formatMoney(p.minor, market.currency, market.locale))}</a></p>`)
  .join("\n")}
<footer>${legal}</footer>
</body>
</html>`;
}
