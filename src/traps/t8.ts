import { adInstances } from "@/db/schema";
import { buildAdName } from "@/domain/adname";
import { DAY, HOUR } from "@/domain/clock";
import { ingestInsights, InsightsRow, type InsightsWireRow } from "@/ingest/insights";
import { loadVocabulary } from "@/ingest/vocab";
import { runFlags, runIds, trapWorld } from "./adkit";
import type { ArmResult, TrapDef } from "./types";

/**
 * Trap 8: uploaded but not spending. An ad uploaded three days ago reads ACTIVE, but its ad set is
 * paused, so it has spent nothing. By hand: the status column says ACTIVE. Fenced: ACTIVE, older
 * than 48 h, zero spend raises not_spending with a likely cause from the fields the pull carries.
 * Two controls must stay quiet: a zero-spend ad only 24 h old, and an ACTIVE ad that spends.
 */
export const trap: TrapDef = {
  no: 8,
  profile: "none",
  async run(ctx) {
    const vocab = loadVocabulary();

    const pullFor = (w: ReturnType<typeof trapWorld>, arm: string) => {
      const id = runIds(ctx.simRunId, `t8${arm}`);
      const now = w.clock.now().getTime();
      const name = (hook: number) => buildAdName({ market: w.market.code, product: "JF", type: "TSL", breed: "DAC", script: 30, hook, editor: "LS", version: 1 });
      const ad = (n: number, createdAgo: number, adsetStatus: string, dailySpend: string[]) =>
        dailySpend.map(
          (spend, d): InsightsWireRow => ({
            ad_id: id(n),
            ad_name: name(n + 1),
            adset_id: id(80 + n),
            campaign_id: id(90),
            effective_status: "ACTIVE",
            created_time: new Date(now - createdAgo).toISOString().replace(/\.\d{3}Z$/, "+0000"),
            spend,
            date_start: new Date(now - (dailySpend.length - d) * DAY).toISOString().slice(0, 10),
            impressions: spend === "0.00" ? "0" : "1400",
            adset_effective_status: adsetStatus,
          }),
        );
      return {
        silent: id(0),
        rows: [
          ...ad(0, 72 * HOUR, "PAUSED", ["0.00", "0.00", "0.00"]),
          ...ad(1, 24 * HOUR, "ACTIVE", ["0.00"]),
          ...ad(2, 72 * HOUR, "ACTIVE", ["18.40", "21.05", "19.90"]),
        ],
      };
    };

    // ---- by hand: the ads manager status column ----
    const h = trapWorld(ctx);
    const hp = pullFor(h, "h");
    h.note("pull: 3 ads, all effective_status ACTIVE");
    const latest = new Map(hp.rows.map((r) => [r.ad_id, InsightsRow.parse(r)]));
    await ctx.db.insert(adInstances).values(
      [...latest.values()].map((r) => ({
        adId: r.ad_id,
        campaignId: r.campaign_id,
        adsetId: r.adset_id,
        marketCode: h.market.code,
        name: r.ad_name,
        parseStatus: "ok",
        effectiveStatus: r.effective_status,
        createdTime: r.created_time,
        origin: "synthetic" as const,
        simRunId: ctx.simRunId,
      })),
    );
    for (const r of latest.values()) {
      h.note(`status column: ${r.ad_id} ${r.effective_status}`);
      h.rows.push({ table: "ad_instances", id: r.ad_id, summary: `${r.ad_name}: ${r.effective_status}` });
    }
    const silentStatus = latest.get(hp.silent)?.effective_status ?? null;
    const byHand: ArmResult = {
      arm: "by_hand",
      outcome: "no_flag",
      asExpected: silentStatus === "ACTIVE",
      facts: { status: silentStatus, hoursSinceUpload: 72, spend: "0.00", flagged: false },
      timeline: h.timeline,
      rows: h.rows,
    };

    // ---- fenced: the same pull through the ingest monitor ----
    const f = trapWorld(ctx);
    const fp = pullFor(f, "f");
    f.note("pull: 3 ads through ingest");
    const res = await ingestInsights(ctx.db, fp.rows, { clock: f.clock, vocab, marketCode: f.market.code, origin: "synthetic", simRunId: ctx.simRunId });
    for (const a of res.ads) f.rows.push({ table: "ad_instances", id: a.adId, summary: `${a.name}: ${a.effectiveStatus}, spend ${a.spendMinor} minor` });
    const ns = res.flags.filter((x) => x.kind === "not_spending");
    for (const fl of ns) {
      f.note(`flag not_spending on ${fl.subject}: ${(fl.detail as { likelyCause: string }).likelyCause}`);
      f.rows.push({ table: "flags", id: `not_spending:${fl.subject}`, summary: String((fl.detail as { likelyCause: string }).likelyCause) });
    }
    const cause = (ns[0]?.detail as { likelyCause?: string } | undefined)?.likelyCause ?? null;
    const fenced: ArmResult = {
      arm: "fenced",
      outcome: "flag_raised",
      asExpected: ns.length === 1 && ns[0]?.subject === fp.silent && cause === "ad set is PAUSED",
      facts: { status: "ACTIVE", hoursSinceUpload: 72, spend: "0.00", flagged: ns.length === 1, likelyCause: cause, controlsFlagged: ns.filter((x) => x.subject !== fp.silent).length },
      timeline: f.timeline,
      rows: f.rows,
    };
    return { trapNo: 8, simRunId: ctx.simRunId, profile: "none", byHand, fenced, flags: await runFlags(ctx) };
  },
};
