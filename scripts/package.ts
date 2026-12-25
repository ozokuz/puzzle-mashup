// Packs dist/ with Electron into one zip per system in release/: node scripts/package.ts [version]
// Needs the `zip` command. Run it through `pnpm package`, which builds dist/ first.
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { packager } from "@electron/packager";

const SYSTEMS = [
  { platform: "win32", zip: "puzzle-mashup-windows.zip" },
  { platform: "linux", zip: "puzzle-mashup-linux.zip" },
] as const;

const root = resolve(import.meta.dirname, "..");
const release = resolve(root, "release");
const staged = resolve(release, "app");
const readJson = (path: string) => JSON.parse(readFileSync(resolve(root, path), "utf8"));

const { name, type, main, version: ownVersion } = readJson("package.json");
const version: string = process.argv[2] ?? ownVersion;
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`Not a version like 1.2.3: ${version}`);

rmSync(release, { recursive: true, force: true });
mkdirSync(staged, { recursive: true });
// dist/ has every dependency bundled in, so nothing else goes along.
cpSync(resolve(root, "dist"), resolve(staged, "dist"), { recursive: true });
writeFileSync(resolve(staged, "package.json"), JSON.stringify({ name, version, type, main }));

await Promise.all(
  SYSTEMS.map(async ({ platform, zip }) => {
    const [folder] = await packager({
      dir: staged,
      out: release,
      name: "Puzzle Mashup",
      platform,
      arch: "x64",
      electronVersion: readJson("node_modules/electron/package.json").version,
      asar: true,
      prune: false,
      quiet: true,
    });
    if (!folder) throw new Error(`Nothing was packaged for ${platform}`);
    // Also where players can find them, beside Electron's own.
    cpSync(resolve(root, "dist/licenses"), resolve(folder, "licenses"), { recursive: true });
    execFileSync("zip", ["-qry", resolve(release, zip), basename(folder)], { cwd: dirname(folder), stdio: "inherit" });
    console.log(`release/${zip} (${version})`);
  }),
);
rmSync(staged, { recursive: true });
