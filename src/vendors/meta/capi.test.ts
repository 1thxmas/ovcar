import { describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { markets, mockVendor, orders, outbox } from "@/db/schema";
import { VirtualClock } from "@/domain/clock";
import { purchaseValue } from "@/domain/order-value";
import { sourceMarket } from "@/ingest/vocab";
import { drainOutbox } from "@/outbox/drain";
import { SEED_EPOCH } from "@/seed/world";
import { decimalString } from "@/sim/world";
import { inProcess } from "@/vendors/fetcher";
import { synthDeps, testDb } from "../../../tests/helpers";
import { buildCapiPurchase, CapiAdapter, MOCK_TEST_EVENT_CODE, pixelPurchaseParams } from "./capi";
import { capiEnqueue } from "./capi-enqueue";
import { handleMockCapi, handleMockPixel, sinkEntries, type SinkEntry } from "./mock-capi";

const never = inProcess(async () => {
  throw new Error("must not be called");
});

describe("CAPI", () => {
  it("refuses to construct without a test_event_code", () => {
    for (const testEventCode of [undefined, null, ""])
      expect(() => new CapiAdapter({ datasetId: "1", testEventCode, graphVersion: "v26.0", fetcher: never })).toThrow(/test_event_code/);
    expect(() => new CapiAdapter({ datasetId: "1", testEventCode: MOCK_TEST_EVENT_CODE, graphVersion: "v26.0", fetcher: never })).not.toThrow();
  });

  it("pixel stub and CAPI share purchaseValue() and one event_id; the sink keeps one and drops the other", async () => {
    const db = await testDb();
    const run = `test-capi-${crypto.randomUUID()}`;
    const { deps } = synthDeps(db, run, SEED_EPOCH);
    const [market] = await db.select().from(markets).where(eq(markets.code, sourceMarket().code));
    const [order] = await db
      .insert(orders)
      .values({
        marketCode: market!.code, currency: market!.currency, productCode: "JF", pack: 3, subtotalMinor: 9290, discountMinor: 929, vatMinor: 1335,
        shippingMinor: market!.shippingMinor, totalMinor: 9290 - 929 + market!.shippingMinor, status: "paid", attributionReason: "none", attributionLevel: "none",
        eventId: crypto.randomUUID(), paymentRef: "mock_test", createdAt: SEED_EPOCH, origin: "synthetic", simRunId: run,
      })
      .returning();
    const o = order!;
    // One value for both senders: net of VAT, after discount, without shipping.
    expect(purchaseValue(o)).toBe(9290 - 929 - 1335);
    const event = buildCapiPurchase(o, { emailNorm: "a@example.test" });
    const pixel = pixelPurchaseParams(o, market!);
    expect(event.event_id).toBe(o.eventId);
    expect(pixel.get("eid")).toBe(o.eventId);
    expect(event.custom_data.value).toBe(decimalString(purchaseValue(o)));
    expect(pixel.get("cd[value]")).toBe(event.custom_data.value);
    expect(event.user_data.em?.[0]).toMatch(/^[0-9a-f]{64}$/);

    // Enqueue twice (a replay): one outbox row.
    const ctx = { order: o, market: market!, emailNorm: "a@example.test", origin: "synthetic" as const, simRunId: run, now: SEED_EPOCH };
    await capiEnqueue(db, ctx);
    await capiEnqueue(db, ctx);
    const rows = await db.select().from(outbox).where(and(eq(outbox.destination, "meta_capi"), eq(outbox.simRunId, run)));
    expect(rows).toHaveLength(1);

    // Server event through the outbox and the adapter into the mock sink; the browser stub posts the same event.
    const sink = inProcess((req) => handleMockCapi(req, deps, {}));
    expect(await drainOutbox(db, new VirtualClock(SEED_EPOCH), { meta_capi: sink }, { ids: [rows[0]!.id] })).toEqual({ sent: 1, failed: 0 });
    const res = await handleMockPixel(new Request("http://shop.test/api/mock/pixel", { method: "POST", body: pixel }), deps, {});
    const { entry } = (await res.json()) as { entry: SinkEntry };
    expect(entry).toMatchObject({ datasetId: market!.metaDatasetId, eventId: o.eventId, kept: "server", received: { server: 1, browser: 1 }, deduplicated: 1, testEventCode: MOCK_TEST_EVENT_CODE });
    expect(entry.value.server).toBe(entry.value.browser);
    expect((await sinkEntries(db)).some((e) => e.eventId === o.eventId)).toBe(true);
    const [sent] = await db.select().from(outbox).where(eq(outbox.id, rows[0]!.id));
    expect(sent).toMatchObject({ status: "sent", response: { events_received: 1 } });

    await db.delete(mockVendor).where(eq(mockVendor.key, `${market!.metaDatasetId}|Purchase|${o.eventId}`));
    await db.delete(outbox).where(eq(outbox.simRunId, run));
    await db.delete(orders).where(eq(orders.simRunId, run));
  });

  it("the sink refuses an event without test_event_code", async () => {
    const db = await testDb();
    const { deps } = synthDeps(db, "test-capi-live", SEED_EPOCH);
    const o = { id: "x", eventId: "e1", createdAt: SEED_EPOCH, currency: "EUR", subtotalMinor: 100, discountMinor: 0, vatMinor: 16, pack: 1, productCode: "JF" };
    const req = new Request("https://graph.facebook.com/v26.0/920000000000001/events", { method: "POST", body: JSON.stringify({ data: [buildCapiPurchase(o, {})] }) });
    const res = await handleMockCapi(req, deps, {});
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { message: expect.stringContaining("test_event_code") } });
  });
});
