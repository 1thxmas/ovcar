import { formatMoney, type Currency } from "@/domain/money";

export const PRICE_TOKEN = /\{\{price:([A-Z]{2}):(\d+)\}\}/g;
export const ANY_TOKEN = /\{\{[^}]*\}\}/g;

/** Resolve price tokens at render. Copy never holds a price literal; only the price list does. */
export function resolvePriceTokens(
  text: string,
  priceOf: (product: string, pack: number) => number | undefined,
  currency: Currency,
  locale: string,
): string {
  return text.replace(PRICE_TOKEN, (whole, product: string, pack: string) => {
    const minor = priceOf(product, Number(pack));
    return minor === undefined ? whole : formatMoney(minor, currency, locale);
  });
}
