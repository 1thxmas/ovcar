import type { Deps, Handler } from "./deps";
import { handleGo } from "./go";
import { handleShortlink } from "./shortlink";
import { handleLander, handleLegal } from "./lander";
import { handleOrder } from "./checkout";

export interface Route {
  method: "GET" | "POST";
  pattern: RegExp; // named groups become params
  handler: Handler;
}

/** The same handlers the Next route files wrap. Traps and tests dispatch here in-process. */
export const ROUTES: Route[] = [
  { method: "GET", pattern: /^\/go\/(?<funnel>[^/]+)$/, handler: handleGo },
  { method: "GET", pattern: /^\/s\/(?<code>[^/]+)$/, handler: handleShortlink },
  { method: "POST", pattern: /^\/api\/checkout$/, handler: handleOrder },
  { method: "GET", pattern: /^\/(?<market>[a-z]{2})\/legal\/(?<page>[a-z]+)$/, handler: handleLegal },
  { method: "GET", pattern: /^\/(?<market>[a-z]{2})\/(?<slug>[a-z0-9-]+)$/, handler: handleLander },
];

export function createDispatcher(deps: Deps, extra: Route[] = []) {
  const routes = [...extra, ...ROUTES];
  return async (req: Request): Promise<Response> => {
    const path = new URL(req.url).pathname;
    for (const r of routes) {
      if (r.method !== req.method) continue;
      const m = r.pattern.exec(path);
      if (m) return r.handler(req, deps, { ...(m.groups ?? {}) });
    }
    return new Response("not found", { status: 404 });
  };
}
