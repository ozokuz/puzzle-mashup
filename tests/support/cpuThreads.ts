import { resolve } from "node:path";
import { setImmediate } from "node:timers/promises";
import { Worker } from "node:worker_threads";
import { build } from "esbuild";
import { describe, expect, test } from "vitest";
import type { BoardSetup } from "../../src/core/board";
import { CpuThreads, createCpus, ThinkingThread, type ThinkingMessage, type ThreadLink } from "../../src/core/cpu/cpuThreads";
import { CPU_LEVELS, type CpuLevel } from "../../src/core/cpu/levels";
import { createMatch, type MatchSetup } from "../../src/core/match";
import { createStream, nextInt } from "../../src/core/random";

/** A thread inside this one, whose answers take as many frames as `delay` says for each. Infinity is a lost one. */
export class SlowThread implements ThreadLink {
  onMessage: (message: ThinkingMessage) => void = () => {};
  private frame = 0;
  private readonly underway: { at: number; message: ThinkingMessage }[] = [];
  private readonly thread = new ThinkingThread((message) => this.underway.push({ at: this.frame + this.delay(), message: structuredClone(message) }));

  constructor(private readonly delay: () => number) {}

  post(task: Parameters<ThreadLink["post"]>[0]): void {
    if (task.type === "warmUp") return;
    this.thread.receive(structuredClone(task));
  }

  nextFrame(): void {
    this.frame++;
    for (const { message } of this.underway.filter(({ at }) => at === this.frame)) this.onMessage(message);
  }
}

/**
 * A thread inside this one that does this many steps of thinking per frame. What it has begun it finishes, and makes up
 * for it on the next frames.
 */
export class SteadyThread implements ThreadLink {
  onMessage: (message: ThinkingMessage) => void = () => {};
  private readonly runs: (() => void)[] = [];
  private readonly answers: ThinkingMessage[] = [];
  private left = 0;
  private readonly thread = new ThinkingThread((message) => {
    if (message.type === "answer") this.left -= message.steps;
    this.answers.push(structuredClone(message));
  }, (run) => this.runs.push(run));

  constructor(private readonly stepsPerFrame: number) {}

  post(task: Parameters<ThreadLink["post"]>[0]): void {
    if (task.type !== "warmUp") this.thread.receive(structuredClone(task));
  }

  nextFrame(): void {
    this.left = Math.min(this.left, 0) + this.stepsPerFrame;
    while (this.left > 0 && this.runs.length > 0) this.runs.shift()!();
    for (const answer of this.answers.splice(0)) this.onMessage(answer);
  }
}

/** A real thread that runs `ThinkingThread`. */
export async function realThreads(count: number): Promise<{ links: ThreadLink[]; close(): Promise<void> }> {
  const { outputFiles } = await build({
    stdin: {
      contents: `import { parentPort } from "node:worker_threads";
        import { ThinkingThread } from "./src/core/cpu/cpuThreads";
        const thread = new ThinkingThread((message) => parentPort.postMessage(message), setImmediate);
        parentPort.on("message", (task) => thread.receive(task));`,
      resolveDir: resolve(import.meta.dirname, "../.."),
      loader: "ts",
    },
    bundle: true, write: false, platform: "node", format: "cjs",
  });
  const workers = Array.from({ length: count }, () => new Worker(outputFiles[0]!.text, { eval: true }));
  const links = workers.map((worker) => {
    const link: ThreadLink = { post: (task) => worker.postMessage(task), onMessage: () => {} };
    worker.on("message", (message: ThinkingMessage) => link.onMessage(message));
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
  const cpus = createCpus(setup, levels, seed, threads && { threads });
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

/** Each of these seats at every level. */
export function everyLevel(round: MatchSetup): { setup: MatchSetup; levels: CpuLevel[] } {
  const setup = { ...round, seats: CPU_LEVELS.flatMap(() => round.seats) };
  return { setup, levels: setup.seats.map((_, seat) => CPU_LEVELS[Math.floor(seat / round.seats.length)]!) };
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

/**
 * That a round with each of these seats at every level is the same on any number of threads, however slow they are.
 * `parts` is how many rounds share the seats: each then gets that share of the slow threads, so that they stay too slow.
 */
export function testThreads(name: string, round: MatchSetup, frames: number, parts = 1): void {
  describe(`${name} with every board at every level`, () => {
    const { setup, levels } = everyLevel(round);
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

    test("plays the same round when threads are too slow for all of it, and choose what is urgent", async () => {
      const slow = [new SteadyThread(6 / parts), new SteadyThread(3 / parts)];
      const threads = new CpuThreads(slow);
      expect(await playCpus(setup, levels, SEED, frames, threads, () => slow.forEach((thread) => thread.nextFrame()))).toEqual(await expected());
      expect(threads.counts.late).toBeGreaterThan(0);
      expect(threads.counts.late).toBeLessThan(threads.counts.asked);
    });

    test("plays the same round when one thread of three is lost", async () => {
      expect(await playWith([() => 1, () => Infinity, () => 1])).toEqual(await expected());
    });

    test.each([1, 4])("plays the same round on %i real threads", async (count) => {
      const { links, close } = await realThreads(count);
      try {
        const threads = new CpuThreads(links);
        // Playing at once is fine too, so only one of them waits.
        if (count > 1) await threads.ready;
        expect(await playCpus(setup, levels, SEED, frames, threads, () => setImmediate())).toEqual(await expected());
        expect(threads.counts.asked).toBeGreaterThan(setup.seats.length);
      } finally {
        await close();
      }
    });
  });
}
