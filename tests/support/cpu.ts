// GDD 5.6: seven levels, the same inputs as people, and only the visible next pieces.
import { describe, expect, test } from "vitest";
import { builtBoards, fusionBoards, type BoardSetup } from "../../src/core/board";
import type { BoardView } from "../../src/core/boardView";
import { Button } from "../../src/core/buttons";
import { createCpu, CpuPlayer, newPlanner, type CpuObserver } from "../../src/core/cpu/cpuPlayer";
import { CPU_LEVELS, CPU_SKILLS, type CpuLevel } from "../../src/core/cpu/levels";
import type { CpuPersonality } from "../../src/core/cpu/playstyles";
import type { MatchEvent } from "../../src/core/events";
import type { BoardGame, GameMode } from "../../src/core/gameModes";
import { createMatch, restoreMatch, type Match, type MatchSetup } from "../../src/core/match";
import { playRound, type PlaytestCase } from "../../tools/playtest/playRound";
import type { PlayerSpec } from "../../tools/playtest/players";

/** In the middle of everything, for a CPU with nothing of its own. */
export const EVEN_PERSONALITY: CpuPersonality = { playstyle: null, aggression: 0.5, speed: 1, variation: 0.5 };

const versus = (...boards: BoardSetup[]): MatchSetup => ({ matchType: boards[0]!.gameMode === "fusion" ? "fusion" : "versus", seats: boards.map((board) => ({ board })) });
const cpu = (level: CpuLevel): PlayerSpec => ({ kind: "cpu", level });
const duel = (board: BoardSetup, ...players: PlayerSpec[]): PlaytestCase => ({
  name: "duel", match: versus(...players.map(() => board)), players, rounds: 1, firstSeed: 1,
});

type EventOf<T extends MatchEvent["type"]> = Extract<MatchEvent, { type: T }>;
export type TetraClear = EventOf<"linesCleared">;

export interface AloneOptions {
  seed?: number;
  /** Garbage units that wait before the CPU first looks. */
  garbage?: number;
  /** Two rows' worth of garbage comes every so many frames. */
  garbageEvery?: number;
  observer?: CpuObserver;
  /** Leaves nothing about it to the seed: this playstyle and these traits, and the middle of all others. */
  personality?: Partial<CpuPersonality>;
  /** To start from here instead of from the board and seed. */
  match?: Match;
}

/** A CPU with a personality of the test's choice. */
export function cpuWith(board: BoardSetup, level: CpuLevel, seed: number, personality: Partial<CpuPersonality>, observer?: CpuObserver): CpuPlayer {
  return new CpuPlayer(newPlanner(board), { ...CPU_SKILLS[level], ...EVEN_PERSONALITY, ...personality }, seed, observer);
}

/** One CPU that plays alone, frame by frame. */
export class CpuAlone {
  readonly match: Match;
  readonly events: MatchEvent[] = [];
  /** Every frame with buttons held. */
  readonly presses: { frame: number; buttons: number }[] = [];
  private readonly cpu: CpuPlayer;
  private readonly garbageEvery: number;

  constructor(board: BoardSetup, level: CpuLevel, { seed = 1, garbage = 0, garbageEvery = 0, observer, personality, match }: AloneOptions = {}) {
    this.match = match ?? createMatch(versus(board), seed);
    this.cpu = personality ? cpuWith(board, level, seed, personality, observer) : createCpu(board, level, seed, 0, observer);
    this.garbageEvery = garbageEvery;
    // A CPU decides when a piece appears, so the garbage has to be there one frame earlier.
    if (garbage > 0) this.match.step([0], [{ seat: 0, units: garbage, frame: this.match.roundFrame }]);
  }

  get view(): BoardView {
    return this.match.view(0);
  }

  of<T extends MatchEvent["type"]>(type: T): EventOf<T>[] {
    return this.events.filter((event): event is EventOf<T> => event.type === type);
  }

  /** Plays one frame and returns what happened. */
  frame(): MatchEvent[] {
    const frame = this.match.roundFrame;
    const buttons = this.cpu.buttons(this.view);
    if (buttons) this.presses.push({ frame, buttons });
    const isDue = this.garbageEvery > 0 && frame > 0 && frame % this.garbageEvery === 0;
    const events = this.match.step([buttons], isDue ? [{ seat: 0, units: 12, frame }] : []);
    this.events.push(...events);
    return events;
  }

  /** Plays until this is so, or the round ends. */
  playUntil(isDone: () => boolean): this {
    while (this.match.phase === "playing" && !isDone()) this.frame();
    return this;
  }

  playFrames(count: number): this {
    const end = this.match.roundFrame + count;
    return this.playUntil(() => this.match.roundFrame >= end);
  }

  /** Until this many pieces have locked and the next one is in play. */
  playPieces(count: number): this {
    return this.playUntil(() => this.of("pieceLocked").length >= count && this.view.falling.length > 0);
  }

  /** In Tetra: what each of the next placements clears. */
  clears(placements: number): (TetraClear | null)[] {
    const clears: (TetraClear | null)[] = [];
    while (clears.length < placements && this.match.phase === "playing") {
      const events = this.frame();
      if (events.some(({ type }) => type === "pieceLocked")) clears.push(events.find((event) => event.type === "linesCleared") ?? null);
    }
    return clears;
  }
}

/** Buttons that do something in each game, from GDD 6.1. */
export const USED: Partial<Record<BoardGame, number>> = {
  tetra: Button.Left | Button.Right | Button.SoftDrop | Button.RotateCw | Button.RotateCcw | Button.Rotate180 | Button.HardDrop | Button.Hold,
  blob: Button.Left | Button.Right | Button.SoftDrop | Button.RotateCw | Button.RotateCcw | Button.Rotate180 | Button.HardDrop,
  capsule: Button.Left | Button.Right | Button.SoftDrop | Button.RotateCw | Button.RotateCcw | Button.Rotate180 | Button.HardDrop | Button.Raise,
  panel: Button.Left | Button.Right | Button.Up | Button.SoftDrop | Button.Swap | Button.Raise,
  fusion: Button.Left | Button.Right | Button.Up | Button.SoftDrop | Button.RotateCw | Button.RotateCcw | Button.HardDrop | Button.Hold | Button.FreezePiece | Button.Swap | Button.Raise | Button.ChangeShifter,
};

/** One CPU plays both sides of nothing: a match with a CPU in every seat. */
function playOn(match: Match, cpus: CpuPlayer[], frames: number, each?: (views: BoardView[], buttons: number[]) => void): void {
  for (let i = 0; i < frames && match.phase === "playing"; i++) {
    const views = match.views();
    const buttons = cpus.map((own, seat) => own.buttons(views[seat]!));
    each?.(views, buttons);
    match.step(buttons);
  }
}

/** What every game's CPU must do, on both presets. One file per game, which run side by side. */
export function testCpu(gameMode: GameMode): void {
  describe.each(builtBoards().filter((board) => board.gameMode === gameMode))("a CPU at $gameMode $rulePreset", (board) => cpuTests(board));
}

const FUSION_PARTS = 6;

/** The same for every Fusion combination. Files in cpu/fusion/ take a part each, so that they run side by side. */
export function testFusionCpu(part: number): void {
  describe.each(fusionBoards().filter((_, i) => i % FUSION_PARTS === part).map((board) => ({ board, games: board.games.join(" + ") })))(
    "a CPU at Fusion with $games", ({ board }) => cpuTests(board),
  );
}

function cpuTests(board: BoardSetup): void {
  test("outlasts someone pressing random buttons, from the lowest level up", () => {
    for (const level of CPU_LEVELS) {
      // First to three. The two lowest levels lose about one round in 20 on Fusion with Blob and Panel, and level 0 lost 7 of 60
      // in Classic Blob at 100% (#93).
      let wins = 0;
      for (let seed = 1; seed <= 5 && wins < 3; seed++) {
        const result = playRound(duel(board, { kind: "random" }, cpu(level)), seed);
        expect(result.problem?.message).toBeUndefined();
        if (result.winners.join() === "1") wins++;
      }
      expect(wins, `level ${level}`).toBe(3);
    }
  });

  test("presses only this game's buttons, as people do", () => {
    const setup = versus(board, board);
    const cpus = [createCpu(board, 0, 7, 0), createCpu(board, 6, 7, 1)];
    let pressed = 0;
    playOn(createMatch(setup, 7), cpus, 3000, (_, buttons) => {
      for (const mask of buttons) {
        expect(mask & ~USED[board.gameMode]!).toBe(0);
        pressed |= mask;
      }
    });
    expect(pressed & (Button.Left | Button.Right)).toBe(Button.Left | Button.Right);
  });

  test("plays the same way from the same seed, and another way from another", () => {
    const play = (cpuSeed: number) => {
      const all: number[][] = [];
      const cpus = [0, 1].map((seat) => createCpu(board, 2, cpuSeed, seat));
      playOn(createMatch(versus(board, board), 3), cpus, 3000, (_, buttons) => all.push(buttons));
      return all;
    };
    expect(play(3)).toEqual(play(3));
    expect(play(3)).not.toEqual(play(4));
  });

  test.each([3, 6] as const)("isn't affected by what level %i can't see", (level) => {
    const placed = [11, 12, 13].map((seed) => placedAlike(level, seed));
    expect(Math.max(...placed)).toBeGreaterThan(0);
  });

  /** Plays on from one board with two different futures until they show. Returns what was placed until then. */
  function placedAlike(level: CpuLevel, seed: number): number {
    const original = createMatch(versus(board), seed);
    const cpu = createCpu(board, level, seed, 0);
    // Until a new piece has just come into play, so that a whole decision lies ahead.
    playOn(original, [cpu], 400);
    // Panel has no next piece. Its stack holds still from the start of a clear, and then no new row shows.
    const next = () => JSON.stringify(original.view(0).next);
    const before = next();
    const isWaiting = () => (board.gameMode === "panel" ? original.view(0).clearing.length === 0 : next() === before);
    while (isWaiting()) playOn(original, [cpu], 1);

    // The same board, but every piece not shown yet and all later random choices are different.
    const saved = original.save();
    const seat = saved.state.round.seats[0]!;
    const hidden = seat.board as { next: unknown[]; pieceStream: number[]; helperStream?: number[]; colorStream?: number[] };
    // Panel's next row may be showing already.
    if (board.gameMode !== "panel") hidden.next = hidden.next.slice(0, original.view(0).next.length);
    hidden.pieceStream = [5, 6, 7, 8];
    if (hidden.helperStream) hidden.helperStream = [17, 18, 19, 20];
    if (hidden.colorStream) hidden.colorStream = [13, 14, 15, 16];
    seat.garbageStream = [9, 10, 11, 12];
    const other = restoreMatch(saved);

    // Two CPUs with the same past: one goes on with the original, one with the changed match.
    const twin = createCpu(board, level, seed, 0);
    playOn(createMatch(versus(board), seed), [twin], original.roundFrame);
    let placed = 0;
    let same = 0;
    for (; same < 3000; same++) {
      const [seen, seenOther] = [original.view(0), other.view(0)];
      if (JSON.stringify(seen) !== JSON.stringify(seenOther)) break;
      const buttons = cpu.buttons(seen);
      expect(twin.buttons(seenOther), `frame ${same}`).toBe(buttons);
      placed += original.step([buttons]).filter(({ type }) => type === "pieceLocked" || type === "panelsSwapped").length;
      other.step([buttons]);
    }
    expect(same, "the hidden difference never came into view").toBeLessThan(3000);
    return placed;
  }

  // Both are dealt the same pieces. Playing alike to the frame, they would cancel every attack forever.
  test("two CPUs of the highest level don't mirror each other", () => {
    const cpus = [0, 1].map((seat) => createCpu(board, 6, 1, seat));
    const masks: string[] = ["", ""];
    playOn(createMatch(versus(board, board), 1), cpus, 600, (_, buttons) => buttons.forEach((mask, i) => (masks[i] += `${mask} `)));
    expect(masks[0]).not.toBe(masks[1]);
  });

  // If they built the same boards, their attacks would be equal and cancel.
  test.each([3, 6] as const)("garbage gets through between two CPUs of level %i", (level) => {
    for (const seed of [1, 2, 3]) {
      const match = createMatch(versus(board, board), seed);
      const cpus = [0, 1].map((seat) => createCpu(board, level, seed, seat));
      let landed = false;
      // Until 3:00, when attacks start to grow.
      while (!landed && match.phase === "playing" && match.roundFrame < 3 * 3600) {
        const views = match.views();
        landed = match.step(cpus.map((own, seat) => own.buttons(views[seat]!))).some(({ type }) => type === "garbageLanded");
      }
      expect(landed, `seed ${seed}`).toBe(true);
    }
  });

  test("the highest level beats the lowest", () => {
    // Fusion rounds take minutes, and the step-6 playtest compares all levels over many more of them.
    const seeds = board.gameMode === "fusion" ? [1] : [1, 2, 3, 4, 5];
    const winners = seeds.map((seed) => playRound(duel(board, cpu(0), cpu(6)), seed).winners[0]);
    expect(winners.filter((seat) => seat === 1).length).toBeGreaterThanOrEqual(seeds.length * 0.8);
  });
}
