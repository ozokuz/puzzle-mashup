import type { PiecePreview, PlacedTile } from "../boardView";
import type { GameMode } from "../gameModes";
import { nextInt, type RandomStream } from "../random";
import { kicksFor } from "../tetra/tetraKicks";
import { TETRA_LETTERS, TETRA_PIECES } from "../tetra/tetraPieces";
import { Tile } from "../tiles";
import { FUSION_HEIGHT, FUSION_RULES, FUSION_VISIBLE_HEIGHT, FUSION_WIDTH } from "./fusionRules";

/** One piece of any chosen game. */
export interface FusionPiece {
  game: GameMode;
  /** One per cell, in the order of the piece's shape. */
  tiles: number[];
}

/** How a game's pieces look and turn. */
interface PieceKind {
  /** Cells from the piece's origin, in the order of its tiles. Rotation counts clockwise quarters. */
  shape(piece: FusionPiece, rotation: number): readonly (readonly [number, number])[];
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

const tetraPiece = (piece: FusionPiece) => TETRA_PIECES[piece.tiles[0]! - Tile.TetraI]!;

const KINDS: Partial<Record<GameMode, PieceKind>> = {
  tetra: {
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
    shape: (_, rotation) => [[0, 0], SATELLITE[rotation]!],
    spawn: () => ({ x: 3, y: FUSION_VISIBLE_HEIGHT }),
    kicks: (_, __, to) => [[0, 0], [-SATELLITE[to]![0], -SATELLITE[to]![1]]],
    quickTurn: true,
    deal: (stream) =>
      Array.from({ length: BAG_SHARE }, () => ({ game: "blob", tiles: [Tile.BlobRed + nextInt(stream, FUSION_RULES.colors), Tile.BlobRed + nextInt(stream, FUSION_RULES.colors)] })),
  },
};

export function kindOf({ game }: FusionPiece): PieceKind {
  const kind = KINDS[game];
  if (!kind) throw new Error(`Fusion has no ${game} pieces yet`);
  return kind;
}

/** A shuffled bag with an equal share of each chosen game. */
export function dealBag(games: readonly GameMode[], stream: RandomStream): FusionPiece[] {
  const bag = games.flatMap((game) => KINDS[game]!.deal(stream));
  for (let i = bag.length - 1; i > 0; i--) {
    const j = nextInt(stream, i + 1);
    [bag[i], bag[j]] = [bag[j]!, bag[i]!];
  }
  return bag;
}

export function placed(piece: FusionPiece, x: number, y: number, rotation: number): PlacedTile[] {
  return kindOf(piece).shape(piece, rotation).map(([dx, dy], i) => ({ x: x + dx, y: y + dy, tile: piece.tiles[i]! }));
}

export function previewOf(piece: FusionPiece): PiecePreview {
  const cells = placed(piece, 0, 0, 0);
  const left = Math.min(...cells.map(({ x }) => x));
  const low = Math.min(...cells.map(({ y }) => y));
  return {
    width: Math.max(...cells.map(({ x }) => x)) - left + 1,
    height: Math.max(...cells.map(({ y }) => y)) - low + 1,
    cells: cells.map(({ x, y, tile }) => ({ x: x - left, y: y - low, tile })),
  };
}
