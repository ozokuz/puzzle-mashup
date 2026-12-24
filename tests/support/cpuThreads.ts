import { resolve } from "node:path";
import { setImmediate } from "node:timers/promises";
import { Worker } from "node:worker_threads";
import { build } from "esbuild";
import { describe, expect, test } from "vitest";
import type { BoardSetup } from "../../src/core/board";
import { CpuThreads, createCpus, ThinkingThread, type ThinkingAnswer, type ThreadLink } from "../../src/core/cpu/cpuThreads";
import { CPU_LEVELS, type CpuLevel } from "../../src/core/cpu/levels";
import { createMatch, type MatchSetup } from "../../src/core/match";
import { createStream, nextInt } from "../../src/core/random";

/** A thread inside this one, whose answers take as many frames as `delay` says for each. Infinity is a lost one. */
export class SlowThread implements ThreadLink {
  onAnswer: (answer: ThinkingAnswer) => void = () => {};
  private frame = 0;
  private readonly underway: { at: number; answer: ThinkingAnswer }[] = [];
  private readonly thread = new ThinkingThread((answer) => this.underway.push({ at: this.frame + this.delay(), answer: structuredClone(answer) }));

  constructor(private readonly delay: () => number) {}

  post(task: Parameters<ThreadLink["post"]>[0]): void {
    this.thread.receive(structuredClone(task));
  }

  nextFrame(): void {
    this.frame++;
    for (const { answer } of this.underway.filter(({ at }) => at === this.frame)) this.onAnswer(answer);
  }
}

/** A real thread that runs `ThinkingThread`. */
export async function realThreads(count: number): Promise<{ links: ThreadLink[]; close(): Promise<void> }> {
  const { outputFiles } = await build({
    stdin: {
      contents: `import { parentPort } from "node:worker_threads";
        import { ThinkingThread } from "./src/core/cpu/cpuThreads";
        const thread = new ThinkingThread((answer) => parentPort.postMessage(answer));
        parentPort.on("message", (task) => thread.receive(task));`,
      resolveDir: resolve(import.meta.dirname, "../.."),
      loader: "ts",
    },
    bundle: true, write: false, platform: "node", format: "cjs",
  });
  const workers = Array.from({ length: count }, () => new Worker(outputFiles[0]!.text, { eval: true }));
  const links = workers.map((worker) => {
    const link: ThreadLink = { post: (task) => worker.postMessage(task), onAnswer: () => {} };
    worker.on("message", (answer: ThinkingAnswer) => link.onAnswer(answer));
    return link;
  });
  return { links, close: async () => void (await Promise.all(workers.map((worker) => worker.terminate()))) };
}

export const seatsOf = (boards: readonly BoardSetup[], count = boards.length): MatchSetup => ({
  matchType: boards[0]!.gameMode === "fusion" ? "fusion" : "versus",
  seats: Array.from({ length: count }, (_, i) => ({ board: boards[i % boards.length]! })),
});

/** Every button of every frame, and what the round came to. */
export async function playCpus(
  setup: MatchSetup, levels: readonly CpuLevel[], seed: number, frames: number, threads?: CpuThreads, afterFrame?: () => void | Promise<void>,
): Promise<{ buttons: string[]; checksum: number; units: number }> {
  const match = createMatch(setup, seed);
  const cpus = createCpus(setup, levels, seed, threads);
  const buttons: string[] = [];
  let units = 0;
  for (let frame = 0; frame < frames && match.phase === "playing"; frame++) {
    const masks = cpus.map((cpu, seat) => cpu!.buttons(match.view(seat)));
    buttons.push(masks.join(" "));
    for (const event of match.step(masks)) if (event.type === "garbageSent") units += event.units;
    await afterFrame?.();
  }
  return { buttons, checksum: match.checksum(), units };
}

/** Every board at every level. */
export function everyLevel(boards: readonly BoardSetup[]): { setup: MatchSetup; levels: CpuLevel[] } {
  const setup = seatsOf(boards, boards.length * CPU_LEVELS.length);
  return { setup, levels: setup.seats.map((_, seat) => CPU_LEVELS[Math.floor(seat / boards.length)]!) };
}

const SEED = 32;
const random = createStream(5);
/** In frames. */
const DELAYS: Record<string, () => number> = {
  "at once": () => 1,
  "after a random time": () => 1 + nextInt(random, 40),
  "far too late": () => 200,
  never: () => Infinity,
};

/** That a round with each of these boards at every level is the same on any number of threads, however slow they are. */
export function testThreads(name: string, boards: readonly BoardSetup[], frames: number): void {
  describe(`${name} with every board at every level`, () => {
    const { setup, levels } = everyLevel(boards);
    let plain: ReturnType<typeof playCpus> | undefined;
    const expected = () => (plain ??= playCpus(setup, levels, SEED, frames));

    test("sends garbage, so that boards meet", async () => {
      expect((await expected()).units).toBeGreaterThan(100);
    });

    const playWith = (delays: readonly (() => number)[]) => {
      const slow = delays.map((delay) => new SlowThread(delay));
      const threads = new CpuThreads(slow);
      return playCpus(setup, levels, SEED, frames, threads, () => slow.forEach((thread) => thread.nextFrame()));
    };

    test.each(Object.keys(DELAYS))("plays the same round when answers come %s", async (delay) => {
      const count = delay === "at once" ? 1 : 3;
      expect(await playWith(Array.from({ length: count }, () => DELAYS[delay]!))).toEqual(await expected());
    });

    test("plays the same round when one thread of three is lost", async () => {
      expect(await playWith([() => 1, () => Infinity, () => 1])).toEqual(await expected());
    });

    test.each([1, 4])("plays the same round on %i real threads", async (count) => {
      const { links, close } = await realThreads(count);
      try {
        const threads = new CpuThreads(links);
        expect(await playCpus(setup, levels, SEED, frames, threads, () => setImmediate())).toEqual(await expected());
        expect(threads.counts.asked).toBeGreaterThan(setup.seats.length);
      } finally {
        await close();
      }
    });
  });
}
