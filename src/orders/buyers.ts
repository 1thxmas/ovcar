import fs from "node:fs";
import { z } from "zod";
import { repoPath } from "@/repo-path";

/**
 * Fixed demo buyers (PLAN D6): checkout offers these by id and takes no free text, so nothing a
 * visitor types is stored. `history` is what the seed replays through the real order path.
 */
export const DemoBuyer = z.object({
  id: z.string().regex(/^[a-z]+$/),
  role: z.enum(["prospect", "rebuyer", "t1_buyer", "refunded_only"]),
  firstName: z.string().min(1),
  email: z.string().regex(/^[^@\s]+@[a-z0-9.-]+\.example$/i),
  history: z.object({ paidOrders: z.number().int().min(0), refunded: z.number().int().min(0) }),
});
export type DemoBuyer = z.infer<typeof DemoBuyer>;

let cached: DemoBuyer[] | undefined;
export const demoBuyers = (): DemoBuyer[] =>
  (cached ??= z.array(DemoBuyer).parse(JSON.parse(fs.readFileSync(repoPath("fixtures", "task2", "buyers.json"), "utf8"))));

export const demoBuyer = (id: string): DemoBuyer | undefined => demoBuyers().find((b) => b.id === id);

export const CouponFixture = z.object({
  code: z.string().regex(/^[A-Z0-9]{4,24}$/),
  rule: z.enum(["new_customer_only", "any"]),
  type: z.enum(["percent", "fixed"]),
  valueBp: z.number().int().positive().max(10_000).optional(),
  valueMinor: z.number().int().positive().optional(),
  validFromDaysBeforeSeed: z.number().int().min(0),
});
export const couponFixtures = () => z.array(CouponFixture).parse(JSON.parse(fs.readFileSync(repoPath("fixtures", "task2", "coupons.json"), "utf8")));
