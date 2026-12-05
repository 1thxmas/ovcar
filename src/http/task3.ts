import { and, count, desc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { jobs, landers, markets } from "@/db/schema";
import { createJob, getJob, runNextStep, type JobView } from "@/jobs/runner";
import { resetTask3, task3, task3Configs, task3Target, TASK3_KIND, type Task3GridRow } from "@/jobs/task3";
import { runTask3ByHand } from "@/jobs/task3-hand";
import type { Deps, Handler } from "./deps";
import { allow, clientKey, tooMany } from "./rate-limit";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
const limited = (req: Request, deps: Deps) => !allow("task3", clientKey(req, deps.clock.now()), deps.clock.now().getTime());

/** The market Task 3 opens, as the screen shows it. */
export interface Task3MarketView {
  code: string;
  locale: string;
  currency: string;
  pathPrefix: string;
  /** The market it translates from. */
  sourceCode: string;
  /** "absent" until the job drafts it; "live" only through a passing audit run. */
  status: "absent" | "draft" | "live";
  liveAuditRunId: string | null;
  landers: number;
}

/** GET/POST /api/task3 and POST /api/task3/{id}/step answer with this. */
export interface Task3View {
  market: Task3MarketView;
  job: JobView | null;
  /** The live links, once go_live has passed; null before. */
  grid: Task3GridRow[] | null;
}

async function marketView(db: Db, code: string): Promise<Task3MarketView> {
  const { target: t, source: s } = task3Configs(code);
  const [m] = await db.select().from(markets).where(eq(markets.code, code));
  const [n] = await db.select({ n: count() }).from(landers).where(eq(landers.marketCode, code));
  return {
    code: t.code,
    locale: t.locale,
    currency: t.currency,
    pathPrefix: t.pathPrefix,
    sourceCode: s.code,
    status: m ? m.status : "absent",
    liveAuditRunId: m?.liveAuditRunId ?? null,
    landers: n?.n ?? 0,
  };
}

async function view(db: Db, code: string, job: JobView | null): Promise<Task3View> {
  const last = job?.steps.at(-1);
  const grid = last?.status === "done" ? ((last.output as { grid?: Task3GridRow[] } | null)?.grid ?? null) : null;
  return { market: await marketView(db, code), job, grid };
}

const target = () => {
  const t = task3Target();
  return t ? t.code : null;
};
const noTarget = () => json({ error: "no_market", detail: "no config/markets file with derivesCopyFrom.translate and seededLive false" }, 409);

/** POST /api/task3: start the fenced job (or return the one already running). */
export const handleTask3Start: Handler = async (req, deps) => {
  if (limited(req, deps)) return tooMany();
  const code = target();
  if (!code) return noTarget();
  const [running] = await deps.db.select({ id: jobs.id }).from(jobs).where(and(eq(jobs.kind, TASK3_KIND), eq(jobs.status, "running"))).orderBy(desc(jobs.createdAt)).limit(1);
  const id = running?.id ?? (await createJob(deps.db, deps.clock, task3, { marketCode: code }));
  return json(await view(deps.db, code, await getJob(deps.db, task3, id)));
};

/** GET /api/task3: the market and the latest job, so a reload resumes where it was. */
export const handleTask3Latest: Handler = async (_req, deps) => {
  const code = target();
  if (!code) return noTarget();
  const [last] = await deps.db.select({ id: jobs.id }).from(jobs).where(eq(jobs.kind, TASK3_KIND)).orderBy(desc(jobs.createdAt)).limit(1);
  return json(await view(deps.db, code, last ? await getJob(deps.db, task3, last.id) : null));
};

/** POST /api/task3/{id}/step: run the next step that is not done (a failed one is retried). */
export const handleTask3Step: Handler = async (req, deps, params) => {
  if (limited(req, deps)) return tooMany();
  const v = await runNextStep(deps.db, deps.clock, task3, params.id ?? "");
  if (!v) return json({ error: "not_found" }, 404);
  const [job] = await deps.db.select({ input: jobs.input }).from(jobs).where(eq(jobs.id, v.id));
  return json(await view(deps.db, (job?.input as { marketCode: string }).marketCode, v));
};

/** POST /api/task3/hand: the by-hand arm, computed and shown, never persisted. */
export const handleTask3Hand: Handler = async (req, deps) => {
  if (limited(req, deps)) return tooMany();
  const code = target();
  if (!code) return noTarget();
  return json(await runTask3ByHand(deps.db, deps.clock, code));
};

/** POST /api/task3/reset: "Ponastavi in ponovi" removes the opened market. */
export const handleTask3Reset: Handler = async (req, deps) => {
  if (limited(req, deps)) return tooMany();
  const code = target();
  if (!code) return noTarget();
  await resetTask3(deps.db, code);
  return json({ ok: true });
};
