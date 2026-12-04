import { SEED_EPOCH } from "@/seed/world";
import { adDestination, lintDestination } from "@/tracking/urls";
import { Arm, checkoutHref, clickById, fakeFbclid, fillMacros, finishArm, genericFunnel, orderKey, outcomeOf, payAtCheckout } from "./kit";
import { TRAP_SHOP, type TrapDef } from "./types";

/**
 * Trap 2: UTMs without a click ID. By hand the ad points straight at the lander with UTMs only, so
 * the order lands on a channel, never an ad. Fenced, the destination comes from adDestination() (the
 * lint rejects the hand one), /go mints its own click ID and the order lands on the ad.
 */
export const trap: TrapDef = {
  no: 2,
  profile: "chrome-desktop",
  async run(ctx) {
    const f = await genericFunnel(ctx.db, SEED_EPOCH);
    const seen = new Set<string>();

    const h = new Arm("by_hand", ctx);
    const hb = h.browser("chrome-desktop");
    const handDest = `${TRAP_SHOP}${f.landerPath}?utm_source=facebook&utm_medium=paid_social&utm_campaign=${f.funnelSlug}`;
    const lint = lintDestination(handDest, TRAP_SHOP);
    h.log(`destination lint: ${lint.ok ? "passed" : `rejected, ${lint.reason}`}`);
    h.log("click the ad (the platform appends no click ID)");
    const hl = await hb.navigate(handDest, "https://www.facebook.com/");
    const handHref = checkoutHref(await hl.res.text());
    if (!handHref) throw new Error("lander has no checkout link");
    h.advance(3 * 60_000, "read the lander for 3 minutes");
    const ho = await payAtCheckout(h, hb, handHref, orderKey(ctx, 2, "by_hand"));
    const handClick = await clickById(ctx.db, ho.attribution.clickId);
    const byHand = await finishArm(h, seen, {
      outcome: outcomeOf(ho.attribution.level),
      asExpected: ho.attribution.level === "channel",
      facts: {
        destination: handDest,
        lintPassed: lint.ok,
        lintReason: lint.ok ? null : lint.reason,
        attributionLevel: ho.attribution.level,
        channel: handClick?.utmSource ?? null,
        adId: handClick?.sub3 ?? null,
        fbc: handClick?.fbc ?? null,
      },
    });

    const z = new Arm("fenced", ctx);
    const zb = z.browser("chrome-desktop");
    const template = adDestination(TRAP_SHOP, f.funnelSlug);
    const zlint = lintDestination(template, TRAP_SHOP);
    z.log(`destination lint: ${zlint.ok ? "passed" : `rejected, ${zlint.reason}`}`);
    const fbclid = fakeFbclid(ctx.simRunId, "fenced");
    const tappedAt = z.clock.now().getTime();
    z.log("click the ad (the platform fills the macros and appends fbclid)");
    const zl = await zb.navigate(fillMacros(template, f, { key: "fbclid", value: fbclid }), "https://www.facebook.com/");
    const href = checkoutHref(await zl.res.text());
    if (!href) throw new Error("lander has no checkout link");
    z.advance(3 * 60_000, "read the lander for 3 minutes");
    const zo = await payAtCheckout(z, zb, href, orderKey(ctx, 2, "fenced"));
    const click = await clickById(ctx.db, zo.attribution.clickId);
    const expectedFbc = `fb.1.${tappedAt}.${fbclid}`;
    const fenced = await finishArm(z, seen, {
      outcome: outcomeOf(zo.attribution.level),
      asExpected: zlint.ok && zo.attribution.level === "ad" && click?.fbc === expectedFbc,
      facts: {
        destination: template,
        lintPassed: zlint.ok,
        attributionLevel: zo.attribution.level,
        ourClickId: click?.id ?? null,
        clickCapturedAt: click?.captureAt ?? null,
        adId: click?.sub3 ?? null,
        fbc: click?.fbc ?? null,
        fbcExpected: expectedFbc,
      },
    });
    return { trapNo: 2, simRunId: ctx.simRunId, profile: "chrome-desktop", byHand, fenced, flags: [] };
  },
};
