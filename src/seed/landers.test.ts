import { describe, expect, it } from "vitest";
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { copyBlocks, funnels, landers, slotVersions, streams } from "@/db/schema";
import { createDispatcher } from "@/http/router";
import { readBreeds } from "@/landers/copy";
import { sourceMarketConfig } from "@/markets/config";
import { synthDeps, testDb } from "../../tests/helpers";

describe("seeded JF breed landers", () => {
  it("25 landers in the source market, each with copy, a funnel and an open slot v1", async () => {
    const db = await testDb();
    const m = sourceMarketConfig();
    const rows = await db.select().from(landers).where(and(eq(landers.marketCode, m.code), isNotNull(landers.breedCode)));
    expect(rows.map((r) => r.slug).sort()).toEqual(readBreeds().map((b) => `gelenk-fit-${b.slug}`).sort());
    for (const r of rows) {
      expect((await db.select().from(copyBlocks).where(eq(copyBlocks.landerId, r.id))).length).toBe(7);
      const [slot] = await db
        .select({ funnel: funnels.slug, version: slotVersions.version })
        .from(slotVersions)
        .innerJoin(streams, eq(streams.id, slotVersions.streamId))
        .innerJoin(funnels, eq(funnels.slug, streams.funnelSlug))
        .where(and(eq(slotVersions.landerId, r.id), isNull(slotVersions.validTo)));
      expect(slot).toEqual({ funnel: `${m.pathPrefix.slice(1)}-jf-${r.slug.replace("gelenk-fit-", "")}`, version: 1 });
    }
  });

  it("renders the TSL structure through the real handler", async () => {
    const db = await testDb();
    const m = sourceMarketConfig();
    const { deps } = synthDeps(db, "seed-landers-1");
    const res = await createDispatcher(deps)(new Request(`http://shop.test${m.pathPrefix}/gelenk-fit-beagle`));
    const html = await res.text();
    expect(res.status).toBe(200);
    for (const hook of ["l-hero", "l-breed", "l-benefits", "l-offer", "l-cta", "l-footer"]) expect(html).toContain(`class="${hook}"`);
    expect(html.match(/data-checkout/g)?.length).toBe(3); // two packs + CTA
    expect(html).not.toContain("{{");
  });
});
