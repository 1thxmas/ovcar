import { and, desc, eq, lte } from "drizzle-orm";
import { jobs, prices } from "@/db/schema";
import { createJob, getJob, runNextStep } from "@/jobs/runner";
import { resetTask1, task1, TASK1_KIND, TASK1_PRODUCT } from "@/jobs/task1";
import { byHandPriceEdit, runTask1ByHand } from "@/jobs/task1-hand";
import { editPrice } from "@/landers/price-edit";
import { sourceMarketConfig } from "@/markets/config";
import { env } from "@/env";
import { isAdminRequest } from "./admin";
import type { Deps, Handler } from "./deps";
import { allow, clientKey, tooMany } from "./rate-limit";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
const limited = (req: Request, deps: Deps) => !allow("task1", clientKey(req, deps.clock.now()), deps.clock.now().getTime());
const PACK = 1;
/** The price edit toggles between the list price and list + 3.00, so repeated runs stay in bounds. */
const STEP_MINOR = 300;

/** The live copy provider only for an admin with LLM_MODE=live: no LLM call is reachable anonymously (brief §2). */
export const wantsLiveCopy = (req: Request, mode: "fixture" | "live") => mode === "live" && isAdminRequest(req);

/** POST /api/task1: start the fenced job (or return the one already running). */
export const handleTask1Start: Handler = async (req, deps) => {
  if (limited(req, deps)) return tooMany();
  const [running] = await deps.db.select({ id: jobs.id }).from(jobs).where(and(eq(jobs.kind, TASK1_KIND), eq(jobs.status, "running"))).orderBy(desc(jobs.createdAt)).limit(1);
  const live = wantsLiveCopy(req, env().LLM_MODE);
  const id = running?.id ?? (await createJob(deps.db, deps.clock, task1, { live }));
  return json(await getJob(deps.db, task1, id));
};

/** GET /api/task1: the latest job, so a reload resumes where it was. */
export const handleTask1Latest: Handler = async (_req, deps) => {
  const [last] = await deps.db.select({ id: jobs.id }).from(jobs).where(eq(jobs.kind, TASK1_KIND)).orderBy(desc(jobs.createdAt)).limit(1);
  return json(last ? await getJob(deps.db, task1, last.id) : null);
};

/** POST /api/task1/{id}/step: run the next step that is not done (a failed one is retried). */
export const handleTask1Step: Handler = async (req, deps, params) => {
  if (limited(req, deps)) return tooMany();
  const view = await runNextStep(deps.db, deps.clock, task1, params.id ?? "");
  return view ? json(view) : json({ error: "not_found" }, 404);
};

/** POST /api/task1/hand: the by-hand arm, computed and shown, never persisted. */
export const handleTask1Hand: Handler = async (req, deps) => {
  if (limited(req, deps)) return tooMany();
  return json(await runTask1ByHand(deps.db, deps.clock));
};

/** POST /api/task1/price: one bounded price edit, fenced, next to the same edit by hand. */
export const handleTask1Price: Handler = async (req, deps) => {
  if (limited(req, deps)) return tooMany();
  const m = sourceMarketConfig();
  const listMinor = m.prices[TASK1_PRODUCT]?.[String(PACK)];
  if (!listMinor) return json({ error: "no_price" }, 409);
  const [current] = await deps.db
    .select({ minor: prices.amountMinor })
    .from(prices)
    .where(and(eq(prices.marketCode, m.code), eq(prices.productCode, TASK1_PRODUCT), eq(prices.pack, PACK), lte(prices.validFrom, deps.clock.now())))
    .orderBy(desc(prices.validFrom))
    .limit(1);
  const newMinor = current?.minor === listMinor ? listMinor + STEP_MINOR : listMinor;
  const hand = await byHandPriceEdit(deps.db, deps.clock, { newMinor });
  const fenced = await editPrice(deps.db, deps.clock, { marketCode: m.code, productCode: TASK1_PRODUCT, pack: PACK, newMinor });
  return json({ fenced, hand, currency: m.currency, locale: m.locale });
};

/** POST /api/task1/reset: "Ponastavi in ponovi". */
export const handleTask1Reset: Handler = async (req, deps) => {
  if (limited(req, deps)) return tooMany();
  await resetTask1(deps.db);
  return json({ ok: true });
};
