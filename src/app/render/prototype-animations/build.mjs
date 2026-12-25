// PROTOTYPE for #86, throwaway. Run from the repo root: node src/app/render/prototype-animations/build.mjs
import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
const dir = import.meta.dirname;
const { outputFiles } = await build({ entryPoints: [`${dir}/prototype.ts`], bundle: true, write: false, format: "iife", minify: true, target: "chrome120" });
writeFileSync(`${dir}/animations.html`, readFileSync(`${dir}/template.html`, "utf8").replace("/*SCRIPT*/", () => outputFiles[0].text.replaceAll("</script", "<\\/script")));
