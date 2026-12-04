import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { adInstances, adNameHistory, flags } from "@/db/schema";
import { buildAdName } from "@/domain/adname";
import { HOUR, VirtualClock } from "@/domain/clock";
import { SEED_EPOCH } from "@/seed/world";
import { testDb } from "../../tests/helpers";
import { ingestInsights, InsightsRow, type InsightsWireRow } from "./insights";
import { loadVocabulary, sourceMarket } from "./vocab";

const m = sourceMarket();
const vocab = loadVocabulary();
const name = (o: Partial<{ breed: string; hook: number; version: number }> = {}) =>
  buildAdName({ market: m.code, product: "JF", type: "TSL", breed: o.breed ?? "LAB", script: 14, hook: o.hook ?? 3, editor: "AB", version: o.version ?? 1 });
const graphTime = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, "+0000");
const row = (o: Partial<InsightsWireRow> & { ad_id: string }): InsightsWireRow => ({
  ad_name: name(),
  adset_id: "2300001",
  campaign_id: "1200001",
  effective_status: "ACTIVE",
  created_time: graphTime(new Date(SEED_EPOCH.getTime() - 10 * 24 * HOUR)),
  spend: "12.34",
  date_start: "2026-11-29",
  impressions: "900",
  ...o,
});
const opts = (simRunId: string, at = SEED_EPOCH) => ({ clock: new VirtualClock(at), vocab, marketCode: m.code, origin: "synthetic" as const, simRunId });

describe("insights ingest", () => {
  it("parses the wire format: decimal spend via parseDecimal, Graph's +0000 offset; rejects a float spend", async () => {
    const r = InsightsRow.parse(row({ ad_id: "1" }));
    expect(r.created_time.toISOString()).toBe("2026-11-20T00:00:00.000Z");
    expect(InsightsRow.safeParse({ ...row({ ad_id: "1" }), spend: 12.34 }).success).toBe(false);
    const db = await testDb();
    const res = await ingestInsights(db, [row({ ad_id: "8100001", spend: "0.105" }), row({ ad_id: "8100001", spend: "12.30", date_start: "2026-11-28" })], opts("ingest-spend"));
    expect(res.ads[0]?.spendMinor).toBe(11 + 1230);
  });

  it("flags wont_parse with the exact reason and a suggested fix, en dash and unknown product", async () => {
    const db = await testDb();
    const res = await ingestInsights(
      db,
      [row({ ad_id: "8200001", ad_name: name().replace(" - ", " – ") }), row({ ad_id: "8200002", ad_name: name().replace("JF", "GF") })],
      opts("ingest-wont-parse"),
    );
    expect(res.flags.map((f) => [f.kind, f.subject])).toEqual([["wont_parse", "8200001"], ["wont_parse", "8200002"]]);
    expect(res.flags[0]?.detail).toMatchObject({ reason: expect.stringContaining("U+2013"), suggestion: name() });
    expect(res.flags[1]?.detail).toMatchObject({ reason: expect.stringContaining('unknown product code "GF"'), suggestion: name(), guessed: true });
    const [a] = await db.select().from(adInstances).where(eq(adInstances.adId, "8200001"));
    expect(a).toMatchObject({ parseStatus: "wont_parse", creativeKey: null });
  });

  it("keeps name history and flags renamed_live_ad, within one pull and across pulls", async () => {
    const db = await testDb();
    await ingestInsights(db, [row({ ad_id: "8300001", date_start: "2026-11-20" })], opts("ingest-rename"));
    const res = await ingestInsights(db, [row({ ad_id: "8300001", ad_name: name({ version: 2 }), date_start: "2026-11-25" })], opts("ingest-rename"));
    expect(res.flags).toEqual([{ kind: "renamed_live_ad", subject: "8300001", detail: { from: name(), to: name({ version: 2 }), seenOn: "2026-11-25" } }]);
    const hist = await db.select().from(adNameHistory).where(eq(adNameHistory.adId, "8300001"));
    expect(hist.map((h) => h.name).sort()).toEqual([name(), name({ version: 2 })]);
    const [a] = await db.select().from(adInstances).where(eq(adInstances.adId, "8300001"));
    expect(a?.name).toBe(name({ version: 2 }));
    const one = await ingestInsights(
      db,
      [row({ ad_id: "8300002", ad_name: name({ hook: 4 }), date_start: "2026-11-28" }), row({ ad_id: "8300002", ad_name: name({ hook: 5 }), date_start: "2026-11-29" })],
      opts("ingest-rename-2"),
    );
    expect(one.flags.map((f) => f.kind)).toEqual(["renamed_live_ad"]);
    expect(one.ads[0]?.names).toEqual([name({ hook: 4 }), name({ hook: 5 })]);
  });

  it("one creative in several ad sets: several ad_ids, one creative key", async () => {
    const db = await testDb();
    const res = await ingestInsights(db, [row({ ad_id: "8400001", adset_id: "2300001" }), row({ ad_id: "8400002", adset_id: "2300002" })], opts("ingest-creative"));
    expect(new Set(res.ads.map((a) => a.creativeKey)).size).toBe(1);
    expect(res.ads.map((a) => a.adId)).toEqual(["8400001", "8400002"]);
  });

  it("flags not_spending only for ACTIVE, older than 48 h, zero spend, with a cause from the fields", async () => {
    const db = await testDb();
    const old = graphTime(new Date(SEED_EPOCH.getTime() - 72 * HOUR));
    const young = graphTime(new Date(SEED_EPOCH.getTime() - 24 * HOUR));
    const res = await ingestInsights(
      db,
      [
        row({ ad_id: "8500001", created_time: old, spend: "0.00", impressions: "0", adset_effective_status: "PAUSED" }),
        row({ ad_id: "8500002", created_time: old, spend: "0", adset_daily_budget: "0" }),
        row({ ad_id: "8500003", created_time: old, spend: "0", impressions: "0", ad_review_feedback: { "global": { "Circumventing systems": "..." } } }),
        row({ ad_id: "8500004", created_time: old, spend: "0", impressions: "0" }),
        row({ ad_id: "8500005", created_time: young, spend: "0" }),
        row({ ad_id: "8500006", created_time: old, spend: "0.01" }),
        row({ ad_id: "8500007", created_time: old, spend: "0", effective_status: "PAUSED" }),
      ],
      opts("ingest-not-spending"),
    );
    const causes = Object.fromEntries(res.flags.map((f) => [f.subject, (f.detail as { likelyCause: string }).likelyCause]));
    expect(Object.keys(causes).sort()).toEqual(["8500001", "8500002", "8500003", "8500004"]);
    expect(causes["8500001"]).toBe("ad set is PAUSED");
    expect(causes["8500002"]).toBe("ad set daily budget is 0");
    expect(causes["8500003"]).toContain("creative rejected");
    expect(causes["8500004"]).toContain("never delivered");
    const stored = await db.select().from(flags).where(eq(flags.simRunId, "ingest-not-spending"));
    expect(stored).toHaveLength(4);
    // Re-ingesting the same pull raises nothing twice.
    await ingestInsights(db, [row({ ad_id: "8500001", created_time: old, spend: "0", adset_effective_status: "PAUSED" })], opts("ingest-not-spending"));
    expect(await db.select().from(flags).where(eq(flags.simRunId, "ingest-not-spending"))).toHaveLength(4);
  });
});
