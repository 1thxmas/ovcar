import type { GraphRequest } from "@/ingest/meta";
import { WINDOWS } from "@/ingest/meta";
import type { Fetcher } from "@/vendors/fetcher";

/** The host the adapters address. In mock mode the Fetcher is the in-process mock; nothing leaves. */
export const GRAPH_ORIGIN = "https://graph.facebook.com";

export const INSIGHTS_FIELDS = [
  "account_id",
  "account_currency",
  "campaign_id",
  "campaign_name",
  "adset_id",
  "adset_name",
  "ad_id",
  "ad_name",
  "spend",
  "impressions",
  "clicks",
  "inline_link_clicks",
  "actions",
  "action_values",
] as const;

/** The first page's request for an ad-level, daily Insights pull over [since, until] (account days). */
export function insightsRequest(o: { version: string; accountId: string; since: string; until: string; limit?: number }): GraphRequest {
  return {
    method: "GET",
    path: `/${o.version}/act_${o.accountId}/insights`,
    params: {
      level: "ad",
      fields: INSIGHTS_FIELDS.join(","),
      time_range: JSON.stringify({ since: o.since, until: o.until }),
      time_increment: "1",
      action_attribution_windows: JSON.stringify(WINDOWS),
      action_report_time: "impression",
      limit: String(o.limit ?? 500),
    },
  };
}

const toUrl = (r: GraphRequest) => `${GRAPH_ORIGIN}${r.path}?${new URLSearchParams(r.params)}`;

export class GraphError extends Error {
  constructor(
    readonly status: number,
    readonly body: unknown,
  ) {
    super(`graph ${status}: ${JSON.stringify(body).slice(0, 200)}`);
  }
}

/** Follow `paging.cursors.after` until the last page. Returns each page with the exact request that fetched it. */
export async function pullInsights(f: Fetcher, first: GraphRequest, accessToken?: string): Promise<{ request: GraphRequest; body: unknown }[]> {
  const out: { request: GraphRequest; body: unknown }[] = [];
  let req: GraphRequest | null = first;
  for (let guard = 0; req && guard < 200; guard++) {
    const headers: Record<string, string> = accessToken ? { authorization: `Bearer ${accessToken}` } : {};
    const res = await f(new Request(toUrl(req), { method: "GET", headers }));
    const body = (await res.json()) as { paging?: { next?: string; cursors?: { after?: string } } };
    if (!res.ok) throw new GraphError(res.status, body);
    out.push({ request: req, body });
    const after = body.paging?.next ? body.paging.cursors?.after : undefined;
    req = after ? { ...first, params: { ...first.params, after } } : null;
  }
  return out;
}
