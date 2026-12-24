// Where, when and on how many threads the CPUs think never shows in how they play.
import { describe, expect, test } from "vitest";
import { builtBoards } from "../../../src/core/board";
import { CpuThreads } from "../../../src/core/cpu/cpuThreads";
import { Thought } from "../../../src/core/cpu/thought";
import { everyLevel, playCpus, seatsOf, SlowThread, testThreads } from "../../support/cpuThreads";

testThreads("Versus", seatsOf(builtBoards()), 1500);

test("answers from the last round don't reach the next one", async () => {
  const { setup, levels } = everyLevel(seatsOf(builtBoards()));
  const slow = [new SlowThread(() => 30)];
  const threads = new CpuThreads(slow);
  const nextFrame = () => slow.forEach((thread) => thread.nextFrame());
  await playCpus(setup, levels, 1, 100, threads, nextFrame);
  expect(await playCpus(setup, levels, 32, 600, threads, nextFrame)).toEqual(await playCpus(setup, levels, 32, 600));
});

describe("a search whose answer doesn't come", () => {
  /** Steps done in each frame of a search that needs `length` of them, for a CPU that acts after `wait` frames. */
  function stepsPerFrame(length: number, wait: number, answer?: () => null) {
    let steps = 0;
    function* search(): Generator<void, unknown[]> {
      while (++steps < length) yield;
      return ["plan"];
    }
    const thought = new Thought(search(), answer && { answer });
    const perFrame: number[] = [];
    for (let frame = 0; ; frame++) {
      const before = steps;
      const plans = thought.frame(Math.max(0, wait - frame));
      perFrame.push(steps - before);
      if (plans) return perFrame;
    }
  }

  test("is spread over the last frames, and ends on the same one", () => {
    expect(stepsPerFrame(9, 8)).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 1]);
    expect(stepsPerFrame(9, 8, () => null)).toEqual([0, 0, 0, 0, 0, 0, 3, 3, 3]);
  });

  test("goes on a step per frame when it needs longer than the CPU waits", () => {
    expect(stepsPerFrame(7, 2, () => null)).toEqual([1, 1, 1, 1, 1, 1, 1]);
  });
});
