// The animations of #106 on every kind of board while a CPU plays, or somebody who presses anything.
import { describe, expect, test, vi } from "vitest";
import { drawnAssets } from "../../src/app/assets/drawnAssets";
import { EffectTimeline, type BoardEffects } from "../../src/app/render/boardEffects";
import { BoardRenderer } from "../../src/app/render/boardRenderer";
import { builtBoards, describeBoard } from "../../src/core/board";
import type { BoardView, PlacedTile } from "../../src/core/boardView";
import { colorOf, isCapsuleTile } from "../../src/core/capsule/capsuleCells";
import { createSeatCpu } from "../../src/core/cpu/cpuPlayer";
import type { MatchEvent } from "../../src/core/events";
import { createMatch, type MatchSetup } from "../../src/core/match";
import { isPanel, isPanelGarbage } from "../../src/core/panel/panelCells";
import { createStream, nextInt } from "../../src/core/random";
import { ALL_GAMES, Animated, FULL, REDUCED } from "../support/animated";
import { Button } from "../support/drive";
import { drawnBy } from "../support/drawnBoards";

vi.mock("../../src/app/render/spriteBatch", async () => (await import("../support/drawnBoards")).batchThatRecords());

const renderer = new BoardRenderer({} as HTMLCanvasElement, drawnAssets);
const drawBoard = (view: BoardView, effects?: BoardEffects) => drawnBy(renderer, view, effects);

/** Every kind of board, and Swap with all games. */
const KINDS: [name: string, setup: MatchSetup][] = [
  ...builtBoards().map((own): [string, MatchSetup] => [describeBoard(own), { matchType: "versus", seats: [{ board: own }] }]),
  ["fusion", { matchType: "fusion", seats: [{ board: { gameMode: "fusion", games: ALL_GAMES } }] }],
  ["swap", {
    matchType: "swap", swapFrames: 300,
    seats: [{ board: { gameMode: "tetra", rulePreset: "modern" }, otherBoards: (["blob", "capsule", "panel"] as const).map((gameMode) => ({ gameMode, rulePreset: "modern" as const })) }],
  }],
];

/** Random presses and garbage, frame by frame. */
function randomInputs(seed: number): () => { pressed: number; units: number } {
  const random = createStream(seed);
  const buttons = [Button.Left, Button.Right, Button.RotateCw, Button.HardDrop, Button.SoftDrop, Button.Swap, Button.Up, Button.FreezePiece | Button.Swap, Button.Raise, Button.FreezePiece | Button.Left];
  return () => ({
    pressed: nextInt(random, 3) === 0 ? buttons[nextInt(random, buttons.length)]! : 0,
    units: nextInt(random, 150) === 0 ? 1 + nextInt(random, 18) : 0,
  });
}

/** `check` gets the board before each frame. */
function playRandomly(setup: MatchSetup, seed: number, check: (d: Animated, before: BoardView, events: MatchEvent[]) => void): Animated {
  const d = new Animated(structuredClone(setup), seed);
  const next = randomInputs(seed);
  while (d.match.phase === "playing" && d.match.roundFrame < 2500) {
    const before = d.view;
    const { pressed, units } = next();
    check(d, before, d.step([pressed], units));
  }
  return d;
}

/** Unlike random presses, a CPU clears things in every game. */
function playWell(setup: MatchSetup, seed: number, check: (d: Animated, before: BoardView, events: MatchEvent[]) => void): Animated {
  const d = new Animated(structuredClone(setup), seed);
  const cpu = createSeatCpu(structuredClone(setup.seats[0]!), 3, seed, 0);
  while (d.match.phase === "playing" && d.match.roundFrame < 2500) {
    const before = d.view;
    check(d, before, d.step([cpu.buttons(before)], d.match.roundFrame % 400 === 200 ? 4 : 0));
  }
  return d;
}

const isSameKind = (one: number, other: number) => one === other || (isCapsuleTile(one) && isCapsuleTile(other) && colorOf(one) === colorOf(other));

describe.each(KINDS)("play in %s", (name, setup) => {
  const SEEDS = [1, 2, 3, 4];

  test("an animation that is over leaves the board exactly as its view has it, also when it was interrupted", () => {
    for (const seed of SEEDS) {
      // A repaired board may be another one than the events led to.
      const other = createMatch(structuredClone(setup), seed + 100).view(0);
      const d = playRandomly(setup, seed, (d, _, events) => {
        const { view } = d;
        const isOver = d.match.phase === "finished";
        if (isOver || events.some(({ type }) => type === "swapped")) expect(drawBoard(view, d.effects({ ...FULL, isHere: false })), `seed ${seed}, frame ${d.match.roundFrame}`).toEqual(drawBoard(view));
        if (d.match.roundFrame % 7 !== 0) return;
        for (const options of [FULL, REDUCED]) {
          for (const shown of [view, other]) {
            const effects = d.timeline.at(d.match.roundFrame + 400, 0, view.swap?.active ?? 0, shown, options);
            expect(drawBoard(shown, effects)).toEqual(drawBoard(shown));
          }
        }
        // A jump in a replay starts with nothing known.
        expect(drawBoard(view, new EffectTimeline().at(d.match.roundFrame, 0, 0, view, FULL))).toEqual(drawBoard(view));
      });
      expect(d.events.length).toBeGreaterThan(20);
    }
  });

  test("every tile stays in its columns and cell, and what falls was where it falls from", () => {
    for (const seed of SEEDS) {
      playRandomly(setup, seed, (d, before, events) => {
        const { view } = d;
        const where = `seed ${seed}, frame ${d.match.roundFrame}`;
        for (const [at, look] of d.effects().looks) {
          expect(view.cells[at], where).not.toBe(0);
          for (const size of [look.width, look.height, look.alpha, look.white, look.joined]) expect(size >= 0 && size <= 1, where).toBe(true);
          expect((at % view.width) + look.across, where).toBeGreaterThanOrEqual(0);
          expect((at % view.width) + look.across, where).toBeLessThanOrEqual(view.width - 1);
        }
        const settled = events.filter((event) => event.type === "tilesSettled" && (event.board ?? 0) === (view.swap?.active ?? 0));
        if (events.some(({ type }) => type === "pieceLocked" || type === "panelsSwapped" || type === "swapped")) return;
        for (const { fell, gone } of settled as Extract<MatchEvent, { type: "tilesSettled" }>[]) {
          const wasAt = ({ x, y, tile }: PlacedTile) => isSameKind(before.cells[y * view.width + x]!, tile);
          for (const { x, from, tile } of fell) if (from < view.height) expect(wasAt({ x, y: from, tile }), where).toBe(true);
          for (const cell of gone) expect(wasAt(cell), where).toBe(true);
          for (const { x, y, tile } of fell) expect(view.cells[y * view.width + x], where).toBe(tile);
        }
      });
    }
  });

  test("everything that clears is seen clearing for at least 8 frames, after what falls has landed", () => {
    /** By cell, the frames for which it has flashed or been white. */
    let seen = new Map<string, number>();
    let cleared = 0;
    for (const seed of SEEDS) {
      seen = new Map();
      playWell(setup, seed, (d, before) => {
        const { view } = d;
        if (view.swap && view.swap.active !== before.swap!.active) return seen.clear();
        const looks = d.effects().looks;
        const now = new Map<string, number>();
        for (const { x, y, tile } of view.clearing) {
          // Garbage that turns into panels keeps its marks.
          if (view.gameMode === "panel" && isPanelGarbage(tile)) continue;
          const look = looks.get(y * view.width + x);
          const clears = look && (look.white > 0 || look.alpha < 1);
          if (clears) expect(look.up <= 0 || view.gameMode === "panel", `seed ${seed}, frame ${d.match.roundFrame}`).toBe(true);
          now.set(`${x},${y}`, (seen.get(`${x},${y}`) ?? 0) + (clears ? 1 : 0));
        }
        if (view.gameMode === before.gameMode && d.match.phase === "playing") {
          for (const [cell, frames] of seen) {
            if (now.has(cell)) continue;
            cleared++;
            expect(frames, `${cell}, seed ${seed}, frame ${d.match.roundFrame}`).toBeGreaterThanOrEqual(8);
          }
        }
        seen = now;
      });
    }
    expect(cleared).toBeGreaterThan(20);
  });

  test("a board that waits to clear does so exactly when it said it would", () => {
    let kept = 0;
    for (const seed of SEEDS) {
      /** By board, when it clears. */
      const due = new Map<number, number>();
      playWell(setup, seed, (d, _, events) => {
        const now = d.match.roundFrame;
        for (const event of events) {
          if (event.type !== "blobsPopped" && event.type !== "capsulesCleared" && event.type !== "fusionCleared") continue;
          expect(due.get(event.board ?? 0), `seed ${seed}, frame ${now}`).toBe(now);
          kept++;
        }
        for (const event of events) if (event.type === "tilesSettled" && event.clears) due.set(event.board ?? 0, now + event.frames);
      });
    }
    const settles = ["blob", "capsule", "fusion"].some((game) => name.includes(game)) || name === "swap";
    expect(kept > 5).toBe(settles);
  });

  test("Reduced brightens each clear once, and nothing springs, shakes or leaves a trail", () => {
    for (const seed of SEEDS) {
      let brightened = false;
      let last = new Map<number, number>();
      let cells = "";
      playWell(setup, seed, (d) => {
        const { looks, drop, shake } = d.effects(REDUCED);
        expect([drop, shake]).toEqual([null, { x: 0, y: 0 }]);
        const white = new Map<number, number>();
        const now = `${d.view.swap?.active} ${d.view.clearing.map(({ x, y }) => `${x},${y}`).join(" ")}`;
        for (const [at, look] of looks) {
          brightened ||= look.white > 0.3;
          if (look.clears) white.set(at, look.white);
          else expect([look.width, look.height, look.white, look.alpha]).toEqual([1, 1, 0, 1]);
          // As long as the same tiles clear, they only get brighter, until Tetra's rows are gone.
          if (look.clears && look.alpha > 0 && now === cells) expect(look.white).toBeGreaterThanOrEqual(last.get(at) ?? 0);
        }
        [last, cells] = [white, now];
      });
      expect(brightened).toBe(true);
    }
  });

  test("effects change no round, and boards under 10 pixels per cell look as before", () => {
    const d = playRandomly(setup, 5, (d) => {
      const small = d.effects({ ...FULL, isSmall: true });
      expect([small.looks.size, small.gone, small.drop, small.shake]).toEqual([0, [], null, { x: 0, y: 0 }]);
      d.effects();
    });
    const plain = createMatch(structuredClone(setup), 5);
    const next = randomInputs(5);
    while (plain.phase === "playing" && plain.roundFrame < 2500) {
      const { pressed, units } = next();
      plain.step([pressed], units > 0 ? [{ seat: 0, units, frame: plain.roundFrame }] : []);
    }
    expect(plain.checksum()).toBe(d.match.checksum());
  });
});

test("only panels that have fallen are squashed, and not those that garbage turned into where they stand", () => {
  const [, setup] = KINDS.find(([name]) => name.includes("panel"))!;
  let [landed, turned] = [0, 0];
  for (const seed of [1, 2, 3, 4]) {
    let earlier: BoardView[] = [];
    playWell(setup, seed, (d, before, events) => {
      earlier = events.some(({ type }) => type === "stackMovedUp") ? [] : [before, ...earlier].slice(0, 3);
      turned += before.cells.filter((tile, at) => isPanelGarbage(tile) && isPanel(d.view.cells[at]!)).length;
      if (earlier.length < 3) return;
      for (const event of events) {
        if (event.type !== "panelsLanded") continue;
        for (const { x, y } of event.cells) {
          // A stack that falls has a hole somewhere below.
          const hadHole = ({ cells, width }: BoardView) => Array.from({ length: y + 1 }, (_, row) => cells[row * width + x]).includes(0);
          expect(earlier.some(hadHole), `seed ${seed}, frame ${d.match.roundFrame}, ${x},${y}`).toBe(true);
          landed++;
        }
      }
    });
  }
  expect(landed).toBeGreaterThan(50);
  expect(turned).toBeGreaterThan(10);
});
