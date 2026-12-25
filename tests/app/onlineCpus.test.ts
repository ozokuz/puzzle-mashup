// An online room that its host has filled with CPUs: GDD 5.1, 7 and 9.3.
import { afterEach, beforeEach, expect, test } from "vitest";
import type { DesktopApp } from "../support/desktopApp";
import { detail, HOST_SEAT, joinRoom, launchTwo, openRoom, shows, top } from "../support/twoApps";

let host: DesktopApp;
let guest: DesktopApp;
let close: (() => Promise<void>) | undefined;

beforeEach(async () => {
  ({ host, guest, close } = await launchTwo());
});

afterEach(() => close?.());

type Seen = { frame: number; at: number; players: number; sent: number };

/** Notes the first and the newest frame that this computer's simulation sends, from now on. */
const watchFrames = (app: DesktopApp) =>
  app.page.evaluate(() => {
    const seen: Seen[] = [];
    Object.assign(window, { seen });
    const watched = new WeakSet<Worker>();
    const post = Worker.prototype.postMessage as (...message: unknown[]) => void;
    Worker.prototype.postMessage = function (this: Worker, ...message: unknown[]) {
      if (!watched.has(this)) {
        watched.add(this);
        this.addEventListener("message", ({ data }) => {
          if (data.type !== "frame") return;
          const sent = (seen.at(-1)?.sent ?? 0) + data.events.filter((event: { type: string }) => event.type === "garbageSent").length;
          seen.splice(1, 1, { frame: data.frame, at: performance.now(), players: data.views.length, sent });
        });
      }
      post.call(this, ...message);
    };
  });
const seen = (app: DesktopApp) => app.page.evaluate(() => (window as unknown as { seen: Seen[] }).seen);

test("a host fills an online room with CPUs in a few steps, and a guest plays along", async () => {
  await joinRoom(guest, await openRoom(host));
  await host.choose("All CPUs");
  await host.screen("cpus");
  // Faster than the room's answers.
  await host.focus("Level of all");
  await host.press("ArrowRight", "ArrowRight");
  await expect.poll(() => host.focusedDetail()).toBe("5 · Very Hard");
  await host.choose("Fill the room");
  await host.focus("Game of all");
  await host.press("ArrowLeft");
  await expect.poll(() => host.focusedDetail()).toBe("A mix of all");
  await shows(host, "How many", undefined, "97 of 97");
  await host.screenshotSizes("online-cpus-card");
  await host.press("Escape");
  await expect.poll(() => detail(guest, "Readiness")).toBe("97 of 99 ready · Waiting for Player 1 and Player 2");
  await Promise.all([host.screenshotSizes("online-cpus-lobby-host"), guest.screenshotSizes("online-cpus-lobby-guest")]);
  await guest.focus("Player 2 (you)");
  await guest.press("ArrowRight");
  await host.focus(HOST_SEAT);
  await host.press("ArrowRight");
  await shows(host, "Start", undefined, "Everyone is ready");

  await Promise.all([watchFrames(host), watchFrames(guest)]);
  await host.choose("Start");
  await Promise.all([top(host, "play"), top(guest, "play")]);
  // Watching begins with the first thing that a computer tells its simulation.
  await guest.press("KeyA");
  await host.page.waitForTimeout(12_000);
  await Promise.all([host.screenshotSizes("online-cpus-play-host"), guest.screenshotSizes("online-cpus-play-guest")]);
  for (const [name, app] of [["host", host], ["guest", guest]] as const) {
    const [first, last] = await seen(app);
    console.log(`${name}: ${(((last!.frame - first!.frame) / (last!.at - first!.at)) * 1000).toFixed(2)} frames per second up to frame ${last!.frame}, ${last!.sent} attacks`);
    expect(last!.players).toBe(99);
    expect(last!.sent).toBeGreaterThan(20);
    // Real time, unless the machine is overloaded.
    expect(last!.frame).toBeGreaterThan(300);
    expect(app.errors).toEqual([]);
  }
}, 150_000);
