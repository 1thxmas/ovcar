import { eq } from "drizzle-orm";
import { events, shortlinks } from "@/db/schema";
import { mergeRawQuery, rawQuery } from "@/tracking/params";
import type { Handler } from "./deps";
import { resolveVisitor } from "./capture";

/** /s/{code}: merge incoming parameters into the target (byte for byte) and record the hop. */
export const handleShortlink: Handler = async (req, deps, params) => {
  const [link] = await deps.db.select().from(shortlinks).where(eq(shortlinks.code, params.code ?? ""));
  if (!link) return new Response("Unknown link", { status: 404 });
  const q = link.target.indexOf("?");
  const targetPath = q < 0 ? link.target : link.target.slice(0, q);
  const query = mergeRawQuery(q < 0 ? "" : link.target.slice(q), rawQuery(req.url));
  const { visitorId, setCookie } = await resolveVisitor(req, deps);
  await deps.db.insert(events).values({
    ts: deps.clock.now(),
    type: "hop",
    visitorId,
    payload: { from: `/s/${link.code}`, to: targetPath },
    origin: deps.origin,
    simRunId: deps.simRunId,
  });
  return new Response(null, {
    status: 302,
    headers: { location: `${deps.shopOrigin}${targetPath}${query}`, "set-cookie": setCookie, "cache-control": "no-store" },
  });
};
