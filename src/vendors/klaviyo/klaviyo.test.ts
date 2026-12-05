import { describe, expect, it } from "vitest";
import { and, eq, inArray } from "drizzle-orm";
import { mockVendor, outbox } from "@/db/schema";
import { drainOutbox, LEASE_MS } from "@/outbox/drain";
import { inProcess, type Fetcher } from "@/vendors/fetcher";
import type { VirtualClock } from "@/domain/clock";
import { synthDeps, testDb } from "../../../tests/helpers";
import { JSON_API, KlaviyoClient, KLAVIYO_REVISION } from "./client";
import { handleKlaviyoMock, klaviyoFetcher } from "./mock";
import { PROSPECT_SEGMENT, wireDecimal } from "./payloads";

async function setup() {
  const db = await testDb();
  const simRunId = `test-kl-${crypto.randomUUID().slice(0, 8)}`;
  const { deps } = synthDeps(db, simRunId);
  return { db, deps, clock: deps.clock as VirtualClock, simRunId, mock: klaviyoFetcher(deps) };
}

describe("Klaviyo adapter and mock", () => {
  it("speaks JSON:API with a revision header; the mock refuses a call without one", async () => {
    const { deps } = await setup();
    const call = (headers: Record<string, string>) =>
      handleKlaviyoMock(new Request("https://a.klaviyo.com/api/profiles", { headers }), deps, {});
    expect((await call({ revision: KLAVIYO_REVISION })).status).toBe(401);
    expect((await call({ authorization: "Klaviyo-API-Key pk_x" })).status).toBe(400);
    const ok = await call({ authorization: "Klaviyo-API-Key pk_x", revision: KLAVIYO_REVISION });
    expect(ok.status).toBe(200);
    expect(ok.headers.get("content-type")).toBe(JSON_API);
  });

  it("builds Klaviyo's value from integer minor units exactly", () => {
    expect([wireDecimal(2449, "EUR"), wireDecimal(5, "EUR"), wireDecimal(-120, "CHF"), wireDecimal(100000, "EUR")]).toEqual([24.49, 0.05, -1.2, 1000]);
  });

  it("creates the segment idempotently although the vendor allows duplicate names", async () => {
    const { db, mock } = await setup();
    const client = new KlaviyoClient(mock);
    const def = { ...PROSPECT_SEGMENT, name: `test segment ${crypto.randomUUID()}` };
    const a = await client.ensureSegment(def);
    const b = await client.ensureSegment(def);
    expect([a.created, b.created, b.id]).toEqual([true, false, a.id]);
    const named = async () => (await db.select().from(mockVendor).where(and(eq(mockVendor.vendor, "klaviyo"), eq(mockVendor.kind, "segment")))).filter((r) => (r.value as { name: string }).name === def.name);
    expect(await named()).toHaveLength(1);
    // the mock does not dedupe by name (Klaviyo does not): a blind create makes a second one
    await client.call({ method: "POST", path: "/api/segments", body: { data: { type: "segment", attributes: def } } });
    expect(await named()).toHaveLength(2);
  });

  it("two concurrent drains send a row once (a double submit drains twice)", async () => {
    const { db, deps, simRunId, mock } = await setup();
    const email = `race@${simRunId}.kunden.example`;
    const [row] = await db
      .insert(outbox)
      .values({ destination: "klaviyo", kind: "profile_upsert", payload: { method: "POST", path: "/api/profile-import", body: { data: { type: "profile", attributes: { email, properties: { customer_status: "prospect" } } } } }, dedupKey: `${simRunId}:race`, createdAt: deps.clock.now(), origin: "synthetic", simRunId })
      .returning({ id: outbox.id });
    let calls = 0;
    const slow: Fetcher = async (req) => { calls++; await new Promise((r) => setTimeout(r, 30)); return mock(req); };
    const [a, b] = await Promise.all([drainOutbox(db, deps.clock, { klaviyo: slow }, { ids: [row!.id] }), drainOutbox(db, deps.clock, { klaviyo: slow }, { ids: [row!.id] })]);
    expect([a.sent + b.sent, calls]).toEqual([1, 1]);
    const [after] = await db.select().from(outbox).where(eq(outbox.id, row!.id));
    expect([after?.status, after?.attempts]).toEqual(["sent", 1]);
  });

  it("a row left in sending by a killed drain is re-queued after the lease, not before", async () => {
    const { db, deps, clock, simRunId, mock } = await setup();
    const email = `crash@${simRunId}.kunden.example`;
    // what a drain killed mid-send leaves behind: claimed (sending, claim time in sent_at), never finished
    const [row] = await db
      .insert(outbox)
      .values({ destination: "klaviyo", kind: "profile_upsert", payload: { method: "POST", path: "/api/profile-import", body: { data: { type: "profile", attributes: { email, properties: { customer_status: "prospect" } } } } }, dedupKey: `${simRunId}:crash`, status: "sending", sentAt: deps.clock.now(), createdAt: deps.clock.now(), origin: "synthetic", simRunId })
      .returning({ id: outbox.id });
    let calls = 0;
    const counting: Fetcher = async (req) => { calls++; return mock(req); };
    const drain = () => drainOutbox(db, deps.clock, { klaviyo: counting }, { ids: [row!.id] });
    clock.advance(LEASE_MS - 1000);
    expect(await drain()).toEqual({ sent: 0, failed: 0 }); // the claim may still be alive
    clock.advance(2000);
    expect(await drain()).toEqual({ sent: 1, failed: 0 });
    expect(await drain()).toEqual({ sent: 0, failed: 0 });
    expect(calls).toBe(1);
    const [after] = await db.select().from(outbox).where(eq(outbox.id, row!.id));
    expect([after?.status, after?.attempts]).toEqual(["sent", 2]); // the lost attempt counts
  });

  it("drain sends a row once and retries a failing send", async () => {
    const { db, deps, simRunId, mock } = await setup();
    const email = `drain@${simRunId}.kunden.example`;
    const rows = await db
      .insert(outbox)
      .values([
        { destination: "klaviyo", kind: "profile_upsert", payload: { method: "POST", path: "/api/profile-import", body: { data: { type: "profile", attributes: { email, properties: { customer_status: "prospect" } } } } }, dedupKey: `${simRunId}:p`, createdAt: deps.clock.now(), origin: "synthetic", simRunId },
        { destination: "klaviyo", kind: "placed_order", payload: { method: "POST", path: "/api/events", body: { data: { type: "event", attributes: { metric: { data: { type: "metric", attributes: { name: "Placed Order" } } }, profile: { data: { type: "profile", attributes: { email } } }, unique_id: `${simRunId}:o`, value: 24.49, properties: {} } } } }, dedupKey: `${simRunId}:e`, createdAt: deps.clock.now(), origin: "synthetic", simRunId },
      ])
      .returning({ id: outbox.id });
    const ids = rows.map((r) => r.id);
    let calls = 0;
    let fail = 1;
    const flaky: Fetcher = async (req) => {
      calls++;
      if (new URL(req.url).pathname === "/api/events" && fail-- > 0) return new Response(JSON.stringify({ errors: [{ status: "503" }] }), { status: 503 });
      return mock(req);
    };
    expect(await drainOutbox(db, deps.clock, { klaviyo: flaky }, { ids })).toEqual({ sent: 1, failed: 1 });
    const mid = await db.select().from(outbox).where(inArray(outbox.id, ids));
    expect(mid.find((r) => r.kind === "placed_order")).toMatchObject({ status: "pending", attempts: 1 });
    expect(await drainOutbox(db, deps.clock, { klaviyo: flaky }, { ids })).toEqual({ sent: 1, failed: 0 });
    expect(await drainOutbox(db, deps.clock, { klaviyo: flaky }, { ids })).toEqual({ sent: 0, failed: 0 });
    expect(calls).toBe(3);
    const done = await db.select().from(outbox).where(inArray(outbox.id, ids));
    expect(done.map((r) => [r.kind, r.status, r.attempts]).sort()).toEqual([
      ["placed_order", "sent", 2],
      ["profile_upsert", "sent", 1],
    ]);
    const stored = await db.select().from(mockVendor).where(and(eq(mockVendor.vendor, "klaviyo"), eq(mockVendor.kind, "event"), eq(mockVendor.key, `${simRunId}:o`)));
    expect(stored).toHaveLength(1);
    const [p] = await new KlaviyoClient(inProcess((r) => mock(r))).profiles([email]);
    expect(p?.properties).toEqual({ customer_status: "prospect" });
  });
});
