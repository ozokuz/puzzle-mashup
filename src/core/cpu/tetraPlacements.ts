// Every way to place the piece at hand on a Tetra board, for the searches of `tetraPlanner.ts` and `tetraSequences.ts`.
import { TETRA_HEIGHT, TETRA_WIDTH } from "../tetra/tetraRules";
import { restsBelow, SHAPES, T_PIECE, type Rest, type Route } from "./tetraReach";

export interface Placement extends Rest {
  hold: boolean;
  /** Whether a straight drop leads there. Otherwise the piece has to slide or turn on its way down. */
  straight: boolean;
  /** The way to a place that isn't straight, once the CPU is on it. */
  route: Route | null;
}

/** The pieces to place, as piece numbers. */
export interface Hand {
  /** The falling piece and those after it. */
  queue: readonly number[];
  held: number | null;
  mayHold: boolean;
}

/** The blocks, as one bit mask per row, bottom row first. */
export interface Stack {
  rows: Uint16Array;
  heights: Uint8Array;
}

/** A way to place a piece, and which pieces are left then. */
export interface Option {
  plan: Placement;
  after: Pick<Hand, "queue" | "held">;
}

/** The falling piece and the one that holding brings. */
function choicesOf(node: Hand): { piece: number; hold: boolean; after: Option["after"] }[] {
  const [current, next] = node.queue;
  if (current === undefined) return [];
  const choices = [{ piece: current, hold: false, after: { queue: node.queue.slice(1), held: node.held } }];
  const swapped = node.held ?? next;
  if (node.mayHold && swapped !== undefined && swapped !== current) {
    choices.push({ piece: swapped, hold: true, after: { queue: node.queue.slice(node.held === null ? 2 : 1), held: current } });
  }
  return choices;
}

/** Every straight drop of those pieces. */
export function* straightDrops(node: Hand & Stack): Generator<Option> {
  for (const { piece, hold: held, after } of choicesOf(node)) {
    for (const shape of SHAPES[piece]!) {
      for (let column = 0; column + shape.width <= TETRA_WIDTH; column++) {
        let row = 0;
        for (let x = 0; x < shape.width; x++) row = Math.max(row, node.heights[column + x]! - shape.bottoms[x]!);
        if (row + shape.height > TETRA_HEIGHT) continue;
        yield { plan: { hold: held, shape, column, row, spin: "none", straight: true, route: null }, after };
      }
    }
  }
}

/** Every place that takes a slide or a turn on the way down. Only a T can use one on a board without overhangs. */
function* slidesAndSpins(node: Hand & Stack): Generator<Option> {
  const highest = Math.max(...node.heights);
  const hasOverhang = node.rows.some((row, y) => y > 0 && (row & ~node.rows[y - 1]!) !== 0);
  for (const { piece, hold: held, after } of choicesOf(node)) {
    if (!hasOverhang && piece !== T_PIECE) continue;
    for (const rest of restsBelow(node.rows, highest, piece)) yield { plan: { ...rest, hold: held, straight: false, route: null }, after };
  }
}

/** Both of them. */
export function* everyPlacement(node: Hand & Stack): Generator<Option> {
  yield* straightDrops(node);
  yield* slidesAndSpins(node);
}
