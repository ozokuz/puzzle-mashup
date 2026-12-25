import { describe, expect, test } from "vitest";
import type { BoardView } from "../../src/core/boardView";
import { Button } from "../../src/core/buttons";
import { createSeatCpu, skillOf, type Cpu } from "../../src/core/cpu/cpuPlayer";
import { CPU_LEVELS, type CpuLevel } from "../../src/core/cpu/levels";
import type { MatchEvent } from "../../src/core/events";
import { createMatch, FRAMES_PER_SECOND, restoreMatch, type Match, type MatchSetup } from "../../src/core/match";
import { playRound } from "../../tools/playtest/playRound";
import type { PlayerSpec } from "../../tools/playtest/players";
import { swapMatch } from "../../tools/playtest/swapSets";
import { USED } from "./cpu";
import { boardsFor, gameSets, swapSetup } from "./swap";

export const cpusFor = (setup: MatchSetup, levels: readonly CpuLevel[], seed: number): Cpu[] =>
  setup.seats.map((seat, i) => createSeatCpu(seat, levels[i]!, seed, i));

/** What each seat saw, pressed and did on one frame. */
export interface PlayedFrame {
  views: BoardView[];
  buttons: number[];
  events: MatchEvent[];
}

export function playCpus(match: Match, cpus: readonly Cpu[], frames: number, each: (played: PlayedFrame) => void = () => {}): void {
  for (let i = 0; i < frames && match.phase === "playing"; i++) {
    const views = match.views();
    const buttons = cpus.map((cpu, seat) => cpu.buttons(views[seat]!));
    each({ views, buttons, events: match.step(buttons) });
  }
}

/** The shortest interval that a host can choose, so that there are many swaps. */
const INTERVAL = 600;
const PARTS = 6;

/** The game that the coming frame is played in. */
function nextGame(view: BoardView): BoardView["gameMode"] {
  return view.swap!.framesLeft === 0 ? view.swap!.others[0]!.gameMode : view.gameMode;
}

/** Changes every piece of a board that doesn't show yet, and all of its later random choices. `at` is its place in the seat's order. */
function hideOtherFuture(state: unknown, view: BoardView, at: number): void {
  const { active, others } = view.swap!;
  const own = at === active ? view : others[(at - active + others.length) % (others.length + 1)]!;
  const hidden = state as { next: unknown[]; pieceStream: number[]; colorStream?: number[] };
  // Panel's next row may be showing already.
  if (own.gameMode !== "panel") hidden.next = hidden.next.slice(0, own.next.length);
  hidden.pieceStream = [5, 6, 7, 8];
  if (hidden.colorStream) hidden.colorStream = [13, 14, 15, 16];
}

/** What CPUs must do with every set of games. Files in core/cpu/swap/ take a part each, so that they run side by side. */
export function testSwapCpus(part: number): void {
  describe.each(gameSets().filter((_, i) => i % PARTS === part).map((games) => ({ games, name: games.join(" + ") })))("CPUs at Swap with $name", ({ games }) => {
    const setupFor = (seats: number) => swapSetup(Array.from({ length: seats }, (_, turn) => boardsFor(games, turn)), INTERVAL);

    test("play every board at every level, with buttons of its game", () => {
      const setup = setupFor(CPU_LEVELS.length);
      const boards = games.length;
      /** By seat: the boards on which a piece was placed or panels were swapped, and the turns. */
      const placedOn = CPU_LEVELS.map(() => new Set<number>());
      let pressed = 0;
      playCpus(createMatch(setup, 4), cpusFor(setup, CPU_LEVELS, 4), INTERVAL * boards, ({ views, buttons, events }) => {
        buttons.forEach((mask, seat) => {
          expect(mask & ~USED[nextGame(views[seat]!)]!, `${nextGame(views[seat]!)}, level ${CPU_LEVELS[seat]}`).toBe(0);
          pressed |= mask;
        });
        for (const event of events) if (event.type === "pieceLocked" || event.type === "panelsSwapped") placedOn[event.seat]!.add(event.board!);
      });
      expect(pressed & Button.Left).not.toBe(0);
      expect(placedOn.map((played) => played.size)).toEqual(CPU_LEVELS.map(() => boards));
    });

    test("look at the board and think after every swap, and then play on", () => {
      const setup = setupFor(CPU_LEVELS.length);
      const match = createMatch(setup, 7);
      /** By seat: the first press of the turn, and whether anything was placed in it. */
      let turns: { press: number; placed: boolean }[] = [];
      let judged = 0;
      const judge = () => match.views().forEach((view, seat) => {
        // Turns of someone who tops out are cut short.
        if (!view.alive || turns.length === 0) return;
        const { press, placed } = turns[seat]!;
        const { thinkFrames } = skillOf(CPU_LEVELS[seat]!, { matchSeed: 7, seat }, setup.seats[seat]!.board);
        const where = `level ${CPU_LEVELS[seat]} before frame ${match.roundFrame}`;
        // It needs a frame to see the new board, and thinks for up to a quarter less than the average.
        expect(press, where).toBeGreaterThanOrEqual(1 + thinkFrames - Math.floor(thinkFrames / 4));
        expect(placed, where).toBe(true);
        judged++;
      });
      playCpus(match, cpusFor(setup, CPU_LEVELS, 7), INTERVAL * (2 * games.length + 2), ({ buttons, events }) => {
        const frame = match.roundFrame - 1;
        if (frame % INTERVAL === 0) turns = CPU_LEVELS.map(() => ({ press: Infinity, placed: false }));
        buttons.forEach((mask, seat) => {
          if (mask) turns[seat]!.press = Math.min(turns[seat]!.press, frame % INTERVAL);
        });
        for (const event of events) {
          if ((event.type === "pieceLocked" || event.type === "panelsSwapped") && event.board === match.view(event.seat).swap!.active) turns[event.seat]!.placed = true;
        }
        if (match.roundFrame % INTERVAL === 0) judge();
      });
      expect(judged).toBeGreaterThan(CPU_LEVELS.length * 2);
    });

    test("outlast someone pressing random buttons, from the lowest level up, and the highest level beats the lowest", () => {
      const seat = boardsFor(games, 0);
      const winnerOf = (players: PlayerSpec[], seed: number) => {
        const result = playRound({ name: "duel", match: swapMatch([seat, seat], INTERVAL / FRAMES_PER_SECOND), players, rounds: 1, firstSeed: seed }, seed);
        expect(result.problem?.message).toBeUndefined();
        return result.winners[0];
      };
      const cpu = (level: CpuLevel): PlayerSpec => ({ kind: "cpu", level });
      for (const level of CPU_LEVELS) expect(winnerOf([{ kind: "random" }, cpu(level)], level), `level ${level}`).toBe(1);
      expect([1, 2, 3].filter((seed) => winnerOf([cpu(0), cpu(6)], seed) === 1).length).toBeGreaterThanOrEqual(2);
    });

    test("play the same way from the same seed, and another way from another", () => {
      const setup = setupFor(2);
      const play = (seed: number) => {
        const all: number[][] = [];
        playCpus(createMatch(setup, 3), cpusFor(setup, [2, 6], seed), INTERVAL * 3, ({ buttons }) => all.push(buttons));
        return all;
      };
      expect(play(3)).toEqual(play(3));
      expect(play(3)).not.toEqual(play(4));
    });

    test("aren't affected by what they can't see on any board", () => {
      const setup = swapSetup([boardsFor(games, 0)], INTERVAL);
      const cpus = () => cpusFor(setup, [6], 11);
      const [cpu, twin] = [cpus(), cpus()];
      const original = createMatch(setup, 11);
      // Into the second turn, so that a board has been left and another one goes on.
      playCpus(original, cpu, INTERVAL + 60);
      // Until a new piece has just come into play, so that a whole decision lies ahead. Panel's stack holds still from
      // the start of a clear, and then no new row shows.
      const isPanel = original.view(0).gameMode === "panel";
      const next = JSON.stringify(original.view(0).next);
      while (isPanel ? original.view(0).clearing.length === 0 : JSON.stringify(original.view(0).next) === next) playCpus(original, cpu, 1);
      expect(original.roundFrame).toBeLessThan(INTERVAL * 2 - 100);
      playCpus(createMatch(setup, 11), twin, original.roundFrame);

      const saved = original.save();
      const seat = saved.state.round.seats[0]!;
      const { active, left } = seat.swap!;
      left.forEach((each, at) => hideOtherFuture(at === active ? seat.board : each!.state, original.view(0), at));
      seat.garbageStream = [9, 10, 11, 12];
      const other = restoreMatch(saved);

      let same = 0;
      let pressed = 0;
      for (; same < INTERVAL * 4; same++) {
        const [seen, seenOther] = [original.view(0), other.view(0)];
        if (JSON.stringify(seen) !== JSON.stringify(seenOther)) break;
        const buttons = cpu[0]!.buttons(seen);
        expect(twin[0]!.buttons(seenOther), `frame ${same}`).toBe(buttons);
        if (buttons) pressed++;
        original.step([buttons]);
        other.step([buttons]);
      }
      expect(same, "the hidden difference never came into view").toBeLessThan(INTERVAL * 4);
      expect(pressed).toBeGreaterThan(0);
    });
  });
}
