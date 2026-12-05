import type { Fetcher } from "@/vendors/fetcher";

/** Klaviyo's JSON:API: every call names its API revision; the mock rejects a call without one. */
export const KLAVIYO_REVISION = "2026-10-15";
export const KLAVIYO_API_BASE = "https://a.klaviyo.com";
/** The only key this build sends. Live mode is not wired (no key in env, no network fetcher). */
export const KLAVIYO_MOCK_KEY = "pk_mock_ovcar";
export const JSON_API = "application/vnd.api+json";

/** One request as stored in an outbox row and sent as is: the wire body, not a summary of it. */
export interface KlaviyoRequest {
  method: "GET" | "POST";
  path: string;
  body?: unknown;
}

export class KlaviyoError extends Error {
  constructor(
    readonly status: number,
    readonly body: unknown,
  ) {
    super(`klaviyo ${status}: ${JSON.stringify(body)}`);
  }
}

export interface KlaviyoProfile {
  id: string;
  email: string;
  properties: Record<string, unknown>;
}

interface Resource<A> {
  type: string;
  id: string;
  attributes: A;
}

const quote = (s: string) => `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;

/** The Klaviyo adapter. It takes a Fetcher, so the same code reaches the in-process mock or the network (D33). */
export class KlaviyoClient {
  constructor(
    private readonly f: Fetcher,
    private readonly apiKey = KLAVIYO_MOCK_KEY,
    private readonly base = KLAVIYO_API_BASE,
  ) {}

  async call<T = unknown>(r: KlaviyoRequest): Promise<{ status: number; body: T | null }> {
    const res = await this.f(
      new Request(`${this.base}${r.path}`, {
        method: r.method,
        headers: {
          authorization: `Klaviyo-API-Key ${this.apiKey}`,
          revision: KLAVIYO_REVISION,
          accept: JSON_API,
          ...(r.body === undefined ? {} : { "content-type": JSON_API }),
        },
        body: r.body === undefined ? undefined : JSON.stringify(r.body),
      }),
    );
    const text = await res.text();
    const body = text ? (JSON.parse(text) as T) : null;
    if (!res.ok) throw new KlaviyoError(res.status, body);
    return { status: res.status, body };
  }

  async findSegment(name: string): Promise<{ id: string; name: string } | null> {
    const r = await this.call<{ data: Resource<{ name: string }>[] }>({ method: "GET", path: `/api/segments?filter=${encodeURIComponent(`equals(name,${quote(name)})`)}` });
    const s = r.body?.data[0];
    return s ? { id: s.id, name: s.attributes.name } : null;
  }

  /** Klaviyo allows two segments with one name, so creation is made idempotent here: look up first. */
  async ensureSegment(def: { name: string; definition: unknown }): Promise<{ id: string; created: boolean }> {
    const found = await this.findSegment(def.name);
    if (found) return { id: found.id, created: false };
    const r = await this.call<{ data: Resource<unknown> }>({ method: "POST", path: "/api/segments", body: { data: { type: "segment", attributes: def } } });
    if (!r.body) throw new Error("klaviyo: segment create returned no body");
    return { id: r.body.data.id, created: true };
  }

  /** Members of a segment, narrowed to the given emails. */
  async segmentMembers(segmentId: string, emails: string[]): Promise<string[]> {
    if (!emails.length) return [];
    const filter = `any(email,[${emails.map(quote).join(",")}])`;
    const r = await this.call<{ data: Resource<{ email: string }>[] }>({
      method: "GET",
      path: `/api/segments/${encodeURIComponent(segmentId)}/profiles?filter=${encodeURIComponent(filter)}`,
    });
    return (r.body?.data ?? []).map((p) => p.attributes.email);
  }

  async profiles(emails: string[]): Promise<KlaviyoProfile[]> {
    if (!emails.length) return [];
    const filter = `any(email,[${emails.map(quote).join(",")}])`;
    const r = await this.call<{ data: Resource<{ email: string; properties: Record<string, unknown> }>[] }>({
      method: "GET",
      path: `/api/profiles?filter=${encodeURIComponent(filter)}`,
    });
    return (r.body?.data ?? []).map((p) => ({ id: p.id, email: p.attributes.email, properties: p.attributes.properties }));
  }
}
