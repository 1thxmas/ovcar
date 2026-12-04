import type { Db } from "@/db/client";
import type { SeedOpts } from "./run";

/** SL1-A fills this: the 25 seeded JF breed landers in the source market, with funnels and slot v1. */
export async function seedBreedLanders(_db: Db, _opts: SeedOpts & { at: Date }): Promise<void> {}
