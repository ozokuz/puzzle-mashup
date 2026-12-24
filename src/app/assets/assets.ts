import type { GameMode } from "../../core/gameModes";

/**
 * The replaceable asset layer. Everything else asks for looks by tile id or role and never draws
 * shapes itself, so another set (images, generated art) can be passed in from app.ts instead.
 */
export type Color = readonly [red: number, green: number, blue: number, alpha: number];

export const cssColor = ([red, green, blue, alpha]: Color): string => `rgb(${[red, green, blue].map((part) => Math.round(part * 255)).join(" ")} / ${alpha})`;

/** Every sound the app can ask for. */
export type SoundName =
  | "move"
  | "rotate"
  | "hold"
  | "hardDrop"
  | "lock"
  | "swap"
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
  calm: AudioBuffer;
  /** Fades in over `calm` in danger, so it must be as long. Without it, `calm` gets louder instead. */
  danger?: AudioBuffer;
}

/** Makes or loads a track. Asked once, when it is first needed. */
export type MusicSource = (context: BaseAudioContext) => Promise<MusicTrack>;

export interface AssetSet {
  /** Paints one tile into a size × size square at 0,0. */
  drawTile(context: CanvasRenderingContext2D, tile: number, size: number): void;
  /** Marks a tile that is about to clear, over the tile itself. */
  drawClearing(context: CanvasRenderingContext2D, size: number): void;
  /** Paints a cursor that covers cells side by side, into a rectangle at 0,0. */
  drawCursor(context: CanvasRenderingContext2D, width: number, height: number): void;
  /** Whether equal tiles side by side are drawn joined, as blobs are. */
  joins(tile: number): boolean;
  /** A flat color per tile, for boards too small to show shapes. */
  tileColor(tile: number): Color;
  colors: {
    background: Color;
    boardFill: Color;
    boardGrid: Color;
    boardFrame: Color;
    hiddenRows: Color;
    panel: Color;
    label: Color;
    notice: Color;
    /** Behind waiting garbage: still traveling, or landing at the next chance. */
    garbageOnTheWay: Color;
    garbageReady: Color;
    /** Around the board that a player here aims at, by the order of the players here. */
    targets: readonly Color[];
    /** Around the boards whose garbage waits for a player here. */
    attacker: Color;
  };
  font: string;
  sounds: Record<SoundName, SoundSource>;
  music: Record<GameMode, MusicSource>;
}
