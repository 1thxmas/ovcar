import { inArray } from "drizzle-orm";
import { clicks } from "@/db/schema";
import { buildAdName, parseAdName } from "@/domain/adname";
import { ingestInsights } from "@/ingest/insights";
import { lintName } from "@/ingest/suggest";
import { loadVocabulary } from "@/ingest/vocab";
import { clickAndBuy, filledDestination, runFlags, runIds, trapWorld, type TrapWorld } from "./adkit";
import type { ArmResult, TrapDef } from "./types";

/**
 * Trap 6: an ad name the parser can't read. By hand: an en dash and an unknown product code go live
 * unchecked, so their orders carry no script or hook. Fenced: the lint rejects both with the exact
 * reason and a fix before upload; if a bad name reaches the platform anyway, ingest flags wont_parse.
 */
export const trap: TrapDef = {
  no: 6,
  profile: "none",
  async run(ctx) {
    const vocab = loadVocabulary();
    const w0 = trapWorld(ctx);
    const good = (hook: number) => buildAdName({ market: w0.market.code, product: "JF", type: "TSL", breed: "LAB", script: 14, hook, editor: "AB", version: 1 });
    const typed = [good(3).replace(" - ", " – "), good(4).replace(/: JF /, ": GF ")]; // en dash; "GF" for Gelenk-Fit

    /** Orders whose click name yields a script and hook, read with the one grammar. */
    const scriptHook = async (w: TrapWorld, clickIds: string[]) => {
      const rows = await ctx.db.select({ sub4: clicks.sub4 }).from(clicks).where(inArray(clicks.id, clickIds));
      return rows.map((r) => {
        const p = parseAdName(r.sub4 ?? "", vocab);
        w.note(p.ok ? `report: ${r.sub4} → S${p.parts.script} H${p.parts.hook}` : `report: ${r.sub4} → no script, no hook`);
        return p.ok;
      });
    };

    // ---- by hand: names uploaded as typed ----
    const h = trapWorld(ctx);
    const hid = runIds(ctx.simRunId, "t6h");
    const hClicks: string[] = [];
    for (const [i, name] of typed.entries()) {
      h.note(`ad uploaded as typed: ${name}`);
      const o = await clickAndBuy(h, filledDestination(h.funnel, { campaignId: hid(90), adsetId: hid(80), adId: hid(i), name }, `IwAR6h${i}`), `${ctx.simRunId}-t6h-${i}`);
      if (o.clickId) hClicks.push(o.clickId);
    }
    const hRead = await scriptHook(h, hClicks);
    const byHand: ArmResult = {
      arm: "by_hand",
      outcome: "no_flag",
      asExpected: hRead.length === 2 && hRead.every((ok) => !ok),
      facts: { namesUploaded: typed.length, orders: hRead.length, ordersWithScriptAndHook: hRead.filter(Boolean).length, flagsRaised: 0 },
      timeline: h.timeline,
      rows: h.rows,
    };

    // ---- fenced: lint before upload, the fix goes live; ingest catches a name that bypassed the lint ----
    const f = trapWorld(ctx);
    const fid = runIds(ctx.simRunId, "t6f");
    const verdicts = typed.map((name) => lintName(name, vocab));
    const fClicks: string[] = [];
    for (const [i, v] of verdicts.entries()) {
      f.note(`lint: ${typed[i]} rejected: ${v.reason}; fix: ${v.suggestion}`);
      const live = v.suggestion ?? good(3 + i);
      const o = await clickAndBuy(f, filledDestination(f.funnel, { campaignId: fid(90), adsetId: fid(80), adId: fid(i), name: live }, `IwAR6f${i}`), `${ctx.simRunId}-t6f-${i}`);
      if (o.clickId) fClicks.push(o.clickId);
    }
    const fRead = await scriptHook(f, fClicks);
    const bypass = await ingestInsights(
      ctx.db,
      typed.map((name, i) => ({
        ad_id: fid(10 + i),
        ad_name: name,
        adset_id: fid(80),
        campaign_id: fid(90),
        effective_status: "ACTIVE",
        created_time: f.clock.now().toISOString(),
        spend: "4.20",
        date_start: f.clock.now().toISOString().slice(0, 10),
      })),
      { clock: f.clock, vocab, marketCode: f.market.code, origin: "synthetic", simRunId: ctx.simRunId },
    );
    for (const fl of bypass.flags) {
      f.note(`ingest: ${fl.kind} on ad ${fl.subject}`);
      f.rows.push({ table: "flags", id: `${fl.kind}:${fl.subject}`, summary: String((fl.detail as { reason: string }).reason) });
    }
    for (const a of bypass.ads) f.rows.push({ table: "ad_instances", id: a.adId, summary: `${a.name} (${a.parseStatus})` });
    const wontParse = bypass.flags.filter((x) => x.kind === "wont_parse");
    const fenced: ArmResult = {
      arm: "fenced",
      outcome: "lint_rejected",
      asExpected:
        verdicts.every((v) => !v.ok && v.reason && v.suggestion && parseAdName(v.suggestion, vocab).ok) &&
        fRead.length === 2 &&
        fRead.every(Boolean) &&
        wontParse.length === 2,
      facts: {
        lintRejected: verdicts.filter((v) => !v.ok).length,
        enDashReason: verdicts[0]?.reason ?? null,
        unknownProductReason: verdicts[1]?.reason ?? null,
        ordersWithScriptAndHook: fRead.filter(Boolean).length,
        wontParseFlags: wontParse.length,
      },
      timeline: f.timeline,
      rows: f.rows,
    };
    return { trapNo: 6, simRunId: ctx.simRunId, profile: "none", byHand, fenced, flags: await runFlags(ctx) };
  },
};
