import { defineConfig } from "vitest/config";

// Headless tests only: no window, and sockets only within this computer. App tests have vitest.app.config.ts.
export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    exclude: ["tests/app/**", "node_modules/**"],
    // Some tests play many rounds. A busy or slow machine is no reason to fail them.
    testTimeout: 60_000,
  },
});
