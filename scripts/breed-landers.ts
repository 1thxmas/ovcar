/**
 * Run Task 1 (SV × 25 breeds in the source market) to completion against DATABASE_URL and print the grid.
 * Usage: pnpm tsx scripts/breed-landers.ts [--reset]
 */
import { closeDb, getDb } from "../src/db/client";
import { systemClock } from "../src/domain/clock";
import { createJob, runNextStep, type JobView } from "../src/jobs/runner";
import { resetTask1, task1 } from "../src/jobs/task1";
import { loadEnv } from "./load-env";

type Grid = { breed: string; url: string; destination: string; adName: string; audited: boolean }[];
const MAX_RETRIES = 2;

loadEnv();
const db = getDb();
if (process.argv.includes("--reset")) {
  await resetTask1(db);
  console.log("reset: Task 1 jobs, SV landers and funnels, price edits removed");
}
const id = await createJob(db, systemClock, task1, {});
console.log(`job ${id}`);
const t0 = Date.now();
const attempts = new Map<string, number>();
let retries = 0;
let view: JobView | null = null;
while (view?.status !== "done" && retries <= MAX_RETRIES) {
  const t = Date.now();
  view = await runNextStep(db, systemClock, task1, id);
  if (!view) throw new Error("job vanished");
  const ran = view.steps.find((s) => s.attempts !== (attempts.get(s.key) ?? 0));
  if (!ran) continue;
  attempts.set(ran.key, ran.attempts);
  console.log(`${ran.status === "done" ? "ok  " : "FAIL"} ${ran.key.padEnd(16)} ${String(Date.now() - t).padStart(5)} ms  ${ran.log.join(" | ")}`);
  if (ran.status === "failed") retries++;
}
const grid = (view?.steps.at(-1)?.output as { grid?: Grid } | null)?.grid;
if (view?.status !== "done" || !grid) {
  console.log(`job not done after ${Date.now() - t0} ms`);
  await closeDb();
  process.exit(1);
}
console.log(`\njob done in ${Date.now() - t0} ms. Grid of ${grid.length}:`);
for (const g of grid) console.log(`${g.audited ? "live" : "FAIL"}  ${g.url}\n      ${g.adName}\n      ${g.destination}`);
await closeDb();
