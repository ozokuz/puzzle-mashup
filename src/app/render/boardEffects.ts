import type { BoardView, PlacedTile } from "../../core/boardView";
import type { MatchEvent } from "../../core/events";
import { clearFrames } from "../../core/panel/panelRules";
import { isPanel } from "../../core/panel/panelCells";
import { Tile } from "../../core/tiles";
import { CLEAR_FRAMES as TETRA_CLEAR_FRAMES } from "../../core/tetra/tetraRules";
import { isColoredBlob } from "../../core/blob/blobCells";
import { SWAP_MOTION_FRAMES } from "./swapMotion";

/** A tile that was crushed, still shown where that happened. */
export interface CrushedTile extends PlacedTile {
  /** 0 at first, 1 when it is gone. */
  progress: number;
}

/** A crushed tile that is back on the board. */
export interface ReturnedTile extends PlacedTile {
  /** How many came back below it in its column at the same time. */
  order: number;
  /** 0 at the top of the board, 1 once it has arrived. */
  fallen: number;
  /** Marks where it landed: 1 at first, fading to 0. */
  mark: number;
}

/** How a tile of the view differs from standing still in its cell. Lengths are in cells. */
export interface TileLook {
  across: number;
  up: number;
  width: number;
  height: number;
  /** 0 as usual, 1 all white, or for a Capsule tile all in its own color. */
  white: number;
  alpha: number;
  /** How far the bridges to its equal neighbors have grown, up to 1. */
  joined: number;
  /** It is about to clear, and shows that itself when the time comes. */
  clears: boolean;
}

/** A tile that has cleared already and shrinks away. */
export interface GoneTile extends PlacedTile {
  /** Its size and strength, from 1 to 0. */
  size: number;
  white: number;
}

/** What a hard drop leaves behind for a moment. */
export interface DropTrail {
  /** Per column of the piece, the row above it. */
  columns: readonly { x: number; top: number }[];
  /** How many rows up the trail reaches. */
  rows: number;
  /** The piece's lowest row. */
  bottom: number;
  /** From 1 to 0. */
  trail: number;
  line: number;
}

/** What one board shows for a moment besides its view. */
export interface BoardEffects {
  crushed: readonly CrushedTile[];
  returned: readonly ReturnedTile[];
  /** By index into the view's cells. All others stand still. */
  looks: ReadonlyMap<number, TileLook>;
  gone: readonly GoneTile[];
  drop: DropTrail | null;
  /** How far the board is below its place, in cells. */
  shake: number;
}

/** How a board is shown. */
export interface EffectOptions {
  /** Options → Effects: Reduced. */
  isReduced: boolean;
  /** Too small to animate. Only what Fusion crushes and brings back shows. */
  isSmall: boolean;
  /** Somebody at this computer plays it. */
  isHere: boolean;
}

export const NO_EFFECTS: BoardEffects = { crushed: [], returned: [], looks: new Map(), gone: [], drop: null, shake: 0 };

const CRUSH_FRAMES = 20;
/** Shorter than the board's pause before it clears anything, so that everything has arrived by then. */
const RETURN_FRAMES = 14;
const MARK_FRAMES = 30;

/** Before anything falls after a clear in Capsule, as in Panel. */
const HOVER_FRAMES = 9;
/** What is about to clear flashes for at least this long. Whatever falls first is faster if it has to be. */
const LEAST_FLASH_FRAMES = 8;
/** Between the last landing and the flashes, where blobs spring. */
const SPRING_LEAD = 4;
const SPRING_FRAMES = 13;
/** How much flatter a tile gets at most when it lands. */
const BLOB_SPRING = 0.26;
const PANEL_SPRING = 0.17;
/** Bridges between blobs begin this long after the landing, and grow for so long. */
const JOIN_LEAD = 2;
const JOIN_FRAMES = 7;
/** For so many frames after a swap both panels are still on their way. The rules hold them for a little longer. */
const SLIDE_FRAMES = 2;

/** An opponent's board online can be a little late with a clear. Meanwhile it keeps its last look. */
const LATE_FRAMES = 15;

const BLOB_FLASHES = 5;
const FLASHES = 2;
const FLASH_WHITE = 0.8;
const FLASH_DIM = 0.12;
/** How white a clear gets in Reduced. */
const REDUCED_WHITE = 0.75;
const SHRINK_FRAMES = 7;

/** In Tetra's clear delay, what is above the rows drops at the end. */
const ROWS_DROP_FRAMES = 4;
const ROWS_WHITE_FRAMES = 6;

const PANEL_FLASH_FRAMES = 8;
/** The first panel of a clear pops now, and each next one so much later. The rules' wait grows as much per panel, so all are gone before it is over. */
const PANEL_POP_START = 16;
const PANEL_POP_GAP = 4;
const PANEL_POP_FRAMES = 5;

const TRAIL_FRAMES = 10;
const TRAIL_ROWS = 4;
const LINE_FRAMES = 8;
const SHAKE_FRAMES = 6;
/** Only a nudge: one or two pixels at the usual sizes. */
const SHAKE_DOWN = 1 / 20;

/** Nothing takes longer. A clear of a whole Panel board would take the most. */
const LONGEST = 320;
/** The same for falling, springing and joining. */
const LONGEST_MOTION = 64;

const part = (value: number) => Math.max(0, Math.min(1, value));
/** The age of a wait of `frames`, held at its end while the board is late. Null once it can't be that wait any more. */
const ageWithin = (age: number, frames: number) => (age < frames + LATE_FRAMES ? Math.min(age, frames - 1) : null);
const keyOf = (x: number, y: number) => y * 256 + x;

/** What fell at one moment, and the wait of the board that began then. */
interface Fall {
  frame: number;
  /** 0 if the board doesn't wait. */
  frames: number;
  clears: boolean;
  afterClear: boolean;
  afterSwap: boolean;
  /** In rows. */
  longest: number;
  /** The wait to clear that this one took over from before it was done, as after another swap in Fusion. Its flashes go on. */
  earlier: Fall | null;
}

/** A tile on its way to its cell, or springing there. */
interface Motion extends PlacedTile {
  frame: number;
  /** How many rows it falls. */
  rows: number;
  /** Null for one that hasn't fallen. */
  fall: Fall | null;
  /** How many columns to the right it came from, in a swap. */
  across: number;
  landed: boolean;
}

interface PanelClear {
  frame: number;
  /** In the order in which they pop. */
  cells: PlacedTile[];
}

interface Drop {
  frame: number;
  columns: { x: number; top: number }[];
  rows: number;
  bottom: number;
  /** Only a Tetra piece leaves a trail and a line. */
  isTetra: boolean;
}

/** Everything that goes on on one board. */
class BoardTimeline {
  private crushed: { frame: number; cells: PlacedTile[] }[] = [];
  /** `clearsIn` is the wait to clear that begins with it. */
  private returned: { frame: number; cells: PlacedTile[]; clearsIn: number | null }[] = [];
  private motions = new Map<number, Motion>();
  /** The latest wait of a board that settles. */
  private fall: Fall | null = null;
  private rowsFull: number | null = null;
  private panelClears: PanelClear[] = [];
  private gone: { frame: number; cells: PlacedTile[] }[] = [];
  private drop: Drop | null = null;

  forget(frame: number): void {
    const isRecent = (own: { frame: number }) => frame - own.frame < LONGEST;
    this.crushed = this.crushed.filter(isRecent);
    this.returned = this.returned.filter(isRecent);
    this.panelClears = this.panelClears.filter(isRecent);
    this.gone = this.gone.filter(isRecent);
    for (const [key, motion] of this.motions) if (frame - motion.frame >= LONGEST_MOTION) this.motions.delete(key);
    if (this.fall && !isRecent(this.fall)) this.fall = null;
    if (this.drop && !isRecent(this.drop)) this.drop = null;
    if (this.rowsFull !== null && frame - this.rowsFull >= LONGEST) this.rowsFull = null;
  }

  add(event: MatchEvent, frame: number): void {
    switch (event.type) {
      case "piecesCrushed":
        this.crushed.push({ frame, cells: event.cells });
        break;
      case "piecesReturned":
        this.returned.push({ frame, cells: event.cells, clearsIn: null });
        break;
      case "tilesSettled":
        this.settle(event, frame);
        break;
      case "linesCleared":
        this.rowsFull = frame;
        break;
      case "panelsLanded":
        for (const cell of event.cells) this.move({ ...cell, frame, rows: 0, fall: null, across: 0, landed: true });
        break;
      case "panelsSwapped":
        event.tiles.forEach((tile, i) => {
          const x = event.x + i;
          this.motions.delete(keyOf(x, event.y));
          if (tile !== 0) this.move({ x, y: event.y, tile, frame, rows: 0, fall: null, across: i === 0 ? 1 : -1, landed: false });
        });
        break;
      case "panelsCleared":
        this.panelClears.push({ frame, cells: [...event.cells].sort((a, b) => b.y - a.y || a.x - b.x) });
        break;
      case "hardDropped": {
        const columns = [...Map.groupBy(event.cells, ({ x }) => x)].map(([x, cells]) => ({ x, top: Math.max(...cells.map(({ y }) => y)) + 1 }));
        this.drop = { frame, columns, rows: event.rows, bottom: Math.min(...event.cells.map(({ y }) => y)), isTetra: event.cells.some(({ tile }) => tile >= Tile.TetraI && tile <= Tile.TetraZ) };
        break;
      }
      case "stackMovedUp":
        this.moveUp(event.rows);
        break;
    }
  }

  private move(motion: Motion): void {
    this.motions.set(keyOf(motion.x, motion.y), motion);
  }

  private settle({ frames, clears, fell, gone }: Extract<MatchEvent, { type: "tilesSettled" }>, frame: number): void {
    const before = fell.map(({ x, from }) => this.motions.get(keyOf(x, from)));
    const across = before.map((motion) => (motion?.frame === frame ? motion.across : 0));
    const longest = Math.max(0, ...fell.map(({ y, from }) => from - y));
    const earlier = this.fall?.clears && gone.length === 0 && frame - this.fall.frame < this.fall.frames ? this.fall : null;
    const fall: Fall = { frame, frames, clears, afterClear: gone.length > 0, afterSwap: across.some((columns) => columns !== 0), longest, earlier };
    for (const { x, from } of fell) this.motions.delete(keyOf(x, from));
    fell.forEach(({ x, y, tile, from }, i) => this.move({ x, y, tile, frame, rows: from - y, fall, across: across[i]!, landed: true }));
    if (clears) this.takeAlong(fall);
    this.fall = fall;
    if (gone.length > 0) this.gone.push({ frame, cells: gone });
    for (const own of this.returned) if (own.frame === frame) own.clearsIn = clears ? frames : null;
  }

  /** What still falls from before has to be there in time as well. */
  private takeAlong(fall: Fall): void {
    for (const motion of [...this.motions.values()]) {
      const { fall: own, rows, frame } = motion;
      if (!own || own === fall || own.frames > 0) continue;
      const left = Math.min(rows, (own.afterSwap ? SLIDE_FRAMES : 0) + rows - (fall.frame - frame));
      if (left <= 0) continue;
      this.move({ ...motion, frame: fall.frame, rows: left, fall, across: 0 });
      fall.longest = Math.max(fall.longest, left);
    }
  }

  private moveUp(rows: number): void {
    const up = <T extends PlacedTile>(cell: T): T => ({ ...cell, y: cell.y + rows });
    const upAll = <T extends { cells: PlacedTile[] }>(own: T): T => ({ ...own, cells: own.cells.map(up) });
    this.crushed = this.crushed.map(upAll);
    this.returned = this.returned.map(upAll);
    this.panelClears = this.panelClears.map(upAll);
    this.gone = this.gone.map(upAll);
    const motions = [...this.motions.values()];
    this.motions.clear();
    for (const motion of motions) this.move(up(motion));
    if (this.drop) this.drop = { ...this.drop, bottom: this.drop.bottom + rows, columns: this.drop.columns.map(({ x, top }) => ({ x, top: top + rows })) };
  }

  at(frame: number, view: BoardView, options: EffectOptions): BoardEffects {
    const crushed = this.crushed.flatMap(({ cells, frame: from }) =>
      frame - from < CRUSH_FRAMES ? cells.map((cell) => ({ ...cell, progress: part((frame - from) / CRUSH_FRAMES) })) : []);
    const returned = this.returned.flatMap(({ cells, frame: from, clearsIn }) => {
      const age = frame - from;
      const fallFrames = returnFrames(options.isSmall ? null : clearsIn);
      if (age >= fallFrames + MARK_FRAMES) return [];
      return cells.map((cell) => ({
        ...cell,
        order: cells.filter(({ x, y }) => x === cell.x && y < cell.y).length,
        fallen: part(age / fallFrames),
        mark: part(1 - (age - fallFrames) / MARK_FRAMES),
      }));
    });
    if (options.isSmall) return crushed.length + returned.length > 0 ? { ...NO_EFFECTS, crushed, returned } : NO_EFFECTS;
    const { isReduced } = options;
    const looks = new Map<number, TileLook>();
    // A tile that has changed since is drawn as it is now.
    const change = ({ x, y, tile }: PlacedTile, changes: Partial<TileLook>) => {
      const at = y * view.width + x;
      if (view.cells[at] !== tile) return;
      looks.set(at, { across: 0, up: 0, width: 1, height: 1, white: 0, alpha: 1, joined: 1, clears: false, ...looks.get(at), ...changes });
    };
    for (const motion of this.motions.values()) {
      const look = motionLook(motion, frame, view, isReduced);
      if (look) change(motion, look);
    }
    const isOnItsWay = ({ x, y }: PlacedTile) => {
      const look = looks.get(y * view.width + x);
      return look !== undefined && (look.up > 0 || look.across !== 0);
    };
    this.clearingLooks(frame, view, isReduced, isOnItsWay, (cell, changes) => change(cell, { ...changes, clears: true }));
    return {
      crushed,
      returned,
      looks,
      gone: this.gone.flatMap(({ cells, frame: from }) => {
        const size = 1 - (frame - from) / SHRINK_FRAMES;
        return size > 0 ? cells.map((cell) => ({ ...cell, size, white: isReduced ? REDUCED_WHITE : 1 })) : [];
      }),
      drop: this.drop?.isTetra && !isReduced && frame - this.drop.frame < TRAIL_FRAMES ? dropTrail(this.drop, frame) : null,
      shake: options.isHere && !isReduced ? shake(this.drop, frame) : NO_EFFECTS.shake,
    };
  }

  /** How far a clear is with its flashes, up to 1. Those of a wait that this one took over from count. Null before the first. */
  private clearProgress(fall: Fall, age: number, view: BoardView): number | null {
    const returned = this.returned.find((own) => own.frame === fall.frame);
    const landed = Math.max(returned ? returnFrames(returned.clearsIn) : 0, lastLanding(fall, view));
    const from = Math.min(landed + (view.gameMode === "capsule" ? 0 : SPRING_LEAD), fall.frames - LEAST_FLASH_FRAMES);
    const before = fall.earlier ? this.clearProgress(fall.earlier, fall.frame - fall.earlier.frame, view) : null;
    if (age < from) return before;
    return (before ?? 0) + (1 - (before ?? 0)) * ((age - from) / (fall.frames - from));
  }

  /** The view says what clears. This says since when, and so how it looks now. */
  private clearingLooks(frame: number, view: BoardView, isReduced: boolean, isOnItsWay: (cell: PlacedTile) => boolean, change: (cell: PlacedTile, changes: Partial<TileLook>) => void): void {
    if (view.clearing.length === 0) return;
    const { gameMode } = view;
    if (gameMode === "tetra") {
      const age = this.rowsFull === null ? null : ageWithin(frame - this.rowsFull, TETRA_CLEAR_FRAMES);
      if (age !== null) rowLooks(age, view, isReduced, change);
      return;
    }
    if (gameMode === "panel") {
      const clearing = new Set(view.clearing.map(({ x, y }) => keyOf(x, y)));
      /** The newest clear of a cell counts. */
      const latest = new Map<number, [cell: PlacedTile, look: Partial<TileLook>]>();
      for (const { frame: from, cells } of this.panelClears) {
        const age = ageWithin(frame - from, clearFrames(cells.length));
        if (age === null) continue;
        cells.forEach((cell, i) => {
          const key = keyOf(cell.x, cell.y);
          if (clearing.has(key)) latest.set(key, [cell, panelClearLook(age, PANEL_POP_START + i * PANEL_POP_GAP, isReduced)]);
        });
      }
      for (const [cell, look] of latest.values()) change(cell, look);
      return;
    }
    const { fall } = this;
    const age = fall?.clears ? ageWithin(frame - fall.frame, fall.frames) : null;
    if (!fall || age === null) return;
    const progress = this.clearProgress(fall, age, view);
    const look = progress === null ? {} : isReduced ? { white: REDUCED_WHITE * progress } : flash(progress, gameMode === "blob" ? BLOB_FLASHES : FLASHES);
    for (const cell of view.clearing) change(cell, isOnItsWay(cell) ? {} : look);
  }
}

/** How long crushed tiles take to come back in, if the board clears something `clearsIn` frames later. */
const returnFrames = (clearsIn: number | null) => (clearsIn === null ? RETURN_FRAMES : Math.min(RETURN_FRAMES, clearsIn - LEAST_FLASH_FRAMES));

/** Half of each flash is bright, and in the other half the tile is nearly gone. */
function flash(progress: number, times: number): Partial<TileLook> {
  return (progress * times) % 1 < 0.5 ? { white: FLASH_WHITE } : { alpha: FLASH_DIM };
}

/** Frames before anything starts to fall. */
function wait({ afterClear, afterSwap }: Fall, { gameMode }: BoardView): number {
  return (afterClear && gameMode === "capsule" ? HOVER_FRAMES : 0) + (afterSwap ? SLIDE_FRAMES : 0);
}

/** One row per frame, or as much faster as it takes to be there in time. Returns how much shorter everything takes. */
function haste(fall: Fall, view: BoardView): number {
  if (fall.frames === 0 || fall.longest === 0) return 1;
  return Math.min(1, (fall.frames - (fall.clears ? LEAST_FLASH_FRAMES : 0)) / (wait(fall, view) + fall.longest));
}

const lastLanding = (fall: Fall, view: BoardView) => (fall.longest === 0 ? 0 : (wait(fall, view) + fall.longest) * haste(fall, view));

/** Null once it lies still. */
function motionLook({ tile, frame: from, rows, fall, across, landed }: Motion, frame: number, view: BoardView, isReduced: boolean): Partial<TileLook> | null {
  const age = frame - from;
  const slide = across === 0 ? 0 : across * (1 - part((age + 1) / (SLIDE_FRAMES + 1))) ** 2;
  const short = fall ? haste(fall, view) : 1;
  const lands = rows === 0 || !fall ? 0 : wait(fall, view) + rows;
  const up = Math.max(0, Math.min(rows, lands - age / short));
  const joinsFrom = (across === 0 ? lands * short : Math.max(lands * short, SLIDE_FRAMES)) + JOIN_LEAD;
  if (up > 0 || slide !== 0) return { across: slide, up, joined: 0 };
  const since = age - lands * short;
  if (since > SPRING_FRAMES && age > joinsFrom + JOIN_FRAMES) return null;
  return { joined: part((age - joinsFrom) / JOIN_FRAMES), ...(landed && !isReduced ? spring(tile, since) : {}) };
}

/** Flatter and narrower by turns, and never larger than its cell. */
function spring(tile: number, since: number): Partial<TileLook> {
  const most = isColoredBlob(tile) ? BLOB_SPRING : isPanel(tile) ? PANEL_SPRING : 0;
  if (most === 0 || since > SPRING_FRAMES) return {};
  const wave = Math.cos((since / SPRING_FRAMES) * Math.PI * 3) * Math.exp(-since / 5);
  return wave > 0 ? { height: 1 - most * wave } : { width: 1 + most * 0.8 * wave };
}

/** Full rows turn white and are gone when the rest drops. */
function rowLooks(age: number, view: BoardView, isReduced: boolean, change: (cell: PlacedTile, changes: Partial<TileLook>) => void): void {
  const whiteFrames = TETRA_CLEAR_FRAMES - ROWS_DROP_FRAMES;
  const rows = [...new Set(view.clearing.map(({ y }) => y))];
  if (age < whiteFrames) {
    const white = isReduced ? (REDUCED_WHITE * age) / whiteFrames : 0.35 + 0.6 * part(age / ROWS_WHITE_FRAMES);
    for (const cell of view.clearing) change(cell, { white });
    return;
  }
  const dropped = (age - whiteFrames) / ROWS_DROP_FRAMES;
  for (const cell of view.clearing) change(cell, { alpha: 0 });
  view.cells.forEach((tile, at) => {
    const y = Math.floor(at / view.width);
    const below = rows.filter((row) => row < y).length;
    if (tile !== 0 && below > 0 && !rows.includes(y)) change({ x: at % view.width, y, tile }, { up: -below * dropped });
  });
}

function panelClearLook(age: number, popsAt: number, isReduced: boolean): Partial<TileLook> {
  const size = part(1 - (age - popsAt) / PANEL_POP_FRAMES);
  const full = age < PANEL_FLASH_FRAMES ? Math.max(0.2, 0.9 * (1 - age / PANEL_FLASH_FRAMES)) : age > popsAt ? FLASH_WHITE : 0.2;
  const white = isReduced ? REDUCED_WHITE * part(age / PANEL_POP_START) : full;
  return size === 1 ? { white } : { white, width: size, height: size, up: (1 - size) / 2, alpha: size };
}

function dropTrail({ frame: from, columns, rows, bottom }: Drop, frame: number): DropTrail {
  const age = frame - from;
  return { columns, bottom, rows: Math.min(TRAIL_ROWS, rows), trail: 1 - age / TRAIL_FRAMES, line: part(1 - age / LINE_FRAMES) };
}

/** The board gives way and comes back. */
const shake = (drop: Drop | null, frame: number) => (drop ? SHAKE_DOWN * part(1 - (frame - drop.frame) / SHAKE_FRAMES) : 0);

/**
 * Turns events into short animations. They only follow what the rules have already done, and end with the board as its
 * view has it. Ages in match frames, so pausing holds them.
 */
export class EffectTimeline {
  /** Per seat, by board. Only Swap has more than one. */
  private readonly seats = new Map<number, Map<number, BoardTimeline>>();
  /** Per seat, the frame of its last swap to another board. */
  private readonly swaps = new Map<number, number>();

  add(events: readonly MatchEvent[], frame: number): void {
    for (const boards of this.seats.values()) for (const board of boards.values()) board.forget(frame);
    for (const event of events) {
      if (event.type === "roundOver" || !("seat" in event)) continue;
      if (event.type === "swapped") this.swaps.set(event.seat, frame);
      const boards = this.seats.get(event.seat) ?? new Map<number, BoardTimeline>();
      this.seats.set(event.seat, boards);
      const index = ("board" in event ? event.board : undefined) ?? 0;
      const board = boards.get(index) ?? new BoardTimeline();
      boards.set(index, board);
      board.add(event, frame);
    }
    // No more frames come for these, so they show at once how it ended.
    for (const event of events) {
      if (event.type === "toppedOut") for (const own of [this.seats, this.swaps]) own.delete(event.seat);
      if (event.type === "roundOver") for (const own of [this.seats, this.swaps]) own.clear();
    }
  }

  /** The part of the time for a swap's motion that has passed for a seat, some of it on the swap's own frame. 1 once its boards are in their places. */
  swapProgress(frame: number, seat: number): number {
    return part((frame + 1 - (this.swaps.get(seat) ?? -Infinity)) / SWAP_MOTION_FRAMES);
  }

  /** `board` is its place in the player's order in Swap, and 0 without. `view` is the board as it is on `frame`. */
  at(frame: number, seat: number, board: number, view: BoardView, options: EffectOptions): BoardEffects {
    return this.seats.get(seat)?.get(board)?.at(frame, view, options) ?? NO_EFFECTS;
  }
}
