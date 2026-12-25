import type { BoardView, PiecePreview, PlacedTile } from "../boardView";
import { Button } from "../buttons";
import { Form } from "../capsule/capsuleCells";
import { linkAttack } from "../fusion/fusionAttack";
import {
  capsuleOf, countViruses, dropFromTop, findMatches, fusionTile, isLoose, isVirus, removeCell, removeMatches, settle, unlinked,
} from "../fusion/fusionCells";
import { kindOf, placed, type FusionPiece } from "../fusion/fusionPieces";
import { FUSION_HEIGHT, FUSION_LOSS_COLUMNS, FUSION_VISIBLE_HEIGHT, FUSION_WIDTH } from "../fusion/fusionRules";
import { swapCells } from "../fusion/fusionSwap";
import type { GameMode } from "../gameModes";
import { beamSearch, type Candidate } from "./beamSearch";
import type { CpuSkill } from "./levels";
import { newPieceInPlay, tap, WAIT, type BestPlacement, type CpuInput, type CpuPlanner, type RatedPlan } from "./planner";
import { boldness, devotion, type CpuPersonality } from "./playstyles";

type Plan =
  | {
      kind: "place";
      /** Raise the board or use hold before moving. */
      first: typeof Button.Raise | typeof Button.Hold | null;
      /** For a shifter: the game whose shape it gets before moving. Null for other pieces. */
      shape: GameMode | null;
      /** The piece's origin. */
      x: number;
      rotation: number;
    }
  /** Trade the two cells at the cursor while the piece is frozen. */
  | { kind: "swap"; x: number; y: number };

/** What one piece can be: a shifter has a shape of each game, the one it shows first, and other pieces only their own. */
type Shapes = readonly FusionPiece[];

interface Node {
  cells: Uint8Array;
  /** Earned by the clears so far. */
  gained: number;
  /** Pieces still to come, as far as they show. */
  queue: readonly Shapes[];
}

/** The shared chain that a clear would go on with, if the piece gets there in time. */
interface RunningChain {
  links: number;
  /** Whether a placement that takes this many presses locks before the chain ends. */
  reaches(presses: number): boolean;
}

function runningChain({ sharedChain }: BoardView, { thinkFrames, inputFrames }: CpuSkill): RunningChain | null {
  return sharedChain ? { links: sharedChain.length, reaches: (presses) => thinkFrames + (presses - 1) * inputFrames < sharedChain.left } : null;
}

const LOST = -1e9;
/** More presses than any placement needs. The piece must be stuck, so drop it. */
const STUCK_PRESSES = 14;
/** The longest way for the cursor, and the swap itself. */
const STUCK_CURSOR_PRESSES = FUSION_WIDTH + FUSION_VISIBLE_HEIGHT;
/** From this height on, clearing anything matters more than a strong attack. */
const HIGH_STACK = 9;
/** What a bold CPU adds to that, and to the worth of an attack as a share. A careful one takes it away. */
const BOLD = { rows: 2, attack: 0.3 };
/** Fast clearer: what each cleared tile adds. */
const FAST_TILE_VALUE = 8;
/** Shared chain builder: only it saves tiles for a chain. What each link after the first adds, more if it's another game's, and what a lone color match costs while it could wait. */
const CHAIN_STYLE = { link: 90, otherGame: 60, lone: -60 };
/** A new row of viruses is only worth having with none left, and with room for it. */
const RAISE_HEIGHT = 5;
const UNIT_VALUE = 16;
const TILE_VALUE = 10;
/**
 * With this many colored tiles, two links are possible: a match of four and one of three. Below the high stack, a color match is
 * then worth only its attack, not the room it makes. A CPU that spends every match at once never has the tiles for a chain, and
 * random play, which leaves its tiles lying, buries it with chains of four or five.
 */
const CHAIN_TILES = 7;
/** A virus is in the way of full lines and never falls. */
const VIRUS_VALUE = 50;
/** Every two neighbors of a color, by how long their row or column of that color is so far. */
const RUN_VALUE = [0, 10, 24, 40] as const;
const LONGEST_RUN = RUN_VALUE.length - 1;
/** Swap only with this much of the meter left, in percent, so that the cursor gets there. */
const SWAP_METER_PERCENT = 30;

/** Looked up for every cell of every board, so not with `fusionTile`. */
const COLOR = Int8Array.from({ length: 256 }, (_, tile) => fusionTile(tile)?.color ?? -1);
const IS_TETRA = Uint8Array.from({ length: 256 }, (_, tile) => (fusionTile(tile)?.game === "tetra" ? 1 : 0));
const IS_SOLID = Uint8Array.from({ length: 256 }, (_, tile) => (IS_TETRA[tile] || isVirus(tile) ? 1 : 0));

/** The piece as it was dealt. A turned capsule's halves look different. */
function pieceOf(cells: readonly PlacedTile[]): FusionPiece {
  const { game } = fusionTile(cells[0]!.tile)!;
  // A single half is a filler, and it always looks the same.
  const tiles = cells.map(({ tile }, i) => (game === "capsule" && cells.length > 1 ? capsuleOf(COLOR[tile]!, i === 0 ? Form.Left : Form.Right) : tile));
  return { game: game!, tiles };
}

const shapesOf = ({ cells, becomes = [] }: Pick<PiecePreview, "cells" | "becomes">): Shapes => [cells, ...becomes.map((other) => other.cells)].map(pieceOf);

const pieceInPlay = ({ falling, fallingBecomes }: BoardView): Shapes => shapesOf({ cells: falling, ...(fallingBecomes && { becomes: fallingBecomes }) });

/** Where the piece in play is, in the terms of a plan. */
function poseOf(cells: readonly PlacedTile[], piece: FusionPiece): { x: number; rotation: number } {
  const [first] = cells;
  for (let rotation = 0; rotation < kindOf(piece).turns; rotation++) {
    const shape = kindOf(piece).shape(piece, rotation);
    const [dx, dy] = shape[0]!;
    if (cells.every(({ x, y }, i) => x - first!.x === shape[i]![0] - dx && y - first!.y === shape[i]![1] - dy)) return { x: first!.x - dx, rotation };
  }
  return { x: first!.x, rotation: 0 };
}

/** The turns that make a difference: not a second one with the same tiles in the same places. */
function usefulTurns(piece: FusionPiece): number[] {
  const seen = new Set<string>();
  return Array.from({ length: kindOf(piece).turns }, (_, rotation) => rotation).filter((rotation) => {
    const cells = placed(piece, 0, 0, rotation);
    const left = Math.min(...cells.map(({ x }) => x));
    const low = Math.min(...cells.map(({ y }) => y));
    const key = cells.map(({ x, y, tile }) => `${x - left},${y - low},${tile}`).sort().join(" ");
    return !seen.has(key) && seen.add(key);
  });
}

function topOf(cells: Uint8Array, x: number): number {
  let y = FUSION_HEIGHT;
  while (y > 0 && cells[(y - 1) * FUSION_WIDTH + x] === 0) y--;
  return y;
}

const topsOf = (cells: Uint8Array) => Array.from({ length: FUSION_WIDTH }, (_, x) => topOf(cells, x));
const isHigh = (tops: readonly number[], { highStack }: Taste) => Math.max(...tops) >= highStack;

/** What a CPU's playstyle and personality make of the numbers above. */
interface Taste {
  highStack: number;
  attackUnit: number;
  savesTiles: boolean;
  tileValue: number;
  link: number;
  otherGame: number;
  lone: number;
}

function tasteOf(character: CpuPersonality): Taste {
  const { playstyle } = character;
  const bold = boldness(character);
  const forSpeed = playstyle === "fastClearer" ? devotion(character) : 0;
  const forChains = playstyle === "sharedChainBuilder" ? devotion(character) : 0;
  return {
    highStack: HIGH_STACK + Math.round(bold * BOLD.rows),
    attackUnit: UNIT_VALUE * (1 + bold * BOLD.attack),
    savesTiles: playstyle === "sharedChainBuilder",
    tileValue: TILE_VALUE + FAST_TILE_VALUE * forSpeed,
    link: CHAIN_STYLE.link * forChains,
    otherGame: CHAIN_STYLE.otherGame * forChains,
    lone: CHAIN_STYLE.lone * forChains,
  };
}

/** Lands the piece as the board would after a hard drop. False means it has no room. */
function drop(cells: Uint8Array, piece: FusionPiece, x: number, rotation: number, tops: readonly number[]): boolean {
  const own = placed(piece, x, 0, rotation);
  if (own.some((cell) => cell.x < 0 || cell.x >= FUSION_WIDTH)) return false;
  let y = Math.max(...own.map((cell) => tops[cell.x]! - cell.y));
  if (own.some((cell) => cell.y + y >= FUSION_HEIGHT)) return false;
  const crushed: { x: number; tile: number }[] = [];
  if (piece.game === "tetra") {
    // Down through whatever is loose.
    while (own.every((cell) => cell.y + y > 0 && !IS_SOLID[cells[(cell.y + y - 1) * FUSION_WIDTH + cell.x]!])) {
      y--;
      for (const cell of own) {
        const at = (cell.y + y) * FUSION_WIDTH + cell.x;
        const tile = cells[at]!;
        if (tile === 0) continue;
        if (fusionTile(tile)?.game) crushed.unshift({ x: cell.x, tile: unlinked(tile) });
        removeCell(cells, at);
      }
    }
  }
  for (const cell of own) cells[(cell.y + y) * FUSION_WIDTH + cell.x] = cell.tile;
  settle(cells);
  for (const { x: column, tile } of crushed) dropFromTop(cells, column, tile);
  return true;
}

/** A cheap test that rules most boards out: every color match has a cell with two neighbors of its color. */
function mayMatch(cells: Uint8Array): boolean {
  for (let start = 0; start < cells.length; start += FUSION_WIDTH) {
    let blocks = 0;
    for (let x = 0; x < FUSION_WIDTH; x++) {
      const at = start + x;
      blocks += IS_TETRA[cells[at]!]!;
      const color = COLOR[cells[at]!]!;
      if (color < 0) continue;
      let alike = 0;
      if (x > 0 && COLOR[cells[at - 1]!] === color) alike++;
      if (x < FUSION_WIDTH - 1 && COLOR[cells[at + 1]!] === color) alike++;
      if (at >= FUSION_WIDTH && COLOR[cells[at - FUSION_WIDTH]!] === color) alike++;
      if (at + FUSION_WIDTH < cells.length && COLOR[cells[at + FUSION_WIDTH]!] === color) alike++;
      if (alike >= 2) return true;
    }
    if (blocks === FUSION_WIDTH) return true;
  }
  return false;
}

/** The tiles that color matches are made of, without viruses. */
function countLoose(cells: Uint8Array): number {
  let count = 0;
  for (const tile of cells) if (COLOR[tile]! >= 0 && !IS_SOLID[tile]) count++;
  return count;
}

/** Clears everything that clears, after `earlierLinks` of a chain that is still running. Returns what that is worth: the attack, and the room it makes where that counts. */
function runChain(cells: Uint8Array, games: readonly GameMode[], taste: Taste, high: boolean, earlierLinks = 0): number {
  const score = { sparePoints: 0 };
  let units = 0;
  let tiles = 0;
  let viruses = 0;
  let forStyle = 0;
  let savesTiles: boolean | undefined;
  const cleared = new Set<GameMode>();
  for (let chain = earlierLinks + 1; mayMatch(cells); chain++) {
    const matches = findMatches(cells, games);
    if (matches.length === 0) break;
    units += linkAttack(matches, chain, score, cells);
    savesTiles ??= taste.savesTiles && !high && countLoose(cells) >= CHAIN_TILES;
    for (const match of matches) {
      if (match.color < 0 || !savesTiles) tiles += match.cells.length;
      for (const at of match.cells) if (isVirus(cells[at]!)) viruses++;
    }
    if (chain > 1) forStyle += taste.link;
    // Which games the links before a running chain's were from can't be seen.
    if (cleared.size > 0 && matches.some(({ game }) => !cleared.has(game))) forStyle += taste.otherGame;
    else if (chain === 1 && savesTiles && matches.every(({ color }) => color >= 0)) forStyle += taste.lone;
    for (const { game } of matches) cleared.add(game);
    removeMatches(cells, matches);
  }
  return units * taste.attackUnit + viruses * VIRUS_VALUE + tiles * taste.tileValue * (high ? 3 : 1) + forStyle;
}

/** Points for blocks without gaps and colors close together, against height and buried viruses. */
function rate(cells: Uint8Array): number {
  let score = 0;
  let solidBefore = 0;
  const across = new Uint8Array(FUSION_HEIGHT);
  for (let x = 0; x < FUSION_WIDTH; x++) {
    const top = topOf(cells, x);
    const beyond = Math.max(0, top - 7);
    score -= top * 3 + beyond * beyond * 5;
    if (x === FUSION_LOSS_COLUMNS[0] || x === FUSION_LOSS_COLUMNS[1]) score -= Math.max(0, top - 9) * 40;

    // Loose pieces are no obstacle for Tetra blocks, so only the solid ones need an even surface.
    let solid = 0;
    let covering = 0;
    let run = 0;
    for (let y = top - 1; y >= 0; y--) {
      const at = y * FUSION_WIDTH + x;
      const tile = cells[at]!;
      if (IS_SOLID[tile]) {
        if (solid === 0) solid = y + 1;
        if (!IS_TETRA[tile]) score -= 12 + covering * 4;
      } else if (solid > 0) score -= 60;
      const color = COLOR[tile]!;
      if (color < 0 || color !== COLOR[cells[at - FUSION_WIDTH] ?? 0]) covering++;
      run = color >= 0 && COLOR[cells[at + FUSION_WIDTH] ?? 0] === color ? Math.min(run + 1, LONGEST_RUN) : 0;
      across[y] = color >= 0 && x > 0 && COLOR[cells[at - 1]!] === color ? Math.min(across[y]! + 1, LONGEST_RUN) : 0;
      score += RUN_VALUE[run]! + RUN_VALUE[across[y]!]!;
    }
    score -= solid * 4;
    if (x > 0) score -= Math.abs(solid - solidBefore) * 14;
    solidBefore = solid;
  }
  return score;
}

const middleBlocked = (cells: Uint8Array) => FUSION_LOSS_COLUMNS.some((x) => cells[(FUSION_VISIBLE_HEIGHT - 1) * FUSION_WIDTH + x] !== 0);

const rateResting = (cells: Uint8Array) => (middleBlocked(cells) ? LOST : rate(cells));

/** Whether the piece can get over to these columns near the top of the board. */
function canReach(tops: readonly number[], piece: FusionPiece, x: number): boolean {
  const from = kindOf(piece).spawn(piece).x;
  for (let at = Math.min(from, x); at <= Math.max(from, x); at++) if ((tops[at] ?? 0) >= FUSION_VISIBLE_HEIGHT) return false;
  return true;
}

/** From a new piece to its hard drop, that press included. */
function pressesTo(piece: FusionPiece, x: number, rotation: number, before: number): number {
  const { turns, spawn } = kindOf(piece);
  return before + Math.min(rotation, turns - rotation) + Math.abs(x - spawn(piece).x) + 1;
}

/** Only the first placement can go on with a running chain: how long later ones take can't be told yet. */
function expand(games: readonly GameMode[], taste: Taste, node: Node, first: typeof Button.Hold | null = null, running: RunningChain | null = null): Candidate<Plan, Node>[] {
  const [shapes, ...queue] = node.queue;
  if (!shapes) return [];
  const found: Candidate<Plan, Node>[] = [];
  const tops = topsOf(node.cells);
  const high = isHigh(tops, taste);
  for (const [changes, piece] of shapes.entries()) {
    const shape = shapes.length > 1 ? piece.game : null;
    for (const rotation of usefulTurns(piece)) {
      // An origin can be outside when the piece's own cells aren't.
      for (let x = -2; x < FUSION_WIDTH; x++) {
        if (!canReach(tops, piece, x)) continue;
        const cells = node.cells.slice();
        if (!drop(cells, piece, x, rotation, tops)) continue;
        const goesOn = running?.reaches(pressesTo(piece, x, rotation, changes + (first === null ? 0 : 1)));
        const gained = node.gained + runChain(cells, games, taste, high, goesOn ? running!.links : 0);
        found.push({
          plan: { kind: "place", first, shape, x, rotation },
          score: middleBlocked(cells) ? LOST : gained + rate(cells),
          open: () => ({ cells, gained, queue }),
        });
      }
    }
  }
  return found;
}

/** The board as it is, with the piece in play and those after it, and the same pieces if hold is used. */
function searchRoots(view: BoardView): { root: Node; afterHold: Node } {
  const queue = [pieceInPlay(view), ...view.next.map(shapesOf)];
  const held = view.hold?.piece;
  const root: Node = { cells: view.cells.slice(), gained: 0, queue };
  return { root, afterHold: { ...root, queue: held ? [shapesOf(held), ...queue.slice(1)] : queue.slice(1) } };
}

/** A swap that clears something at once, and what it leads to. */
interface Swap {
  plan: Extract<Plan, { kind: "swap" }>;
  /** What it clears. */
  worth: number;
  /** The board once everything has settled. */
  cells: Uint8Array;
}

/** Every swap that clears something right away, the one that clears the most first. */
function clearingSwaps(view: BoardView, games: readonly GameMode[], taste: Taste): Swap[] {
  const { swapMeter } = view;
  if (!swapMeter || swapMeter.left * 100 < swapMeter.full * SWAP_METER_PERCENT || view.clearing.length > 0) return [];
  const high = isHigh(topsOf(view.cells), taste);
  const found: Swap[] = [];
  for (let y = 0; y < FUSION_VISIBLE_HEIGHT; y++) {
    for (let x = 0; x < FUSION_WIDTH - 1; x++) {
      const at = y * FUSION_WIDTH + x;
      if (!isLoose(view.cells[at]!) && !isLoose(view.cells[at + 1]!)) continue;
      if (view.falling.some((cell) => cell.y === y && (cell.x === x || cell.x === x + 1))) continue;
      const cells = view.cells.slice();
      if (!swapCells(cells, { x, y })) continue;
      settle(cells);
      const worth = runChain(cells, games, taste, high);
      if (worth > 0) found.push({ plan: { kind: "swap", x, y }, worth, cells });
    }
  }
  // Sorting keeps the order of equals.
  return found.sort((a, b) => b.worth - a.worth);
}

function wantsRaise(view: BoardView, skill: CpuSkill, games: readonly GameMode[]): boolean {
  if (skill.lookAhead < 2 || !games.includes("capsule") || view.waitingGarbage > 0 || countViruses(view.cells) > 0) return false;
  return view.cells.every((tile, at) => tile === 0 || at < RAISE_HEIGHT * FUSION_WIDTH);
}

/**
 * After a swap's clear, the piece in play takes no buttons until the board has settled. People see it by the chain's bar, which
 * is full until then. A hold lost there would put another piece where this one was meant to go.
 */
const isSettling = ({ sharedChain }: BoardView) => sharedChain !== undefined && sharedChain.left === sharedChain.full;

function steerCursor(view: BoardView, { x, y }: Extract<Plan, { kind: "swap" }>, presses: number): CpuInput | null {
  if (!view.swapMeter?.left || presses > STUCK_CURSOR_PRESSES) return null;
  const frozen = Button.FreezePiece;
  const { cursor } = view;
  // The cursor only shows while the piece is frozen.
  if (!cursor) return { buttons: frozen, held: true };
  const toward = cursor.x !== x ? (cursor.x < x ? Button.Right : Button.Left) : cursor.y !== y ? (cursor.y < y ? Button.Up : Button.SoftDrop) : Button.Swap;
  return { buttons: frozen | toward, held: false, between: frozen };
}

/** Looking no further ahead, so that comparing takes no extra frame. */
const bestScore = (placements: readonly Candidate<Plan, Node>[]) => placements.reduce((best, { score }) => Math.max(best, score), LOST);

/** The swaps as options, for tools. The first is the one that was compared with placing the piece. */
function rateSwaps(view: BoardView, swaps: readonly Swap[], placementScores: RatedPlan<Plan>["placementScores"] & {}): RatedPlan<Plan>[] {
  const before = rateResting(view.cells);
  return swaps.map(({ plan, worth, cells }, i) => ({
    plan, score: worth, scoreKind: "swap", ahead: null, board: { before, after: rateResting(cells) }, ...(i === 0 && { placementScores }),
  }));
}

const swapsAndHolds = ({ reach }: CpuSkill) => reach > 1;

/**
 * Fusion's basic CPU, for any combination: it places pieces as in the single games, and with Panel
 * makes a swap when that clears something at once and the best placement is then better than without it, or every
 * placement without it loses.
 * It knows the chosen games, as everyone in the match does.
 */
export function fusionPlanner(games: readonly GameMode[]): CpuPlanner<Plan> {
  return {
    // Raising and swapping change the board too, so it thinks again after them.
    decides: newPieceInPlay,
    *search(view: BoardView, character, report) {
      const { root, afterHold } = searchRoots(view);
      const running = runningChain(view, character);
      const taste = tasteOf(character);
      const mayHold = view.hold?.available && swapsAndHolds(character);
      const placements = (cells: Uint8Array, gained: number) => [
        ...expand(games, taste, { ...root, cells, gained }, null, running), ...(mayHold ? expand(games, taste, { ...afterHold, cells, gained }, Button.Hold, running) : []),
      ];
      const now = placements(root.cells, 0);
      const swaps = swapsAndHolds(character) ? clearingSwaps(view, games, taste) : [];
      const [swap] = swaps;
      let swapOptions: RatedPlan<Plan>[] = [];
      if (swap) {
        // Both are what the board is worth once the piece has landed, so they can be compared.
        const withoutSwap = bestScore(now);
        const afterSwap = bestScore(placements(swap.cells, swap.worth));
        if (report) swapOptions = rateSwaps(view, swaps, { withoutSwap, afterSwap });
        // When every placement loses, a swap at least puts that off.
        if (afterSwap > withoutSwap || withoutSwap === LOST) {
          report?.(swapOptions);
          return [swap.plan];
        }
      }
      const raises = wantsRaise(view, character, games);
      const withRaise = (plan: Plan): Plan => (raises && plan.kind === "place" ? { ...plan, first: Button.Raise } : plan);
      const plans = yield* beamSearch(
        root, character, (node: Node, depth) => (depth === 0 ? now : expand(games, taste, node)),
        report && ((options) => report([...options.map((option) => ({ ...option, plan: withRaise(option.plan) })), ...swapOptions])),
      );
      return plans.map(withRaise);
    },
    steer(view, plan, presses) {
      if (view.falling.length === 0 || view.clearing.length > 0) return WAIT;
      if (plan.kind === "swap") return steerCursor(view, plan, presses);
      if (isSettling(view)) return WAIT;
      if (plan.first !== null && presses === 0) return tap(plan.first);
      const piece = pieceOf(view.falling);
      const { x, rotation } = poseOf(view.falling, piece);
      if (presses >= STUCK_PRESSES) return tap(Button.HardDrop);
      if (plan.shape !== null && piece.game !== plan.shape) return tap(Button.ChangeShifter);
      if (rotation !== plan.rotation) {
        const { turns } = kindOf(piece);
        const clockwise = (plan.rotation - rotation + turns) % turns;
        return tap(clockwise * 2 <= turns ? Button.RotateCw : Button.RotateCcw);
      }
      if (x !== plan.x) return tap(x < plan.x ? Button.Right : Button.Left);
      return tap(Button.HardDrop);
    },
    describe(plan) {
      if (plan.kind === "swap") return { ...plan };
      const { shape, x, rotation } = plan;
      return { kind: "place", first: plan.first === null ? null : plan.first === Button.Hold ? "hold" : "raise", ...(shape && { shape }), x, rotation };
    },
    bestPlacements(view, skill) {
      const { root, afterHold } = searchRoots(view);
      const running = runningChain(view, skill);
      const taste = tasteOf(skill);
      /** What the same search would take if it had only these. */
      const best = (from: Node, first: typeof Button.Hold | null, considered: boolean): BestPlacement<Plan> | null => {
        let found: RatedPlan<Plan> | undefined;
        const search = beamSearch(
          from, { ...skill, preference: null }, (node: Node, depth) => (depth === 0 ? expand(games, taste, node, first, running) : expand(games, taste, node)), (options) => ([found] = options),
        );
        while (!search.next().done);
        return found ? { ...found, considered } : null;
      };
      return {
        withoutHold: best(root, null, true),
        withHold: view.hold?.available ? best(afterHold, Button.Hold, swapsAndHolds(skill)) : null,
      };
    },
  };
}
