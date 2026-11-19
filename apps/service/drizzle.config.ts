import { defineConfig } from "drizzle-kit";

// `pnpm db:generate` only diffs the schema against drizzle/meta; it never connects to a database.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
});
