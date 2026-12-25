// A room with 99 players at one computer: GDD 5.1, 7 and 9.3.
import { afterEach, beforeEach, expect, test } from "vitest";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";

let userData: ReturnType<typeof temporaryUserData>;
let app: DesktopApp;

beforeEach(async () => {
  userData = temporaryUserData();
  app = await DesktopApp.launch(userData.folder);
});

afterEach(async () => {
  await app?.close();
  userData.remove();
});

async function detailOf(label: string, group?: string): Promise<string> {
  await app.focus(label, group);
  return app.focusedDetail();
}

async function turnTo(label: string, detail: string): Promise<void> {
  await app.focus(label);
  for (let i = 0; i < 20 && (await app.focusedDetail()) !== detail; i++) await app.press("ArrowRight");
  expect(await app.focusedDetail()).toBe(detail);
}

/** Watches the frames that the simulation sends, from the start of the next round. */
async function watchFrames(): Promise<void> {
  await app.page.evaluate(() => {
    const seen = { frames: [] as { frame: number; at: number }[], alive: 99, sent: 0 };
    Object.assign(window, { seen });
    const post = Worker.prototype.postMessage as (message: unknown) => void;
    Worker.prototype.postMessage = function (this: Worker & { watched?: boolean }, message: { type: string }) {
      if (message.type === "start" && !this.watched) {
        this.watched = true;
        this.addEventListener("message", ({ data }) => {
          if (data.type !== "frame") return;
          seen.frames.push({ frame: data.frame, at: performance.now() });
          seen.alive = data.views.filter((view: { alive: boolean }) => view.alive).length;
          seen.sent += data.events.filter((event: { type: string }) => event.type === "garbageSent").length;
        });
      }
      post.call(this, message);
    };
  });
}
const seen = () =>
  app.page.evaluate(() => (window as unknown as { seen: { frames: { frame: number; at: number }[]; alive: number; sent: number } }).seen);

test("a host fills the room in a few steps, finds who isn't ready, and plays a round with 99 players", async () => {
  await app.choose("Host");
  await app.screen("lobby");
  await app.choose("All CPUs");
  await app.screen("cpus");
  expect(await detailOf("How many")).toBe("0 of 97");
  await turnTo("Level of all", "6 · Insane");
  await turnTo("Game of all", "A mix of all");
  await app.choose("Add 10");
  expect(await detailOf("How many")).toBe("10 of 97");
  await app.choose("Fill the room");
  expect(await detailOf("How many")).toBe("97 of 97");
  await app.choose("Remove 10");
  expect(await detailOf("How many")).toBe("87 of 97");
  await app.press("ArrowRight");
  expect(await app.focusedDetail()).toBe("88 of 97");
  await app.choose("Remove all");
  expect(await detailOf("How many")).toBe("0 of 97");
  await app.choose("Fill the room");
  await app.screenshotSizes("99-cpus");
  await app.press("Escape");

  expect(await app.playerCount()).toBe("99 of 99 · 2 of 8 here");
  expect((await app.playerRow(99)).controls).toBe("CPU · Insane");
  expect(await detailOf("Readiness", "Start")).toBe("97 of 99 ready · Waiting for Player 1 and Player 2");
  await app.screenshotSizes("99-lobby");
  await app.press("Enter");
  expect(await app.focusedItem()).toBe("Player 1");
  await app.press("ArrowRight");
  await app.choose("Readiness");
  expect(await app.focusedItem()).toBe("Player 2");
  await app.screenshotSizes("99-lobby-waiting");
  await app.press("ArrowRight");
  expect(await detailOf("Readiness")).toBe("Everyone is ready");
  // The list scrolls all the way.
  await app.focus("Match type");
  await app.press("ArrowUp");
  expect(await app.focusedItem()).toBe("Start");
  await app.press("ArrowUp");
  expect(await app.focusedItem()).toBe("CPU 99");
  await app.screenshotSizes("99-lobby-end");
  await app.focus("Start");

  await app.fixSeed(1);
  await watchFrames();
  await app.press("Enter");
  await app.screen("play");
  await app.page.waitForTimeout(15_000);
  await app.screenshotSizes("99-play");
  await app.page.setViewportSize({ width: 1920, height: 1080 });
  await app.page.waitForTimeout(200);
  await app.screenshot("99-play-1920x1080");
  await app.page.waitForTimeout(15_000);
  await app.screenshotSizes("99-play-later");
  const { frames, alive, sent } = await seen();
  const [first, last] = [frames[0]!, frames.at(-1)!];
  const perSecond = ((last.frame - first.frame) / (last.at - first.at)) * 1000;
  console.log(`${perSecond.toFixed(2)} frames per second over ${last.frame} frames, ${alive} of 99 still play, ${sent} attacks`);
  expect(sent).toBeGreaterThan(100);
  expect(alive).toBeGreaterThan(1);
  // Real time, unless the machine is overloaded: how many frames a second is the benchmark's business.
  expect(last.frame).toBeGreaterThan(600);
  expect(await app.canvasColors()).toBeGreaterThan(8);
  expect(app.errors).toEqual([]);
}, 150_000);
