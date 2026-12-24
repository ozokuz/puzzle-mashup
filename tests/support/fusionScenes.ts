// Runs inside the app's window: plays prepared Fusion rounds to an exact frame and draws them with the game's renderer.
import { drawnAssets } from "../../src/app/assets/drawnAssets";
import { EffectTimeline, type BoardEffects } from "../../src/app/render/boardEffects";
import { placeBoards } from "../../src/app/render/boardLayout";
import { BoardRenderer } from "../../src/app/render/boardRenderer";
import type { FusionBoardSetup } from "../../src/core/board";
import type { BoardView } from "../../src/core/boardView";
import { Button } from "../../src/core/buttons";
import { createCpu } from "../../src/core/cpu/cpuPlayer";
import type { MatchEvent } from "../../src/core/events";
import type { GameMode } from "../../src/core/gameModes";
import { createMatch } from "../../src/core/match";

/** One player's round up to the moment to look at. */
class Scene {
  private readonly match;
  private readonly timeline = new EffectTimeline();
  readonly events: MatchEvent[] = [];

  constructor(games: GameMode[], rows: string[], pieces: string) {
    const board: FusionBoardSetup = { gameMode: "fusion", games, start: { rows, pieces } };
    this.match = createMatch({ matchType: "fusion", seats: [{ board }] }, 1);
  }

  play(frames: number, buttons = 0): this {
    for (let i = 0; i < frames; i++) this.step(buttons);
    return this;
  }

  tap(...buttons: number[]): this {
    for (const button of buttons) this.play(1, button).play(1);
    return this;
  }

  until(type: MatchEvent["type"], count = 1): this {
    for (let i = 0; i < 3000 && this.events.filter((event) => event.type === type).length < count; i++) this.step(0);
    return this;
  }

  garbage(units: number): this {
    this.match.step([0], [{ seat: 0, units, frame: this.match.roundFrame }]);
    return this;
  }

  get board(): Drawn {
    return { view: this.match.view(0), effects: this.timeline.at(this.match.roundFrame, 1)[0]!, checksum: () => this.match.checksum() };
  }

  private step(buttons: number): void {
    const events = this.match.step([buttons]);
    this.events.push(...events);
    this.timeline.add(events, this.match.roundFrame);
  }
}

interface Drawn {
  view: BoardView;
  effects: BoardEffects;
  checksum(): number;
}

const ALL: GameMode[] = ["tetra", "blob", "capsule", "panel"];
const STACK = [".......3", ".1....2x", "gb.Rur.B", "TTGTLL4Y", "TT.R.LL#"];
const DEEP = ["..12#...", "..uvrg..", "..byxw..", "..3#gr..", "..Rgb1.."];

/** CPUs against each other, some way into the round. */
function cpuRound(games: GameMode[], frames: number): Drawn[] {
  const board = { gameMode: "fusion", games } as const;
  const match = createMatch({ matchType: "fusion", seats: [{ board: { ...board, games: [...games] } }, { board: { ...board, games: [...games] } }] }, 7);
  const cpus = [0, 1].map((seat) => createCpu({ ...board, games: [...games] }, 2, 7, seat));
  while (match.phase === "playing" && match.roundFrame < frames) match.step(cpus.map((own, seat) => own.buttons(match.view(seat))));
  return match.views().map((view) => ({ view, effects: { crushed: [], returned: [] }, checksum: () => match.checksum() }));
}

const sinking = (frames: number) => new Scene(ALL, DEEP, "T rg uv 123 +12 O").until("pieceLocked").play(frames).board;
const dropped = (frames: number) => new Scene(ALL, DEEP, "T rg uv 123 +12 O").play(1, Button.HardDrop).play(frames).board;
const swapping = (frames: number, ...moves: number[]) => {
  const scene = new Scene(ALL, STACK, "T uv 123 rg O vw 341").play(200);
  for (const move of moves) scene.play(1, Button.FreezePiece | move).play(1, Button.FreezePiece);
  return scene.play(frames - moves.length * 2, Button.FreezePiece).board;
};
const chain = (links: number, frames: number) => new Scene(["tetra", "blob"], ["r.......", "III..III", "TTT..LLL", "rg.OO.yy", "rrbOO.#b"], "O rg T by I J").play(1, Button.HardDrop).until("fusionCleared", links).play(frames).board;

const shifter = (pieces: string, frames: number, ...taps: number[]) => {
  const scene = new Scene(ALL, STACK, pieces).play(frames - 1);
  for (const button of taps) scene.play(2).play(1, button);
  return scene.board;
};

const SCENES: Record<string, () => Drawn[]> = {
  "two-games": () => cpuRound(["tetra", "blob"], 1500),
  "three-games": () => cpuRound(["blob", "capsule", "panel"], 1500),
  "four-games": () => cpuRound(ALL, 1500),
  "sinking": () => [sinking(1), sinking(5)],
  "sunk": () => [sinking(16), sinking(30)],
  "hard-drop": () => [dropped(3), dropped(10)],
  "swapping": () => [swapping(40, Button.Left, Button.Left, Button.Up), swapping(150)],
  "swap-empty": () => [swapping(181), swapping(140, Button.Right)],
  "chain": () => [new Scene(["tetra", "blob"], ["III..III", "TTT..LLL", "gb.OO.yy"], "O rg T by I J").play(1, Button.HardDrop).until("fusionCleared").play(38).board, chain(2, 45)],
  "helpers": () => [new Scene(ALL, STACK, "+uv +II +r +12 rg T").tap(Button.Hold).garbage(11).play(60).board, new Scene(ALL, STACK, "+rg +I +1 +u +II T").tap(Button.Hold).play(40).board],
  "shifters": () => [shifter("*T/rg/uv/123 *rg/uv/123/I +uv *uv/123/L/by T", 60), shifter("*123/S/gg/ux +1 *uv/123/L/by *I/rg/uv/123 rg", 20)],
  "shifter-changed": () => [shifter("*T/rg/uv/123 *rg/uv/123/I T", 60, Button.ChangeShifter), shifter("*T/rg/uv/123 *rg/uv/123/I T", 60, Button.Hold, Button.ChangeShifter)],
  "shifter-frozen": () => [shifter("*T/rg/uv/123 rg T", 200, Button.FreezePiece), shifter("*123/S/gg/ux rg T", 400)],
};

let renderer: BoardRenderer | undefined;

/** Draws a scene as the match screen would: its two boards side by side, or as a match of this many players, the first of them here. Says whether drawing changed a round. */
function draw(name: string, players?: number): boolean {
  if (!renderer) {
    const canvas = document.createElement("canvas");
    Object.assign(canvas.style, { position: "fixed", inset: "0", width: "100vw", height: "100vh", zIndex: "1000" });
    document.body.append(canvas);
    renderer = new BoardRenderer(canvas, drawnAssets);
  }
  const drawn = SCENES[name]!();
  const boards = Array.from({ length: players ?? drawn.length }, (_, i) => drawn[i % drawn.length]!);
  const before = drawn.map(({ checksum }) => checksum());
  const views = boards.map(({ view }) => view);
  const places = placeBoards({ width: innerWidth, height: innerHeight, boards: views, local: [0], captions: true });
  renderer.draw({ views, notices: [], effects: boards.map(({ effects }) => effects), places });
  return drawn.some(({ checksum }, i) => checksum() !== before[i]);
}

Object.assign(window, { fusionScenes: { names: Object.keys(SCENES), draw } });
