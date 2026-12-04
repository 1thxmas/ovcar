import { asc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { landers } from "@/db/schema";
import type { Clock } from "@/domain/clock";
import { runChecks } from "./checks";
import { collectAuditInput, type AuditEnv } from "./collect";
import type { LanderAudit } from "./types";

/** The full market audit (brief §8) for one lander: collect a snapshot, then run the pure checks on it. */
export async function auditLander(db: Db, clock: Clock, env: AuditEnv, landerId: string): Promise<LanderAudit> {
  const input = await collectAuditInput(db, clock, env, landerId);
  const checks = runChecks(input);
  return { landerId, slug: input.lander.slug, checks, passed: checks.every((c) => c.ok) };
}

/** Every lander of a market, in slug order. */
export async function auditMarketLanders(db: Db, clock: Clock, env: AuditEnv, marketCode: string): Promise<LanderAudit[]> {
  const rows = await db.select({ id: landers.id }).from(landers).where(eq(landers.marketCode, marketCode)).orderBy(asc(landers.slug));
  const out: LanderAudit[] = [];
  for (const r of rows) out.push(await auditLander(db, clock, env, r.id));
  return out;
}
