/**
 * Open a translated market from config/markets/<code>.json (Task 3) against DATABASE_URL: draft,
 * translate the launch scope, audit, go live only on a pass. Then the by-hand arm, computed only.
 * Usage: pnpm tsx scripts/new-market.ts [CODE] [--reset]
 */
import { closeDb, getDb } from "../src/db/client";
import { systemClock } from "../src/domain/clock";
import { createJob, runNextStep, type JobView } from "../src/jobs/runner";
import { resetTask3, task3, task3Configs, task3Target, type Task3GridRow } from "../src/jobs/task3";
import { runTask3ByHand } from "../src/jobs/task3-hand";
import { loadEnv } from "./load-env";

const MAX_RETRIES = 1;

loadEnv();
const code = process.argv.slice(2).find((a) => /^[A-Z]{2}$/.test(a)) ?? task3Target()?.code;
if (!code) {
  console.log("no config/markets file translates from a live market with seededLive false");
  process.exit(1);
}
const { target, source } = task3Configs(code);
console.log(`market ${target.code} (${target.locale}, ${target.currency}) from ${source.code}, scope ${target.launchScope.products.join(",")} × ${target.launchScope.landerTypes.join(",")}`);
const db = getDb();
if (process.argv.includes("--reset")) {
  await resetTask3(db, code);
  console.log(`reset: ${code} market, landers, funnels, prices, audit runs and Task 3 jobs removed`);
}
const id = await createJob(db, systemClock, task3, { marketCode: code });
console.log(`job ${id}`);
const t0 = Date.now();
const attempts = new Map<string, number>();
let retries = 0;
let view: JobView | null = null;
while (view?.status !== "done" && retries <= MAX_RETRIES) {
  const t = Date.now();
  view = await runNextStep(db, systemClock, task3, id);
  if (!view) throw new Error("job vanished");
  const ran = view.steps.find((s) => s.attempts !== (attempts.get(s.key) ?? 0));
  if (!ran) continue;
  attempts.set(ran.key, ran.attempts);
  console.log(`${ran.status === "done" ? "ok  " : "FAIL"} ${ran.key.padEnd(15)} ${String(Date.now() - t).padStart(5)} ms  ${ran.log.join(" | ")}`);
  if (ran.status === "failed") retries++;
}
const grid = (view?.steps.at(-1)?.output as { grid?: Task3GridRow[] } | null)?.grid;
if (view?.status !== "done" || !grid) {
  console.log(`job not done after ${Date.now() - t0} ms; ${code} is not live`);
  await closeDb();
  process.exit(1);
}
console.log(`\njob done in ${Date.now() - t0} ms. ${grid.length} live links, e.g.:`);
for (const g of grid.slice(0, 3)) console.log(`${g.audited ? "live" : "FAIL"}  ${g.url}\n      ${g.adName}\n      ${g.destination}`);

const hand = await runTask3ByHand(db, systemClock, code);
console.log(`\nby hand (${source.code} pages, translated text only, computed, never persisted): ${hand.failingPages}/${hand.pages.length} pages red`);
for (const l of hand.leaks) console.log(`  ${l.id.padEnd(17)} ${String(l.pages).padStart(2)} pages  ${l.example}`);
await closeDb();
