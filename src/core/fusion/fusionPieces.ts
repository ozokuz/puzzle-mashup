import type { PiecePreview, PlacedTile } from "../boardView";
import { Form } from "../capsule/capsuleCells";
import type { GameMode } from "../gameModes";
import { nextInt, type RandomStream } from "../random";
import { kicksFor } from "../tetra/tetraKicks";
import { TETRA_LETTERS, TETRA_PIECES } from "../tetra/tetraPieces";
import { Tile } from "../tiles";
import { capsuleOf, fusionTile } from "./fusionCells";
import { FUSION_HEIGHT, FUSION_RULES, FUSION_VISIBLE_HEIGHT, FUSION_WIDTH } from "./fusionRules";

/** One piece of any chosen game. */
export interface FusionPiece {
  game: GameMode;
  /** One per cell, in the order of the piece's shape. */
  tiles: number[];
}

/** How a game's pieces look and turn. */
interface PieceKind {
  /** Cells from the piece's origin, in the order of its tiles. Rotation counts clockwise turns. */
  shape(piece: FusionPiece, rotation: number): readonly (readonly [number, number])[];
  /** Turns until the piece is as it was. */
  turns: number;
  /** A tile's look when turned, where that matters. */
  turnedTile?(tile: number, index: number, rotation: number): number;
  /** It lands and stays whole, instead of cell by cell. */
  rigid: boolean;
  /** The origin of a new piece. */
  spawn(piece: FusionPiece): { x: number; y: number };
  /** Moves to try, in order, when turning. */
  kicks(piece: FusionPiece, from: number, to: number): readonly (readonly [number, number])[];
  /** An upright piece stuck in a gap flips on the second try. */
  quickTurn: boolean;
  /** The game's share of a bag. Every game's has the same number of pieces. */
  deal(stream: RandomStream): FusionPiece[];
}

/** How many pieces of each chosen game a bag holds, so that Tetra can have one of each shape. */
const BAG_SHARE = 7;

/** Where the satellite is from the pivot, by rotation. */
const SATELLITE = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const;

/** A lying capsule's halves, and where each is after every turn. */
const CAPSULE_SHAPES = [[[0, 0], [1, 0]], [[0, 1], [0, 0]], [[1, 0], [0, 0]], [[0, 0], [0, 1]]] as const;
const CAPSULE_FORMS = [[Form.Left, Form.Right], [Form.Top, Form.Bottom], [Form.Right, Form.Left], [Form.Bottom, Form.Top]] as const;
/** The same tries as in Modern Capsule. */
const STAND_UP = [[0, 0], [1, 0], [0, -1], [1, -1]] as const;
const LIE_DOWN = [[0, 0], [-1, 0], [0, 1], [-1, 1]] as const;

const anyColor = (stream: RandomStream) => nextInt(stream, FUSION_RULES.colors);

const tetraPiece = (piece: FusionPiece) => TETRA_PIECES[piece.tiles[0]! - Tile.TetraI]!;

const KINDS: Record<GameMode, PieceKind> = {
  tetra: {
    turns: 4,
    rigid: true,
    shape: (piece, rotation) => tetraPiece(piece).rotations[rotation]!,
    spawn(piece) {
      const { size } = tetraPiece(piece);
      return { x: Math.floor((FUSION_WIDTH - size) / 2), y: FUSION_HEIGHT - size };
    },
    kicks: (piece, from, to) => kicksFor(TETRA_LETTERS[piece.tiles[0]! - Tile.TetraI]!, from, to),
    quickTurn: false,
    deal: () => TETRA_PIECES.map(({ tile }) => ({ game: "tetra", tiles: [tile, tile, tile, tile] })),
  },
  blob: {
    turns: 4,
    rigid: false,
    shape: (_, rotation) => [[0, 0], SATELLITE[rotation]!],
    spawn: () => ({ x: 3, y: FUSION_VISIBLE_HEIGHT }),
    kicks: (_, __, to) => [[0, 0], [-SATELLITE[to]![0], -SATELLITE[to]![1]]],
    quickTurn: true,
    deal: (stream) =>
      Array.from({ length: BAG_SHARE }, () => ({ game: "blob", tiles: [Tile.BlobRed + anyColor(stream), Tile.BlobRed + anyColor(stream)] })),
  },
  capsule: {
    turns: 4,
    rigid: true,
    shape: (_, rotation) => CAPSULE_SHAPES[rotation]!,
    turnedTile: (tile, index, rotation) => capsuleOf(fusionTile(tile)!.color, CAPSULE_FORMS[rotation]![index]!),
    spawn: () => ({ x: 3, y: FUSION_VISIBLE_HEIGHT }),
    kicks: (_, __, to) => (to % 2 === 1 ? STAND_UP : LIE_DOWN),
    quickTurn: false,
    deal: (stream) =>
      Array.from({ length: BAG_SHARE }, () => ({ game: "capsule", tiles: [capsuleOf(anyColor(stream), Form.Left), capsuleOf(anyColor(stream), Form.Right)] })),
  },
  // A row stays a row, so a turn moves the panels along: clockwise, the right end goes to the left.
  panel: {
    turns: 3,
    rigid: false,
    shape: (_, rotation) => [0, 1, 2].map((i) => [((i + rotation) % 3) - 1, 0] as const),
    spawn: () => ({ x: 3, y: FUSION_VISIBLE_HEIGHT }),
    kicks: () => [[0, 0]],
    quickTurn: false,
    deal: (stream) =>
      Array.from({ length: BAG_SHARE }, () => ({ game: "panel", tiles: Array.from({ length: 3 }, () => Tile.PanelRed + anyColor(stream)) })),
  },
};

export function kindOf({ game }: FusionPiece): PieceKind {
  return KINDS[game];
}

/** A shuffled bag with an equal share of each chosen game. */
export function dealBag(games: readonly GameMode[], stream: RandomStream): FusionPiece[] {
  const bag = games.flatMap((game) => KINDS[game].deal(stream));
  for (let i = bag.length - 1; i > 0; i--) {
    const j = nextInt(stream, i + 1);
    [bag[i], bag[j]] = [bag[j]!, bag[i]!];
  }
  return bag;
}

export function placed(piece: FusionPiece, x: number, y: number, rotation: number): PlacedTile[] {
  const { shape, turnedTile } = kindOf(piece);
  return shape(piece, rotation).map(([dx, dy], i) => ({ x: x + dx, y: y + dy, tile: turnedTile?.(piece.tiles[i]!, i, rotation) ?? piece.tiles[i]! }));
}

/** Pieces never change, and boards show the same ones for many frames. */
const PREVIEWS = new WeakMap<FusionPiece, PiecePreview>();

export function previewOf(piece: FusionPiece): PiecePreview {
  const known = PREVIEWS.get(piece);
  if (known) return known;
  const cells = placed(piece, 0, 0, 0);
  const left = Math.min(...cells.map(({ x }) => x));
  const low = Math.min(...cells.map(({ y }) => y));
  const preview = {
    width: Math.max(...cells.map(({ x }) => x)) - left + 1,
    height: Math.max(...cells.map(({ y }) => y)) - low + 1,
    cells: cells.map(({ x, y, tile }) => ({ x: x - left, y: y - low, tile })),
  };
  PREVIEWS.set(piece, preview);
  return preview;
}
