import { fileURLToPath } from "node:url";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";

/** apps/service/drizzle — the same relative path from src/db (tests) and dist/db (built). */
const MIGRATIONS = fileURLToPath(new URL("../../drizzle", import.meta.url));

export async function runMigrations(db: NodePgDatabase<Record<string, unknown>>): Promise<void> {
  await migrate(db, { migrationsFolder: MIGRATIONS });
}
