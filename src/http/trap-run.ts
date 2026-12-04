import { sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { trapRuns } from "@/db/schema";
import { TRAPS } from "@/traps";
import type { Handler } from "./deps";
import { allow, clientKey, tooMany } from "./rate-limit";

/** POST /api/traps/{no}/run: run both arms of one trap, store the result, return it. */
export const handleTrapRun: Handler = async (req, deps, params) => {
  const now = deps.clock.now();
  if (!allow("traps", clientKey(req, now), now.getTime())) return tooMany();
  const no = Number(params.no);
  const trap = Number.isInteger(no) ? TRAPS[no] : undefined;
  if (!trap) return Response.json({ error: "not_built" }, { status: 404 });
  const simRunId = `trap${no}-${randomUUID()}`;
  const result = await trap.run({ db: deps.db, simRunId, secret: deps.secret });
  await deps.db.insert(trapRuns).values({ trapNo: no, simRunId, result, createdAt: now });
  return Response.json(result, { headers: { "cache-control": "no-store" } });
};

/** GET /api/traps: the latest stored run of each trap, so results survive a reload. Shared, like all demo state. */
export const handleTrapLatest: Handler = async (_req, deps) => {
  const rows = await deps.db.execute<{ trap_no: number; result: unknown }>(
    sql`SELECT DISTINCT ON (trap_no) trap_no, result FROM trap_runs ORDER BY trap_no, created_at DESC`,
  );
  return Response.json(Object.fromEntries(rows.map((r) => [r.trap_no, r.result])), { headers: { "cache-control": "no-store" } });
};
