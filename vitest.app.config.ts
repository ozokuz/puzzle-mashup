import { defineConfig } from "vitest/config";

// Drives the built Electron app. Needs a display.
export default defineConfig({
  test: { include: ["tests/app/**/*.test.ts"], testTimeout: 90_000, hookTimeout: 30_000, maxWorkers: 2 },
});
