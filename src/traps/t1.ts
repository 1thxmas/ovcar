import { SEED_EPOCH } from "@/seed/world";
import { CLICK_TOKEN_PARAM, rawQuery } from "@/tracking/params";
import { adDestination } from "@/tracking/urls";
import { HAND_LANDER_PATH, handRoutes, payAtHandCheckout, runHandLanderScript } from "./handworld";
import { Arm, checkoutHref, clickById, fakeFbclid, fillMacros, finishArm, genericFunnel, orderKey, outcomeOf, payAtCheckout } from "./kit";
import { TRAP_CHECKOUT, TRAP_SHOP, type TrapDef } from "./types";

const IG_REFERER = "https://l.instagram.com/";

/**
 * Trap 1: cross-domain in an in-app browser. The visitor taps an ad in Instagram, lands in the in-app
 * browser, taps Buy and is handed to Safari on the checkout origin. By hand the click ID lives only in
 * a lander-origin script cookie; fenced, the server-side vault and the signed token in the checkout
 * URL carry it.
 */
export const trap: TrapDef = {
  no: 1,
  profile: "ig-inapp-ios",
  async run(ctx) {
    const f = await genericFunnel(ctx.db, SEED_EPOCH);
    const seen = new Set<string>();

    // By hand: the ad points at a hand-made lander that keeps the click in its own cookie.
    const h = new Arm("by_hand", ctx, { routes: handRoutes(f) });
    const hb = h.browser("ig-inapp-ios");
    const handFbclid = fakeFbclid(ctx.simRunId, "by_hand");
    const handDest = fillMacros(`${TRAP_SHOP}${HAND_LANDER_PATH}${rawQuery(adDestination(TRAP_SHOP, f.funnelSlug))}`, f, { key: "fbclid", value: handFbclid });
    h.log("tap the ad in Instagram's in-app browser");
    const hl = await hb.navigate(handDest, IG_REFERER);
    runHandLanderScript(h, hb, hl.url);
    const handHref = checkoutHref(await hl.res.text());
    if (!handHref) throw new Error("hand lander has no checkout link");
    hb.handoffToSystemBrowser();
    h.log("tap Buy: Instagram hands the checkout to Safari, every cookie stays behind");
    const ho = await payAtHandCheckout(h, hb, handHref, orderKey(ctx, 1, "by_hand"));
    const byHand = await finishArm(h, seen, {
      outcome: outcomeOf(ho.attribution.level),
      asExpected: ho.attribution.level === "none",
      facts: {
        clickIdOnOrder: ho.attribution.clickId !== null,
        attributionLevel: ho.attribution.level,
        clickIdKeptIn: `script cookie on ${new URL(TRAP_SHOP).host}`,
        checkoutHost: new URL(handHref).host,
        tokenInCheckoutUrl: false,
        fbclid: handFbclid,
      },
    });

    // Fenced: the builder's destination, /go records the click, every checkout link carries the token.
    const z = new Arm("fenced", ctx);
    const zb = z.browser("ig-inapp-ios");
    const fbclid = fakeFbclid(ctx.simRunId, "fenced");
    z.log("tap the ad in Instagram's in-app browser");
    const zl = await zb.navigate(fillMacros(adDestination(TRAP_SHOP, f.funnelSlug), f, { key: "fbclid", value: fbclid }), IG_REFERER);
    const href = checkoutHref(await zl.res.text());
    if (!href) throw new Error("lander has no checkout link");
    zb.handoffToSystemBrowser();
    z.log("tap Buy: Instagram hands the checkout to Safari, every cookie stays behind");
    const zo = await payAtCheckout(z, zb, href, orderKey(ctx, 1, "fenced"));
    const click = await clickById(ctx.db, zo.attribution.clickId);
    const fenced = await finishArm(z, seen, {
      outcome: outcomeOf(zo.attribution.level),
      asExpected: zo.attribution.level === "ad" && click?.captureAt === "go" && click.fbclid === fbclid,
      facts: {
        clickIdOnOrder: zo.attribution.clickId !== null,
        attributionLevel: zo.attribution.level,
        attributionReason: zo.attribution.reason,
        clickIdKeptIn: "server-side vault, signed token in the checkout URL",
        checkoutHost: new URL(href).host,
        tokenInCheckoutUrl: (new URL(href).searchParams.get(CLICK_TOKEN_PARAM) ?? "") !== "",
        clickCapturedAt: click?.captureAt ?? null,
        adId: click?.sub3 ?? null,
        fbclid: click?.fbclid ?? null,
      },
    });
    if (new URL(href).origin !== TRAP_CHECKOUT) throw new Error("trap 1 must cross origins");
    return { trapNo: 1, simRunId: ctx.simRunId, profile: "ig-inapp-ios", byHand, fenced, flags: [] };
  },
};
