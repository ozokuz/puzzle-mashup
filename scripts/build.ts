// Bundles the desktop app into dist/, and fetches the Electron binary the first time.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { build, type BuildOptions } from "esbuild";

const root = resolve(import.meta.dirname, "..");
const dist = resolve(root, "dist");
const app = resolve(root, "src/app");

if (!existsSync(resolve(root, "node_modules/electron/path.txt"))) {
  execFileSync(process.execPath, [resolve(root, "node_modules/electron/install.js")], { stdio: "inherit" });
}

rmSync(dist, { recursive: true, force: true });
mkdirSync(resolve(dist, "renderer"), { recursive: true });

const shared: BuildOptions = { bundle: true, sourcemap: "linked", target: "es2024", logLevel: "warning" };
await Promise.all([
  build({
    ...shared,
    entryPoints: { main: `${app}/main/main.ts` },
    outdir: dist,
    outExtension: { ".js": ".mjs" },
    platform: "node",
    format: "esm",
    external: ["electron"],
    // ws is CommonJS and calls require for Node's own modules.
    banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' },
  }),
  build({
    ...shared,
    entryPoints: { preload: `${app}/main/preload.ts` },
    outdir: dist,
    outExtension: { ".js": ".cjs" },
    platform: "node",
    format: "cjs",
    external: ["electron"],
  }),
  build({
    ...shared,
    entryPoints: {
      app: `${app}/app.ts`, simWorker: `${app}/sim/simWorker.ts`, roomWorker: `${app}/sim/roomWorker.ts`,
      replayWorker: `${app}/sim/replayWorker.ts`,
      cpuWorker: `${app}/sim/cpuWorker.ts`, musicWorker: `${app}/assets/musicWorker.ts`, styles: `${app}/ui/styles.css`,
    },
    outdir: `${dist}/renderer`,
    // Importing an audio file copies it along and gives its address.
    loader: { ".ogg": "file", ".wav": "file", ".flac": "file", ".mp3": "file", ".ttf": "file" },
    platform: "browser",
    format: "esm",
  }),
]);
for (const license of ["OFL-Barlow.txt", "OFL-symbols.txt"]) cpSync(`${app}/assets/fonts/${license}`, `${dist}/licenses/${license}`);
cpSync(`${app}/ui/index.html`, `${dist}/renderer/index.html`);
