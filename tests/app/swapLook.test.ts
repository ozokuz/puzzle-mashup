// What Swap looks like at exact frames: its clock, a player's other boards, the countdown, and the boards on their way. Look at the screenshots too.
import { resolve } from "node:path";
import { build } from "esbuild";
import { afterEach, expect, test } from "vitest";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";

let close: (() => Promise<void>) | undefined;
afterEach(async () => {
  await close?.();
  close = undefined;
});

test("Swap's display at every window size, for one, two and four people here, alone against many, in Full and in Reduced, and drawing changes no round", { timeout: 120_000 }, async () => {
  const userData = temporaryUserData();
  const app = await DesktopApp.launch(userData.folder);
  close = async () => {
    await app.close();
    userData.remove();
  };
  const bundle = await build({ entryPoints: [resolve(import.meta.dirname, "../support/swapScenes.ts")], bundle: true, write: false, format: "iife", target: "es2024", logLevel: "warning" });
  await app.page.setViewportSize({ width: 1280, height: 800 });
  await app.page.evaluate(bundle.outputFiles[0]!.text);
  const names = await app.page.evaluate("swapScenes.names") as string[];
  const draw = async (name: string, file: string, players?: number, here?: number) => {
    expect(await app.page.evaluate(`swapScenes.draw(${JSON.stringify(name)}, ${players}, ${here})`), name).toBe(false);
    await app.screenshot(`swap-look-${file}`);
  };
  for (const name of names) await draw(name, name);
  await app.page.evaluate("swapScenes.useReducedEffects(true)");
  for (const name of ["countdown-5", "motion-01", "motion-04"]) await draw(name, `${name}-reduced`);
  await app.page.evaluate("swapScenes.useReducedEffects(false)");
  for (const [width, height] of [[960, 600], [1280, 800], [1920, 1080]] as const) {
    await app.page.setViewportSize({ width, height });
    for (const [players, here] of [[2, 1], [2, 2], [4, 4], [8, 1], [8, 8], [99, 1], [8, 0]] as const) await draw("four-games", `${width}-${players}-players-${here}-here`, players, here);
    await draw("motion-04", `${width}-motion`);
    await draw("countdown-2-notice", `${width}-countdown`);
  }
  expect(app.errors).toEqual([]);
});
