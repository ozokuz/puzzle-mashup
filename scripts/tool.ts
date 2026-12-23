// Bundles a developer tool from tools/<name>/cli.ts and runs it: node scripts/tool.ts <name> [arguments]
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { build } from "esbuild";

const root = resolve(import.meta.dirname, "..");
const [name = "", ...args] = process.argv.slice(2);
const outfile = resolve(root, `dist-tools/${name}.mjs`);
await build({
  entryPoints: [resolve(root, `tools/${name}/cli.ts`)],
  outfile,
  bundle: true,
  sourcemap: "inline",
  target: "es2024",
  platform: "node",
  format: "esm",
  packages: "external",
  logLevel: "warning",
});
const { status } = spawnSync(process.execPath, ["--enable-source-maps", outfile, ...args], { cwd: root, stdio: "inherit" });
process.exitCode = status ?? 1;
