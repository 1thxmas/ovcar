import { closeDb, getDb } from "../src/db/client";
import { env } from "../src/env";
import { seedAll } from "../src/seed/run";
import { loadEnv } from "./load-env";

loadEnv();
const e = env();
const t0 = Date.now();
const r = await seedAll(getDb(), {
  force: process.argv.includes("--force"),
  secret: e.APP_SECRET,
  shopOrigin: e.SHOP_ORIGIN,
  checkoutOrigin: e.CHECKOUT_ORIGIN ?? e.SHOP_ORIGIN,
});
console.log(`seed: ${r} in ${Date.now() - t0} ms`);
await closeDb();
