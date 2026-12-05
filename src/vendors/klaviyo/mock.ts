import { createHash, randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { mockVendor } from "@/db/schema";
import { env } from "@/env";
import type { Deps, Handler } from "@/http/deps";
import { inProcess, type Fetcher } from "@/vendors/fetcher";
import { JSON_API } from "./client";

/**
 * In-repo Klaviyo mock: the JSON:API wire format, the revision header, and state in mock_vendor.
 * It behaves like the vendor where that matters: profile-import upserts by email, events dedup on
 * unique_id, and two segments may share a name (so idempotent creation is the caller's job).
 */
const V = "klaviyo";
const PREFIX = "/api/mock/klaviyo";

type Profile = { id: string; email: string; locale?: string; properties: Record<string, unknown> };
type Segment = { id: string; name: string; definition: unknown };

const jsonApi = (body: unknown, status = 200) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { "content-type": JSON_API } });
const err = (status: number, code: string, detail: string) => jsonApi({ errors: [{ status: String(status), code, title: code, detail }] }, status);
const profileId = (email: string) => `01${createHash("sha256").update(email).digest("hex").slice(0, 24).toUpperCase()}`;
const asProfile = (p: Profile) => ({ type: "profile", id: p.id, attributes: { email: p.email, locale: p.locale ?? null, properties: p.properties } });

/** `equals(field,"v")` or `any(field,["a","b"])`, the two filter forms this build sends. */
function parseFilter(raw: string | null): { field: string; values: string[] } | null {
  if (!raw) return null;
  const m = /^(equals|any)\((\w+),(.+)\)$/.exec(raw);
  if (!m) throw new Error(`unsupported filter: ${raw}`);
  const v = JSON.parse(m[3] ?? "null") as unknown;
  const values = m[1] === "any" ? (v as unknown[]) : [v];
  if (!values.every((x) => typeof x === "string")) throw new Error(`unsupported filter value: ${raw}`);
  return { field: m[2] ?? "", values: values as string[] };
}

/** A profile-property condition: `properties['x']` equals a string. Every group must hold (AND), any condition in a group (OR). */
function matches(def: unknown, p: Profile): boolean {
  const groups = (def as { condition_groups?: { conditions?: unknown[] }[] }).condition_groups ?? [];
  return groups.every((g) =>
    (g.conditions ?? []).some((c) => {
      const cond = c as { type?: string; property?: string; filter?: { operator?: string; value?: unknown } };
      const prop = /^properties\['(.+)'\]$/.exec(cond.property ?? "")?.[1];
      return cond.type === "profile-property" && prop !== undefined && cond.filter?.operator === "equals" && p.properties[prop] === cond.filter.value;
    }),
  );
}

async function readAll<T>(deps: Deps, kind: string, keys?: string[]): Promise<T[]> {
  const rows = await deps.db
    .select({ value: mockVendor.value })
    .from(mockVendor)
    .where(and(eq(mockVendor.vendor, V), eq(mockVendor.kind, kind), keys ? inArray(mockVendor.key, keys) : undefined));
  return rows.map((r) => r.value as T);
}

async function put(deps: Deps, kind: string, key: string, value: unknown) {
  const updatedAt = deps.clock.now();
  await deps.db
    .insert(mockVendor)
    .values({ vendor: V, kind, key, value, updatedAt })
    .onConflictDoUpdate({ target: [mockVendor.vendor, mockVendor.kind, mockVendor.key], set: { value, updatedAt } });
}

async function upsertProfile(deps: Deps, email: string, attrs: { locale?: string; properties?: Record<string, unknown> }) {
  const [old] = await readAll<Profile>(deps, "profile", [email]);
  const p: Profile = { id: old?.id ?? profileId(email), email, locale: attrs.locale ?? old?.locale, properties: { ...(old?.properties ?? {}), ...(attrs.properties ?? {}) } };
  await put(deps, "profile", email, p);
  return { p, created: !old };
}

export const handleKlaviyoMock: Handler = async (req, deps) => {
  const url = new URL(req.url);
  const path = url.pathname.startsWith(PREFIX) ? url.pathname.slice(PREFIX.length) : url.pathname;
  if (!/^Klaviyo-API-Key \S+$/.test(req.headers.get("authorization") ?? "")) return err(401, "not_authenticated", "Missing or malformed Klaviyo-API-Key authorization.");
  if (!/^\d{4}-\d{2}-\d{2}(\.pre)?$/.test(req.headers.get("revision") ?? "")) return err(400, "invalid", "A revision header is required.");
  let body: { data?: { type?: string; attributes?: Record<string, unknown> } } = {};
  if (req.method === "POST") {
    if (!(req.headers.get("content-type") ?? "").startsWith(JSON_API)) return err(415, "unsupported_media_type", `Content-Type must be ${JSON_API}.`);
    body = ((await req.json().catch(() => null)) ?? {}) as typeof body;
  }
  let filter: ReturnType<typeof parseFilter>;
  try {
    filter = parseFilter(url.searchParams.get("filter"));
  } catch (e) {
    return err(400, "invalid", String(e instanceof Error ? e.message : e));
  }
  const a = body.data?.attributes ?? {};

  if (req.method === "POST" && path === "/api/profile-import") {
    if (body.data?.type !== "profile" || typeof a.email !== "string") return err(400, "invalid", "data.type must be profile with attributes.email.");
    const { p, created } = await upsertProfile(deps, a.email, { locale: a.locale as string | undefined, properties: a.properties as Record<string, unknown> | undefined });
    return jsonApi({ data: asProfile(p) }, created ? 201 : 200);
  }

  if (req.method === "POST" && path === "/api/events") {
    const email = (a.profile as { data?: { attributes?: { email?: unknown } } } | undefined)?.data?.attributes?.email;
    const metric = (a.metric as { data?: { attributes?: { name?: unknown } } } | undefined)?.data?.attributes?.name;
    if (body.data?.type !== "event" || typeof email !== "string" || typeof metric !== "string") return err(400, "invalid", "An event needs a metric name and a profile email.");
    const uniqueId = typeof a.unique_id === "string" ? a.unique_id : randomUUID();
    const [seen] = await readAll(deps, "event", [uniqueId]);
    if (!seen) {
      await upsertProfile(deps, email, {});
      await put(deps, "event", uniqueId, a);
    }
    return jsonApi(null, 202);
  }

  if (path === "/api/segments") {
    if (req.method === "POST") {
      if (body.data?.type !== "segment" || typeof a.name !== "string") return err(400, "invalid", "data.type must be segment with a name.");
      const s: Segment = { id: randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase(), name: a.name, definition: a.definition ?? null };
      await put(deps, "segment", s.id, s);
      return jsonApi({ data: { type: "segment", id: s.id, attributes: { name: s.name, definition: s.definition } } }, 201);
    }
    const all = await readAll<Segment>(deps, "segment");
    const hit = filter?.field === "name" ? all.filter((s) => filter.values.includes(s.name)) : all;
    return jsonApi({ data: hit.map((s) => ({ type: "segment", id: s.id, attributes: { name: s.name, definition: s.definition } })), links: { next: null } });
  }

  const seg = /^\/api\/segments\/([^/]+)\/profiles$/.exec(path);
  if (req.method === "GET" && seg) {
    const [s] = await readAll<Segment>(deps, "segment", [decodeURIComponent(seg[1] ?? "")]);
    if (!s) return err(404, "not_found", "No such segment.");
    const ps = await readAll<Profile>(deps, "profile", filter?.field === "email" ? filter.values : undefined);
    return jsonApi({ data: ps.filter((p) => matches(s.definition, p)).map(asProfile), links: { next: null } });
  }

  if (req.method === "GET" && path === "/api/profiles") {
    const ps = await readAll<Profile>(deps, "profile", filter?.field === "email" ? filter.values : undefined);
    return jsonApi({ data: ps.map(asProfile), links: { next: null } });
  }

  return err(404, "not_found", `No route for ${req.method} ${path}.`);
};

/** How Klaviyo is reached. Mock mode: the handler above, in process (D4, D33). Live mode is not built. */
export function klaviyoFetcher(deps: Deps): Fetcher {
  if (env().KLAVIYO_MODE === "live") throw new Error("KLAVIYO_MODE=live is not wired in this build; it never calls the real Klaviyo");
  return inProcess((req) => handleKlaviyoMock(req, deps, {}));
}
