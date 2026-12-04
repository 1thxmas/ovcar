import type { Db } from "@/db/client";
import type { Clock } from "@/domain/clock";

export type Origin = "seed" | "synthetic" | "real";

/** Everything a click-path handler needs. Real routes and trap drivers pass different values. */
export interface Deps {
  db: Db;
  clock: Clock;
  secret: string;
  shopOrigin: string;
  checkoutOrigin: string;
  origin: Origin;
  simRunId?: string;
}

export type Handler = (req: Request, deps: Deps, params: Record<string, string>) => Promise<Response>;
