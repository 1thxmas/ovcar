import { migrate } from "drizzle-orm/postgres-js/migrator";
import { getDb } from "@/db/client";
import { VirtualClock } from "@/domain/clock";
import type { Deps } from "@/http/deps";
import { seedAll } from "@/seed/run";
import { SEED_EPOCH } from "@/seed/world";

export const SECRET = "test-secret-0123456789abcdef";
export const SHOP = "http://shop.test";
export const CHECKOUT = "http://checkout.test";

let ready: Promise<void> | undefined;
/** Migrate and seed the test database once per test run. */
export function testDb() {
  ready ??= (async () => {
    const db = getDb();
    await migrate(db, { migrationsFolder: "drizzle" });
    await seedAll(db, { force: true, secret: SECRET, shopOrigin: SHOP, checkoutOrigin: CHECKOUT });
  })();
  return ready.then(() => getDb());
}

export function synthDeps(db: Deps["db"], simRunId: string, start = SEED_EPOCH, checkoutOrigin = CHECKOUT) {
  const clock = new VirtualClock(start);
  const deps: Deps = { db, clock, secret: SECRET, shopOrigin: SHOP, checkoutOrigin, origin: "synthetic", simRunId };
  return { deps, clock };
}

/** A trap context on the test database, with a fresh simRunId. */
export async function trapCtx(trapNo: number) {
  return { db: await testDb(), simRunId: `test-t${trapNo}-${crypto.randomUUID()}`, secret: SECRET };
}
