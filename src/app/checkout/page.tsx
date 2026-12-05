import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { products } from "@/db/schema";
import { formatMoney, type Currency } from "@/domain/money";
import { systemClock } from "@/domain/clock";
import { env } from "@/env";
import { currentPrices, marketByPrefix } from "@/landers/load";
import checkoutCopy from "../../../fixtures/checkout.json";
import { sl } from "@/messages/sl";
import { sourceMarketConfig } from "@/markets/config";
import { demoBuyers } from "@/orders/buyers";
import coupons from "../../../fixtures/task2/coupons.json";
import { CheckoutForm } from "./form";

export const dynamic = "force-dynamic";

export type CheckoutCopy = (typeof checkoutCopy)[keyof typeof checkoutCopy];

/** The shop's checkout: order summary in the market's language, priced from the price list at render. */
export default async function Checkout({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const db = getDb();
  const market = /^[a-z]{2}$/.test(q.m ?? "") ? await marketByPrefix(db, `/${q.m}`) : null;
  const locale = market?.locale ?? sourceMarketConfig().locale;
  const copy = (checkoutCopy as Record<string, CheckoutCopy>)[locale.slice(0, 2)] ?? Object.values(checkoutCopy)[0]!;
  const [product] = market && /^[A-Z]{2}$/.test(q.p ?? "") ? await db.select().from(products).where(eq(products.code, q.p!)) : [];
  const pack = Number(q.pk ?? "1");
  const price = market && product ? (await currentPrices(db, market.code, product.code, systemClock.now())).find((x) => x.pack === pack) : undefined;
  const shop = env().SHOP_ORIGIN;

  return (
    <div className="checkout">
      <p className="checkout__strip">{sl.checkout.strip}</p>
      <main className="checkout__main" lang={locale}>
        <p className="checkout__brand">Pfotik</p>
        <h1>{copy.title}</h1>
        {!market || !product || !price ? (
          <p role="alert">{copy.invalid}</p>
        ) : (
          (() => {
            const fmt = (minor: number) => formatMoney(minor, market.currency as Currency, market.locale);
            return (
              <>
                <div className="checkout__card" role="group" aria-label={copy.order}>
                  <h2>{copy.order}</h2>
                  <dl>
                    <dt>{pack} × {product.name}</dt>
                    <dd>{fmt(price.minor)}</dd>
                    <dt>{copy.shipping}</dt>
                    <dd>{fmt(market.shippingMinor)}</dd>
                    <dt className="checkout__total">{copy.total} <small>{copy.vat}</small></dt>
                    <dd className="checkout__total">{fmt(price.minor + market.shippingMinor)}</dd>
                  </dl>
                </div>
                <CheckoutForm m={q.m!} p={product.code} pk={String(pack)} ovc={q.ovc ?? ""} copy={copy} myClick={`${shop}/#tvoj-klik`} locale={market.locale} buyers={demoBuyers().filter((b) => b.role !== "t1_buyer").map((b) => ({ id: b.id, firstName: b.firstName, role: b.role }))} coupons={coupons.map((c) => c.code)} />
              </>
            );
          })()
        )}
      </main>
    </div>
  );
}
