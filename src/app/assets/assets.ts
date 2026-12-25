import type { BoardGame } from "../../core/gameModes";
import type { HelperKind } from "../../core/boardView";
import type { TrackName } from "../shared/songLists";

/**
 * The replaceable asset layer. Everything else asks for looks by tile id or role and never draws
 * shapes itself, so another set (images, generated art) can be passed in from app.ts instead.
 */
export type Color = readonly [red: number, green: number, blue: number, alpha: number];

export const cssColor = ([red, green, blue, alpha]: Color): string => `rgb(${[red, green, blue].map((part) => Math.round(part * 255)).join(" ")} / ${alpha})`;

/** Without how clear it is. */
export const hexColor = (color: Color): string => `#${color.slice(0, 3).map((part) => Math.round(part * 255).toString(16).padStart(2, "0")).join("")}`;

/** Every sound the app can ask for. */
export type SoundName =
  | "move"
  | "rotate"
  | "hold"
  | "hardDrop"
  | "lock"
  | "swap" // two panels
  | "gameSwap" // in Swap, to the next board
  | "swapWarning"
  | "clear"
  | "bigClear"
  | "perfectClear"
  | "garbage"
  | "raise"
  | "topOut"
  | "menuMove"
  | "menuConfirm";

/**
 * Plays one sound now into `output`. It may be synthesized or start a decoded audio file. `level`
 * is 0 normally and counts up through a combo.
 */
export type SoundSource = (context: BaseAudioContext, output: AudioNode, level: number) => void;

/** One track, played over and over. */
export interface MusicTrack {
  base: AudioBuffer;
  /** Fades in over `base` in danger, so it must be as long. Without it, `base` gets louder instead. */
  danger?: AudioBuffer;
}

/** Makes or loads a track. Asked once, when it is first needed. */
export type MusicSource = (context: BaseAudioContext) => Promise<MusicTrack>;

export interface BoardLook {
  frame: Color;
  fill: Color;
  hiddenRows: Color;
}

export interface AssetSet {
  /** Paints one tile into a size × size square at 0,0. */
  drawTile(context: CanvasRenderingContext2D, tile: number, size: number): void;
  /** Paints one row of an empty board over its fill, from 0,0. Every row looks the same. */
  drawRow(context: CanvasRenderingContext2D, game: BoardGame, columns: number, size: number): void;
  /** Paints what stands outside each corner of a board's frame. */
  drawCorner(context: CanvasRenderingContext2D, game: BoardGame, size: number): void;
  /** Paints what stands for a game in menus. */
  drawIcon(context: CanvasRenderingContext2D, game: BoardGame, size: number): void;
  /** Marks a tile that is about to clear, over the tile itself. */
  drawClearing(context: CanvasRenderingContext2D, size: number): void;
  /** Paints a cursor that covers cells side by side, into a rectangle at 0,0. */
  drawCursor(context: CanvasRenderingContext2D, width: number, height: number): void;
  /** Paints a tile for boards too small for its details, into a size × size square at 0,0: only what tells the games apart. */
  drawSmallTile(context: CanvasRenderingContext2D, tile: number, size: number): void;
  /** Whether a tile gets a base on a Fusion board, because it never falls although it isn't Tetra's: a virus. */
  isSolid(tile: number): boolean;
  /** That base, under the tile. */
  drawSolidBase(context: CanvasRenderingContext2D, size: number): void;
  /** Goes over each block of a helper piece. */
  drawHelperMark(context: CanvasRenderingContext2D, helper: HelperKind, size: number): void;
  /** Goes over each block of a piece on its way down through others. */
  drawSinking(context: CanvasRenderingContext2D, size: number): void;
  /** Goes over a block that is being crushed. */
  drawCrushed(context: CanvasRenderingContext2D, size: number): void;
  /** Goes over each block of a piece that is frozen in place. */
  drawFrozen(context: CanvasRenderingContext2D, size: number): void;
  /** Stands beside waiting garbage that lands at the next chance, in white. */
  drawLanding(context: CanvasRenderingContext2D, size: number): void;
  /** Whether equal tiles side by side are drawn joined, as blobs are. */
  joins(tile: number): boolean;
  /** The bridge between joined tiles: how thick, in cells, and whether four in a square are filled in the middle. */
  joint: { thickness: number; fillsSquares: boolean };
  /** A flat color per tile, for boards too small to show shapes. */
  tileColor(tile: number): Color;
  /** Whether a board of a single game shows plain `tileColor` squares where Fusion needs `drawSmallTile`. */
  flatSmallBoards: boolean;
  /** How clear a ghost is, from 0 to 1. */
  ghost: number;
  /** Each game's place, recognizable by its frame and fill from the largest board to the smallest. */
  boards: Record<BoardGame, BoardLook>;
  colors: {
    /** These four follow the theme (`withTheme`): around the boards, */
    background: Color;
    /** around meters, */
    frame: Color;
    /** boxes beside a board, and labels. */
    panel: Color;
    label: Color;
    notice: Color;
    /** Behind waiting garbage: still traveling, or landing at the next chance. */
    garbageOnTheWay: Color;
    garbageReady: Color;
    /** What is left of a limit, and the same when little is left. */
    meter: Color;
    meterLow: Color;
    /** The time left to extend a chain. */
    chain: Color;
    /** Around the board that a player here aims at, by the order of the players here. */
    targets: readonly Color[];
    /** Around the boards whose garbage waits for a player here. */
    attacker: Color;
  };
  /** With "{size}" for the pixels. `loadFonts` must be done before anything is drawn with it. */
  font: string;
  sounds: Record<SoundName, SoundSource>;
  music: Record<TrackName, MusicSource>;
}
