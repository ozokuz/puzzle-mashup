import { expect, test } from "vitest";
import { boardsOf } from "../../src/core/swap";
import { LINEUPS, recordBenchmark, type LineupName } from "../../tools/benchmark/lineups";
import { LIVE_LEVELS, TimedLive, type LiveLevel } from "../../tools/benchmark/live";
import { replay } from "../../tools/playtest/recording";
import { screenVerdict, simulationVerdict, timing, type ScreenResult, type SimulationResult } from "../../tools/benchmark/results";

// Rules for judging a benchmark. Timing itself is never checked here.
const REFERENCE = "13th Gen Intel(R) Core(TM) i7-13700H";
const flat = (ms: number) => timing([ms]);
const simulation = (ms: number): SimulationResult => ({ frames: 1, step: flat(ms), views: flat(0), boardsAlive: 99 });
const screen = (fps: number, gpu = "ANGLE (Intel, Mesa Intel(R) Iris(R) Xe Graphics)"): ScreenResult => ({
  gpu, fps, width: 1920, height: 1080, pixelRatio: 1, window: "headless", seconds: 1, lateShare: 0,
  interval: flat(1), draw: flat(1), drawAndFinish: flat(1), simulation: simulation(1),
});

test("simulation must take under 4 ms, and only the reference machine counts", () => {
  expect(simulationVerdict(REFERENCE, simulation(3.9))).toBe("met");
  expect(simulationVerdict(REFERENCE, simulation(4))).toBe("missed");
  expect(simulationVerdict("AMD Ryzen 9", simulation(1))).toBe("unverified");
});

test("drawing must reach 60 fps, on the reference machine with a real GPU", () => {
  expect(screenVerdict(REFERENCE, screen(60))).toBe("met");
  expect(screenVerdict(REFERENCE, screen(55))).toBe("missed");
  expect(screenVerdict(REFERENCE, { ...screen(60), lateShare: 0.05 })).toBe("missed");
  expect(screenVerdict("AMD Ryzen 9", screen(60))).toBe("unverified");
  expect(screenVerdict(REFERENCE, screen(60, "ANGLE (Google, Vulkan 1.3 (SwiftShader Device))"))).toBe("unverified");
});

test("a benchmark round keeps all its boards playing", () => {
  const recording = recordBenchmark("tetra", 6, 1, 1200);
  expect(recording.setup.seats).toHaveLength(6);
  expect(recording.buttons).toHaveLength(1200);
  expect(recording.garbage.length).toBeGreaterThan(6);
});

test("a Swap benchmark has every number of boards, swaps at the shortest interval, and keeps players alive", () => {
  const { seats, matchType, swapFrames } = LINEUPS.swap(99);
  expect([matchType, swapFrames, seats.length]).toEqual(["swap", 600, 99]);
  expect(new Set(seats.map((seat) => boardsOf(seat).length))).toEqual(new Set([2, 3, 4]));

  const recording = recordBenchmark("swap", 11, 1, 1300);
  expect(recording.buttons).toHaveLength(1300);
  // After the second swap.
  expect(replay(recording).views().filter((view) => view.alive).length).toBeGreaterThan(8);
});

const LIVE: readonly (readonly [LineupName, readonly LiveLevel[]])[] = [["mixed", LIVE_LEVELS], ["fusion", ["mixed"]], ["swap", ["mixed"]]];
// A test per level: together they would take over a minute on a busy machine.
test.each(LIVE.flatMap(([lineup, levels]) => levels.map((level) => [lineup, level] as const)))("99 live CPUs play %s boards and send garbage, level %s", (lineup, level) => {
  const live = new TimedLive({ lineup, boards: 99, seed: 1, frames: 500, level });
  while (!live.finished) live.frame();
  const result = live.result();
  expect(result.frames).toBe(500);
  expect(result.live!.attacks).toBeGreaterThan(0);
});
