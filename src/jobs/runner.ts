import { and, asc, eq, inArray, lt, or, sql } from "drizzle-orm";
import type { z } from "zod";
import type { Db } from "@/db/client";
import { jobs, jobSteps } from "@/db/schema";
import type { Clock } from "@/domain/clock";

/** Step contract (brief §11): idempotent on job+step key, done in 8 s or it fails and can be retried. */
export const STEP_BUDGET_MS = 8_000;
/** A claimed step whose call died is taken over after this long. */
export const STEP_LEASE_MS = STEP_BUDGET_MS + 4_000;
const CLAIM_WAIT_MS = 400;

export interface StepCtx<I> {
  db: Db;
  clock: Clock;
  jobId: string;
  input: I;
  /** Outputs of steps already done, by key. */
  prior: Record<string, unknown>;
  log(line: string): void;
}

export interface StepDef<I> {
  key: string;
  title: string;
  run(ctx: StepCtx<I>): Promise<unknown>;
}

export interface JobDef<I> {
  kind: string;
  input: z.ZodType<I>;
  steps(input: I): StepDef<I>[];
}

export type StepView = { key: string; title: string; status: string; attempts: number; log: string[]; output: unknown };
export type JobView = { id: string; kind: string; status: string; steps: StepView[] };

export async function createJob<I>(db: Db, clock: Clock, def: JobDef<I>, rawInput: unknown): Promise<string> {
  const input = def.input.parse(rawInput);
  const now = clock.now();
  return db.transaction(async (tx) => {
    const [job] = await tx.insert(jobs).values({ kind: def.kind, input, status: "running", createdAt: now }).returning({ id: jobs.id });
    if (!job) throw new Error("job insert failed");
    await tx.insert(jobSteps).values(def.steps(input).map((s, ord) => ({ jobId: job.id, key: s.key, ord, status: "pending", updatedAt: now })));
    return job.id;
  });
}

export async function getJob<I>(db: Db, def: JobDef<I>, jobId: string): Promise<JobView | null> {
  const [job] = await db.select().from(jobs).where(eq(jobs.id, jobId));
  if (!job || job.kind !== def.kind) return null;
  const titles = new Map(def.steps(def.input.parse(job.input)).map((s) => [s.key, s.title]));
  const steps = await db.select().from(jobSteps).where(eq(jobSteps.jobId, jobId)).orderBy(asc(jobSteps.ord));
  return {
    id: job.id,
    kind: job.kind,
    status: job.status,
    steps: steps.map((s) => ({ key: s.key, title: titles.get(s.key) ?? s.key, status: s.status, attempts: s.attempts, log: s.log as string[], output: s.output })),
  };
}

/**
 * Run the first step that is not done. A done step is never run again; a failed one is retried on the
 * next call. The step's own writes must be idempotent (upserts on natural keys).
 */
export async function runNextStep<I>(db: Db, clock: Clock, def: JobDef<I>, jobId: string): Promise<JobView | null> {
  const [job] = await db.select().from(jobs).where(eq(jobs.id, jobId));
  if (!job || job.kind !== def.kind) return null;
  const input = def.input.parse(job.input);
  const rows = await db.select().from(jobSteps).where(eq(jobSteps.jobId, jobId)).orderBy(asc(jobSteps.ord));
  const next = rows.find((r) => r.status !== "done");
  if (!next) {
    if (job.status !== "done") await db.update(jobs).set({ status: "done", finishedAt: clock.now() }).where(eq(jobs.id, jobId));
    return getJob(db, def, jobId);
  }
  const step = def.steps(input).find((s) => s.key === next.key);
  if (!step) throw new Error(`job ${def.kind} has no step ${next.key}`);
  const prior = Object.fromEntries(rows.filter((r) => r.status === "done").map((r) => [r.key, r.output]));
  const log: string[] = [];
  // Claim the step (code review SL3 #4): two calls at once (a double click, two visitors, the tour and a
  // click) must not run the same step. A claim older than the lease belongs to a call that died; take it over.
  const staleBefore = new Date(clock.now().getTime() - STEP_LEASE_MS);
  const claimed = await db
    .update(jobSteps)
    .set({ status: "running", attempts: sql`${jobSteps.attempts} + 1`, updatedAt: clock.now() })
    .where(and(eq(jobSteps.jobId, jobId), eq(jobSteps.key, next.key), or(inArray(jobSteps.status, ["pending", "failed"]), and(eq(jobSteps.status, "running"), lt(jobSteps.updatedAt, staleBefore)))))
    .returning({ key: jobSteps.key });
  if (claimed.length === 0) {
    await new Promise((r) => setTimeout(r, CLAIM_WAIT_MS)); // someone else is running it: let the caller poll gently
    return getJob(db, def, jobId);
  }
  let timer: NodeJS.Timeout | undefined;
  try {
    const output = await Promise.race([
      step.run({ db, clock, jobId, input, prior, log: (l) => log.push(l) }),
      new Promise((_, reject) => (timer = setTimeout(() => reject(new Error(`step over ${STEP_BUDGET_MS} ms`)), STEP_BUDGET_MS))),
    ]);
    await db
      .update(jobSteps)
      .set({ status: "done", log, output: output ?? null, updatedAt: clock.now() })
      .where(and(eq(jobSteps.jobId, jobId), eq(jobSteps.key, next.key), sql`${jobSteps.status} <> 'done'`));
    if (rows.at(-1)?.key === next.key) await db.update(jobs).set({ status: "done", finishedAt: clock.now() }).where(eq(jobs.id, jobId));
  } catch (err) {
    log.push(`error: ${err instanceof Error ? err.message : String(err)}`);
    await db.update(jobSteps).set({ status: "failed", log, updatedAt: clock.now() }).where(and(eq(jobSteps.jobId, jobId), eq(jobSteps.key, next.key), eq(jobSteps.status, "running")));
  } finally {
    clearTimeout(timer);
  }
  return getJob(db, def, jobId);
}
