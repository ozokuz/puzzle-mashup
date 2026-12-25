// What the animations of #106 look like at exact frames. Look at the screenshots; the test itself only sees that nothing breaks.
import { resolve } from "node:path";
import { build } from "esbuild";
import { afterEach, expect, test } from "vitest";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";

let close: (() => Promise<void>) | undefined;
afterEach(async () => {
  await close?.();
  close = undefined;
});

test("every animation at the frames that matter, large and as small opponents, in Full and in Reduced, and drawing changes no round", async () => {
  const userData = temporaryUserData();
  const app = await DesktopApp.launch(userData.folder);
  close = async () => {
    await app.close();
    userData.remove();
  };
  await app.page.setViewportSize({ width: 1280, height: 800 });
  const bundle = await build({ entryPoints: [resolve(import.meta.dirname, "../support/animationScenes.ts")], bundle: true, write: false, format: "iife", target: "es2024", logLevel: "warning" });
  await app.page.evaluate(bundle.outputFiles[0]!.text);
  const names = await app.page.evaluate("animationScenes.names") as string[];
  const draw = async (name: string, file: string, players?: number) => {
    expect(await app.page.evaluate(`animationScenes.draw(${JSON.stringify(name)}, ${JSON.stringify(players)})`), name).toBe(false);
    await app.screenshot(`animation-${file}`);
  };
  for (const name of names) {
    await app.page.evaluate("animationScenes.useReducedEffects(false)");
    await draw(name, name);
    await draw(name, `${name}-24-players`, 24);
    await app.page.evaluate("animationScenes.useReducedEffects(true)");
    await draw(name, `${name}-reduced`);
  }
  expect(app.errors).toEqual([]);
});
