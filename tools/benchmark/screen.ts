import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { build } from "esbuild";
import { _electron } from "playwright-core";
import type { ScreenResult } from "./results";
import type { ScreenJob } from "./screenWorker";

const ROOT = process.cwd();
const RENDERER = resolve(ROOT, "dist/renderer");

/** Adds the benchmark page to an existing build of the app. `pnpm build` removes it again. */
async function buildPage(): Promise<void> {
  await build({
    entryPoints: {
      benchmark: resolve(ROOT, "tools/benchmark/screenPage.ts"),
      benchmarkWorker: resolve(ROOT, "tools/benchmark/screenWorker.ts"),
    },
    outdir: RENDERER,
    bundle: true,
    target: "es2024",
    platform: "browser",
    format: "esm",
    logLevel: "warning",
  });
  writeFileSync(
    join(RENDERER, "benchmark.html"),
    `<!doctype html><meta charset="utf-8" /><title>Benchmark</title><link rel="stylesheet" href="styles.css" />
<canvas></canvas><script type="module" src="benchmark.js"></script>\n`,
  );
}

export interface ScreenOptions {
  /** A real window needs the desktop to show it. Without one the picture still goes through the GPU. */
  window: "real" | "headless";
  width: number;
  height: number;
  /** Extra Chromium switches, such as another GPU. */
  switches: string[];
  screenshot: string;
}

export async function measureScreen(job: ScreenJob, options: ScreenOptions): Promise<ScreenResult> {
  await buildPage();
  const userData = mkdtempSync(join(tmpdir(), "puzzle-mashup-benchmark-"));
  const app = await _electron.launch({
    executablePath: createRequire(import.meta.url)("electron") as string,
    args: [...(options.window === "headless" ? ["--ozone-platform=headless"] : []), ...options.switches, ROOT],
    env: { ...(process.env as Record<string, string>), PUZZLE_MASHUP_USER_DATA: userData },
  });
  try {
    const page = await app.firstWindow();
    if (options.window === "headless") {
      await page.setViewportSize({ width: options.width, height: options.height });
    } else {
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setFullScreen(true));
      await page.waitForTimeout(1500);
    }
    await page.goto("app://game/benchmark.html");
    await page.waitForFunction(() => "measureBenchmark" in window);
    const result = await page.evaluate(
      (own) => (window as unknown as { measureBenchmark(job: ScreenJob): Promise<Omit<ScreenResult, "window">> }).measureBenchmark(own),
      job,
    );
    await page.screenshot({ path: options.screenshot });
    return { ...result, window: options.window };
  } finally {
    const child = app.process();
    await Promise.race([app.close(), new Promise((done) => setTimeout(done, 5000))]);
    if (child.exitCode === null) child.kill("SIGKILL");
    rmSync(userData, { recursive: true, force: true });
  }
}
