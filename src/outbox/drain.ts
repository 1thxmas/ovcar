import { and, asc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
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
 * How long a claim holds. A row still in `sending` after this (the drain was killed mid-send) is
 * re-queued. While a row is `sending`, `sent_at` holds the claim time (the lease start); it is
 * overwritten with the real send time on success and cleared on failure. No new column needed.
 */
export const LEASE_MS = 5 * 60_000;

/**
 * Re-queue rows whose claim expired: back to pending with the lost attempt counted (or failed at
 * MAX_ATTEMPTS). The update is conditional on status and lease time, so of two drains doing this at
 * once only one moves a row, and the attempts bump keeps the old claim's attempts guard from matching.
 */
export async function requeueExpired(db: Db, clock: Clock, scope: { ids?: string[]; destination?: string } = {}): Promise<number> {
  const cutoff = new Date(clock.now().getTime() - LEASE_MS);
  const rows = await db
    .update(outbox)
    .set({
      status: sql`case when ${outbox.attempts} + 1 >= ${MAX_ATTEMPTS} then 'failed' else 'pending' end`,
      attempts: sql`${outbox.attempts} + 1`,
      sentAt: null,
      response: { error: "lease expired while sending (drain killed mid-send?)" },
    })
    .where(
      and(
        eq(outbox.status, "sending"),
        or(isNull(outbox.sentAt), lt(outbox.sentAt, cutoff)),
        scope.ids ? inArray(outbox.id, scope.ids) : undefined,
        scope.destination ? eq(outbox.destination, scope.destination) : undefined,
      ),
    )
    .returning({ id: outbox.id });
  return rows.length;
}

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
  await requeueExpired(db, clock, { ids: opts.ids });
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
      .set({ status: "sending", sentAt: clock.now() })
      .where(and(eq(outbox.id, row.id), eq(outbox.status, "pending"), eq(outbox.attempts, row.attempts)))
      .returning({ id: outbox.id });
    if (!claimed) continue;
    // Finish only while the claim still holds: if the lease expired and the row was re-queued, its
    // attempts moved on and this write is a no-op.
    const stillOurs = and(eq(outbox.id, row.id), eq(outbox.status, "sending"), eq(outbox.attempts, row.attempts));
    try {
      if (!send || !f) throw new Error(`no sender for ${row.destination}`);
      const response = await send(row, f);
      await db.update(outbox).set({ status: "sent", attempts: row.attempts + 1, response: response ?? null, sentAt: clock.now() }).where(stillOurs);
      sent++;
    } catch (e) {
      const attempts = row.attempts + 1;
      await db
        .update(outbox)
        .set({ status: attempts >= MAX_ATTEMPTS ? "failed" : "pending", attempts, sentAt: null, response: { error: String(e instanceof Error ? e.message : e) } })
        .where(stillOurs);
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
  await requeueExpired(db, clock, { destination });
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
