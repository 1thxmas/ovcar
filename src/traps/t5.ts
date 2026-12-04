import { DAY } from "@/domain/clock";
import type { Handler } from "@/http/deps";
import type { Route } from "@/http/router";
import { monitorGoogleClickIds } from "@/monitors/google-click-id";
import { mergeRawQuery, rawQuery } from "@/tracking/params";
import { SEED_EPOCH } from "@/seed/world";
import { clickAndBuy, runFlags, trapWorld, type TrapWorld } from "./adkit";
import { TRAP_SHOP, type ArmResult, type TrapDef } from "./types";

/** Scenario-local third-party tracking hops in front of /go. */
const WHITELIST = ["utm_source", "utm_medium"];
/** By hand: a hop that only forwards the parameters on its whitelist. */
const whitelistHop: Handler = async (req, deps, params) => {
  const kept = [...new URL(req.url).searchParams].filter(([k]) => WHITELIST.includes(k));
  const q = new URLSearchParams(kept).toString();
  return new Response(null, { status: 302, headers: { location: `${deps.shopOrigin}/go/${params.funnel}${q ? `?${q}` : ""}` } });
};
/** Fenced: the same hop preserving every parameter byte for byte, the rule our own /s follows. */
const preservingHop: Handler = async (req, deps, params) =>
  new Response(null, { status: 302, headers: { location: `${deps.shopOrigin}/go/${params.funnel}${mergeRawQuery("", rawQuery(req.url))}` } });

const ROUTES: Route[] = [
  { method: "GET", pattern: /^\/sim\/wl-hop\/(?<funnel>[^/]+)$/, handler: whitelistHop },
  { method: "GET", pattern: /^\/sim\/keep-hop\/(?<funnel>[^/]+)$/, handler: preservingHop },
];

const VISITORS = 3;
/** Platform fixture: Google reports every one of these conversions against its campaign either way. */
const GOOGLE_CAMPAIGN = "21000000042";

/**
 * Trap 5: gclid stripped by a redirect. Three Google visitors buy. By hand the hop whitelists
 * parameters, so gclid, gbraid, wbraid and the campaign vanish: the platform still reports three
 * conversions while the store sees Google orders with no campaign, and the monitor flags it. Fenced:
 * parameters survive the hop and the monitor stays quiet. Each arm is a separate day on the clock,
 * which is the monitor's window.
 */
export const trap: TrapDef = {
  no: 5,
  profile: "chrome-desktop",
  async run(ctx) {
    const arm = async (w: TrapWorld, hop: string, tag: string) => {
      const start = w.clock.now();
      const bought = [];
      for (let i = 0; i < VISITORS; i++) {
        const url = `${TRAP_SHOP}/sim/${hop}/${w.funnel}?utm_source=google&utm_medium=cpc&utm_campaign=jf-search&sub1=${GOOGLE_CAMPAIGN}&gclid=Cj0KCQ${tag}${i}&gbraid=0AAAAA${tag}${i}&wbraid=CjkK${tag}${i}`;
        bought.push(await clickAndBuy(w, url, `${ctx.simRunId}-t5${tag}-${i}`, "chrome-desktop"));
      }
      const landed = new URL(bought[0]!.landedUrl).searchParams;
      w.note(`landed with gclid=${landed.get("gclid") ?? "∅"}, utm_campaign=${landed.get("utm_campaign") ?? "∅"}`);
      w.note(`platform fixture: Google reports ${VISITORS} conversions for campaign ${GOOGLE_CAMPAIGN}`);
      const m = await monitorGoogleClickIds(
        ctx.db,
        { marketCode: w.market.code, origin: "synthetic", simRunId: ctx.simRunId, since: start, until: new Date(start.getTime() + DAY) },
        { clock: w.clock },
      );
      w.note(m.flag ? `monitor: ${m.stats.withoutClickId}/${m.stats.googleOrders} Google orders without click ID → google_no_click_id` : `monitor: ${m.stats.withoutClickId}/${m.stats.googleOrders} Google orders without click ID → ok`);
      if (m.flag) w.rows.push({ table: "flags", id: `google_no_click_id:${m.flag.subject}`, summary: `${m.stats.shareBp / 100}% without click ID` });
      const facts = {
        platformConversions: VISITORS,
        storeGoogleOrders: m.stats.googleOrders,
        ordersWithClickId: m.stats.googleOrders - m.stats.withoutClickId,
        ordersWithCampaign: bought.filter((b) => new URL(b.landedUrl).searchParams.has("utm_campaign")).length,
        gclidOnLanding: landed.has("gclid"),
        flagged: m.flag !== null,
      };
      return { facts, flagged: m.flag !== null };
    };

    const h = trapWorld(ctx, { start: SEED_EPOCH, extra: ROUTES });
    const hr = await arm(h, "wl-hop", "h");
    const byHand: ArmResult = {
      arm: "by_hand",
      outcome: "params_lost",
      asExpected: hr.flagged && !hr.facts.gclidOnLanding && hr.facts.ordersWithClickId === 0,
      facts: hr.facts,
      timeline: h.timeline,
      rows: h.rows,
    };
    const f = trapWorld(ctx, { start: new Date(SEED_EPOCH.getTime() + DAY), extra: ROUTES });
    const fr = await arm(f, "keep-hop", "f");
    const fenced: ArmResult = {
      arm: "fenced",
      outcome: "params_kept",
      asExpected: !fr.flagged && fr.facts.gclidOnLanding && fr.facts.ordersWithClickId === VISITORS,
      facts: fr.facts,
      timeline: f.timeline,
      rows: f.rows,
    };
    return { trapNo: 5, simRunId: ctx.simRunId, profile: "chrome-desktop", byHand, fenced, flags: await runFlags(ctx) };
  },
};
