// What a Fusion board shows at exact moments (#44). Look at the screenshots; the test itself only sees that nothing breaks.
import { resolve } from "node:path";
import { build } from "esbuild";
import { afterEach, expect, test } from "vitest";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";

let close: (() => Promise<void>) | undefined;
afterEach(async () => {
  await close?.();
  close = undefined;
});

test("Fusion boards at every moment that matters, large and as opponents, and drawing changes no round", async () => {
  const userData = temporaryUserData();
  const app = await DesktopApp.launch(userData.folder);
  close = async () => {
    await app.close();
    userData.remove();
  };
  const bundle = await build({ entryPoints: [resolve(import.meta.dirname, "../support/fusionScenes.ts")], bundle: true, write: false, format: "iife", target: "es2024", logLevel: "warning" });
  await app.page.evaluate(bundle.outputFiles[0]!.text);
  // The familiar look is in artLook.test.ts.
  await app.page.evaluate("fusionScenes.useColorBlindLook(true)");
  const names = await app.page.evaluate(`fusionScenes.names`) as string[];
  const draw = async (name: string, file: string, players?: number) => {
    for (const [width, height] of [[960, 600], [1280, 800]] as const) {
      await app.page.setViewportSize({ width, height });
      const changed = await app.page.evaluate(`fusionScenes.draw(${JSON.stringify(name)}, ${JSON.stringify(players)})`);
      expect(changed, name).toBe(false);
      await app.screenshot(`${file}-${width}x${height}`);
    }
  };
  for (const name of names) await draw(name, `fusion-look-${name}`);
  for (const name of ["two-games", "three-games", "four-games", "shifters"]) for (const players of [3, 8, 99]) await draw(name, `fusion-look-${name}-${players}-players`, players);
  expect(app.errors).toEqual([]);
});
