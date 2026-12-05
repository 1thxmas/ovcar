import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { markets, mockVendor } from "@/db/schema";
import type { Clock } from "@/domain/clock";
import type { Deps, Handler } from "@/http/deps";
import { allow, clientKey, tooMany } from "@/http/rate-limit";
import { CapiEvent } from "./capi";

/**
 * Mock dataset sink. CAPI (server) and the pixel stub (browser) both land here, keyed by
 * dataset + event_name + event_id, the pair Meta deduplicates on. The second arrival is counted
 * and dropped, exactly what Meta's dedup would do within its 48-hour window.
 */
export interface SinkEntry {
  datasetId: string;
  eventName: string;
  eventId: string;
  /** Which sender arrived first: the one Meta keeps. */
  kept: "server" | "browser";
  received: { server: number; browser: number };
  /** Arrivals dropped as duplicates. */
  deduplicated: number;
  value: { server?: string; browser?: string };
  currency: string;
  testEventCode: string | null;
  firstAt: string;
  lastAt: string;
}

const VENDOR = "meta_capi";
const KIND = "dataset_event";

async function record(db: Db, clock: Clock, e: { datasetId: string; eventName: string; eventId: string; source: "server" | "browser"; value: string; currency: string; testEventCode: string | null }): Promise<SinkEntry> {
  const key = `${e.datasetId}|${e.eventName}|${e.eventId}`;
  const now = clock.now();
  return db.transaction(async (tx) => {
    // Make sure the row exists, then lock it: a concurrent second sender waits and sees the first.
    await tx.insert(mockVendor).values({ vendor: VENDOR, kind: KIND, key, value: {}, updatedAt: now }).onConflictDoNothing();
    const [row] = await tx.select().from(mockVendor).where(and(eq(mockVendor.vendor, VENDOR), eq(mockVendor.kind, KIND), eq(mockVendor.key, key))).for("update");
    const prev = (row?.value ?? {}) as Partial<SinkEntry>;
    const received = { server: prev.received?.server ?? 0, browser: prev.received?.browser ?? 0 };
    received[e.source]++;
    const next: SinkEntry = {
      datasetId: e.datasetId,
      eventName: e.eventName,
      eventId: e.eventId,
      kept: prev.kept ?? e.source,
      received,
      deduplicated: received.server + received.browser - 1,
      value: { ...prev.value, [e.source]: e.value },
      currency: prev.currency ?? e.currency,
      testEventCode: prev.testEventCode ?? e.testEventCode,
      firstAt: prev.firstAt ?? now.toISOString(),
      lastAt: now.toISOString(),
    };
    await tx.update(mockVendor).set({ value: next, updatedAt: now }).where(and(eq(mockVendor.vendor, VENDOR), eq(mockVendor.kind, KIND), eq(mockVendor.key, key)));
    return next;
  });
}

const graphError = (message: string, code = 100) => Response.json({ error: { message, type: "OAuthException", code, fbtrace_id: "Amock000000000000" } }, { status: 400 });
const limited = (req: Request, deps: Deps) => {
  const now = deps.clock.now();
  return deps.origin === "real" && !allow("mock", clientKey(req, now), now.getTime());
};

const CapiBody = z.object({ data: z.array(CapiEvent).min(1).max(1000), test_event_code: z.string().min(1).optional() });

/** POST /api/mock/capi/{version}/{datasetId}/events (in-process: graph.facebook.com/{version}/{datasetId}/events). */
export const handleMockCapi: Handler = async (req, deps) => {
  if (limited(req, deps)) return tooMany();
  const m = /\/(v\d+\.\d+)\/(\d+)\/events$/.exec(new URL(req.url).pathname);
  if (req.method !== "POST" || !m) return graphError("Unsupported request: POST /{version}/{dataset_id}/events");
  const body = CapiBody.safeParse(await req.json().catch(() => null));
  if (!body.success) return graphError(`(#100) Invalid parameter: ${body.error.issues[0]?.message ?? "body"}`);
  // The sink accepts test events only: a payload without test_event_code would be a live send.
  if (!body.data.test_event_code) return graphError("(#100) This mock dataset accepts test events only: test_event_code is required");
  for (const e of body.data.data)
    await record(deps.db, deps.clock, { datasetId: m[2]!, eventName: e.event_name, eventId: e.event_id, source: "server", value: e.custom_data.value, currency: e.custom_data.currency, testEventCode: body.data.test_event_code });
  return Response.json({ events_received: body.data.data.length, messages: [], fbtrace_id: `Amock${deps.clock.now().getTime().toString(36)}` });
};

const PixelParams = z.object({
  id: z.string().regex(/^\d+$/),
  ev: z.string().min(1),
  eid: z.string().min(1).max(100),
  "cd[value]": z.string().regex(/^\d+(\.\d+)?$/),
  "cd[currency]": z.string().length(3),
});

/** POST (or GET) /api/mock/pixel with the pixel's /tr parameters: the browser stub's half of the dedup. */
export const handleMockPixel: Handler = async (req, deps) => {
  if (limited(req, deps)) return tooMany();
  const q = new URLSearchParams(new URL(req.url).search);
  if (req.method === "POST") for (const [k, v] of new URLSearchParams(await req.text())) q.set(k, v);
  const p = PixelParams.safeParse(Object.fromEntries(q));
  if (!p.success) return Response.json({ error: "invalid pixel parameters" }, { status: 400 });
  const [mk] = await deps.db.select({ datasetId: markets.metaDatasetId }).from(markets).where(eq(markets.metaPixelId, p.data.id));
  if (!mk) return Response.json({ error: "unknown pixel id" }, { status: 400 });
  const entry = await record(deps.db, deps.clock, { datasetId: mk.datasetId, eventName: p.data.ev, eventId: p.data.eid, source: "browser", value: p.data["cd[value]"], currency: p.data["cd[currency]"], testEventCode: null });
  return Response.json({ ok: true, entry });
};

/** The sink as the reader sees it: latest events first, each with its dedup outcome. */
export async function sinkEntries(db: Db, limit = 50): Promise<SinkEntry[]> {
  const rows = await db.select().from(mockVendor).where(and(eq(mockVendor.vendor, VENDOR), eq(mockVendor.kind, KIND))).orderBy(desc(mockVendor.updatedAt)).limit(limit);
  return rows.map((r) => r.value as SinkEntry);
}

/** GET /api/mock/capi: the sink's state. */
export const handleSinkList: Handler = async (_req, deps) => Response.json({ events: await sinkEntries(deps.db), note: "mock sink, not Meta: dedup on (event_name, event_id)" });
