import { sql } from "drizzle-orm";
import { commitSha, env } from "@/env";
import { seedAll } from "@/seed/run";
import { SEED_VERSION, seedVersion } from "@/seed/world";
import type { Handler } from "./deps";

const noStore = { "cache-control": "no-store" };

/** GET /api/warm: wake the database (Neon scales to zero); `/` calls it on load. */
export const handleWarm: Handler = async (_req, deps) => {
  const t0 = Date.now();
  await deps.db.execute(sql`select 1`);
  return Response.json({ ok: true, ms: Date.now() - t0 }, { headers: noStore });
};

export function modes() {
  const e = env();
  return { llm: e.LLM_MODE, metaInsights: e.META_INSIGHTS_MODE, metaCapi: e.META_CAPI_MODE, klaviyo: e.KLAVIYO_MODE, eventStore: e.EVENT_STORE };
}

/** GET /api/health: database, seed version, integration modes, commit. Never throws. */
export const handleHealth: Handler = async (_req, deps) => {
  let db: "ok" | "unreachable" = "ok";
  let seed: string | null = null;
  try {
    seed = await seedVersion(deps.db);
  } catch {
    db = "unreachable";
  }
  const ok = db === "ok" && seed === SEED_VERSION;
  return Response.json(
    { ok, db, seed: { current: seed, expected: SEED_VERSION }, modes: modes(), commit: commitSha() },
    { status: ok ? 200 : 503, headers: noStore },
  );
};

/** GET /api/cron/reset: the daily reset (D12). Vercel Cron sends `Authorization: Bearer $CRON_SECRET`. */
export const handleCronReset: Handler = async (req, deps) => {
  const secret = env().CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response(null, { status: 401 });
  const t0 = Date.now();
  await seedAll(deps.db, { force: true, secret: deps.secret, shopOrigin: deps.shopOrigin, checkoutOrigin: deps.checkoutOrigin });
  return Response.json({ ok: true, ms: Date.now() - t0 }, { headers: noStore });
};
