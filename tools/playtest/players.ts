import { describeBoard, type BoardSetup } from "../../src/core/board";
import type { BoardView } from "../../src/core/boardView";
import { ALL_BUTTONS, Button } from "../../src/core/buttons";
import type { MatchEvent } from "../../src/core/events";
import { createSeatCpu, type CpuObserver } from "../../src/core/cpu/cpuPlayer";
import type { CpuLevel } from "../../src/core/cpu/levels";
import type { BoardGame, GameMode } from "../../src/core/gameModes";
import type { SeatSetup } from "../../src/core/match";
import { createStream, mixSeed, nextInt } from "../../src/core/random";
import { boardsOf } from "../../src/core/swap";
import { scriptedBlob } from "./scriptedBlob";
import { scriptedCapsule } from "./scriptedCapsule";
import { scriptedPanel } from "./scriptedPanel";
import { scriptedTetra } from "./scriptedTetra";

/** Plays one seat. It gets what a person gets: the board view and its own board's events. */
export interface Player {
  /** The buttons held on the next frame. `events` are its board's events from the last frame. */
  buttons(view: BoardView, events: readonly MatchEvent[]): number;
}

/** Who sits in a seat, as data, so that it can go to a worker and into a report. */
export type PlayerSpec =
  | { kind: "random" }
  /**
   * Places pieces by a simple rule of thumb. `mistakes` is the percentage put somewhere random, and
   * `thinkFrames` the wait before moving each piece.
   */
  | { kind: "scripted"; mistakes: number; thinkFrames: number }
  /** The game's own CPU player. */
  | { kind: "cpu"; level: CpuLevel };

type ScriptedSpec = Extract<PlayerSpec, { kind: "scripted" }>;

/** Add a game's scripted player here. */
const SCRIPTED: Partial<Record<BoardGame, (spec: ScriptedSpec, seed: number) => Player>> = {
  tetra: scriptedTetra,
  blob: scriptedBlob,
  capsule: scriptedCapsule,
  panel: scriptedPanel,
};

export function hasScriptedPlayer(gameMode: GameMode): boolean {
  return SCRIPTED[gameMode] !== undefined;
}

/** Only CPUs have decisions to observe. */
export function createPlayer(spec: PlayerSpec, setup: SeatSetup, roundSeed: number, seat: number, observer?: CpuObserver): Player {
  if (spec.kind === "cpu") return createSeatCpu(setup, spec.level, roundSeed, seat, observer);
  const seed = mixSeed(roundSeed, 0x9147, seat);
  if (spec.kind === "random") return randomPlayer(seed);
  const boards = boardsOf(setup);
  return boards.length === 1 ? scriptedPlayer(spec, boards[0]!, seed) : scriptedSwap(spec, boards, seed);
}

function scriptedPlayer(spec: ScriptedSpec, { gameMode }: BoardSetup, seed: number): Player {
  const create = SCRIPTED[gameMode];
  if (!create) throw new Error(`No scripted player for ${gameMode}`);
  return create(spec, seed);
}

/** A new player for every turn, because whatever the last one had in mind for the board no longer fits. */
function scriptedSwap(spec: ScriptedSpec, boards: readonly BoardSetup[], seed: number): Player {
  let turn = 0;
  let active = 0;
  let player = scriptedPlayer(spec, boards[0]!, seed);
  return {
    buttons(view, events) {
      const swap = view.swap!;
      if (swap.active !== active) {
        active = swap.active;
        player = scriptedPlayer(spec, boards[active]!, mixSeed(seed, ++turn));
      }
      // The next frame already belongs to another board.
      if (swap.framesLeft === 0) return 0;
      return player.buttons(view, events.filter((event) => "board" in event && event.board === active));
    },
  };
}

/** A seat's boards in their order, with their presets. */
export const describeSeat = (setup: SeatSetup): string => boardsOf(setup).map(describeBoard).join(" + ");

export function describePlayer(spec: PlayerSpec): string {
  if (spec.kind === "cpu") return `CPU level ${spec.level}`;
  return spec.kind === "random" ? "random" : `scripted, ${spec.mistakes}% mistakes`;
}

/** Random buttons held for random times. */
function randomPlayer(seed: number): Player {
  const random = createStream(seed);
  let held = 0;
  return {
    buttons() {
      if (nextInt(random, 6) === 0) {
        held = nextInt(random, ALL_BUTTONS + 1) & nextInt(random, ALL_BUTTONS + 1);
        if (nextInt(random, 3) === 0) held |= Button.SoftDrop;
      }
      return held;
    },
  };
}
