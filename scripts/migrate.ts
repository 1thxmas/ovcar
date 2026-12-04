import { migrate } from "drizzle-orm/postgres-js/migrator";
import { closeDb, getDb } from "../src/db/client";
import { loadEnv } from "./load-env";

loadEnv();
await migrate(getDb(), { migrationsFolder: "drizzle" });
console.log("migrations applied");
await closeDb();
