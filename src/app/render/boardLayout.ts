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
}

export interface LayoutRequest {
  width: number;
  height: number;
  /** One per seat. */
  boards: readonly BoardSize[];
  /** The seats that people at this computer play. They get the large area. */
  local: readonly number[];
  captions: boolean;
  /** Opponents who matter most now, which get more of the grid (GDD 7). Nobody changes places for it. */
  enlarged?: ReadonlySet<number>;
}

/** Width of each column beside a board, in cells. */
export const SIDE_CELLS = 5;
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

interface Grid {
  columns: number;
  rows: number;
  hasSides: boolean;
  /** The height in pixels of the smallest board. */
  size: number;
}

/** One place per seat. The same request always gives the same places. */
export function placeBoards({ width, height, boards, local, captions, enlarged = new Set() }: LayoutRequest): BoardPlace[] {
  const places: BoardPlace[] = [];
  const all = boards.map((_, seat) => seat);
  const own = all.filter((seat) => local.includes(seat));
  const opponents = all.filter((seat) => !local.includes(seat));
  const put = (seats: readonly number[], area: Box, grid: Grid) =>
    putGrid(seats, area, grid, boards, captions).forEach((place, i) => (places[seats[i]!] = place));
  const bestFor = (seats: readonly number[], areaWidth: number, sides: "always" | "ifRoom") =>
    bestGrid(seats.map((seat) => boards[seat]!), areaWidth, height, captions, sides);

  // Two players look at each other as equals, and without a player here nobody is more important.
  if (boards.length <= 2 || opponents.length === 0) put(all, { x: 0, y: 0, width, height }, bestFor(all, width, "always"));
  else if (own.length === 0) put(all, { x: 0, y: 0, width, height }, bestFor(all, width, "ifRoom"));
  else {
    const fair = bestFor(opponents, width * FAIR_SHARE, "ifRoom").size;
    let best: { ownGrid: Grid; grid: Grid; ownWidth: number } | null = null;
    // From the widest area for local players down, so that of equal sizes the one that leaves opponents most wins.
    for (let ownWidth = width - SHARE_STEP; ownWidth >= width * (1 - FAIR_SHARE) - SHARE_STEP; ownWidth -= SHARE_STEP) {
      const ownGrid = bestFor(own, ownWidth, "always");
      const grid = bestFor(opponents, width - ownWidth, "ifRoom");
      const isLast = ownWidth - SHARE_STEP < width * (1 - FAIR_SHARE) - SHARE_STEP;
      if (grid.size < Math.min(fair, Math.max(LEAST_SIZE, ownGrid.size * LEAST_RATIO)) && !(isLast && !best)) continue;
      if (!best || ownGrid.size >= best.ownGrid.size) best = { ownGrid, grid, ownWidth };
    }
    const { ownGrid, grid, ownWidth } = best!;
    put(own, { x: 0, y: 0, width: ownWidth, height }, ownGrid);
    const area = { x: ownWidth, y: 0, width: width - ownWidth, height };
    const stand = (factor: number) =>
      putGrid(opponents, area, grid, boards, captions, { factor, seats: enlarged, most: ownGrid.size * MOST_RATIO, mostEnlarged: ownGrid.size });
    enlarge(stand, opponents.map((seat) => enlarged.has(seat)), opponents.map((seat) => boards[seat]!)).forEach((place, i) => (places[opponents[i]!] = place));
  }
  return places;
}

/**
 * The largest enlargement that shows: every enlarged board grows, and all others keep most of their size and their
 * captions. Where the grid has no room for that, the others shrink in their places instead. If everyone or nobody is
 * enlarged, all stay as they are.
 */
function enlarge(stand: (factor: number) => BoardPlace[], isEnlarged: readonly boolean[], boards: readonly BoardSize[]): BoardPlace[] {
  const equal = stand(1);
  if (isEnlarged.every((is) => is === isEnlarged[0])) return equal;
  for (const factor of ENLARGEMENTS) {
    // A neighbor in a higher row has room to grow as well, but then the enlarged board wouldn't stand out.
    const places = stand(factor).map((place, i) => (isEnlarged[i] || place.cell <= equal[i]!.cell ? place : inSlot(place, boards[i]!, equal[i]!.cell)));
    const isFine = places.every((place, i) => {
      const before = equal[i]!;
      if (before.caption && (!place.caption || place.slot.width < Math.min(before.slot.width, NAME_WIDTH))) return false;
      return isEnlarged[i] ? place.cell > before.cell : place.cell >= Math.max(1, Math.ceil(before.cell * LEAST_KEPT));
    });
    if (isFine) return places;
  }
  return equal.map((place, i) => (isEnlarged[i] ? place : inSlot(place, boards[i]!, Math.max(1, Math.floor(place.cell * SHRUNK)))));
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

function captionHeight(slot: { width: number; height: number }, captions: boolean): number {
  if (!captions || slot.height < CAPTION_SLOT || slot.width < CAPTION_SLOT) return 0;
  return slot.height >= TALL_SLOT && slot.width >= WIDE_SLOT ? 48 : slot.height >= 200 ? 26 : 16;
}

function marginOf(slot: { height: number }, hasSides: boolean): number {
  if (slot.height >= TALL_SLOT) return hasSides ? 24 : 12;
  return slot.height >= 200 ? 8 : slot.height >= CAPTION_SLOT ? 4 : 2;
}

/** The largest whole number of pixels per cell at which a board fits its slot. */
function cellIn(slot: { width: number; height: number }, board: BoardSize, hasSides: boolean, captions: boolean): number {
  const margin = marginOf(slot, hasSides) * 2;
  const across = board.width + (hasSides ? SIDE_CELLS * 2 : 0);
  return Math.max(1, Math.floor(Math.min((slot.height - captionHeight(slot, captions) - margin) / board.height, (slot.width - margin) / across)));
}

/** Tries every number of columns, and takes the one whose smallest board is largest. */
function bestGrid(boards: readonly BoardSize[], width: number, height: number, captions: boolean, sides: "always" | "ifRoom"): Grid {
  const kinds = [...new Map(boards.map((board) => [`${board.width} ${board.height}`, board])).values()];
  const search = (hasSides: boolean): Grid => {
    let best: Grid = { columns: 1, rows: boards.length, hasSides, size: 0 };
    for (let columns = 1; columns <= boards.length; columns++) {
      const rows = Math.ceil(boards.length / columns);
      const slot = { width: width / columns, height: height / rows };
      const size = Math.min(...kinds.map((board) => cellIn(slot, board, hasSides, captions) * board.height));
      if (size > best.size) best = { columns, rows, hasSides, size };
    }
    return best;
  };
  const withSides = search(true);
  if (sides === "always") return withSides;
  const bare = search(false);
  // What stands beside a board is worth some of its size, but not half of it.
  return withSides.size >= bare.size * 0.6 && withSides.size >= 300 ? withSides : bare;
}

/** A board of this size in the middle of its slot, under the caption. */
function inSlot({ hasSides, slot, caption }: Pick<BoardPlace, "hasSides" | "slot" | "caption">, board: BoardSize, cell: number): BoardPlace {
  const above = caption?.height ?? 0;
  return {
    x: Math.round(slot.x + (slot.width - board.width * cell) / 2),
    y: Math.round(slot.y + above + (slot.height - above - board.height * cell) / 2),
    cell,
    hasSides,
    slot,
    caption,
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
  seats: readonly number[], area: Box, { columns, rows, hasSides }: Grid, boards: readonly BoardSize[], captions: boolean,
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
      const cell = Math.max(1, Math.min(cellIn(slot, board, hasSides, captions), Math.floor(cap / board.height)));
      const caption = captionHeight(slot, captions);
      return inSlot({ hasSides, slot, caption: caption > 0 ? { ...slot, height: caption } : null }, board, cell);
    });
  });
}
