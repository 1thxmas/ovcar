import type { Currency } from "@/domain/money";
import { demoBuyers } from "@/orders/buyers";
import { couponValueLabel } from "@/task2/email";
import { task2Report, type Task2Report } from "@/task2/report";
import { resetTask2, runTask2 } from "@/task2/scenario";
import { task2Coupon, task2Market, TASK2_SEED_RUN } from "@/task2/world";
import type { Deps, Handler } from "./deps";
import { allow, clientKey, tooMany } from "./rate-limit";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
const limited = (req: Request, deps: Deps) => !allow("task2", clientKey(req, deps.clock.now()), deps.clock.now().getTime());

export interface Task2Overview {
  market: { code: string; locale: string; currency: Currency };
  coupon: { code: string; rule: string; valueLabel: string };
  /** The fixed demo buyers checkout offers (by id; no typed email). */
  buyers: { id: string; role: string; firstName: string; email: string }[];
  report: Task2Report;
}

/** GET /api/task2: the starting point (coupon, demo buyers) and the seeded campaign report. */
export const handleTask2Overview: Handler = async (_req, deps) => {
  const market = await task2Market(deps.db);
  const coupon = await task2Coupon(deps.db);
  const currency = market.currency as Currency;
  const body: Task2Overview = {
    market: { code: market.code, locale: market.locale, currency },
    coupon: { code: coupon.code, rule: coupon.rule, valueLabel: couponValueLabel(coupon, currency, market.locale) },
    buyers: demoBuyers().map((b) => ({ id: b.id, role: b.role, firstName: b.firstName, email: b.email })),
    report: await task2Report(deps.db, { origin: "seed", simRunId: TASK2_SEED_RUN, code: coupon.code, currency, since: coupon.validFrom }),
  };
  return json(body);
};

/** POST /api/task2: run the scenario, both arms; returns Task2View. Each run is isolated (its own sim run). */
export const handleTask2Run: Handler = async (req, deps) => {
  if (limited(req, deps)) return tooMany();
  return json(await runTask2(deps.db));
};

/** POST /api/task2/reset: "Ponastavi in ponovi". */
export const handleTask2Reset: Handler = async (req, deps) => {
  if (limited(req, deps)) return tooMany();
  await resetTask2(deps.db);
  return json({ ok: true });
};
