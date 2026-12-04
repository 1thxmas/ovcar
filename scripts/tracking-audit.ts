/**
 * Run the full per-lander market audit for every lander of a market (default: every market) against
 * DATABASE_URL and print the failing checks with their reasons. Exit code 1 if any lander fails.
 * Usage: pnpm tsx scripts/tracking-audit.ts [MARKET_CODE]
 */
import { asc } from "drizzle-orm";
import { auditMarketLanders } from "../src/audit/lander";
import { CHECK_IDS } from "../src/audit/types";
import { closeDb, getDb } from "../src/db/client";
import { markets } from "../src/db/schema";
import { systemClock } from "../src/domain/clock";
import { env } from "../src/env";
import { loadEnv } from "./load-env";

loadEnv();
const e = env();
const db = getDb();
const only = process.argv[2]?.toUpperCase();
const codes = (await db.select({ code: markets.code, status: markets.status }).from(markets).orderBy(asc(markets.code))).filter((m) => !only || m.code === only);
if (codes.length === 0) {
  console.log(`no market ${only ?? ""}`);
  process.exit(1);
}
const auditEnv = { secret: e.APP_SECRET, shopOrigin: e.SHOP_ORIGIN, checkoutOrigin: e.CHECKOUT_ORIGIN ?? e.SHOP_ORIGIN };
let failing = 0;
for (const m of codes) {
  const t = Date.now();
  const audits = await auditMarketLanders(db, systemClock, auditEnv, m.code);
  const bad = audits.filter((a) => !a.passed);
  failing += bad.length;
  console.log(`${m.code} (${m.status}): ${audits.length - bad.length}/${audits.length} landers pass all ${CHECK_IDS.length} checks  [${Date.now() - t} ms]`);
  for (const a of bad) for (const c of a.checks.filter((x) => !x.ok)) console.log(`  FAIL ${a.slug}  ${c.id}: ${c.detail}`);
}
await closeDb();
process.exit(failing ? 1 : 0);
