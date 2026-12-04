import { describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { VirtualClock } from "@/domain/clock";
import { SEED_EPOCH } from "@/seed/world";
import { testDb } from "../../tests/helpers";
import { byHandPriceEdit, handDefects, missedByHand, runTask1ByHand } from "./task1-hand";

const clock = new VirtualClock(SEED_EPOCH.getTime() + 3_600_000);
const rowCount = async (db: Awaited<ReturnType<typeof testDb>>) =>
  (await db.execute(sql`SELECT (SELECT count(*) FROM landers) + (SELECT count(*) FROM clicks) + (SELECT count(*) FROM orders) + (SELECT count(*) FROM prices) AS n`))[0];

describe("Task 1 by hand", () => {
  it("25 pasted pages, red with specifics: n missing click ID, m stale price, nothing persisted", async () => {
    const db = await testDb();
    const before = await rowCount(db);
    const r = await runTask1ByHand(db, clock);
    expect(await rowCount(db)).toEqual(before);
    expect(r.pages).toHaveLength(25);
    const expectN = r.pages.filter((_, i) => handDefects(i).missingClickId).length;
    const expectM = r.pages.filter((_, i) => handDefects(i).stalePrice).length;
    expect([r.n, r.m]).toEqual([expectN, expectM]);
    expect(r.n).toBeGreaterThan(0);
    expect(r.m).toBeGreaterThan(0);
    r.pages.forEach((p, i) => {
      const d = handDefects(i);
      const want = [d.missingClickId && "checkout_links", d.stalePrice && "prices"].filter(Boolean);
      expect(p.failing.map((c) => c.id), p.slug).toEqual(want);
    });
    expect(r.pages[1]?.failing[0]?.detail).toContain("no click token");
    expect(r.failingPages).toBe(r.pages.filter((p) => p.failing.length).length);
  });

  it("a manual price edit misses pages, and the prices check counts them", async () => {
    const db = await testDb();
    const r = await byHandPriceEdit(db, clock);
    const missed = Array.from({ length: 25 }, (_, i) => i).filter(missedByHand).length;
    expect(r).toMatchObject({ pages: 25, edited: 25 - missed, stillOld: missed });
    expect(r.newMinor).not.toBe(r.oldMinor);
  });
});
