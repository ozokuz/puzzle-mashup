import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { BoardView } from "../../src/core/boardView";
import { ALL_BUTTONS, Button } from "../../src/core/buttons";
import type { GarbageDelivery } from "../../src/core/garbage";
import { createMatch, type Match, type MatchSetup } from "../../src/core/match";
import { createStream, nextInt } from "../../src/core/random";

/** Everything needed to play a match again. */
export interface Recording {
  setup: MatchSetup;
  seed: number;
  /** One list of masks per frame. */
  buttons: number[][];
  garbage: GarbageDelivery[];
}

const FOLDER = resolve(import.meta.dirname, "../../test-results/recordings");

/**
 * Plays random buttons, held for random times, plus random garbage. `check` runs after each frame.
 * Any failure prints the setup and seed and saves the recording.
 */
export function playRandomly(setup: MatchSetup, seed: number, maxFrames: number, check: (match: Match) => void) {
  const recording: Recording = { setup, seed, buttons: [], garbage: [] };
  const random = createStream(seed ^ 0x5eed);
  const held = setup.seats.map(() => 0);
  const match = createMatch(setup, seed);
  try {
    while (match.phase === "playing" && match.roundFrame < maxFrames) {
      held.forEach((_, i) => {
        if (nextInt(random, 6) > 0) return;
        const tilt = nextInt(random, 3) === 0 ? Button.SoftDrop : 0;
        held[i] = (nextInt(random, ALL_BUTTONS + 1) & nextInt(random, ALL_BUTTONS + 1)) | tilt;
      });
      const garbage: GarbageDelivery[] = [];
      if (nextInt(random, 400) === 0) {
        const seat = nextInt(random, setup.seats.length);
        garbage.push({ seat, units: 1 + nextInt(random, 60), frame: match.roundFrame + nextInt(random, 30) });
      }
      recording.buttons.push([...held]);
      recording.garbage.push(...garbage);
      match.step(held, garbage);
      check(match);
    }
  } catch (cause) {
    throw reportFailure(recording, cause);
  }
  return { match, recording };
}

export function reportFailure(recording: Recording, cause: unknown): Error {
  mkdirSync(FOLDER, { recursive: true });
  const file = resolve(FOLDER, `seed-${recording.seed}-${process.pid}.json`);
  writeFileSync(file, JSON.stringify(recording));
  const reason = cause instanceof Error ? cause.message : String(cause);
  return new Error(
    `${reason}\nframe ${recording.buttons.length - 1}, seed ${recording.seed}, setup ${JSON.stringify(recording.setup)}\ninputs saved to ${file}`,
    { cause },
  );
}

export function replay(recording: Recording, eachFrame?: (match: Match) => Match): Match {
  let match = createMatch(recording.setup, recording.seed);
  recording.buttons.forEach((buttons) => {
    const frame = match.roundFrame;
    // Garbage is stamped, so when it is handed over doesn't matter as long as it isn't late.
    match.step(buttons, recording.garbage.filter((g) => g.frame === frame));
    if (eachFrame) match = eachFrame(match);
  });
  return match;
}

/** Rules every board must keep, whatever the game. */
export function checkBoard(view: BoardView): void {
  if (view.cells.length !== view.width * view.height) throw new Error("The board changed size");
  if (!view.alive) return;
  for (const { x, y } of view.falling) {
    if (x < 0 || x >= view.width || y < 0 || y >= view.height) throw new Error(`Falling cell outside at ${x},${y}`);
    if (view.cells[y * view.width + x] !== 0) throw new Error(`Falling cell inside a block at ${x},${y}`);
  }
}

export function checkTetra(view: BoardView): void {
  checkBoard(view);
  if (view.rulePreset === "classic" && (view.ghost.length > 0 || view.hold || view.streaks.length > 0)) {
    throw new Error("Classic shows a Modern extra");
  }
  for (const { x, y } of view.alive ? view.ghost : []) {
    if (y < 0 || view.cells[y * view.width + x] !== 0) throw new Error(`Ghost cell inside a block at ${x},${y}`);
  }
  if (view.falling.length !== 4) throw new Error("The falling piece lost a cell");
  for (let y = 0; y < view.height; y++) {
    const row = view.cells.subarray(y * view.width, (y + 1) * view.width);
    if (row.every((tile) => tile !== 0)) throw new Error(`Full row ${y} was not cleared`);
    if (row.some((tile) => tile > 8)) throw new Error(`Unknown tile in row ${y}`);
  }
}
