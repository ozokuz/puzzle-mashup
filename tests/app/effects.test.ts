// Options → Effects (GDD 8): Full or Reduced.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";

let userData: ReturnType<typeof temporaryUserData>;
let app: DesktopApp;

beforeEach(async () => {
  userData = temporaryUserData();
  app = await DesktopApp.launch(userData.folder);
  await app.page.setViewportSize({ width: 1280, height: 800 });
});

afterEach(async () => {
  await app?.close();
  userData.remove();
});

/** What is seen of the canvas with nothing over it. */
async function bareCanvas(): Promise<string> {
  await app.page.locator("#screens").evaluate((screens) => ((screens as HTMLElement).style.visibility = "hidden"));
  await app.page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  const seen = await app.page.screenshot();
  await app.page.locator("#screens").evaluate((screens) => ((screens as HTMLElement).style.visibility = ""));
  return seen.toString("base64");
}

test("Effects changes a paused round at once, is stored for this computer and survives a restart", async () => {
  await app.prepare({ rows: ["J.........", "LLL....LLL"], pieces: "IOTS" });
  await app.choose("Tetra Modern");
  await app.screen("play");
  // Paused while the full row flashes.
  await app.press("Space", "Escape");
  await app.screen("pause");
  const [view] = await app.views();
  expect(view!.clearing.length).toBeGreaterThan(0);

  await app.choose("Options");
  await app.focus("Effects");
  expect(await app.focusedDetail()).toBe("Full");
  const full = await bareCanvas();
  expect(await bareCanvas()).toBe(full);
  await app.press("ArrowRight");
  expect(await app.focusedDetail()).toBe("Reduced");
  expect(await bareCanvas()).not.toBe(full);
  await app.press("ArrowRight");
  expect(await app.focusedDetail()).toBe("Full");
  expect(await bareCanvas()).toBe(full);

  await app.press("ArrowRight");
  await app.close();
  expect(JSON.parse(readFileSync(join(userData.folder, "settings.json"), "utf8")).effects).toBe("reduced");
  app = await DesktopApp.launch(userData.folder);
  await app.choose("Options");
  await app.focus("Effects");
  expect(await app.focusedDetail()).toBe("Reduced");
  expect(app.errors).toEqual([]);
});
