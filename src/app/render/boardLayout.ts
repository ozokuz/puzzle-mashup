/** Where every board goes and how large, for the whole match screen (GDD 7). Callers pass sizes on and place nothing themselves. */

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BoardSize {
  /** In cells, hidden rows included. */
  width: number;
  height: number;
}

/** What a seat has to show: its board, and in Swap the size of that one and of the player's others, the next one first. */
export interface SeatBoards extends BoardSize {
  others?: readonly BoardSize[];
}

/** In Swap, what stands above or beside a board: how long until the swap, the combo, and the other boards. */
export interface SwapPlace {
  clock: Box;
  /** Null where only the clock is shown. */
  combo: Box | null;
  /** One per other board, the next one first. The place of the name above it, and the board's own as in `BoardPlace`. */
  others: { name: Box; x: number; y: number; cell: number }[];
}

export interface BoardPlace {
  /** The board's top left corner, hidden rows included, and the pixels per cell. */
  x: number;
  y: number;
  cell: number;
  /** Whether next, hold, streaks and waiting garbage are drawn beside it. There is room for them. */
  hasSides: boolean;
  /** Everything of this seat stays inside, its caption too. */
  slot: Box;
  /** Where the name and score go. Null if no captions were asked for, or if there is no room to read one. */
  caption: Box | null;
  /** Where the round's numbers go, under the board. Null for everyone who isn't here, if none were asked for, or without room. */
  stats: Box | null;
  /** What is left of the slot for the board and its sides, which stand in the middle of it. */
  room: Box;
  /** Null outside Swap, and where there is no room. The clock runs alike for everyone, so one of them is enough. */
  swap: SwapPlace | null;
}

export interface LayoutRequest {
  width: number;
  height: number;
  /** One per seat. In Swap, a slot stays where it is whichever of the seat's boards is active. */
  boards: readonly SeatBoards[];
  /** The seats that people at this computer play. They get the large area. */
  local: readonly number[];
  captions: boolean;
  /** Whether local players have numbers under their boards. */
  stats?: boolean;
  /** How large text is, from `interfaceScale`. What holds text, and the limits for it, are made as much larger or smaller. */
  scale?: number;
  /** Opponents who matter most now, which get more of the grid (GDD 7). Nobody changes places for it. */
  enlarged?: ReadonlySet<number>;
}

/** Width of each column beside a board, in cells. */
export const SIDE_CELLS = 5;
// All pixels here are at a scale of 1.
/** Slots from this height on have the large caption and margin. */
const TALL_SLOT = 480;
/** And from this width on. In a narrower one, a large name would be cut off. */
const WIDE_SLOT = 260;
/** Slots under this height or width have no caption. */
const CAPTION_SLOT = 70;
/** The opponents' share of the width that they are never denied when they need it to be seen. */
const FAIR_SHARE = 0.55;
/** Opponents' boards are at least this large beside a local one, if the fair share allows it. */
const LEAST_RATIO = 0.5;
/** And at most this large, so that the own board stays the largest. */
const MOST_RATIO = 0.8;
/** Pixels an opponent's board gets, again if the fair share allows it, however small the local boards are. */
const LEAST_SIZE = 150;
const SHARE_STEP = 8;
/** How much more of the grid an enlarged board tries to get, best first. */
const ENLARGEMENTS = [2, 1.8, 1.6, 1.4, 1.2];
/** What the other opponents keep of their size at least. Nobody goes under 1 pixel per cell. */
const LEAST_KEPT = 0.6;
/** And this much width in pixels, if they had it, so that their names aren't cut off. */
const NAME_WIDTH = 90;
/** Their size where the enlarged boards can't grow. */
const SHRUNK = 0.75;

/** The part of a slot's height or width that Swap's clock, combo and other boards get. */
const SWAP_ABOVE = 0.2;
const SWAP_BESIDE = 0.2;
/** Those above a board spread no wider than this many times their height. */
const SWAP_SPREAD = 6;
/** Height of the clock where no board has one beside it. */
const CLOCK_HEIGHT = 30;
const LEAST_CLOCK_HEIGHT = 26;
/** Of the names above Swap's other boards, where a third of the room allows it. */
const LEAST_NAME_HEIGHT = 15;

/** Between the numbers under a board and the board, for its frame. */
const STATS_GAP = 4;
/** How far the studs at a board's corners reach under it, in cells. */
const STUD_CELLS = 0.6;

type SwapSide = "above" | "beside";

interface Grid {
  columns: number;
  rows: number;
  hasSides: boolean;
  /** Where every board has its Swap part. Null without one. */
  swapSide: SwapSide | null;
  /** Room for numbers is kept under every board. */
  hasStats: boolean;
  scale: number;
  /** The height in pixels of the smallest board. */
  size: number;
}

/** One place per seat. The same request always gives the same places. */
export function placeBoards({ width, height, boards, local, captions, stats = false, scale = 1, enlarged = new Set() }: LayoutRequest): BoardPlace[] {
  const places: BoardPlace[] = [];
  const all = boards.map((_, seat) => seat);
  const own = all.filter((seat) => local.includes(seat));
  const opponents = all.filter((seat) => !local.includes(seat));
  const put = (seats: readonly number[], area: Box, grid: Grid) =>
    putGrid(seats, area, grid, boards, captions).forEach((place, i) => (places[seats[i]!] = local.includes(seats[i]!) ? place : { ...place, stats: null }));
  const bestFor = (seats: readonly number[], areaWidth: number, sides: "always" | "ifRoom", areaHeight = height) =>
    bestGrid(seats.map((seat) => boards[seat]!), areaWidth, areaHeight, captions, sides, stats && seats.some((seat) => local.includes(seat)), scale);

  // Two players look at each other as equals, and without a player here nobody is more important.
  if (boards.length <= 2 || opponents.length === 0) put(all, { x: 0, y: 0, width, height }, bestFor(all, width, "always"));
  else if (own.length === 0) {
    const grid = bestFor(all, width, "ifRoom");
    if (grid.hasSides || !boards[0]!.others) put(all, { x: 0, y: 0, width, height }, grid);
    else {
      // Whoever only watches still sees when everyone swaps.
      const clock = Math.max(LEAST_CLOCK_HEIGHT, CLOCK_HEIGHT * scale);
      const area = { x: 0, y: clock, width, height: height - clock };
      put(all, area, bestFor(all, width, "ifRoom", area.height));
      places[0] = { ...places[0]!, swap: places[0]!.swap ?? { clock: { x: width * 0.3, y: 4, width: width * 0.4, height: clock - 4 }, combo: null, others: [] } };
    }
  }
  else {
    const fair = bestFor(opponents, width * FAIR_SHARE, "ifRoom").size;
    let best: { ownGrid: Grid; grid: Grid; ownWidth: number } | null = null;
    // From the widest area for local players down, so that of equal sizes the one that leaves opponents most wins.
    for (let ownWidth = width - SHARE_STEP; ownWidth >= width * (1 - FAIR_SHARE) - SHARE_STEP; ownWidth -= SHARE_STEP) {
      const ownGrid = bestFor(own, ownWidth, "always");
      const grid = bestFor(opponents, width - ownWidth, "ifRoom");
      const isLast = ownWidth - SHARE_STEP < width * (1 - FAIR_SHARE) - SHARE_STEP;
      if (grid.size < Math.min(fair, Math.max(LEAST_SIZE * scale, ownGrid.size * LEAST_RATIO)) && !(isLast && !best)) continue;
      if (!best || ownGrid.size >= best.ownGrid.size) best = { ownGrid, grid, ownWidth };
    }
    const { ownGrid, grid, ownWidth } = best!;
    put(own, { x: 0, y: 0, width: ownWidth, height }, ownGrid);
    const area = { x: ownWidth, y: 0, width: width - ownWidth, height };
    const stand = (factor: number) =>
      putGrid(opponents, area, grid, boards, captions, { factor, seats: enlarged, most: ownGrid.size * MOST_RATIO, mostEnlarged: ownGrid.size });
    enlarge(stand, NAME_WIDTH * Math.max(1, scale), opponents.map((seat) => enlarged.has(seat)), opponents.map((seat) => boards[seat]!)).forEach((place, i) => (places[opponents[i]!] = place));
  }
  return places;
}

/**
 * The largest enlargement that shows: every enlarged board grows, and all others keep most of their size and their
 * captions. Where the grid has no room for that, the others shrink in their places instead. If everyone or nobody is
 * enlarged, all stay as they are.
 */
function enlarge(stand: (factor: number) => BoardPlace[], nameWidth: number, isEnlarged: readonly boolean[], boards: readonly BoardSize[]): BoardPlace[] {
  const equal = stand(1);
  if (isEnlarged.every((is) => is === isEnlarged[0])) return equal;
  for (const factor of ENLARGEMENTS) {
    // A neighbor in a higher row has room to grow as well, but then the enlarged board wouldn't stand out.
    const places = stand(factor).map((place, i) => (isEnlarged[i] || place.cell <= equal[i]!.cell ? place : inRoom(place, boards[i]!, equal[i]!.cell)));
    const isFine = places.every((place, i) => {
      const before = equal[i]!;
      if (before.caption && (!place.caption || place.slot.width < Math.min(before.slot.width, nameWidth))) return false;
      return isEnlarged[i] ? place.cell > before.cell : place.cell >= Math.max(1, Math.ceil(before.cell * LEAST_KEPT));
    });
    if (isFine) return places;
  }
  return equal.map((place, i) => (isEnlarged[i] ? place : inRoom(place, boards[i]!, Math.max(1, Math.floor(place.cell * SHRUNK)))));
}

export type Direction = "up" | "down" | "left" | "right";

/** The seat whose place is at this point, or -1. */
export function seatAt(places: readonly BoardPlace[], x: number, y: number): number {
  return places.findIndex(({ slot }) => x >= slot.x && x < slot.x + slot.width && y >= slot.y && y < slot.y + slot.height);
}

/**
 * The next of these seats in a direction, or -1. That is the nearest one level with `from`, or else the nearest one
 * that lies that way at all, so that every seat can be reached.
 */
export function seatBeside(places: readonly BoardPlace[], from: number, direction: Direction, among: readonly number[]): number {
  const isSideways = direction === "left" || direction === "right";
  const sign = direction === "left" || direction === "up" ? -1 : 1;
  const middle = ({ slot }: BoardPlace) => {
    const [x, y] = [slot.x + slot.width / 2, slot.y + slot.height / 2];
    return isSideways ? { along: x * sign, across: y } : { along: y * sign, across: x };
  };
  const start = middle(places[from]!);
  let best = { seat: -1, isLevel: false, distance: Infinity };
  for (const seat of among) {
    const place = places[seat]!;
    const { along, across } = middle(place);
    const ahead = along - start.along;
    if (seat === from || ahead <= 0.5) continue;
    const aside = Math.abs(across - start.across);
    const isLevel = aside < (isSideways ? place.slot.height : place.slot.width) / 2;
    const distance = ahead + aside;
    if (isLevel === best.isLevel ? distance < best.distance : isLevel) best = { seat, isLevel, distance };
  }
  return best.seat;
}

type Size = Pick<Box, "width" | "height">;

/** The heights for captions and numbers never go under what the smallest text needs. */
function captionHeight(slot: Size, captions: boolean, scale: number): number {
  if (!captions || !hasRoomForText(slot, scale)) return 0;
  if (slot.height >= TALL_SLOT * scale && slot.width >= WIDE_SLOT * scale) return Math.round(48 * scale);
  return Math.max(16, Math.round((slot.height >= 200 * scale ? 26 : 16) * scale));
}

function statsHeight(slot: Size, scale: number): number {
  if (!hasRoomForText(slot, scale)) return 0;
  return Math.max(17, Math.round((slot.height >= TALL_SLOT * scale ? 24 : slot.height >= 200 * scale ? 16 : 13) * scale));
}

const hasRoomForText = ({ width, height }: Size, scale: number) => Math.min(width, height) >= CAPTION_SLOT * Math.max(1, scale);

function marginOf(slot: Size, hasSides: boolean, scale: number): number {
  const at = slot.height / scale;
  return Math.round((at >= TALL_SLOT ? (hasSides ? 24 : 12) : at >= 200 ? 8 : at >= CAPTION_SLOT ? 4 : 2) * scale);
}

/** How a slot is divided: its caption, Swap's part, and the room for the board and its sides. */
function divide(slot: Box, { hasSides, swapSide, hasStats, scale }: Omit<Grid, "columns" | "rows" | "size">, captions: boolean): { caption: Box | null; swap: Box | null; stats: Box | null; room: Box } {
  const captioned = captionHeight(slot, captions, scale);
  const margin = marginOf(slot, hasSides, scale);
  const statsLine = hasStats ? statsHeight(slot, scale) : 0;
  // They stand in the lower margin, and take more only as far as that isn't enough.
  const below = statsLine > 0 ? Math.max(margin, statsLine + STATS_GAP * 2) : margin;
  const inner: Box = { x: slot.x + margin, y: slot.y + captioned + margin, width: slot.width - margin * 2, height: slot.height - captioned - margin - below };
  const stats = statsLine > 0 ? { ...inner, y: slot.y + slot.height - statsLine - STATS_GAP / 2, height: statsLine } : null;
  const caption = captioned > 0 ? { ...slot, height: captioned } : null;
  if (!swapSide) return { caption, swap: null, stats, room: inner };
  if (swapSide === "above") {
    const height = Math.round(inner.height * SWAP_ABOVE);
    const width = Math.min(inner.width, height * SWAP_SPREAD);
    const gap = Math.round(height * 0.08);
    return {
      caption,
      stats,
      swap: { x: inner.x + (inner.width - width) / 2, y: inner.y, width, height: height - gap },
      room: { ...inner, y: inner.y + height, height: inner.height - height },
    };
  }
  const width = Math.round(inner.width * SWAP_BESIDE);
  const room = { ...inner, width: inner.width - width };
  // The numbers keep to the middle of the board.
  return { caption, stats: stats && { ...stats, width: room.width }, swap: { ...inner, x: inner.x + inner.width - width, width }, room };
}

/** The largest whole number of pixels per cell at which a board and its sides fit. */
function cellIn(room: Box, board: BoardSize, hasSides: boolean): number {
  return Math.max(1, Math.floor(Math.min(room.height / board.height, room.width / (board.width + (hasSides ? SIDE_CELLS * 2 : 0)))));
}

/** Clock, combo and other boards, in a row above the board or in a column beside it. */
function placeSwap(area: Box, side: SwapSide, others: readonly BoardSize[], scale: number): SwapPlace {
  const isRow = side === "above";
  /** A part of the length, from one share to another. */
  const part = (from: number, to: number): Box =>
    isRow
      ? { ...area, x: area.x + area.width * from, width: area.width * (to - from) }
      : { ...area, y: area.y + area.height * from, height: area.height * (to - from) };
  const [clockEnd, comboEnd] = isRow ? [0.24, 0.48] : [0.16, 0.32];
  const share = (1 - comboEnd) / Math.max(1, others.length);
  return {
    clock: part(0, clockEnd),
    combo: part(clockEnd, comboEnd),
    others: others.map((board, i) => {
      const box = part(comboEnd + share * i, comboEnd + share * (i + 1));
      const name = { ...box, height: Math.min(Math.round(box.height / 3), Math.max(LEAST_NAME_HEIGHT, Math.min(18 * scale, Math.round(box.height * 0.17)))) };
      const height = box.height - name.height - 4;
      const fits = Math.min((box.width * 0.9) / board.width, height / board.height);
      // Among a crowd of local players even one pixel per cell can be too much.
      const cell = fits < 1 ? fits : Math.floor(fits);
      return { name, x: Math.round(box.x + (box.width - board.width * cell) / 2), y: Math.round(box.y + name.height + 1), cell };
    }),
  };
}

/** Tries every number of columns, and takes the one whose smallest board is largest. */
function bestGrid(seats: readonly SeatBoards[], width: number, height: number, captions: boolean, sides: "always" | "ifRoom", hasStats: boolean, scale: number): Grid {
  const boards = seats.flatMap((seat): BoardSize[] => [seat, ...(seat.others ?? [])]);
  const kinds = [...new Map(boards.map((board) => [`${board.width} ${board.height}`, board])).values()];
  const isSwap = seats.some((seat) => seat.others);
  const search = (hasSides: boolean): Grid => {
    let best: Grid = { columns: 1, rows: seats.length, hasSides, swapSide: null, hasStats, scale, size: 0 };
    for (const swapSide of hasSides && isSwap ? (["above", "beside"] as const) : [null]) {
      for (let columns = 1; columns <= seats.length; columns++) {
        const rows = Math.ceil(seats.length / columns);
        const { room } = divide({ x: 0, y: 0, width: width / columns, height: height / rows }, { hasSides, swapSide, hasStats, scale }, captions);
        const size = Math.min(...kinds.map((board) => cellIn(room, board, hasSides) * board.height));
        if (size > best.size) best = { columns, rows, hasSides, swapSide, hasStats, scale, size };
      }
    }
    return best;
  };
  const withSides = search(true);
  if (sides === "always") return withSides;
  const bare = search(false);
  // What stands beside a board is worth some of its size, but not half of it.
  return withSides.size >= bare.size * 0.6 && withSides.size >= 300 * scale ? withSides : bare;
}

/** The same place with a board of this size in the middle of its room. */
function inRoom(place: Omit<BoardPlace, "x" | "y" | "cell">, board: BoardSize, cell: number): BoardPlace {
  const { room, stats } = place;
  const y = Math.round(room.y + (room.height - board.height * cell) / 2);
  return {
    ...place,
    x: Math.round(room.x + (room.width - board.width * cell) / 2),
    y,
    cell,
    // Right under the board, or the numbers would seem to belong to the name in the row below.
    stats: stats && { ...stats, y: Math.min(stats.y, y + board.height * cell + Math.max(STATS_GAP * 2, Math.round(cell * STUD_CELLS))) },
  };
}

interface Emphasis {
  /** An enlarged board's slot is this many times as wide and high as another in its row and column. */
  factor: number;
  seats: ReadonlySet<number>;
  /** The largest height in pixels, for the others and for these. */
  most: number;
  mostEnlarged: number;
}

const NO_EMPHASIS: Emphasis = { factor: 1, seats: new Set(), most: Infinity, mostEnlarged: Infinity };

/** A last row that isn't full stands in the middle. A row with an enlarged board is higher, and the others in it are narrower. */
function putGrid(
  seats: readonly number[], area: Box, { columns, rows, hasSides, swapSide, hasStats, scale }: Grid, boards: readonly SeatBoards[], captions: boolean,
  { factor, seats: enlarged, most, mostEnlarged }: Emphasis = NO_EMPHASIS,
): BoardPlace[] {
  const weightOf = (seat: number) => (enlarged.has(seat) ? factor : 1);
  const sum = (weights: readonly number[]) => weights.reduce((total, weight) => total + weight, 0);
  const inRows = Array.from({ length: rows }, (_, row) => seats.slice(row * columns, (row + 1) * columns)).filter((row) => row.length > 0);
  const heights = inRows.map((row) => Math.max(...row.map(weightOf)));
  const unitHeight = area.height / (sum(heights) + rows - inRows.length);
  let y = area.y;
  return inRows.flatMap((row, i) => {
    const height = heights[i]! * unitHeight;
    const unitWidth = area.width / Math.max(columns, sum(row.map(weightOf)));
    let x = area.x + (area.width - sum(row.map(weightOf)) * unitWidth) / 2;
    const top = y;
    y += height;
    return row.map((seat): BoardPlace => {
      const board = boards[seat]!;
      const slot = { x, y: top, width: weightOf(seat) * unitWidth, height };
      x += slot.width;
      const cap = factor > 1 && enlarged.has(seat) ? mostEnlarged : most;
      const { caption, swap, stats, room } = divide(slot, { hasSides, swapSide, hasStats, scale }, captions);
      const cell = Math.max(1, Math.min(cellIn(room, board, hasSides), Math.floor(cap / board.height)));
      return inRoom({ hasSides, slot, caption, stats, room, swap: swap && swapSide && placeSwap(swap, swapSide, board.others ?? [], scale) }, board, cell);
    });
  });
}
