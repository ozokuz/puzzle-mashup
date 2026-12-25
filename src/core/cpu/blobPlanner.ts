import {
  columnHeight, isColoredBlob, pop, poppingGroups, popsAt, type BlobCells,
} from "../blob/blobCells";
import { BLOB_HEIGHT, BLOB_SPAWN_X, BLOB_SPAWN_Y, BLOB_VISIBLE_HEIGHT, BLOB_WIDTH } from "../blob/blobRules";
import { linkPoints, POINTS_PER_UNIT } from "../blob/blobScore";
import type { BoardView, PlacedTile } from "../boardView";
import { Button } from "../buttons";
import { sumOf } from "../garbage";
import { GAME_MODES, type RulePreset } from "../gameModes";
import { Tile } from "../tiles";
import { DEFAULT_TUNING, matchupPercent } from "../tuning";
import { beamSearch, type Candidate } from "./beamSearch";
import { hold, newPieceInPlay, tap, WAIT, type CpuCharacter, type CpuPlanner } from "./planner";
import { boldness, devotion, LEAST_DEVOTION, type CpuPersonality, type Playstyle } from "./playstyles";

type Pair = readonly [pivot: number, satellite: number];

interface Placement {
  /** The pivot's column. */
  x: number;
  /** Clockwise quarter turns from the satellite above the pivot. */
  rotation: number;
}

interface Node {
  cells: Uint8Array;
  /** Earned by the pops so far. */
  gained: number;
  /** Garbage that lands after the next pair that pops nothing. */
  waiting: number;
}

/**
 * What a board calls for:
 * - `build`: there is room and time, so only a chain as long as the CPU's playstyle wants is worth setting off.
 * - `hurry`: garbage is about to land or lies on the board, or room is running out. A large 3-chain now is
 *   worth more than a long one later.
 * - `survive`: every blob that goes counts, single pops included.
 */
type Mood = "build" | "hurry" | "survive";

/** How a CPU judges boards. */
interface Taste {
  /** The links that it builds for, by which it also values boards. With 0, it only gathers colors and pops them. */
  target: number;
  attack: number;
  /** Times the points of every chain, now or later, against a low and even board. */
  chainWorth: number;
  mostWorth: number;
  /** Times what its own aims count for. */
  devotion: number;
  hurryLoad: number;
  surviveLoad: number;
  highSpawnColumn: number;
}

const LOST = -1e9;
/** More presses than any placement needs. The pair must be stuck, so drop it. */
const STUCK_PRESSES = 12;
/** With more than this on the board and on the way, the CPU hurries, or only tries to survive. */
const HURRY_LOAD = 38;
const SURVIVE_LOAD = 44;
/** So much garbage, on the way or on the board, means that time is short. */
const PRESSING_GARBAGE = 6;
/** From this height of the spawn column, only surviving counts. A CPU that builds long chains waits longer, because they need the time. */
const HIGH_SPAWN_COLUMN = 8;
const HIGH_SPAWN_COLUMN_FOR_LONG = 10;
/** How far beyond these a bold CPU goes, in blobs and in rows, and how much more an attack is worth to it, as a share. A careful one stays as far below. */
const BOLD = { load: 5, rows: 1, attack: 0.25 };
/** How many blobs earlier a CPU that varies the most settles for a shorter chain than its own. One that never varies waits as much longer. */
const VARIED_LOAD = 4;
/**
 * Per playstyle, the links that it builds for, the points it adds for setting such a chain off, so that it doesn't build
 * on, and the most points that a chain it could set off later counts for. A 3-chain makes about 1000, one of 5 about 4800.
 */
const PLANS: Partial<Record<Playstyle, Pick<Taste, "target" | "attack" | "mostWorth">>> = {
  bigThree: { target: 3, attack: 400, mostWorth: 1600 },
  fiveChains: { target: 5, attack: 1500, mostWorth: 5500 },
  sixChains: { target: 6, attack: 0, mostWorth: Infinity },
};
/** A higher column gets in the way of pairs that have to pass it. The outermost columns don't. */
const PASSABLE_HEIGHT = 8;
/** A column this many rows above the average is a tower. It ends rounds while the rest of the board is empty. */
const TOWER_ROWS = 2;
const SHORTEST_ATTACK = 3;
/** A 3-chain has at least 12 blobs, and is large from this many. */
const LARGE_BLOBS = 16;
/** Points that a chain with too few links costs. While building for a long one, that is more than a 4-chain earns. */
const SHORT_CHAIN_COST: Record<Exclude<Mood, "survive">, number> = { build: 3000, hurry: 600 };
/** What a CPU with short chains takes from the points of a 2-chain, unless it is a heavy one with this many blobs. */
const PAIR_COST = 150;
const HEAVY_PAIR_BLOBS = 10;
/** While hurrying, what a CPU that builds long chains adds to the points of a 3-chain by its size, and of anything between that and its own length. */
const HURRIED_CHAIN = { small: -300, large: 300, between: -1000 };
/** Tenths of the points that the best possible chain counts for, and the average over the colors. */
const CHAIN_WEIGHTS: Record<Mood, { best: number; average: number }> = {
  build: { best: 8, average: 4 },
  hurry: { best: 5, average: 3 },
  survive: { best: 3, average: 3 },
};
/**
 * How much of an attack cancels garbage: the lowest of Blob's percentages for the CPU's own rule preset. The CPU knows
 * neither its opponent's game and preset nor the match tuning, and expecting too much is worse than too little.
 * Against an opponent on the other preset, the real percentage can be lower still.
 */
const CANCELLED_PERCENT: Record<RulePreset, number> = {
  classic: lowestPercent("classic"),
  modern: lowestPercent("modern"),
};
/** The most garbage that it expects to land at once. A host can change it, but nobody can see that on the board. */
const LANDS_AT_ONCE = DEFAULT_TUNING.landingLimits.blob;

function lowestPercent(rulePreset: RulePreset): number {
  return Math.min(...GAME_MODES.map((gameMode) => matchupPercent(DEFAULT_TUNING, "blob", { gameMode, rulePreset })));
}

const PLACEMENTS: readonly Placement[] = [0, 1, 2, 3].flatMap((rotation) =>
  Array.from({ length: BLOB_WIDTH }, (_, x) => ({ x, rotation })).filter(
    ({ x }) => !(rotation === 1 && x === BLOB_WIDTH - 1) && !(rotation === 3 && x === 0),
  ),
);

const heightsOf = (cells: BlobCells) => Array.from({ length: BLOB_WIDTH }, (_, x) => columnHeight(cells, x));

/** Whether a pair can move over to this column at the height where it appears. */
function canReach(heights: readonly number[], x: number): boolean {
  for (let at = BLOB_SPAWN_X; ; at += Math.sign(x - at)) {
    if (heights[at]! >= BLOB_SPAWN_Y) return false;
    if (at === x) return true;
  }
}

interface Chain {
  links: number;
  points: number;
  /** Colored ones that popped. */
  blobs: number;
}

/** Puts both blobs down and sets off what they make. Null if they have no room. */
function place(cells: Uint8Array, [pivot, satellite]: Pair, { x, rotation }: Placement): (Chain & { after: Uint8Array }) | null {
  const other = rotation === 1 ? x + 1 : rotation === 3 ? x - 1 : x;
  const after = cells.slice();
  const placed: number[] = [];
  const drops = rotation === 2 ? [[other, satellite], [x, pivot]] : [[x, pivot], [other, satellite]];
  for (const [column, tile] of drops) {
    const y = columnHeight(after, column!);
    if (y >= BLOB_HEIGHT) return null;
    const at = y * BLOB_WIDTH + column!;
    after[at] = tile!;
    placed.push(at);
  }
  return { after, ...runChain(after, placed) };
}

/** Plays out what these cells set off. The rest of the board was at rest. */
function runChain(cells: Uint8Array, placed: readonly number[]): Chain {
  let links = 0;
  let points = 0;
  let blobs = 0;
  for (let groups = poppingGroups(cells, placed); groups.length > 0; ) {
    points += linkPoints(++links, groups);
    for (const group of groups) blobs += group.cells.length;
    groups = poppingGroups(cells, pop(cells, groups).fallen);
  }
  return { links, points, blobs };
}

/** Lands garbage in full rows, because where the rest falls is random. False if it has no room. */
function land(cells: Uint8Array, units: number): boolean {
  const rows = Math.floor(units / BLOB_WIDTH);
  for (let x = 0; x < BLOB_WIDTH; x++) {
    const height = columnHeight(cells, x);
    if (height + rows > BLOB_HEIGHT) return false;
    for (let y = height; y < height + rows; y++) cells[y * BLOB_WIDTH + x] = Tile.BlobGarbage;
  }
  return true;
}

function moodOf({ cells, waiting }: Node, heights: readonly number[], taste: Taste): Mood {
  const load = sumOf(heights) + waiting;
  if (load > taste.surviveLoad || heights[BLOB_SPAWN_X]! >= taste.highSpawnColumn) return "survive";
  let landed = 0;
  for (const tile of cells) if (tile === Tile.BlobGarbage) landed++;
  return load > taste.hurryLoad || waiting >= PRESSING_GARBAGE || landed >= PRESSING_GARBAGE ? "hurry" : "build";
}

/** Points for setting off this chain rather than another kind, on top of its own. */
function preference({ links, blobs }: Chain, mood: Exclude<Mood, "survive">, { target, attack, devotion: devoted }: Taste): number {
  if (links >= target) return attack * devoted;
  if (target === SHORTEST_ATTACK) return links < 2 ? -SHORT_CHAIN_COST.hurry : blobs < HEAVY_PAIR_BLOBS ? -PAIR_COST * devoted : 0;
  // One link short costs nothing for a CPU that varies the most.
  if (mood === "build") return -SHORT_CHAIN_COST.build * (links === target - 1 ? devoted - LEAST_DEVOTION : devoted);
  if (links < SHORTEST_ATTACK) return -SHORT_CHAIN_COST.hurry;
  if (links > SHORTEST_ATTACK) return HURRIED_CHAIN.between;
  return blobs >= LARGE_BLOBS ? HURRIED_CHAIN.large : HURRIED_CHAIN.small;
}

const spawnBlocked = (cells: Uint8Array) => cells[BLOB_SPAWN_Y * BLOB_WIDTH + BLOB_SPAWN_X] !== Tile.Empty;

function expand(node: Node, pair: Pair | undefined, taste: Taste, cancelledPercent: number): Candidate<Placement, Node>[] {
  const found: Candidate<Placement, Node>[] = [];
  if (!pair) return found;
  const heights = heightsOf(node.cells);
  const mood = moodOf(node, heights, taste);
  for (const plan of PLACEMENTS) {
    if (pair[0] === pair[1] && plan.rotation >= 2) continue; // the same as rotation 0 or 1
    const other = plan.rotation === 1 ? plan.x + 1 : plan.rotation === 3 ? plan.x - 1 : plan.x;
    if (!canReach(heights, plan.x) || !canReach(heights, other)) continue;
    const placed = place(node.cells, pair, plan);
    if (!placed) continue;
    const { after, links, points } = placed;
    let earned = points * taste.chainWorth;
    if (mood === "survive") earned += (sumOf(heights) + 2 - sumOf(heightsOf(after))) * 100;
    else if (links > 0 && taste.target > 0) earned += preference(placed, mood, taste);
    const gained = node.gained + earned;

    let { waiting } = node;
    let lost = spawnBlocked(after);
    if (links > 0) waiting = Math.max(0, waiting - Math.floor((points * cancelledPercent) / (POINTS_PER_UNIT * 100)));
    else if (waiting > 0) {
      const landing = Math.min(LANDS_AT_ONCE, waiting);
      waiting -= landing;
      lost = !land(after, landing) || spawnBlocked(after);
    }
    found.push({
      plan,
      // Even then, more pops are better: garbage may land elsewhere than expected.
      score: lost ? LOST + points : gained + rate(after, mood, taste),
      open: () => ({ cells: after, gained, waiting }),
    });
  }
  return found;
}

/** Points for a tidy board with blobs of one color together, and for the chains it is ready for. */
function rate(cells: Uint8Array, mood: Mood, { target, mostWorth, chainWorth }: Taste): number {
  const heights = heightsOf(cells);
  let neighbors = 0;
  for (let at = 0; at < cells.length; at++) {
    const tile = cells[at]!;
    if (!isColoredBlob(tile)) continue;
    if (at % BLOB_WIDTH < BLOB_WIDTH - 1 && cells[at + 1] === tile) neighbors++;
    if (cells[at + BLOB_WIDTH] === tile) neighbors++;
  }
  const total = sumOf(heights);
  // In sixths of a row, to stay with integers.
  const uneven = heights.reduce((sum, height) => sum + Math.abs(height * BLOB_WIDTH - total), 0);
  const inTheWay = heights.slice(1, -1).reduce((sum, height) => sum + Math.max(0, height - PASSABLE_HEIGHT), 0);
  // Also in sixths of a row.
  const towers = heights.reduce((sum, height) => sum + Math.max(0, (height - TOWER_ROWS) * BLOB_WIDTH - total), 0);
  const crowded = Math.max(0, total - 42) * 42 + inTheWay * 600 + towers * 100;
  return (target > 0 ? worthOfChains(cells, heights, mood, mostWorth) * chainWorth : 0) + neighbors * 12 - Math.floor((uneven * 10) / 6) - crowded;
}

/**
 * Points for the chains that one or two more blobs of a color could set off. The average over the colors counts
 * too: with chains for several of them, it needn't wait for one color until the board is full.
 */
function worthOfChains(cells: Uint8Array, heights: readonly number[], mood: Mood, mostWorth: number): number {
  const byColor = new Map<number, number>();
  for (let x = 0; x < BLOB_WIDTH; x++) {
    if (!canReach(heights, x)) continue;
    const at = heights[x]! * BLOB_WIDTH + x;
    for (const color of touching(cells, x, at)) {
      cells[at] = color;
      const oneIsEnough = popsAt(cells, at);
      if (!oneIsEnough) cells[at + BLOB_WIDTH] = color;
      // Nothing else on the board pops by itself, so the first link has to include these.
      const trial = oneIsEnough || popsAt(cells, at) ? cells.slice() : null;
      cells[at] = cells[at + BLOB_WIDTH] = Tile.Empty;
      if (!trial) continue;
      const points = Math.min(mostWorth, runChain(trial, [at]).points);
      byColor.set(color, Math.max(byColor.get(color) ?? 0, oneIsEnough ? points : Math.floor((points * 9) / 10)));
    }
  }
  const worths = [...byColor.values()];
  const { best, average } = CHAIN_WEIGHTS[mood];
  // Over four colors even in Classic, which has five.
  return Math.floor((Math.max(0, ...worths) * best + (sumOf(worths) * average) / 4) / 10);
}

/** Colors that a blob landing here would touch. Any other color sets off nothing. */
function touching(cells: Uint8Array, x: number, at: number): Set<number> {
  const colors = new Set<number>();
  const add = (tile: number | undefined) => {
    if (tile !== undefined && isColoredBlob(tile)) colors.add(tile);
  };
  if (at >= BLOB_WIDTH) add(cells[at - BLOB_WIDTH]);
  for (const row of [at, at + BLOB_WIDTH]) {
    if (x > 0) add(cells[row - 1]);
    if (x < BLOB_WIDTH - 1) add(cells[row + 1]);
  }
  return colors;
}

const pairOf = ([pivot, satellite]: readonly PlacedTile[]): Pair => [pivot!.tile, satellite!.tile];

function rotationOf([pivot, satellite]: readonly PlacedTile[]): number {
  const dx = satellite!.x - pivot!.x;
  return dx === 1 ? 1 : dx === -1 ? 3 : satellite!.y > pivot!.y ? 0 : 2;
}

function tasteOf(character: CpuPersonality): Taste {
  const { playstyle } = character;
  const plan = (playstyle && PLANS[playstyle]) ?? { target: 0, attack: 0, mostWorth: 0 };
  const bold = boldness(character);
  const devoted = devotion(character);
  return {
    ...plan,
    chainWorth: 1 + bold * BOLD.attack,
    devotion: devoted,
    hurryLoad: HURRY_LOAD + bold * BOLD.load + (devoted - 1) * 2 * VARIED_LOAD,
    surviveLoad: SURVIVE_LOAD + bold * BOLD.load,
    highSpawnColumn: (plan.target > SHORTEST_ATTACK ? HIGH_SPAWN_COLUMN_FOR_LONG : HIGH_SPAWN_COLUMN) + Math.round(bold * BOLD.rows),
  };
}

/** Builds chains as long as its playstyle wants, or pops what it can if it has none. */
export const blobPlanner: CpuPlanner<Placement> = {
  decides: newPieceInPlay,
  search(view: BoardView, skill: CpuCharacter, report) {
    const pairs = [pairOf(view.falling), ...view.next.map(({ cells }) => pairOf(cells))];
    const root: Node = { cells: view.cells.slice(), gained: 0, waiting: view.waitingGarbage };
    const taste = tasteOf(skill);
    const cancelledPercent = CANCELLED_PERCENT[view.rulePreset!];
    return beamSearch(root, skill, (node, depth) => expand(node, pairs[depth], taste, cancelledPercent), report);
  },
  steer(view, plan, presses) {
    if (view.falling.length === 0) return WAIT;
    // Only rules with a hard drop show a ghost.
    const drop = view.ghost.length > 0 ? tap(Button.HardDrop) : hold(Button.SoftDrop);
    if (presses >= STUCK_PRESSES) return drop;
    if (rotationOf(view.falling) !== plan.rotation) return tap(plan.rotation === 3 ? Button.RotateCcw : Button.RotateCw);
    const { x } = view.falling[0]!;
    if (x !== plan.x) return tap(x < plan.x ? Button.Right : Button.Left);
    return drop;
  },
  describe: ({ x, rotation }) => ({ kind: "place", first: null, x, rotation }),
};
