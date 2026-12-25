import { EffectTimeline, type BoardEffects, type EffectOptions, type TileLook } from "../../src/app/render/boardEffects";
import type { BoardSetup } from "../../src/core/board";
import { Button } from "../../src/core/buttons";
import type { BoardView } from "../../src/core/boardView";
import type { MatchEvent } from "../../src/core/events";
import type { GameMode } from "../../src/core/gameModes";
import { createMatch, type Match, type MatchSetup } from "../../src/core/match";

export const FULL: EffectOptions = { isReduced: false, isSmall: false, isHere: true };
export const REDUCED: EffectOptions = { ...FULL, isReduced: true };
export const ALL_GAMES: GameMode[] = ["tetra", "blob", "capsule", "panel"];

/** One player's board with its animations, frame by frame. */
export class Animated {
  readonly timeline = new EffectTimeline();
  readonly events: MatchEvent[] = [];
  readonly match: Match;

  constructor(setup: BoardSetup | MatchSetup, seed = 1) {
    this.match = createMatch("matchType" in setup ? setup : { matchType: setup.gameMode === "fusion" ? "fusion" : "versus", seats: [{ board: setup }] }, seed);
  }

  frames(count: number, buttons = 0, units = 0): this {
    for (let i = 0; i < count; i++) this.step([buttons], i === 0 ? units : 0);
    return this;
  }

  step(buttons: number[], units = 0): MatchEvent[] {
    const events = this.match.step(buttons, units > 0 ? [{ seat: 0, units, frame: this.match.roundFrame }] : []);
    this.events.push(...events);
    this.timeline.add(events, this.match.roundFrame);
    return events;
  }

  tap(...buttons: number[]): this {
    for (const button of buttons) this.frames(1, button).frames(1);
    return this;
  }

  until(type: MatchEvent["type"], count = 1): this {
    const before = this.count(type);
    for (let i = 0; i < 3000; i++) {
      this.frames(1);
      if (this.count(type) >= before + count) return this;
    }
    throw new Error(`No ${type} came`);
  }

  private count(type: MatchEvent["type"]): number {
    return this.events.filter((event) => event.type === type).length;
  }

  get view(): BoardView {
    return this.match.view(0);
  }

  effects(options: EffectOptions = FULL): BoardEffects {
    return this.timeline.at(this.match.roundFrame, 0, this.view.swap?.active ?? 0, this.view, options);
  }

  look(x: number, y: number, options?: EffectOptions): TileLook | undefined {
    return this.effects(options).looks.get(y * this.view.width + x);
  }
}

export const modernBoard = (gameMode: GameMode, rows: string[], pieces: string): BoardSetup => ({ gameMode, rulePreset: "modern", start: { rows, pieces } });
export const fusionBoard = (rows: string[], pieces: string): BoardSetup => ({ gameMode: "fusion", games: ALL_GAMES, start: { rows, pieces } });

/** Panel, with the cursor in the lower left corner. */
export function panelAtBottom(rows: string[]): Animated {
  const d = new Animated(modernBoard("panel", rows, "RGBYRG".repeat(8))).tap(Button.Left, Button.Left);
  for (let i = 0; i < 8 && d.view.cursor!.y !== 0; i++) d.tap(Button.SoftDrop);
  return d;
}

/** Fusion, on the frame after a panel at the left edge was swapped into the open. */
export function fusionSwap(): Animated {
  const swap = Button.FreezePiece;
  const d = new Animated(fusionBoard(["1.......", "I......."], "O O O O O")).frames(1);
  for (let i = 0; i < 20 && (d.view.cursor?.x ?? 9) !== 0; i++) d.frames(1, swap | Button.Left).frames(1, swap);
  return d.frames(1, swap | Button.Swap);
}
