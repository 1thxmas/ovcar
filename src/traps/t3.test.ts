import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { eq } from "drizzle-orm";
import { clicks, shortlinks } from "@/db/schema";
import { VirtualClock } from "@/domain/clock";
import type { Deps } from "@/http/deps";
import { createDispatcher } from "@/http/router";
import { SEED_EPOCH } from "@/seed/world";
import { CLICK_TOKEN_PARAM, rawQuery } from "@/tracking/params";
import { verify } from "@/tracking/token";
import { SECRET, trapCtx } from "../../tests/helpers";
import { Browser, PROFILES } from "./browser";
import { genericFunnel } from "./kit";
import { trap, trapShortCode } from "./t3";
import { TRAP_CHECKOUT, TRAP_SHOP } from "./types";

describe("trap 3: a shortener hop", () => {
  it("by hand the shortener drops the click ID at the first redirect; fenced /s keeps it", async () => {
    const ctx = await trapCtx(3);
    const r = await trap.run(ctx);
    expect(r.byHand).toMatchObject({
      outcome: "params_lost",
      asExpected: true,
      facts: { paramsKept: false, lostAtHop: `/sim/shortener/${trapShortCode(ctx.simRunId)}`, clickIdOnLander: false, adIdOnLander: null, attributionLevel: "none" },
    });
    expect(r.fenced).toMatchObject({
      outcome: "params_kept",
      asExpected: true,
      facts: { paramsKept: true, lostAtHop: null, redirects: 2, clickIdOnLander: true, attributionLevel: "ad" },
    });
    expect(r.fenced.rows).toContainEqual(expect.objectContaining({ table: "shortlinks", id: trapShortCode(ctx.simRunId) }));
  });
});

// Awkward but real query material: escapes in both cases, '+', '=', '%u' escapes, UTF-8 escapes, raw
// unicode, characters the URL parser re-encodes, broken escapes, unfilled macros, key-only pairs,
// empty values, repeated keys and keys that only decode to our own token key.
const key = fc.oneof(
  fc.constantFrom("fbclid", "gclid", "gbraid", "wbraid", "utm_source", "sub3", "sub4", "a", "%6Fvc", "ov%63", "a%5B%5D", "k+e", "%E2%9C%93", "ä"),
  fc.stringMatching(/^[A-Za-z0-9_.~-]{1,8}$/),
);
const piece = fc.oneof(
  fc.stringMatching(/^[A-Za-z0-9._~-]{0,6}$/),
  fc.constantFrom("%2F", "%2f", "%25", "%26", "%3D", "%3d", "%2B", "+", "=", "%u00E9", "%C3%A9", "%F0%9F%90%95", "é", "🐕", "'", '"', "<", ">", " ", "!", "$", "(", ")", "*", ",", ";", ":", "@", "/", "?", "[", "]", "{{ad.id}}", "%", "%zz", "|", "^", "`", "\\"),
);
const value = fc.option(fc.array(piece, { maxLength: 5 }).map((a) => a.join("")), { nil: undefined });
const params = fc.array(fc.tuple(key, value), { maxLength: 10 });

const decodedKey = (pair: string) => new URLSearchParams(pair.split("=", 1)[0] ?? "").keys().next().value ?? "";

describe("trap 3 property: every redirect we own keeps every parameter", () => {
  it("/s then /go to the lander: the query arrives byte for byte, plus our token", async () => {
    const ctx = await trapCtx(3);
    const f = await genericFunnel(ctx.db, SEED_EPOCH);
    const code = trapShortCode(ctx.simRunId);
    await ctx.db.insert(shortlinks).values({ code, target: `/go/${f.funnelSlug}`, createdAt: SEED_EPOCH });
    const clock = new VirtualClock(SEED_EPOCH);
    const deps: Deps = { db: ctx.db, clock, secret: SECRET, shopOrigin: TRAP_SHOP, checkoutOrigin: TRAP_CHECKOUT, origin: "synthetic", simRunId: ctx.simRunId };
    const dispatch = createDispatcher(deps);

    await fc.assert(
      fc.asyncProperty(params, async (ps) => {
        const raw = ps.map(([k, v]) => (v === undefined ? k : `${k}=${v}`)).join("&");
        const sent = `${TRAP_SHOP}/s/${code}${raw ? `?${raw}` : ""}`;
        // What is on the wire: the browser's URL parser has already done its own encoding.
        const wire = rawQuery(new URL(sent).href);
        const b = new Browser(PROFILES["chrome-desktop"], clock, dispatch);
        const { res, url } = await b.navigate(sent);
        expect(res.status).toBe(200);
        expect(b.hops.map((h) => h.status)).toEqual([302, 302, 200]);

        const go = b.hops[1]!.url;
        expect(new URL(go).pathname).toBe(`/go/${f.funnelSlug}`);
        expect(rawQuery(go)).toBe(wire);

        const ours = wire.slice(1).split("&").filter((p) => p && decodedKey(p) !== CLICK_TOKEN_PARAM);
        const landed = rawQuery(url);
        const token = new URL(url).searchParams.get(CLICK_TOKEN_PARAM);
        expect(landed).toBe(`?${[...ours, `${CLICK_TOKEN_PARAM}=${token}`].join("&")}`);

        const clickId = verify(SECRET, "click", token);
        expect(clickId).not.toBeNull();
        const [c] = await ctx.db.select().from(clicks).where(eq(clicks.id, clickId!));
        expect(c).toMatchObject({ captureAt: "go", landingUrl: `/go/${f.funnelSlug}${wire}`, origin: "synthetic" });
      }),
      { numRuns: 60 },
    );
  });
});
