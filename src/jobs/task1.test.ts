import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "@/db/client";
import { copyBlocks, funnels, jobs, landers, prices, slotVersions, streams } from "@/db/schema";
import { VirtualClock } from "@/domain/clock";
import { fixtureCopyProvider, type CopyProvider } from "@/landers/copy-provider";
import { editPrice } from "@/landers/price-edit";
import { sourceMarketConfig } from "@/markets/config";
import { SEED_EPOCH } from "@/seed/world";
import { testDb } from "../../tests/helpers";
import { createJob, getJob, runNextStep, type JobDef, type JobView } from "./runner";
import { resetTask1, task1, task1Job, TASK1_PRODUCT, type Task1Input } from "./task1";

const market = sourceMarketConfig();
const clock = new VirtualClock(SEED_EPOCH.getTime() + 3_600_000);

async function runToDone(db: Db, def: JobDef<Task1Input>, id: string): Promise<JobView> {
  for (let i = 0; i < 40; i++) {
    const v = await runNextStep(db, clock, def, id);
    const failed = v?.steps.find((s) => s.status === "failed");
    if (failed) throw new Error(`${failed.key}: ${failed.log.join(" | ")}`);
    if (v?.status === "done") return v;
  }
  throw new Error("job did not finish");
}

async function snapshot(db: Db) {
  const ls = await db.select().from(landers).where(and(eq(landers.marketCode, market.code), eq(landers.productCode, TASK1_PRODUCT)));
  const ids = ls.map((l) => l.id);
  const fs = await db.select().from(funnels).where(and(eq(funnels.marketCode, market.code), eq(funnels.productCode, TASK1_PRODUCT)));
  const ss = fs.length ? await db.select().from(streams).where(inArray(streams.funnelSlug, fs.map((f) => f.slug))) : [];
  return {
    landers: ls.map((l) => `${l.id}:${l.updatedAt.toISOString()}:${l.jobId}`).sort(),
    copy: ids.length ? (await db.select().from(copyBlocks).where(inArray(copyBlocks.landerId, ids))).map((c) => `${c.id}:${c.contentHash}`).sort() : [],
    funnels: fs.map((f) => f.slug).sort(),
    slots: ss.length ? (await db.select().from(slotVersions).where(inArray(slotVersions.streamId, ss.map((s) => s.id)))).map((s) => s.id).sort() : [],
  };
}

/** The fixture provider under a fresh name, so the copy cache starts empty, counting real calls. */
const counting = (): CopyProvider & { calls: number } => {
  const p = { ...fixtureCopyProvider, name: `fixture-test-${randomUUID().slice(0, 8)}`, calls: 0 };
  p.generate = async (prompt, req) => (p.calls++, fixtureCopyProvider.generate(prompt, req));
  return p;
};

describe("Task 1 fenced job", () => {
  it("runs to done: 25 landers, funnels and slots, audited, a grid of 25 live links", async () => {
    const db = await testDb();
    await resetTask1(db);
    const provider = counting();
    const def = task1Job(provider);
    const id = await createJob(db, clock, def, {});
    const done = await runToDone(db, def, id);
    expect(done.steps.map((s) => s.key)).toEqual([
      "validate_breeds",
      "generate_copy",
      "lint_copy",
      "create_landers",
      "build_tracking",
      "smoke_audit_1",
      "smoke_audit_2",
      "smoke_audit_3",
      "smoke_audit_4",
      "smoke_audit_5",
      "finish",
    ]);
    expect(provider.calls).toBe(25);
    const grid = (done.steps.at(-1)?.output as { grid: { breed: string; url: string; destination: string; adName: string; audited: boolean }[] }).grid;
    expect(grid).toHaveLength(25);
    for (const g of grid) {
      expect(g.audited).toBe(true);
      expect(g.url).toMatch(new RegExp(`${market.pathPrefix}/senior-vital-`));
      expect(g.destination).toContain(`/go/${market.pathPrefix.slice(1)}-sv-`);
      expect(g.adName).toBe(`${market.code}: SV - TSL - ${g.breed} - S001 - H01 - OV - V1`);
    }
    const s = await snapshot(db);
    expect([s.landers.length, s.funnels.length, s.slots.length, s.copy.length]).toEqual([25, 25, 25, 175]);
    expect(s.landers.every((l) => l.endsWith(`:${id}`))).toBe(true);

    // A rerun of the same inputs reads the copy cache and calls the provider zero times.
    const again = await createJob(db, clock, def, {});
    const v = await runToDone(db, def, again);
    expect(provider.calls).toBe(25);
    expect(v.steps.find((x) => x.key === "generate_copy")?.log[0]).toContain("0 generated, 25 from cache");
  });

  it("rerunning a done job changes nothing", async () => {
    const db = await testDb();
    const [job] = await db.select().from(jobs).where(eq(jobs.kind, task1.kind)).limit(1);
    const before = { rows: await snapshot(db), view: await getJob(db, task1, job!.id) };
    await runNextStep(db, clock, task1, job!.id);
    await runNextStep(db, clock, task1, job!.id);
    expect(await snapshot(db)).toEqual(before.rows);
    expect(await getJob(db, task1, job!.id)).toEqual(before.view);
  });

  it("a double createJob + run does not duplicate landers", async () => {
    const db = await testDb();
    const before = await snapshot(db);
    const [a, b] = await Promise.all([createJob(db, clock, task1, {}), createJob(db, clock, task1, {})]);
    await runToDone(db, task1, a);
    await runToDone(db, task1, b);
    const after = await snapshot(db);
    expect(after).toEqual(before);
  });

  it("a price edit after the job updates all 25 SV landers and edits none", async () => {
    const db = await testDb();
    const later = new VirtualClock(clock.now().getTime() + 60_000);
    const r = await editPrice(db, later, { marketCode: market.code, productCode: TASK1_PRODUCT, pack: 1, newMinor: market.prices[TASK1_PRODUCT]!["1"]! + 200 });
    expect(r).toMatchObject({ editedLanders: 0, updatedLanders: 25 });
  });

  it("resetTask1 removes the job's landers, funnels, jobs and price edits", async () => {
    const db = await testDb();
    await resetTask1(db);
    const s = await snapshot(db);
    expect([s.landers.length, s.funnels.length, s.slots.length, s.copy.length]).toEqual([0, 0, 0, 0]);
    expect(await db.select().from(jobs).where(eq(jobs.kind, task1.kind))).toEqual([]);
    expect(await db.select().from(prices).where(eq(prices.origin, "synthetic"))).toEqual([]);
    expect((await db.select().from(landers).where(eq(landers.marketCode, market.code))).length).toBe(26); // seeded JF untouched
  });
});
