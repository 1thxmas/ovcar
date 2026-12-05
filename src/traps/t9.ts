import { and, count, eq, isNull } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Db } from "@/db/client";
import { clicks, copyBlocks, slotVersions } from "@/db/schema";
import { HOUR } from "@/domain/clock";
import { clicksBySlotVersion, swapSlot } from "@/http/slots";
import { hash, insertFunnel, insertLander, SEED_EPOCH } from "@/seed/world";
import { adDestination } from "@/tracking/urls";
import { Arm, fakeFbclid, fillMacros, finishArm, genericFunnel, type GenericFunnel } from "./kit";
import { PROFILES } from "./browser";
import { TRAP_SHOP, type ArmResult, type TrapDef } from "./types";

export const CLICKS_BEFORE = 3;
export const CLICKS_AFTER = 2;

/**
 * Trap 9: swapping a lander in a slot. Each arm gets its own funnel whose slot 1 serves lander A,
 * takes clicks, swaps to lander B, takes more clicks, then reports clicks per lander. By hand the
 * slot is edited in place and stats are keyed by (stream, slot_no), so old clicks move to the new
 * lander. Fenced, swapSlot() closes version 1 and inserts version 2, and stats are keyed by
 * slot_version_id.
 */
export const trap: TrapDef = {
  no: 9,
  profile: "none",
  async run(ctx) {
    const f = await genericFunnel(ctx.db, SEED_EPOCH);
    const seen = new Set<string>();
    const tag = `t9-${hash(ctx.simRunId).slice(0, 10)}`;
    const copy = Object.fromEntries((await ctx.db.select().from(copyBlocks).where(eq(copyBlocks.landerId, f.landerId))).map((b) => [b.key, b.text]));
    const lander = (suffix: string) =>
      insertLander(ctx.db, { marketCode: f.marketCode, productCode: f.productCode, type: "TSL", breedCode: null, slug: `${tag}-${suffix}`, copy, at: SEED_EPOCH, origin: "synthetic" });
    const [a, b] = [await lander("a"), await lander("b")];

    const runArm = async (arm: Arm): Promise<ArmResult> => {
      const slug = `${tag}-${arm.kind === "by_hand" ? "hand" : "fenced"}`;
      const { streamId } = await insertFunnel(ctx.db, { slug, marketCode: f.marketCode, productCode: f.productCode, landerId: a.id, at: arm.clock.now() });
      arm.extraRows.push(
        { table: "funnels", id: slug, summary: `funnel ${slug}, stream ${streamId}` },
        { table: "slot_versions", id: `${streamId}:1:1`, summary: `slot 1 v1 → lander ${a.slug}` },
      );
      arm.log(`funnel ${slug}: slot 1 serves lander ${a.slug}`);
      const landed = await clicksThrough(arm, f, slug, CLICKS_BEFORE);
      arm.advance(HOUR, "an hour later the slot gets a new lander");
      if (arm.kind === "by_hand") {
        await ctx.db.update(slotVersions).set({ landerId: b.id }).where(and(eq(slotVersions.streamId, streamId), eq(slotVersions.slotNo, 1)));
        arm.log(`edit slot 1 in place: lander ${a.slug} → ${b.slug}`);
      } else {
        const s = await swapSlot(ctx.db, { streamId, slotNo: 1, landerId: b.id, at: arm.clock.now() });
        arm.extraRows.push({ table: "slot_versions", id: s.openedId, summary: `slot 1 v${s.version} → lander ${b.slug}; v1 closed` });
        arm.log(`swap slot 1: close v1 (lander ${a.slug}), open v${s.version} (lander ${b.slug})`);
      }
      landed.push(...(await clicksThrough(arm, f, slug, CLICKS_AFTER)));

      const perLander = arm.kind === "by_hand" ? await statsBySlot(ctx.db, slug) : await statsBySlotVersion(ctx.db, streamId);
      const onA = perLander.get(a.id) ?? 0;
      const onB = perLander.get(b.id) ?? 0;
      arm.log(`report: lander ${a.slug} ${onA} clicks, lander ${b.slug} ${onB} clicks`);
      const servedA = landed.filter((p) => p.endsWith(`/${a.slug}`)).length;
      const split = onA === CLICKS_BEFORE && onB === CLICKS_AFTER;
      return finishArm(arm, seen, {
        outcome: split ? "rows_split" : "rows_merged",
        asExpected: arm.kind === "by_hand" ? onA === 0 && onB === CLICKS_BEFORE + CLICKS_AFTER : split,
        facts: {
          statsKey: arm.kind === "by_hand" ? "(stream, slot_no)" : "slot_version_id",
          clicksServedLanderA: servedA,
          clicksServedLanderB: landed.length - servedA,
          reportedLanderA: onA,
          reportedLanderB: onB,
          landerA: a.slug,
          landerB: b.slug,
        },
      });
    };

    const h = new Arm("by_hand", ctx);
    h.extraRows.push({ table: "landers", id: a.id, summary: `lander ${a.slug}` }, { table: "landers", id: b.id, summary: `lander ${b.slug}` });
    const byHand = await runArm(h);
    const fenced = await runArm(new Arm("fenced", ctx));
    return { trapNo: 9, simRunId: ctx.simRunId, profile: "none", byHand, fenced, flags: [] };
  },
};

/** n ad clicks through /go, each a new visitor ten minutes apart. Returns the lander paths served. */
async function clicksThrough(arm: Arm, f: GenericFunnel, funnelSlug: string, n: number): Promise<string[]> {
  const paths: string[] = [];
  for (let i = 0; i < n; i++) {
    arm.advance(10 * 60_000, "a new visitor clicks the ad");
    const url = fillMacros(adDestination(TRAP_SHOP, funnelSlug), f, { key: "fbclid", value: `${fakeFbclid(arm.deps.simRunId ?? "", arm.kind)}${arm.clock.now().getTime()}` });
    const res = await arm.dispatch(new Request(url, { headers: { "user-agent": PROFILES["chrome-desktop"].userAgent } }));
    paths.push(new URL(res.headers.get("location") ?? TRAP_SHOP).pathname);
  }
  return paths;
}

/** By hand: clicks keyed by (stream, slot_no), shown against whatever the slot serves now. */
async function statsBySlot(db: Db, funnelSlug: string): Promise<Map<string | null, number>> {
  const clicked = alias(slotVersions, "clicked");
  const now = alias(slotVersions, "now");
  const rows = await db
    .select({ landerId: now.landerId, n: count(clicks.id) })
    .from(clicks)
    .innerJoin(clicked, eq(clicked.id, clicks.slotVersionId))
    .innerJoin(now, and(eq(now.streamId, clicked.streamId), eq(now.slotNo, clicked.slotNo), isNull(now.validTo)))
    .where(eq(clicks.funnelSlug, funnelSlug))
    .groupBy(now.landerId);
  return new Map(rows.map((r) => [r.landerId, r.n]));
}

/** Fenced: clicks keyed by slot_version_id; each version keeps the lander it served. */
async function statsBySlotVersion(db: Db, streamId: string): Promise<Map<string | null, number>> {
  const m = new Map<string | null, number>();
  for (const v of await clicksBySlotVersion(db, streamId)) m.set(v.landerId, (m.get(v.landerId) ?? 0) + v.clicks);
  return m;
}
