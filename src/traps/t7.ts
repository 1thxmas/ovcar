import { buildAdName } from "@/domain/adname";
import { DAY } from "@/domain/clock";
import { creativeReport } from "@/ingest/creative-report";
import { ingestInsights, type InsightsWireRow } from "@/ingest/insights";
import { loadVocabulary } from "@/ingest/vocab";
import { clickAndBuy, filledDestination, runFlags, runIds, trapWorld, type TrapWorld } from "./adkit";
import type { ArmResult, TrapDef } from "./types";

/**
 * Trap 7: renaming a live ad. One creative runs as two ads in two ad sets; on day 2 someone renames
 * one of them (V1 → V2). By hand: orders grouped by ad name split into two rows. Fenced: ad_id (sub3)
 * identifies the instance, the parsed name is the creative key, the rename raises renamed_live_ad and
 * name history is kept; the report shows healed next to as-reported.
 */
export const trap: TrapDef = {
  no: 7,
  profile: "none",
  async run(ctx) {
    const vocab = loadVocabulary();

    /** Same traffic in both arms: ad 0 (ad set A) and ad 1 (ad set B), ad 0 renamed on day 2. */
    const drive = async (w: TrapWorld, arm: string) => {
      const id = runIds(ctx.simRunId, `t7${arm}`);
      const v = (version: number) => buildAdName({ market: w.market.code, product: "JF", type: "TSL", breed: "BOR", script: 21, hook: 2, editor: "MK", version });
      const ads = [
        { campaignId: id(90), adsetId: id(80), adId: id(0) },
        { campaignId: id(90), adsetId: id(81), adId: id(1) },
      ];
      const orderIds: string[] = [];
      const insights: InsightsWireRow[] = [];
      const pull = (ad: (typeof ads)[number], name: string) =>
        insights.push({ ad_id: ad.adId, ad_name: name, adset_id: ad.adsetId, campaign_id: ad.campaignId, effective_status: "ACTIVE", created_time: new Date(w.clock.now().getTime() - DAY).toISOString(), spend: "9.80", date_start: w.clock.now().toISOString().slice(0, 10) });
      const buy = async (ad: (typeof ads)[number], name: string, n: number) => {
        for (let i = 0; i < n; i++) orderIds.push((await clickAndBuy(w, filledDestination(w.funnel, { ...ad, name }, `IwAR7${arm}${orderIds.length}`), `${ctx.simRunId}-t7${arm}-${orderIds.length}`)).orderId);
      };
      w.note(`ads live: ${ads[0]!.adId} and ${ads[1]!.adId} as ${v(1)}`);
      await buy(ads[0]!, v(1), 2);
      await buy(ads[1]!, v(1), 1);
      pull(ads[0]!, v(1));
      pull(ads[1]!, v(1));
      w.clock.advance(2 * DAY);
      w.note(`ad ${ads[0]!.adId} renamed to ${v(2)} while live`);
      await buy(ads[0]!, v(2), 2);
      pull(ads[0]!, v(2));
      pull(ads[1]!, v(1));
      return { orderIds, insights, ads };
    };

    // ---- by hand: the spreadsheet groups orders by ad name ----
    const h = trapWorld(ctx);
    const hRun = await drive(h, "h");
    const hReport = await creativeReport(ctx.db, hRun.orderIds);
    for (const r of hReport.asReported) h.note(`report row "${r.key}": ${r.orders} orders`);
    const byHand: ArmResult = {
      arm: "by_hand",
      outcome: "rows_split",
      asExpected: hReport.asReported.length === 2,
      facts: { orders: hRun.orderIds.length, rowsByName: hReport.asReported.length, ordersPerRow: hReport.asReported.map((r) => r.orders).join(" + "), renameFlagged: false },
      timeline: h.timeline,
      rows: h.rows,
    };

    // ---- fenced: ingest keys instances by ad_id, aggregates by creative key, flags the rename ----
    const f = trapWorld(ctx);
    const fRun = await drive(f, "f");
    const ingest = await ingestInsights(ctx.db, fRun.insights, { clock: f.clock, vocab, marketCode: f.market.code, origin: "synthetic", simRunId: ctx.simRunId });
    for (const fl of ingest.flags) f.note(`ingest: ${fl.kind} on ad ${fl.subject}`);
    for (const a of ingest.ads) f.rows.push({ table: "ad_instances", id: a.adId, summary: `${a.name} → creative ${a.creativeKey}` });
    for (const a of ingest.ads) for (const n of a.names) f.rows.push({ table: "ad_name_history", id: a.adId, summary: n });
    const fReport = await creativeReport(ctx.db, fRun.orderIds);
    for (const r of fReport.healed) f.note(`healed row ${r.key}: ${r.orders} orders from ads ${r.adIds.join(", ")}`);
    const renamed = ingest.flags.filter((x) => x.kind === "renamed_live_ad");
    const healed = fReport.healed[0];
    const renamedAd = ingest.ads.find((a) => a.adId === fRun.ads[0]!.adId);
    const fenced: ArmResult = {
      arm: "fenced",
      outcome: "rows_merged",
      asExpected:
        fReport.healed.length === 1 &&
        healed?.orders === fRun.orderIds.length &&
        healed.adIds.length === 2 &&
        fReport.asReported.length === 2 &&
        renamed.length === 1 &&
        renamed[0]?.subject === fRun.ads[0]!.adId &&
        renamedAd?.names.length === 2,
      facts: {
        orders: fRun.orderIds.length,
        healedRows: fReport.healed.length,
        asReportedRows: fReport.asReported.length,
        adIdsInCreative: healed?.adIds.length ?? 0,
        creativeKey: healed?.key ?? null,
        renameFlagged: renamed.length === 1,
        namesInHistory: renamedAd?.names.length ?? 0,
      },
      timeline: f.timeline,
      rows: f.rows,
    };
    return { trapNo: 7, simRunId: ctx.simRunId, profile: "none", byHand, fenced, flags: await runFlags(ctx) };
  },
};
