// GDD 7: on a swap, all 99 CPUs begin to think on the same frame. The simulation must not have to do it for them.
import { expect, test } from "vitest";
import { MOST_THREADS } from "../../../src/app/sim/cpuThreads";
import { builtBoards } from "../../../src/core/board";
import { createCpus, CpuThreads, ThinkingThread, type ThinkingMessage } from "../../../src/core/cpu/cpuThreads";
import { CPU_SKILLS } from "../../../src/core/cpu/levels";
import { EVEN_PERSONALITY } from "../../../src/core/cpu/playstyles";
import { createMatch } from "../../../src/core/match";
import { SWAP_SECONDS } from "../../../src/core/swap";
import { swapCrowd, swapMatch } from "../../../tools/playtest/swapSets";
import { SteadyThread } from "../../support/cpuThreads";

/**
 * How many steps a thread of the app gets done per frame after some seconds with little to do. Counted back from the
 * benchmark of 24 December 2026, in which 34 searches were late: about four times slower than in Node.
 */
const STEPS_PER_FRAME = 15;

test("the threads answer 99 CPUs at the highest level in time, at the start and on a swap", () => {
  const setup = swapMatch(swapCrowd(99), SWAP_SECONDS.least);
  const slow = Array.from({ length: MOST_THREADS }, () => new SteadyThread(STEPS_PER_FRAME));
  const threads = new CpuThreads(slow);
  const match = createMatch(setup, 1);
  const cpus = createCpus(setup, setup.seats.map(() => 6 as const), 1, { threads });
  const swap = SWAP_SECONDS.least * 60;
  const late: number[] = [];
  let askedOnSwap = 0;
  for (let frame = 0; frame < swap + 20; frame++) {
    const { asked, late: before } = threads.counts;
    match.step(cpus.map((cpu, seat) => cpu!.buttons(match.view(seat, false))));
    if (threads.counts.late > before) late.push(frame);
    if (frame >= swap && frame < swap + 2) askedOnSwap += threads.counts.asked - asked;
    slow.forEach((thread) => thread.nextFrame());
  }
  expect(askedOnSwap).toBeGreaterThan(90);
  expect(late).toEqual([]);
}, 60_000);

test("a thread does what is due first, and leaves out what nobody needs", () => {
  const [board] = builtBoards();
  const view = createMatch({ matchType: "versus", seats: [{ board: board! }] }, 1).view(0);
  const answered: number[] = [];
  const runs: (() => void)[] = [];
  const thread = new ThinkingThread((message: ThinkingMessage) => message.type === "answer" && answered.push(message.search), (run) => runs.push(run));
  thread.receive({ type: "round", round: 1 });
  thread.receive({ type: "planner", planner: 0, board: board! });
  [30, 10, 20, 10, 40].forEach((due, search) =>
    thread.receive({ type: "search", planner: 0, search, due, view, character: { ...CPU_SKILLS[1], ...EVEN_PERSONALITY, preference: null }, before: null }));
  thread.receive({ type: "forget", search: 2 });
  for (const run of runs) run();
  expect(answered).toEqual([1, 3, 0, 4]);
});
