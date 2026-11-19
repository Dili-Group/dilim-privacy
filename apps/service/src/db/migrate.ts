// `pnpm migrate` (node dist/db/migrate.js): applies drizzle/ to DATABASE_URL, then exits.
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { runMigrations } from "./migrations.js";

const url = process.env.DATABASE_URL;
if (url === undefined || url === "") {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}
const pool = new pg.Pool({ connectionString: url, max: 1 });
try {
  await runMigrations(drizzle(pool));
  console.log("migrations applied");
} finally {
  await pool.end();
}
