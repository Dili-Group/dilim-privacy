import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    setupFiles: ["tests/setup.ts"],
    // The integration files share one test database and truncate it between tests.
    fileParallelism: false,
    testTimeout: 20_000,
  },
});
