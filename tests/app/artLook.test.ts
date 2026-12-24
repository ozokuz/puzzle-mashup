// The art of every game, large, small and as fewer colors (#50). Look at the screenshots; the test itself only sees that nothing breaks.
import { resolve } from "node:path";
import { build } from "esbuild";
import { afterEach, expect, test } from "vitest";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";

/** Clearly more than what can just be seen, for tiles so small that the eye mixes all their pixels. */
const MIXED_APART = 7.5;

let close: (() => Promise<void>) | undefined;
afterEach(async () => {
  await close?.();
  close = undefined;
});

test("every game at every size, also with a kind of color blindness, and drawing changes no round", async () => {
  const userData = temporaryUserData();
  const app = await DesktopApp.launch(userData.folder);
  close = async () => {
    await app.close();
    userData.remove();
  };
  await app.screenshotSizes("art-title");
  const bundle = await build({ entryPoints: [resolve(import.meta.dirname, "../support/artScenes.ts")], bundle: true, write: false, format: "iife", target: "es2024", logLevel: "warning" });
  await app.page.evaluate(bundle.outputFiles[0]!.text);
  const names = await app.page.evaluate(`artScenes.names`) as string[];
  const draw = async (name: string, file: string, players?: number) => {
    for (const [width, height] of [[960, 600], [1280, 800]] as const) {
      await app.page.setViewportSize({ width, height });
      expect(await app.page.evaluate(`artScenes.draw(${JSON.stringify(name)}, ${JSON.stringify(players)})`), name).toBe(false);
      await app.screenshot(`${file}-${width}x${height}`);
    }
  };
  for (const name of names) await draw(name, `art-${name}`);
  for (const players of [3, 24, 99]) await draw("mixed", `art-mixed-${players}-players`, players);
  const vision = await app.page.context().newCDPSession(app.page);
  for (const type of ["protanopia", "deuteranopia", "tritanopia"] as const) {
    await vision.send("Emulation.setEmulatedVisionDeficiency", { type });
    await draw("mixed", `art-mixed-${type}`);
  }
  const differences = await app.page.evaluate("smallestDifferences()") as { game: string; size: number; by: number }[];
  console.log(differences.map(({ game, size, by }) => `${game} ${size}px ${by.toFixed(1)}`).join(", "));
  // Under 4 pixels stacks are outlines. From 10 on, colors are seen side by side with their signs instead of mixed, and tests/render/colors.test.ts keeps them apart.
  for (const { game, size, by } of differences) if (size >= 4 && size < 10) expect(by, `${game} at ${size} pixels`).toBeGreaterThan(MIXED_APART);
  await app.page.evaluate("drawSheet()");
  for (const type of ["deuteranopia", "none"] as const) {
    await vision.send("Emulation.setEmulatedVisionDeficiency", { type });
    await app.screenshot(`art-sheet${type === "none" ? "" : `-${type}`}`);
  }
  expect(app.errors).toEqual([]);
});
