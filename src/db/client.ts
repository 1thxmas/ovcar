import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type Db = PostgresJsDatabase<typeof schema>;

let cached: { db: Db; sql: postgres.Sql } | undefined;

/** One driver for local Postgres 16 and Neon's pooled URL (pgbouncer: no prepared statements). */
export function getDb(url = process.env.DATABASE_URL): Db {
  if (cached) return cached.db;
  if (!url) throw new Error("DATABASE_URL is not set");
  const sql = postgres(url, { prepare: false, max: 5, idle_timeout: 20, connect_timeout: 8 });
  cached = { db: drizzle(sql, { schema }), sql };
  return cached.db;
}

export async function closeDb(): Promise<void> {
  if (!cached) return;
  await cached.sql.end({ timeout: 5 });
  cached = undefined;
}

export { schema };
