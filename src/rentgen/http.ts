import type { Handler } from "@/http/deps";
import { allow, clientKey, tooMany } from "@/http/rate-limit";
import { nextRoute } from "@/http/real-deps";
import { rentgenAd, rentgenOverview } from "./view";

const notPulled = () => Response.json({ error: "no_insights", message: "Meta lens has not been pulled yet: run the seed." }, { status: 404 });
const limited = (req: Request, now: Date, origin: string) => origin === "real" && !allow("rentgen", clientKey(req, now), now.getTime());

/** GET /api/rentgen?m={market path prefix}: RentgenOverview (default: the source market's account). */
export const handleRentgen: Handler = async (req, deps) => {
  if (limited(req, deps.clock.now(), deps.origin)) return tooMany();
  const v = await rentgenOverview(deps.db, new URL(req.url).searchParams.get("m"));
  return v ? Response.json(v) : notPulled();
};

/** GET /api/rentgen/ad/{adId}: RentgenAdDetail. */
export const handleRentgenAd: Handler = async (req, deps, params) => {
  if (limited(req, deps.clock.now(), deps.origin)) return tooMany();
  const adId = params.adId ?? "";
  if (!/^\d{1,20}$/.test(adId)) return Response.json({ error: "invalid ad id" }, { status: 400 });
  const v = await rentgenAd(deps.db, adId);
  return v ? Response.json(v) : notPulled();
};

/** A Next route export for a handler that reads its own path (catch-all routes, whose params are arrays). */
export const pathRoute = (h: Handler) => (req: Request) => nextRoute(h)(req, { params: Promise.resolve({}) });
