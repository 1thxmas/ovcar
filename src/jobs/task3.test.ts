import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { and, count, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { auditRuns, copyBlocks, funnels, landers, markets, meta, orders, prices, slotVersions, streams } from "@/db/schema";
import { VirtualClock } from "@/domain/clock";
import { fixtureTranslationProvider, type TranslationProvider } from "@/landers/translate";
import { insertLander, SEED_EPOCH } from "@/seed/world";
import { testDb } from "../../tests/helpers";
import { createJob, getJob, runNextStep, type JobDef, type JobView } from "./runner";
import { AUDIT_STEPS, resetTask3, task3Configs, task3Job, task3Target, type Task3GridRow, type Task3Input } from "./task3";
import { runTask3ByHand } from "./task3-hand";

// Market-agnostic: runs against whichever translated market config exists; skipped before there is one.
const target = task3Target();
const clock = new VirtualClock(SEED_EPOCH.getTime() + 2 * 3_600_000);
const LONG = 180_000;

async function pump(db: Db, def: JobDef<Task3Input>, id: string, until?: string): Promise<JobView> {
  for (let i = 0; i < 40; i++) {
    const v = await runNextStep(db, clock, def, id);
    if (!v) throw new Error("job vanished");
    const failed = v.steps.find((s) => s.status === "failed");
    if (failed || v.status === "done" || (until && v.steps.find((s) => s.key === until)?.status === "done")) return v;
  }
  throw new Error("job did not finish");
}

const counting = (): TranslationProvider & { calls: number } => {
  const p = { ...fixtureTranslationProvider, name: `fixture-test-${randomUUID().slice(0, 8)}`, calls: 0 };
  p.translate = async (prompt, req) => (p.calls++, fixtureTranslationProvider.translate(prompt, req));
  return p;
};

describe.runIf(target)("Task 3 fenced job", () => {
  if (!target) return;
  const { target: t, source: s } = task3Configs(target.code);
  const inScope = (db: Db) =>
    db
      .select({ n: count() })
      .from(landers)
      .where(and(eq(landers.marketCode, s.code), eq(landers.origin, "seed"), inArray(landers.productCode, t.launchScope.products), inArray(landers.type, t.launchScope.landerTypes)))
      .then((r) => r[0]?.n ?? 0);

  async function snapshot(db: Db) {
    const ls = await db.select().from(landers).where(eq(landers.marketCode, t.code));
    const fs = await db.select().from(funnels).where(eq(funnels.marketCode, t.code));
    const ss = fs.length ? await db.select().from(streams).where(inArray(streams.funnelSlug, fs.map((f) => f.slug))) : [];
    return {
      landers: ls.map((l) => `${l.id}:${l.slug}:${l.sourceLanderId}`).sort(),
      copy: ls.length ? (await db.select().from(copyBlocks).where(inArray(copyBlocks.landerId, ls.map((l) => l.id)))).map((c) => `${c.id}:${c.contentHash}`).sort() : [],
      funnels: fs.map((f) => f.slug).sort(),
      slots: ss.length ? (await db.select().from(slotVersions).where(inArray(slotVersions.streamId, ss.map((x) => x.id)))).map((x) => x.id).sort() : [],
      prices: (await db.select().from(prices).where(eq(prices.marketCode, t.code))).map((p) => p.id).sort(),
    };
  }

  /** A fresh provider name, so the translation cache starts empty for this file; counts real calls. */
  const provider = counting();
  afterAll(async () => resetTask3(await testDb(), t.code));

  it(
    "takes the market from absent through draft to live, every lander passing the market audit",
    async () => {
      const db = await testDb();
      await resetTask3(db, t.code);
      expect(await db.select().from(markets).where(eq(markets.code, t.code))).toEqual([]);
      const def = task3Job(provider);
      const id = await createJob(db, clock, def, { marketCode: t.code });
      const drafted = await pump(db, def, id, "draft_market");
      expect(drafted.steps[0]?.status).toBe("done");
      expect((await db.select({ s: markets.status }).from(markets).where(eq(markets.code, t.code)))[0]?.s).toBe("draft");

      const done = await pump(db, def, id);
      expect(done.status).toBe("done");
      expect(done.steps.map((x) => x.key)).toEqual([
        "draft_market",
        "translate",
        "create_landers",
        "build_tracking",
        ...Array.from({ length: AUDIT_STEPS }, (_, n) => `audit_${n + 1}`),
        "go_live",
      ]);
      const n = await inScope(db);
      expect(n).toBeGreaterThanOrEqual(26);
      expect(provider.calls).toBe(n);

      const [m] = await db.select().from(markets).where(eq(markets.code, t.code));
      expect(m?.status).toBe("live");
      const [run] = await db.select().from(auditRuns).where(eq(auditRuns.id, m!.liveAuditRunId!));
      expect(run?.passed).toBe(true);
      const results = run!.results as { slug: string; passed: boolean; checks: { ok: boolean }[] }[];
      expect(results).toHaveLength(n);
      expect(results.every((r) => r.passed && r.checks.length === 12 && r.checks.every((c) => c.ok))).toBe(true);

      const grid = (done.steps.at(-1)?.output as { grid: Task3GridRow[] }).grid;
      expect(grid).toHaveLength(n);
      for (const g of grid) {
        expect(g.audited).toBe(true);
        expect(g.url).toContain(`${t.pathPrefix}/`);
        expect(g.destination).toContain(`/go/${t.pathPrefix.slice(1)}-`);
        expect(g.adName.startsWith(`${t.code}: `)).toBe(true);
      }
      const s1 = await snapshot(db);
      expect([s1.landers.length, s1.funnels.length, s1.slots.length]).toEqual([n, n, n]);
      expect(s1.landers.every((l) => !l.endsWith(":null"))).toBe(true);
    },
    LONG,
  );

  it(
    "is idempotent: a step run twice and a second job change nothing and translate nothing again",
    async () => {
      const db = await testDb();
      const before = await snapshot(db);
      provider.calls = 0;
      const def = task3Job(provider);
      const id = await createJob(db, clock, def, { marketCode: t.code });
      await pump(db, def, id, "create_landers");
      // Run create_landers once more, as a retry after a lost response would.
      await db.execute(sql`UPDATE job_steps SET status = 'pending' WHERE job_id = ${id} AND key = 'create_landers'`);
      await pump(db, def, id, "create_landers");
      const v = await pump(db, def, id);
      expect(v.status).toBe("done");
      expect((await getJob(db, def, id))?.steps.find((x) => x.key === "create_landers")?.attempts).toBe(2);
      expect(provider.calls).toBe(0);
      expect(await snapshot(db)).toEqual(before);
      expect((await db.select({ s: markets.status }).from(markets).where(eq(markets.code, t.code)))[0]?.s).toBe("live");
    },
    LONG,
  );

  it(
    "never goes live on a failing audit, and the schema refuses a shortcut",
    async () => {
      const db = await testDb();
      await resetTask3(db, t.code);
      const def = task3Job();
      const id = await createJob(db, clock, def, { marketCode: t.code });
      await pump(db, def, id, "create_landers");
      // Break one fact the audit reads: the first lander's slot is closed.
      const [l] = await db.select({ id: landers.id }).from(landers).where(eq(landers.marketCode, t.code)).limit(1);
      await db.update(slotVersions).set({ validTo: clock.now() }).where(and(eq(slotVersions.landerId, l!.id), isNull(slotVersions.validTo)));
      const v = await pump(db, def, id);
      const last = v.steps.at(-1);
      expect(last?.key).toBe("go_live");
      expect(last?.status).toBe("failed");
      expect(last?.log.join(" ")).toContain("funnel_slot");
      const [m] = await db.select().from(markets).where(eq(markets.code, t.code));
      expect(m?.status).toBe("draft");
      const [failed] = await db.select().from(auditRuns).where(and(eq(auditRuns.marketCode, t.code), eq(auditRuns.passed, false)));
      expect(failed).toBeDefined();
      await expect(db.execute(sql`UPDATE markets SET status = 'live', live_audit_run_id = ${failed!.id}, live_audit_passed = true WHERE code = ${t.code}`)).rejects.toThrow();
      await expect(db.execute(sql`UPDATE markets SET status = 'live' WHERE code = ${t.code}`)).rejects.toThrow();
    },
    LONG,
  );

  it(
    "reset removes the opened market, so the task runs again from scratch",
    async () => {
      const db = await testDb();
      await resetTask3(db, t.code);
      expect(await db.select().from(markets).where(eq(markets.code, t.code))).toEqual([]);
      expect(await snapshot(db)).toEqual({ landers: [], copy: [], funnels: [], slots: [], prices: [] });
      expect(await db.select().from(auditRuns).where(eq(auditRuns.marketCode, t.code))).toEqual([]);
      expect(await db.select().from(orders).where(and(eq(orders.marketCode, t.code), eq(orders.origin, "synthetic")))).toEqual([]);
      const def = task3Job();
      const id = await createJob(db, clock, def, { marketCode: t.code });
      expect((await pump(db, def, id)).status).toBe("done");
      expect((await db.select({ s: markets.status }).from(markets).where(eq(markets.code, t.code)))[0]?.s).toBe("live");
    },
    LONG,
  );

  it(
    "leaves a trap's synthetic source landers out of the launch scope (QA, ship 2: trap 9 ran first)",
    async () => {
      const db = await testDb();
      await resetTask3(db, t.code);
      const n = await inScope(db);
      // What trap 9 leaves behind: a throwaway lander in the source market, same product and type.
      const [src] = await db.select().from(landers).where(and(eq(landers.marketCode, s.code), eq(landers.origin, "seed"), inArray(landers.productCode, t.launchScope.products), inArray(landers.type, t.launchScope.landerTypes))).limit(1);
      const slug = `t9-test${randomUUID().slice(0, 6)}-a`;
      const synthetic = await insertLander(db, { marketCode: s.code, productCode: src!.productCode, type: src!.type, breedCode: null, slug, copy: { headline: "t9" }, at: SEED_EPOCH, origin: "synthetic" });
      try {
        const def = task3Job();
        const id = await createJob(db, clock, def, { marketCode: t.code });
        expect((await pump(db, def, id)).status).toBe("done");
        expect((await db.select({ s: markets.status }).from(markets).where(eq(markets.code, t.code)))[0]?.s).toBe("live");
        expect((await snapshot(db)).landers).toHaveLength(n);
        expect((await runTask3ByHand(db, clock, t.code)).pages).toHaveLength(n);
      } finally {
        await db.delete(copyBlocks).where(eq(copyBlocks.landerId, synthetic.id));
        await db.delete(landers).where(eq(landers.id, synthetic.id));
      }
    },
    LONG,
  );
});

describe.runIf(target)("Task 3 by hand", () => {
  if (!target) return;
  const { target: t, source: s } = task3Configs(target.code);

  it(
    "clones the source landers with translated text only: red, every leak named, nothing written",
    async () => {
      const db = await testDb();
      const rows = async () =>
        Promise.all([landers, funnels, markets, orders, auditRuns, meta].map((tb) => db.select({ n: count() }).from(tb).then((r) => r[0]?.n)));
      const before = await rows();
      const r = await runTask3ByHand(db, clock, t.code);
      expect(await rows()).toEqual(before);
      expect([r.market, r.source]).toEqual([t.code, s.code]);
      expect(r.pages.length).toBeGreaterThanOrEqual(26);
      expect(r.failingPages).toBe(r.pages.length);
      expect(r.leaks.map((l) => l.id)).toEqual([
        "internal_links",
        "checkout_links",
        "prices",
        "lang_hreflang",
        "pixel_ids",
        "source_residue",
        "funnel_slot",
        "tracking_redirect",
        "legal_pages",
        "click_to_order",
        "ad_names",
      ]);
      const leak = (id: string) => r.leaks.find((l) => l.id === id)!;
      // Every page carries the infrastructure leaks; residue only where the source chrome has source letters.
      for (const id of ["internal_links", "checkout_links", "prices", "lang_hreflang", "pixel_ids", "funnel_slot", "legal_pages", "click_to_order", "ad_names"])
        expect(leak(id).pages, id).toBe(r.pages.length);
      expect(leak("checkout_links").example).toContain(`market ${s.pathPrefix.slice(1)}`);
      expect(leak("lang_hreflang").example).toContain(`html lang is ${s.locale}`);
      expect(leak("click_to_order").example).toContain(`Klaviyo list ${s.klaviyoListId}`);
      expect(leak("source_residue").pages).toBeGreaterThan(0);
      expect(leak("source_residue").pages).toBeLessThan(r.pages.length);
    },
    LONG,
  );
});
