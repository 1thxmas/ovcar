/**
 * Smoke test against a running server (BASE_URL, default http://localhost:3000): the click path end to end
 * over real HTTP, one trap in both arms, Task 1 by hand. Writes orders with origin "real" only through the
 * public checkout, the same as a visitor would; the nightly reset purges them after 30 days.
 */
import { sourceMarketConfig } from "@/markets/config";

const BASE = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? `  ${detail}` : ""}`);
  if (!ok) failed++;
};
const get = (path: string, init?: RequestInit) => fetch(`${BASE}${path}`, { redirect: "manual", ...init });

const health = await (await get("/api/health")).json();
check("health", health.ok === true, JSON.stringify(health.seed));

for (const path of ["/", "/kanal", "/kanal/1?arm=hand", "/kanal/2", "/kanal/3", "/pasti", "/rentgen", "/prva-dva-tedna"]) {
  const r = await get(path);
  check(`GET ${path}`, r.status === 200, String(r.status));
}
check("unknown page is 404", (await get("/ni-take-strani")).status === 404);

const prefix = sourceMarketConfig().pathPrefix;
const go = await get(`/go/${prefix.slice(1)}-jf?utm_source=smoke&sub3=smoke-ad&fbclid=smoke`);
const lander = go.headers.get("location") ?? "";
check("/go redirects to the lander with a click token", go.status === 302 && /[?&]ovc=/.test(lander), lander);
const html = await (await fetch(new URL(lander, BASE))).text();
const href = /data-checkout href="([^"]+)"/.exec(html)?.[1]?.replace(/&#38;/g, "&") ?? "";
check("lander links checkout with market and token", /[?&]m=/.test(href) && /[?&]ovc=/.test(href), href);
check("lander holds no unresolved price token", !/\{\{\s*price/.test(html));

const u = new URL(href);
const page = await fetch(`${BASE}/checkout${u.search}`);
check("checkout page renders", page.status === 200);
const body = { m: u.searchParams.get("m"), p: u.searchParams.get("p"), pk: u.searchParams.get("pk"), ovc: u.searchParams.get("ovc"), key: `smoke-${crypto.randomUUID()}` };
const post = () => fetch(`${BASE}/api/checkout`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());
const [o1, o2] = await Promise.all([post(), post()]);
check("order attributed to the ad by the token", o1.attribution?.level === "ad" && o1.attribution?.reason === "click_token", JSON.stringify(o1.attribution));
check("a double submit pays once", o1.orderId === o2.orderId);
check("checkout returns the pixel stub's parameters", typeof o1.pixel === "string" && /eid=/.test(o1.pixel), String(o1.pixel));
const sink = await (await fetch(`${BASE}/api/mock/pixel`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: o1.pixel })).json();
check("pixel and CAPI dedup on one event_id", sink.entry?.received?.server === 1 && sink.entry?.received?.browser === 1 && sink.entry?.deduplicated === 1, JSON.stringify(sink.entry?.received));

const rejected = await fetch(`${BASE}/api/checkout`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...body, key: `smoke-${crypto.randomUUID()}`, buyer: "jonas", coupon: "WILLKOMMEN15" }) });
check("a rebuyer's coupon is rejected with its reason", rejected.status === 422 && (await rejected.json()).coupon?.reason === "not_new_customer");

const rg = await (await get("/api/rentgen")).json();
check("Rentgen splits the gap three ways", rg.store?.gap === rg.store?.viewThrough + rg.store?.evidenceWithoutClickId + rg.store?.unobservable && rg.store?.gap > 0, JSON.stringify(rg.store));

const trap = await (await fetch(`${BASE}/api/traps/3/run`, { method: "POST" })).json();
check("trap 3 runs both arms as predicted", trap.byHand?.asExpected === true && trap.fenced?.asExpected === true, `${trap.byHand?.outcome} / ${trap.fenced?.outcome}`);

const hand = await (await fetch(`${BASE}/api/task1/hand`, { method: "POST" })).json();
check("Task 1 by hand is red with specifics", hand.pages?.length === 25 && hand.n > 0 && hand.m > 0, `n ${hand.n}, m ${hand.m}`);

check("visits list is not open without the admin cookie", !(await (await get("/obiski")).text()).includes("<table"));

console.log(failed ? `smoke: ${failed} failed` : "smoke: all passed");
process.exit(failed ? 1 : 0);
