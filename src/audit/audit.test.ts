import { beforeAll, describe, expect, it } from "vitest";
import { and, eq, isNull } from "drizzle-orm";
import { landers, slotVersions } from "@/db/schema";
import { MUTANTS } from "@/chaos/mutants";
import { VirtualClock } from "@/domain/clock";
import { loadMarketConfigs } from "@/markets/config";
import { SEED_EPOCH } from "@/seed/world";
import { CHECKOUT, SECRET, SHOP, testDb } from "../../tests/helpers";
import { runChecks } from "./checks";
import { collectAuditInput } from "./collect";
import { auditLander } from "./lander";
import { CHECK_IDS, type AuditInput } from "./types";

const env = { secret: SECRET, shopOrigin: SHOP, checkoutOrigin: CHECKOUT };
const baselines: { name: string; input: AuditInput }[] = [];

beforeAll(async () => {
  const db = await testDb();
  const clock = new VirtualClock(SEED_EPOCH);
  // Every seeded market's generic lander (source and derived), plus one breed lander in the source market.
  for (const m of loadMarketConfigs().filter((c) => c.seededLive)) {
    const rows = await db.select().from(landers).where(eq(landers.marketCode, m.code));
    const generic = rows.find((l) => l.breedCode === null);
    if (generic) baselines.push({ name: `${m.code} ${generic.slug}`, input: await collectAuditInput(db, clock, env, generic.id) });
    const breed = rows.find((l) => l.breedCode !== null);
    if (breed) baselines.push({ name: `${m.code} ${breed.slug}`, input: await collectAuditInput(db, clock, env, breed.id) });
  }
});

describe("market audit", () => {
  it("every check id has a mutant, and runChecks reports every check id", () => {
    expect(Object.keys(MUTANTS).sort()).toEqual([...CHECK_IDS].sort());
    expect(runChecks(baselines[0]!.input).map((c) => c.id)).toEqual([...CHECK_IDS]);
  });

  it("passes the seeded landers of every live market (source and derived)", () => {
    expect(baselines.length).toBeGreaterThanOrEqual(4);
    for (const b of baselines) expect(runChecks(b.input).filter((c) => !c.ok), b.name).toEqual([]);
  });

  it.each([...CHECK_IDS])("kills the %s mutant, and only that check flips", (id) => {
    for (const b of baselines) {
      const flipped = runChecks(MUTANTS[id](b.input)).filter((c) => !c.ok);
      expect(flipped.map((c) => c.id), b.name).toEqual([id]);
      expect(flipped[0]?.detail.length).toBeGreaterThan(0);
    }
  });

  it("the source_residue mutant puts back what the derived market's transform removes", () => {
    const ch = baselines.find((b) => b.input.residue.patterns.includes("ß"));
    expect(ch).toBeDefined();
    const r = runChecks(MUTANTS.source_residue(ch!.input)).find((c) => c.id === "source_residue");
    expect(r?.detail).toContain("ß");
  });

  it("reads the database: a closed slot fails funnel_slot on the real lander", async () => {
    const db = await testDb();
    const clock = new VirtualClock(SEED_EPOCH);
    const b = baselines.find((x) => x.input.lander.breedCode !== null)!;
    await db.update(slotVersions).set({ validTo: SEED_EPOCH }).where(and(eq(slotVersions.landerId, b.input.lander.id), isNull(slotVersions.validTo)));
    const a = await auditLander(db, clock, env, b.input.lander.id);
    expect(a.passed).toBe(false);
    expect(a.checks.find((c) => c.id === "funnel_slot")).toMatchObject({ ok: false, detail: expect.stringContaining("slot closed") });
    await db.update(slotVersions).set({ validTo: null }).where(eq(slotVersions.landerId, b.input.lander.id));
  });
});
