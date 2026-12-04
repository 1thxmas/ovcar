import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { copyBlocks, landers, markets, prices } from "@/db/schema";
import type { Clock } from "@/domain/clock";
import { currentPrices, loadLander } from "./load";
import { renderLander } from "./render";

/** A price edit may move a price by at most this much (basis points of the current price). */
export const PRICE_EDIT_BOUND_BP = 3000;

export const PriceEditInput = z.object({
  marketCode: z.string().min(1),
  productCode: z.string().regex(/^[A-Z]{2}$/),
  pack: z.number().int().positive(),
  newMinor: z.number(),
});
export type PriceEditInput = z.infer<typeof PriceEditInput>;

export class PriceEditError extends Error {
  constructor(
    readonly code: "not_integer" | "no_current_price" | "out_of_bounds",
    message: string,
  ) {
    super(message);
    this.name = "PriceEditError";
  }
}

export interface PriceEditResult {
  oldMinor: number;
  newMinor: number;
  /** Lander and copy rows touched by the edit. Measured, and always 0: prices live only in the price list. */
  editedLanders: number;
  /** Landers whose rendered page changed (rendered before and after). */
  updatedLanders: number;
  /** What checkout charges for this pack now. */
  checkoutPriceMinor: number;
}

const RENDER_CTX = { shopOrigin: "", checkoutOrigin: "", clickToken: null };

/**
 * The one way to change a price: insert a new price version (valid_from = now, origin synthetic).
 * Bounded: integer minor units within ±30 % of the current price, else a typed PriceEditError.
 */
export async function editPrice(db: Db, clock: Clock, raw: PriceEditInput): Promise<PriceEditResult> {
  const input = PriceEditInput.parse(raw);
  if (!Number.isSafeInteger(input.newMinor) || input.newMinor <= 0)
    throw new PriceEditError("not_integer", `${input.newMinor} is not a positive integer of minor units`);
  const now = clock.now();
  const current = (await currentPrices(db, input.marketCode, input.productCode, now)).find((p) => p.pack === input.pack);
  if (!current) throw new PriceEditError("no_current_price", `no current price for ${input.productCode} pack ${input.pack} in ${input.marketCode}`);
  const bound = Math.floor((current.minor * PRICE_EDIT_BOUND_BP) / 10_000);
  if (Math.abs(input.newMinor - current.minor) > bound)
    throw new PriceEditError("out_of_bounds", `${input.newMinor} is more than ±${PRICE_EDIT_BOUND_BP / 100} % from ${current.minor}`);

  const [market] = await db.select().from(markets).where(eq(markets.code, input.marketCode));
  if (!market) throw new PriceEditError("no_current_price", `no market ${input.marketCode}`);
  const affected = await db
    .select({ id: landers.id, slug: landers.slug })
    .from(landers)
    .where(and(eq(landers.marketCode, input.marketCode), eq(landers.productCode, input.productCode)))
    .orderBy(asc(landers.slug));
  const ids = affected.map((l) => l.id);
  const fingerprint = async () => {
    const out = new Map<string, string>();
    if (!ids.length) return out;
    for (const l of await db.select({ id: landers.id, u: landers.updatedAt }).from(landers).where(inArray(landers.id, ids))) out.set(l.id, l.u.toISOString());
    for (const c of await db.select().from(copyBlocks).where(inArray(copyBlocks.landerId, ids))) out.set(c.landerId, `${out.get(c.landerId) ?? ""}|${c.key}:${c.contentHash}`);
    return out;
  };
  const render = async () => {
    const out = new Map<string, string>();
    for (const l of affected) {
      const d = await loadLander(db, market.pathPrefix, l.slug, now);
      if (d) out.set(l.id, renderLander(d, RENDER_CTX));
    }
    return out;
  };

  const [rowsBefore, pagesBefore] = [await fingerprint(), await render()];
  await db.insert(prices).values({
    marketCode: input.marketCode,
    productCode: input.productCode,
    pack: input.pack,
    amountMinor: input.newMinor,
    validFrom: now,
    origin: "synthetic",
  });
  const [rowsAfter, pagesAfter] = [await fingerprint(), await render()];
  const after = (await currentPrices(db, input.marketCode, input.productCode, now)).find((p) => p.pack === input.pack);
  return {
    oldMinor: current.minor,
    newMinor: input.newMinor,
    editedLanders: ids.filter((id) => rowsBefore.get(id) !== rowsAfter.get(id)).length,
    updatedLanders: ids.filter((id) => pagesBefore.get(id) !== pagesAfter.get(id)).length,
    checkoutPriceMinor: after?.minor ?? current.minor,
  };
}
