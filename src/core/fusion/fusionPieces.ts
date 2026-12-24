import type { HelperKind, PiecePreview, PlacedTile } from "../boardView";
import { Form } from "../capsule/capsuleCells";
import type { GameMode } from "../gameModes";
import { nextInt, type RandomStream } from "../random";
import { kicksFor } from "../tetra/tetraKicks";
import { TETRA_LETTERS, TETRA_PIECES } from "../tetra/tetraPieces";
import { Tile } from "../tiles";
import { capsuleOf, fusionTile } from "./fusionCells";
import { FUSION_HEIGHT, FUSION_RULES, FUSION_VISIBLE_HEIGHT, FUSION_WIDTH } from "./fusionRules";

/** The number of tiles tells a small filler from the game's own pieces. */
export interface PieceShape {
  game: GameMode;
  /** One per cell, in the order of the piece's shape. */
  tiles: number[];
}

/** One piece of any chosen game. */
export interface FusionPiece extends PieceShape {
  /** Left out for a piece from the bag. */
  helper?: HelperKind;
  /** Only for a shifter: all its shapes in the order of the changes, each of another game. The piece itself has the one it shows. */
  shapes?: PieceShape[];
}

/** How pieces look and turn. */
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
}

/** A game's own pieces. */
interface GamePieces extends PieceKind {
  /** The tiles of one of the `BAG_SHARE` pieces in the game's share of a bag, counted from 0. */
  deal(index: number, stream: RandomStream): number[];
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

const KINDS: Record<GameMode, GamePieces> = {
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
    deal: (index) => Array<number>(4).fill(TETRA_PIECES[index]!.tile),
  },
  blob: {
    turns: 4,
    rigid: false,
    shape: (_, rotation) => [[0, 0], SATELLITE[rotation]!],
    spawn: () => ({ x: 3, y: FUSION_VISIBLE_HEIGHT }),
    kicks: (_, __, to) => [[0, 0], [-SATELLITE[to]![0], -SATELLITE[to]![1]]],
    quickTurn: true,
    deal: (_, stream) => [Tile.BlobRed + anyColor(stream), Tile.BlobRed + anyColor(stream)],
  },
  capsule: {
    turns: 4,
    rigid: true,
    shape: (_, rotation) => CAPSULE_SHAPES[rotation]!,
    turnedTile: (tile, index, rotation) => capsuleOf(fusionTile(tile)!.color, CAPSULE_FORMS[rotation]![index]!),
    spawn: () => ({ x: 3, y: FUSION_VISIBLE_HEIGHT }),
    kicks: (_, __, to) => (to % 2 === 1 ? STAND_UP : LIE_DOWN),
    quickTurn: false,
    deal: (_, stream) => [capsuleOf(anyColor(stream), Form.Left), capsuleOf(anyColor(stream), Form.Right)],
  },
  // A row stays a row, so a turn moves the panels along: clockwise, the right end goes to the left.
  panel: {
    turns: 3,
    rigid: false,
    shape: (_, rotation) => [0, 1, 2].map((i) => [((i + rotation) % 3) - 1, 0] as const),
    spawn: () => ({ x: 3, y: FUSION_VISIBLE_HEIGHT }),
    kicks: () => [[0, 0]],
    quickTurn: false,
    deal: (_, stream) => Array.from({ length: 3 }, () => Tile.PanelRed + anyColor(stream)),
  },
};

/** Where small pieces appear, as blobs, capsules and panels do. */
const spawnSmall = () => ({ x: 3, y: FUSION_VISIBLE_HEIGHT });

/** A filler of one block, of any game. */
const ONE_BLOCK: PieceKind = { turns: 1, rigid: false, shape: () => [[0, 0]], spawn: spawnSmall, kicks: () => [[0, 0]], quickTurn: false };

/** Fillers of two blocks whose game has no such piece. The others look and turn like a blob pair or a capsule. */
const TWO_BLOCKS: Partial<Record<GameMode, PieceKind>> = {
  tetra: {
    turns: 4,
    rigid: true,
    shape: (_, rotation) => CAPSULE_SHAPES[rotation]!,
    spawn: spawnSmall,
    kicks: KINDS.capsule.kicks,
    quickTurn: false,
  },
  // They trade places, as the panels of a whole row move along.
  panel: { turns: 2, rigid: false, shape: (_, rotation) => [[rotation, 0], [1 - rotation, 0]], spawn: spawnSmall, kicks: () => [[0, 0]], quickTurn: false },
};

/** The game and the number of tiles say it all, so the cells on screen are enough to know a piece. */
export function kindOf({ game, tiles }: FusionPiece): PieceKind {
  if (tiles.length === 1) return ONE_BLOCK;
  return (tiles.length === 2 && TWO_BLOCKS[game]) || KINDS[game];
}

/** Each game's blocks for a filler. Two halves are a whole capsule. All Tetra fillers look like a short I. */
const FILLER_TILES: Record<GameMode, (size: number, stream: RandomStream) => number[]> = {
  tetra: (size) => Array<number>(size).fill(Tile.TetraI),
  blob: (size, stream) => Array.from({ length: size }, () => Tile.BlobRed + anyColor(stream)),
  capsule: (size, stream) => (size === 1 ? [Form.Single] : [Form.Left, Form.Right]).map((form) => capsuleOf(anyColor(stream), form)),
  panel: (size, stream) => Array.from({ length: size }, () => Tile.PanelRed + anyColor(stream)),
};

function dealFiller(games: readonly GameMode[], stream: RandomStream): FusionPiece {
  const game = games[nextInt(stream, games.length)]!;
  return { game, tiles: FILLER_TILES[game](1 + nextInt(stream, 2), stream), helper: "filler" };
}

/** Any piece of each game, starting with any of them. */
function dealShifter(games: readonly GameMode[], stream: RandomStream): FusionPiece {
  const shapes = games.map((game): PieceShape => ({ game, tiles: KINDS[game].deal(nextInt(stream, BAG_SHARE), stream) }));
  return { ...shapes[nextInt(stream, shapes.length)]!, helper: "shifter", shapes };
}

/** Every kind of helper is one in `piecesPerHelper` of all pieces. A new kind only needs a line here. */
const HELPERS: readonly ((games: readonly GameMode[], stream: RandomStream) => FusionPiece)[] = [dealFiller, dealShifter];

/** The helpers that come before the next piece of the bag, mostly none. */
function dealHelpers(games: readonly GameMode[], stream: RandomStream): FusionPiece[] {
  const helpers: FusionPiece[] = [];
  // Each piece is a helper or not by a roll of its own, so the shares are of all pieces, helpers included.
  for (;;) {
    const deal = HELPERS[nextInt(stream, FUSION_RULES.piecesPerHelper)];
    if (!deal) return helpers;
    helpers.push(deal(games, stream));
  }
}

/** A shuffled bag with an equal share of each chosen game. */
function dealBag(games: readonly GameMode[], stream: RandomStream): FusionPiece[] {
  const bag = games.flatMap((game) => Array.from({ length: BAG_SHARE }, (_, i): FusionPiece => ({ game, tiles: KINDS[game].deal(i, stream) })));
  for (let i = bag.length - 1; i > 0; i--) {
    const j = nextInt(stream, i + 1);
    [bag[i], bag[j]] = [bag[j]!, bag[i]!];
  }
  return bag;
}

/** The pieces of the next bag, with helpers between them. Their own stream keeps them from changing the bags. */
export function dealPieces(games: readonly GameMode[], bagStream: RandomStream, helperStream: RandomStream): FusionPiece[] {
  return dealBag(games, bagStream).flatMap((piece) => [...dealHelpers(games, helperStream), piece]);
}

export function placed(piece: FusionPiece, x: number, y: number, rotation: number): PlacedTile[] {
  const { shape, turnedTile } = kindOf(piece);
  return shape(piece, rotation).map(([dx, dy], i) => ({ x: x + dx, y: y + dy, tile: turnedTile?.(piece.tiles[i]!, i, rotation) ?? piece.tiles[i]! }));
}

const isShown = (piece: FusionPiece) => (shape: PieceShape) => shape.game === piece.game;

/** A shifter's other shapes, the next one first. None for other pieces. */
function othersOf(piece: FusionPiece): PieceShape[] {
  const { shapes = [] } = piece;
  const shown = shapes.findIndex(isShown(piece));
  return [...shapes.slice(shown + 1), ...shapes.slice(0, Math.max(0, shown))];
}

/** The same shifter with its next shape. Null for a piece that can't change. */
export function shifted(piece: FusionPiece): FusionPiece | null {
  const [next] = othersOf(piece);
  return next ? { ...piece, ...next } : null;
}

/** A piece object never changes, and boards show the same ones for many frames. */
const PREVIEWS = new WeakMap<FusionPiece, PiecePreview>();

export function previewOf(piece: FusionPiece): PiecePreview {
  const known = PREVIEWS.get(piece);
  if (known) return known;
  const cells = placed(piece, 0, 0, 0);
  const left = Math.min(...cells.map(({ x }) => x));
  const low = Math.min(...cells.map(({ y }) => y));
  const preview: PiecePreview = {
    width: Math.max(...cells.map(({ x }) => x)) - left + 1,
    height: Math.max(...cells.map(({ y }) => y)) - low + 1,
    cells: cells.map(({ x, y, tile }) => ({ x: x - left, y: y - low, tile })),
    ...(piece.helper && { helper: piece.helper }),
    ...(piece.shapes && { becomes: othersOf(piece).map(previewOf) }),
  };
  PREVIEWS.set(piece, preview);
  return preview;
}
