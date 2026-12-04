import { DAY } from "@/domain/clock";
import { SEED_EPOCH } from "@/seed/world";
import { rawQuery, VISITOR_COOKIE } from "@/tracking/params";
import { adDestination } from "@/tracking/urls";
import { HAND_COOKIE, HAND_LANDER_PATH, handRoutes, payAtHandCheckout, runHandLanderScript } from "./handworld";
import { Arm, checkoutHref, clickById, fakeFbclid, fillMacros, finishArm, genericFunnel, orderKey, outcomeOf, payAtCheckout } from "./kit";
import { TRAP_SHOP, type TrapDef } from "./types";

export const RETURN_AFTER_MS = 3 * DAY;
const SHOP_HOST = new URL(TRAP_SHOP).host;

/**
 * Trap 4: purchase three days later on Safari. The visitor clicks the ad, leaves, and comes back
 * three days later by typing the shop address. By hand the click lives in a script-set cookie, which
 * ITP caps at 24 h because the landing URL carried a click ID. Fenced, the server-set HttpOnly cookie
 * (not capped) points at the visitor in the vault. Shop and checkout share one origin here, so the
 * cookie's lifetime is the only thing that differs.
 */
export const trap: TrapDef = {
  no: 4,
  profile: "safari-itp",
  async run(ctx) {
    const f = await genericFunnel(ctx.db, SEED_EPOCH);
    const seen = new Set<string>();
    const sameOrigin = { checkoutOrigin: TRAP_SHOP };

    const h = new Arm("by_hand", ctx, { ...sameOrigin, routes: handRoutes(f) });
    const hb = h.browser("safari-itp");
    const handDest = fillMacros(`${TRAP_SHOP}${HAND_LANDER_PATH}${rawQuery(adDestination(TRAP_SHOP, f.funnelSlug))}`, f, {
      key: "fbclid",
      value: fakeFbclid(ctx.simRunId, "by_hand"),
    });
    h.log("click the ad in Safari");
    const hl = await hb.navigate(handDest, "https://www.facebook.com/");
    runHandLanderScript(h, hb, hl.url);
    h.advance(RETURN_AFTER_MS, "leave; come back 3 days later by typing the shop address");
    const back = await hb.navigate(`${TRAP_SHOP}${HAND_LANDER_PATH}`);
    runHandLanderScript(h, hb, back.url);
    const handHref = checkoutHref(await back.res.text());
    if (!handHref) throw new Error("hand lander has no checkout link");
    const scriptCookieAlive = hb.getCookie(SHOP_HOST, HAND_COOKIE) !== null;
    const ho = await payAtHandCheckout(h, hb, handHref, orderKey(ctx, 4, "by_hand"));
    const byHand = await finishArm(h, seen, {
      outcome: outcomeOf(ho.attribution.level),
      asExpected: !scriptCookieAlive && ho.attribution.level === "none",
      facts: {
        purchaseAfterDays: RETURN_AFTER_MS / DAY,
        cookie: `${HAND_COOKIE}, script-set`,
        cookieCapHours: 24,
        cookieAliveAtPurchase: scriptCookieAlive,
        attributionLevel: ho.attribution.level,
        sameOriginCheckout: true,
        note: "shop and checkout share one origin to isolate the cookie lifetime",
      },
    });

    const z = new Arm("fenced", ctx, sameOrigin);
    const zb = z.browser("safari-itp");
    z.log("click the ad in Safari");
    await zb.navigate(fillMacros(adDestination(TRAP_SHOP, f.funnelSlug), f, { key: "fbclid", value: fakeFbclid(ctx.simRunId, "fenced") }), "https://www.facebook.com/");
    z.advance(RETURN_AFTER_MS, "leave; come back 3 days later by typing the shop address");
    const serverCookieAlive = zb.getCookie(SHOP_HOST, VISITOR_COOKIE) !== null;
    const zback = await zb.navigate(`${TRAP_SHOP}${f.landerPath}`);
    const href = checkoutHref(await zback.res.text());
    if (!href) throw new Error("lander has no checkout link");
    const zo = await payAtCheckout(z, zb, href, orderKey(ctx, 4, "fenced"));
    const click = await clickById(ctx.db, zo.attribution.clickId);
    const fenced = await finishArm(z, seen, {
      outcome: outcomeOf(zo.attribution.level),
      asExpected: serverCookieAlive && zo.attribution.level === "ad" && click?.captureAt === "go",
      facts: {
        purchaseAfterDays: RETURN_AFTER_MS / DAY,
        cookie: `${VISITOR_COOKIE}, server-set HttpOnly`,
        cookieCapHours: null,
        cookieAliveAtPurchase: serverCookieAlive,
        attributionLevel: zo.attribution.level,
        attributionReason: zo.attribution.reason,
        attributedClickCapturedAt: click?.captureAt ?? null,
        attributedClickAgeHours: click ? (z.clock.now().getTime() - click.ts.getTime()) / 3_600_000 : null,
        sameOriginCheckout: true,
        note: "shop and checkout share one origin to isolate the cookie lifetime",
      },
    });
    return { trapNo: 4, simRunId: ctx.simRunId, profile: "safari-itp", byHand, fenced, flags: [] };
  },
};
