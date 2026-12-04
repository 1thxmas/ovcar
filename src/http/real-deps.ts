import { getDb } from "@/db/client";
import { systemClock } from "@/domain/clock";
import { env } from "@/env";
import type { Deps, Handler } from "./deps";

/** Deps for real HTTP traffic: system clock, origin "real". */
export function realDeps(): Deps {
  const e = env();
  return {
    db: getDb(),
    clock: systemClock,
    secret: e.APP_SECRET,
    shopOrigin: e.SHOP_ORIGIN,
    checkoutOrigin: e.CHECKOUT_ORIGIN ?? e.SHOP_ORIGIN,
    origin: "real",
  };
}

/** Adapt a click-path handler to a Next route export. */
export const nextRoute =
  (h: Handler) =>
  async (req: Request, ctx: { params: Promise<Record<string, string>> }): Promise<Response> => {
    try {
      return await h(req, realDeps(), await ctx.params);
    } catch (err) {
      console.error(err);
      return new Response("Ta korak ni uspel. Nič ni izgubljeno, lahko ga ponoviš.", { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } });
    }
  };
