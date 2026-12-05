import { and, asc, eq, inArray, lt } from "drizzle-orm";
import type { Db } from "@/db/client";
import { outbox } from "@/db/schema";
import type { Clock } from "@/domain/clock";
import type { Fetcher } from "@/vendors/fetcher";
import { klaviyoSend } from "@/vendors/klaviyo/send";
import { capiSend } from "@/vendors/meta/capi-send";

export type OutboxRow = typeof outbox.$inferSelect;

/** Sends one outbox row to its vendor. Returns the vendor's response body; throws on a vendor error. */
export type OutboxSender = (row: OutboxRow, f: Fetcher) => Promise<unknown>;

/** Every destination's sender. D owns klaviyo/send.ts, F owns meta/capi-send.ts. */
const senders: Record<string, OutboxSender> = { klaviyo: klaviyoSend, meta_capi: capiSend };

export const MAX_ATTEMPTS = 5;

/**
 * Send pending rows oldest first. A sent row is never sent again; a failing row is retried up to
 * MAX_ATTEMPTS. `fetchers` maps a destination to how it is reached (in-process mock or network).
 */
export async function drainOutbox(
  db: Db,
  clock: Clock,
  fetchers: Record<string, Fetcher>,
  opts: { ids?: string[]; limit?: number } = {},
): Promise<{ sent: number; failed: number }> {
  const where = and(eq(outbox.status, "pending"), lt(outbox.attempts, MAX_ATTEMPTS), opts.ids ? inArray(outbox.id, opts.ids) : undefined);
  const rows = await db.select().from(outbox).where(where).orderBy(asc(outbox.createdAt)).limit(opts.limit ?? 50);
  let sent = 0;
  let failed = 0;
  for (const row of rows) {
    const send = senders[row.destination];
    const f = fetchers[row.destination];
    // Claim the row first: of two concurrent drains (a double submit), only one sends it.
    const [claimed] = await db
      .update(outbox)
      .set({ status: "sending" })
      .where(and(eq(outbox.id, row.id), eq(outbox.status, "pending"), eq(outbox.attempts, row.attempts)))
      .returning({ id: outbox.id });
    if (!claimed) continue;
    try {
      if (!send || !f) throw new Error(`no sender for ${row.destination}`);
      const response = await send(row, f);
      await db.update(outbox).set({ status: "sent", attempts: row.attempts + 1, response: response ?? null, sentAt: clock.now() }).where(eq(outbox.id, row.id));
      sent++;
    } catch (e) {
      const attempts = row.attempts + 1;
      await db
        .update(outbox)
        .set({ status: attempts >= MAX_ATTEMPTS ? "failed" : "pending", attempts, response: { error: String(e instanceof Error ? e.message : e) } })
        .where(eq(outbox.id, row.id));
      failed++;
    }
  }
  return { sent, failed };
}

/** Drain one destination's pending rows (optionally one sim run's, or exact dedup keys), so a destination this caller has no fetcher for is never touched. */
export async function drainDestination(
  db: Db,
  clock: Clock,
  destination: string,
  f: Fetcher,
  opts: { simRunId?: string; dedupKeys?: string[]; limit?: number } = {},
): Promise<{ sent: number; failed: number }> {
  const rows = await db
    .select({ id: outbox.id })
    .from(outbox)
    .where(
      and(
        eq(outbox.destination, destination),
        eq(outbox.status, "pending"),
        lt(outbox.attempts, MAX_ATTEMPTS),
        opts.simRunId ? eq(outbox.simRunId, opts.simRunId) : undefined,
        opts.dedupKeys ? inArray(outbox.dedupKey, opts.dedupKeys) : undefined,
      ),
    )
    .orderBy(asc(outbox.createdAt))
    .limit(opts.limit ?? 50);
  if (!rows.length) return { sent: 0, failed: 0 };
  return drainOutbox(db, clock, { [destination]: f }, { ids: rows.map((r) => r.id), limit: rows.length });
}
