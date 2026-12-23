import { defineConfig } from "vitest/config";

// Headless tests only: no window, no network. App tests have vitest.app.config.ts.
export default defineConfig({
  test: { include: ["tests/**/*.test.ts"], exclude: ["tests/app/**", "node_modules/**"] },
});
