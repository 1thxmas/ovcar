import { shortlinks } from "@/db/schema";
import { hash, SEED_EPOCH } from "@/seed/world";
import { PLATFORM_CLICK_IDS, rawQuery } from "@/tracking/params";
import { adDestination } from "@/tracking/urls";
import { handRoutes } from "./handworld";
import { Arm, checkoutHref, fakeFbclid, fillMacros, finishArm, genericFunnel, orderKey, payAtCheckout } from "./kit";
import { TRAP_SHOP, type ArmResult, type TrapDef } from "./types";

/** The shortlink code a run owns: named after its simRunId so runs never collide. */
export const trapShortCode = (simRunId: string) => `t3-${hash(simRunId)}`;

/**
 * Trap 3: a shortener hop. The ad points at a short link and the platform appends its parameters. By
 * hand a third-party shortener redirects without the query, so the click ID is lost at the first
 * hop. Fenced, /s/{code} merges every incoming parameter into its target, byte for byte.
 */
export const trap: TrapDef = {
  no: 3,
  profile: "chrome-desktop",
  async run(ctx) {
    const f = await genericFunnel(ctx.db, SEED_EPOCH);
    const seen = new Set<string>();
    const code = trapShortCode(ctx.simRunId);
    const target = `/go/${f.funnelSlug}`;
    const adQuery = (arm: "by_hand" | "fenced") =>
      rawQuery(fillMacros(adDestination(TRAP_SHOP, f.funnelSlug), f, { key: "fbclid", value: fakeFbclid(ctx.simRunId, arm) }));

    const runArm = async (arm: Arm, entry: string): Promise<ArmResult> => {
      const b = arm.browser("chrome-desktop");
      const sent = `${TRAP_SHOP}${entry}${adQuery(arm.kind)}`;
      arm.log(`click the ad: it points at ${entry}`);
      const { res, url } = await b.navigate(sent, "https://www.facebook.com/");
      const redirects = b.hops.length - 1;
      const sentQuery = rawQuery(new URL(sent).href);
      const landed = rawQuery(url);
      const kept = landed.startsWith(sentQuery + "&") || landed === sentQuery;
      const landedParams = new URL(url).searchParams;
      // The redirect that dropped the query: the hop right before the first one without it.
      const firstWithout = b.hops.findIndex((h) => !rawQuery(h.url).startsWith(sentQuery));
      const lostAt = kept || firstWithout < 1 ? null : new URL(b.hops[firstWithout - 1]!.url).pathname;
      arm.log(kept ? "every ad parameter reached the lander, byte for byte" : `the redirect at ${lostAt ?? "?"} dropped the query`);
      const href = checkoutHref(await res.text());
      if (!href) throw new Error("lander has no checkout link");
      const order = await payAtCheckout(arm, b, href, orderKey(ctx, 3, arm.kind));
      return finishArm(arm, seen, {
        outcome: kept ? "params_kept" : "params_lost",
        asExpected: arm.kind === "by_hand" ? !kept && order.attribution.level === "none" : kept && order.attribution.level === "ad",
        facts: {
          entry,
          redirects,
          paramsKept: kept,
          lostAtHop: lostAt,
          clickIdOnLander: PLATFORM_CLICK_IDS.some((k) => landedParams.has(k)),
          adIdOnLander: landedParams.get("sub3"),
          attributionLevel: order.attribution.level,
        },
      });
    };

    const byHand = await runArm(new Arm("by_hand", ctx, { routes: handRoutes(f, { [code]: target }) }), `/sim/shortener/${code}`);

    const z = new Arm("fenced", ctx);
    await ctx.db.insert(shortlinks).values({ code, target, createdAt: z.clock.now() }).onConflictDoNothing();
    z.extraRows.push({ table: "shortlinks", id: code, summary: `shortlink /s/${code} → ${target}` });
    const fenced = await runArm(z, `/s/${code}`);
    return { trapNo: 3, simRunId: ctx.simRunId, profile: "chrome-desktop", byHand, fenced, flags: [] };
  },
};
