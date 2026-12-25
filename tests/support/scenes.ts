// Runs inside the app's window: draws prepared boards with the game's own renderer.
import { colorBlindAssets, drawnAssets } from "../../src/app/assets/drawnAssets";
import { NO_EFFECTS } from "../../src/app/render/boardEffects";
import { placeBoards, swapClock } from "../../src/app/render/boardLayout";
import { BoardRenderer, type BoardMark, type BoardScene } from "../../src/app/render/boardRenderer";
import { interfaceScale } from "../../src/app/ui/scale";
import type { Notice } from "../../src/app/ui/notices";
import type { BoardSetup } from "../../src/core/board";
import type { BoardView } from "../../src/core/boardView";
import { createCpu } from "../../src/core/cpu/cpuPlayer";
import type { MatchEvent } from "../../src/core/events";
import { createMatch } from "../../src/core/match";

export interface Drawn {
  view: BoardView;
  /** Left out for a board that shows no effects. */
  effects?: NonNullable<BoardScene["effects"]>;
  /** How far its boards are with changing places in Swap. */
  swapProgress?: number;
  notice?: Notice;
  mark?: BoardMark;
  checksum(): number;
}

/** CPUs against each other, up to a frame or to the first frame after `from` where `isMoment` holds. */
export function cpuRound(boards: readonly BoardSetup[], from: number, isMoment: (views: readonly BoardView[], events: readonly MatchEvent[]) => boolean = () => true, level: 1 | 2 | 3 = 2): Drawn[] {
  const own = (seat: number) => structuredClone(boards[seat]!);
  const match = createMatch({ matchType: boards[0]!.gameMode === "fusion" ? "fusion" : "versus", seats: boards.map((_, seat) => ({ board: own(seat) })) }, 7);
  const cpus = boards.map((_, seat) => createCpu(own(seat), level, 7, seat));
  let events: MatchEvent[] = [];
  while (match.phase === "playing" && (match.roundFrame < from || !isMoment(match.views(), events)) && match.roundFrame < from + 6000) {
    events = match.step(cpus.map((cpu, seat) => cpu.buttons(match.view(seat))));
  }
  return match.views().map((view) => ({ view, checksum: () => match.checksum() }));
}

/** What everything here is drawn with now. */
export let assets = drawnAssets;

let isReduced = false;

let canvas: HTMLCanvasElement | undefined;
let renderer: BoardRenderer | undefined;

/** Draws a scene as the match screen would: its boards side by side, or as a match of this many players, the first of them here. Says whether drawing changed a round. */
function draw(drawn: readonly Drawn[], players: number, captions: boolean, here: readonly number[] = [0]): boolean {
  if (!renderer) {
    canvas = document.createElement("canvas");
    Object.assign(canvas.style, { position: "fixed", inset: "0", width: "100vw", height: "100vh", zIndex: "1000" });
    document.body.append(canvas);
    renderer = new BoardRenderer(canvas, assets);
  }
  const boards = Array.from({ length: players }, (_, i) => drawn[i % drawn.length]!);
  const before = drawn.map(({ checksum }) => checksum());
  const views = boards.map(({ view }) => view);
  const enlarged = new Set(boards.flatMap(({ mark }, i) => (mark && (mark.isAttacker || mark.aimedAtBy.length > 0) ? [i] : [])));
  const seats = views.map((view) => (view.swap ? { ...view, others: view.swap.others } : view));
  const request = { width: innerWidth, height: innerHeight, boards: seats, local: here, captions, scale: interfaceScale(), enlarged };
  const places = placeBoards(request);
  const box = swapClock(request);
  renderer.draw({ views, notices: boards.map(({ notice }) => notice ?? null), effects: (seat, ...rest) => boards[seat]!.effects?.(seat, ...rest) ?? NO_EFFECTS, places, marks: boards.map(({ mark }) => mark ?? { aimedAtBy: [], isAttacker: false }), swapProgress: (seat) => boards[seat]!.swapProgress ?? 1, clock: box && { box, ...views[0]!.swap! } }, isReduced);
  return drawn.some(({ checksum }, i) => checksum() !== before[i]);
}

/** Puts scenes on the window under a name, for the test to call. Each is played once. */
export function offerScenes(name: string, scenes: Record<string, () => Drawn[]>, captions = true): void {
  const played = new Map<string, Drawn[]>();
  Object.assign(window, {
    [name]: {
      names: Object.keys(scenes),
      /** Draws with the color-blind look from now on, or without. */
      useColorBlindLook: (isOn: boolean) => {
        assets = isOn ? colorBlindAssets : drawnAssets;
        renderer?.use(assets);
      },
      /** Draws with Options → Effects at Reduced from now on, or at Full. */
      useReducedEffects: (isOn: boolean) => {
        isReduced = isOn;
      },
      draw: (scene: string, players?: number, here?: number) => {
        if (!played.has(scene)) played.set(scene, scenes[scene]!());
        const drawn = played.get(scene)!;
        return draw(drawn, players ?? drawn.length, captions, here === undefined ? undefined : Array.from({ length: here }, (_, i) => i));
      },
      /** The middle of many draws of a scene that is on show already, in milliseconds. Without the GPU's part. */
      cost: (scene: string, players: number) => {
        const times = Array.from({ length: 200 }, () => {
          const start = performance.now();
          draw(played.get(scene)!, players, captions);
          return performance.now() - start;
        });
        return times.sort((a, b) => a - b)[100]!;
      },
    },
  });
}
