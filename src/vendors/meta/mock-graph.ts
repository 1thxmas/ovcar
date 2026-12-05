import type { Clock } from "@/domain/clock";
import { env } from "@/env";
import type { Handler } from "@/http/deps";
import { allow, clientKey, tooMany } from "@/http/rate-limit";
import { accountDayOf } from "@/ingest/timezone";
import { lensAccounts, loadLensWorld, metaRows, type LensWorld } from "@/sim/meta-lens";
import { SEED_EPOCH } from "@/seed/world";

/**
 * Mock Graph API: GET /api/mock/graph/{version}/act_{id}/insights in the Insights wire format
 * (data, paging.cursors, paging.next), served from the Meta lens at the clock's time. Only the
 * parameters the pull sends are honoured: level=ad, time_increment=1, time_range, limit, after.
 */
const graphError = (status: number, message: string, code: number) =>
  Response.json({ error: { message, type: "OAuthException", code, fbtrace_id: "Amock000000000000" } }, { status });

const PATH = /\/(v\d+\.\d+)\/act_(\d+)\/insights$/;
const cursor = (n: number) => Buffer.from(`offset:${n}`).toString("base64url");
const offsetOf = (c: string | null) => {
  const m = c ? /^offset:(\d+)$/.exec(Buffer.from(c, "base64url").toString()) : null;
  return m ? Number(m[1]) : 0;
};

export function mockGraph(load: (accountId: string) => Promise<LensWorld | null>, clock: Clock, version = env().META_GRAPH_VERSION) {
  return async (req: Request): Promise<Response> => {
    if (req.method !== "GET") return graphError(400, "Unsupported post request.", 100);
    const url = new URL(req.url);
    const m = PATH.exec(url.pathname);
    if (!m) return graphError(400, "Unknown path components", 2500);
    if (m[1] !== version) return graphError(400, `This mock serves ${version} only; the request used ${m[1]}.`, 2635);
    const w = await load(m[2]!);
    if (!w) return graphError(400, `Unsupported get request. Object with ID 'act_${m[2]}' does not exist.`, 100);
    const q = url.searchParams;
    if ((q.get("level") ?? "ad") !== "ad" || (q.get("time_increment") ?? "1") !== "1")
      return graphError(400, "The mock answers level=ad&time_increment=1 only.", 100);
    const now = clock.now();
    let range: { since: string; until: string };
    try {
      range = q.get("time_range") ? (JSON.parse(q.get("time_range")!) as { since: string; until: string }) : { since: w.since, until: accountDayOf(now, w.account.timezone) };
    } catch {
      return graphError(400, "(#100) time_range must be a JSON object", 100);
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(range.since ?? "") || !/^\d{4}-\d{2}-\d{2}$/.test(range.until ?? "")) return graphError(400, "(#100) invalid time_range", 100);
    const rows = metaRows(w, now, range.since < w.since ? w.since : range.since, range.until);
    const limit = Math.min(Math.max(Number(q.get("limit") ?? 25) || 25, 1), 5000);
    const offset = offsetOf(q.get("after"));
    const data = rows.slice(offset, offset + limit);
    const end = offset + data.length;
    const next = new URL(url);
    next.searchParams.set("after", cursor(end));
    return Response.json({
      data,
      paging: {
        cursors: { before: cursor(offset), after: cursor(end) },
        ...(end < rows.length ? { next: next.toString() } : {}),
      },
    });
  };
}

/** Loader by account id over the seed rows, for the route (simulated "now" never passes the seed epoch). */
export function seedLensLoader(db: Parameters<typeof loadLensWorld>[0], at = SEED_EPOCH) {
  return async (accountId: string) => {
    const a = lensAccounts().find((x) => x.accountId === accountId);
    return a ? loadLensWorld(db, a, at) : null;
  };
}

/** GET /api/mock/graph/... over the seed world at the deps clock (real now: every day is closed and settled). */
export const handleMockGraph: Handler = (req, deps) => {
  const now = deps.clock.now();
  if (deps.origin === "real" && !allow("mock", clientKey(req, now), now.getTime())) return Promise.resolve(tooMany());
  return mockGraph(seedLensLoader(deps.db), deps.clock)(req);
};
