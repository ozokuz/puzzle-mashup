// #40: a CPU comes back to a board that was left in a bad state, whatever it had planned there.
import { describe, expect, test } from "vitest";
import type { BoardView } from "../../../../src/core/boardView";
import { ALL_BUTTONS } from "../../../../src/core/buttons";
import { createSeatCpu } from "../../../../src/core/cpu/cpuPlayer";
import { GAME_MODES, type GameMode } from "../../../../src/core/gameModes";
import { createStream, nextInt } from "../../../../src/core/random";
import { game, SwapDriver } from "../../../support/swap";

/** In shares of what is visible. */
const heightOf = ({ cells, width, visibleHeight }: BoardView) =>
  Math.max(0, ...[...cells.keys()].filter((at) => cells[at] !== 0).map((at) => Math.floor(at / width) + 1)) / visibleHeight;

/** The longest turn that a test can have without the round speeding up. */
const TURN = 2700;
/** The board ends up this high at least, by random buttons. Whoever goes on that way loses soon. */
const HIGH = 0.7;

const CLEARS = ["linesCleared", "blobsPopped", "capsulesCleared", "panelsCleared"] as const;

describe.each(GAME_MODES)("a bad board of %s", (gameMode: GameMode) => {
  const other = GAME_MODES[(GAME_MODES.indexOf(gameMode) + 1) % GAME_MODES.length]!;

  test.each([4, 6] as const)("doesn't beat a CPU of level %i, which clears its way out", (level) => {
    const outcomes = [1, 2, 3, 4].map((seed) => {
      const swap = new SwapDriver([[game(gameMode), game(other)]]);
      const cpu = createSeatCpu(swap.match.setup.seats[0]!, level, seed, 0);
      const random = createStream(seed);
      // The CPU watches someone else spoil its board, so that nothing it remembers fits.
      while (heightOf(swap.view()) < HIGH) {
        cpu.buttons(swap.view());
        swap.frames(1, nextInt(random, ALL_BUTTONS + 1) & nextInt(random, ALL_BUTTONS + 1));
      }
      expect(swap.view().alive, `seed ${seed} was spoiled too much`).toBe(true);
      for (const [turn, frames] of [[1, 300], [2, TURN]] as const) {
        swap.swapNow(turn);
        for (let frame = 0; frame < frames; frame++) swap.frames(1, cpu.buttons(swap.view()));
      }
      const clears = CLEARS.reduce((sum, type) => sum + swap.of(type, 0).length, 0);
      return { alive: swap.view().alive, height: heightOf(swap.view()), clears };
    });
    // A CPU that saves up for quads clears seldom, but much at once.
    for (const { alive, clears } of outcomes) {
      expect(alive, JSON.stringify(outcomes)).toBe(true);
      expect(clears, JSON.stringify(outcomes)).toBeGreaterThanOrEqual(5);
    }
    // One that only held on wouldn't get lower. The height is that of the highest column.
    const average = outcomes.reduce((sum, { height }) => sum + height, 0) / outcomes.length;
    expect(average, JSON.stringify(outcomes)).toBeLessThan(HIGH);
  });
});
