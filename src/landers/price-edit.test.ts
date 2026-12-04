import { describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { landers, prices } from "@/db/schema";
import { VirtualClock } from "@/domain/clock";
import { createDispatcher } from "@/http/router";
import { sourceMarketConfig } from "@/markets/config";
import { SEED_EPOCH } from "@/seed/world";
import { synthDeps, testDb } from "../../tests/helpers";
import { currentPrices } from "./load";
import { editPrice, PriceEditError } from "./price-edit";

const market = sourceMarketConfig();

describe("bounded price edit", () => {
  it("one edit updates every lander and checkout, touching no lander or copy row", async () => {
    const db = await testDb();
    const clock = new VirtualClock(SEED_EPOCH.getTime() + 60_000);
    const [before] = await currentPrices(db, market.code, "JF", clock.now());
    const count = (await db.select().from(landers).where(and(eq(landers.marketCode, market.code), eq(landers.productCode, "JF")))).length;
    expect(count).toBe(26); // 25 breed landers + the generic one
    const r = await editPrice(db, clock, { marketCode: market.code, productCode: "JF", pack: before!.pack, newMinor: before!.minor + 100 });
    expect(r).toMatchObject({ editedLanders: 0, updatedLanders: count, checkoutPriceMinor: before!.minor + 100, oldMinor: before!.minor });
    const [row] = await db.select().from(prices).where(and(eq(prices.marketCode, market.code), eq(prices.validFrom, clock.now())));
    expect(row).toMatchObject({ origin: "synthetic", amountMinor: before!.minor + 100 });

    // Checkout charges the new price.
    const { deps } = synthDeps(db, "price-edit-1", clock.now());
    const res = await createDispatcher(deps)(
      new Request("http://checkout.test/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ m: market.pathPrefix.slice(1), p: "JF", pk: before!.pack, key: "price-edit-order-1" }),
      }),
    );
    expect(((await res.json()) as { totalMinor: number }).totalMinor).toBe(before!.minor + 100 + market.shippingMinor);
  });

  it("refuses non-integer, missing and out-of-bounds prices with a typed error", async () => {
    const db = await testDb();
    const clock = new VirtualClock(SEED_EPOCH.getTime() + 120_000);
    const [p] = await currentPrices(db, market.code, "SV", clock.now());
    const edit = (newMinor: number, pack = p!.pack) => editPrice(db, clock, { marketCode: market.code, productCode: "SV", pack, newMinor });
    await expect(edit(p!.minor + 0.5)).rejects.toMatchObject({ code: "not_integer" });
    await expect(edit(Math.round(p!.minor * 1.31))).rejects.toMatchObject({ code: "out_of_bounds" });
    await expect(edit(Math.round(p!.minor * 0.69))).rejects.toMatchObject({ code: "out_of_bounds" });
    await expect(edit(p!.minor, 7)).rejects.toBeInstanceOf(PriceEditError);
    const ok = await edit(Math.round(p!.minor * 1.3));
    expect(ok.editedLanders).toBe(0);
    expect(ok.updatedLanders).toBe(0); // no SV landers before Task 1 runs
  });
});
