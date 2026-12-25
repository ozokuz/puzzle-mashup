import { equalHeights, type EqualBoards, type EqualHeights } from "./equalHeights";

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
  /** The rows without the hidden ones. */
  visibleHeight: number;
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
  /** The columns beside the visible part of the board, for hold and streaks at the left and next pieces at the right. Null where there is no room. */
  sides: { left: Box; right: Box } | null;
  /** Waiting garbage at the board's left edge, as high as its visible part, and the place of a number above it. Null for small boards. */
  bar: { box: Box; more: Box } | null;
  /** Everything of this seat stays inside, its caption too. */
  slot: Box;
  /** Where the name and score go, above the board. Null if no captions were asked for, or if there is no room to read one. */
  caption: Box | null;
  /** Where the round's numbers go: at the bottom of the left column, or in a line under the board where that is too narrow to read. Null for everyone who isn't here, if none were asked for, or without room. */
  stats: { box: Box; isBeside: boolean } | null;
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
  /** Whether local players have the round's numbers. */
  stats?: boolean;
  /** How large text is, from `interfaceScale`. What holds text, and the limits for it, are made as much larger or smaller. */
  scale?: number;
  /** Opponents who matter most now, which get more of the grid (GDD 7). Nobody changes places for it. */
  enlarged?: ReadonlySet<number>;
}

/** What stands around a board follows its visible height, not its cells, so that it is alike for every game. A unit is a cell of Tetra. */
const UNITS = 20;

/** Sizes in pixels around a board whose visible part is this high. */
export function edgeOf(visibleHeight: number) {
  const unit = visibleHeight / UNITS;
  const frame = visibleHeight < 140 ? 1 : Math.max(2, Math.round(visibleHeight / 300));
  /** The frame of a target. An attacker's is half as thick again. */
  const mark = Math.max(2, Math.min(5, Math.round(unit / 7)));
  return { unit, frame, mark, stud: Math.round(unit * 0.45), barGap: Math.max(3, Math.ceil(mark * 1.5) + 1), bar: Math.max(4, Math.round(unit * 0.32)) };
}

/** Width of each column beside a board, garbage bar included, in units. */
const SIDE_UNITS = 4.8;
/** And of what stands in it at least, in pixels. */
const LEAST_COLUMN = 20;
/** From this width on, the round's numbers can be read there. */
const NUMBERS_COLUMN = 38;
/** From this many pixels per cell on, an opponent's board shows details, and has a garbage bar. */
export const DETAIL_CELL = 10;
/** The number above a garbage bar, whose text is never smaller than 13 pixels. */
const LEAST_MORE = 14;
/** The height of the round's numbers in a column, three of them, in pixels and in units. */
const LEAST_NUMBERS = 92;
const NUMBERS_UNITS = 6.4;

// All pixels here are at a scale of 1.
/** Slots from this height on have the large caption and margin. Opponents beside a player here never have that caption. */
const TALL_SLOT = 480;
/** And from this width on. In a narrower one, a large name would be cut off. */
const WIDE_SLOT = 260;
/** The height of that caption. */
export const LARGE_CAPTION = 36;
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
const ENLARGEMENTS = [2, 1.9, 1.8, 1.7, 1.6, 1.5, 1.4, 1.3, 1.2];
/** What all other opponents keep of their size: as much as any enlargement allows, and the last of these at least. Nobody goes under 1 pixel per cell. */
const KEPT = [0.8, 0.7, 0.6];
/** The enlarged boards are seldom side by side, so they grow rather than be exactly alike. */
const LEAST_PART_ENLARGED = 0.92;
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
/** Names get at least this width at a scale of 1, however narrow the board: with a target beside it, and alone. */
const CAPTION_WIDTH = 240;
const NARROW_CAPTION_WIDTH = 110;
/** What a name with a target leaves free at each end of the slot, so that it stays apart from its neighbors. */
const CAPTION_GAP = 6;

type SwapSide = "above" | "beside";

interface Grid {
  columns: number;
  rows: number;
  hasSides: boolean;
  /** Where every board has its Swap part. Null without one. */
  swapSide: SwapSide | null;
  /** Where every board has room for numbers. */
  stats: "beside" | "under" | null;
  /** Names are never large. */
  isQuiet: boolean;
  scale: number;
  /** The visible height in pixels of the lowest board. */
  size: number;
}

/** One place per seat. The same request always gives the same places. */
export function placeBoards({ width, height, boards, local, captions, stats = false, scale = 1, enlarged = new Set() }: LayoutRequest): BoardPlace[] {
  const places: BoardPlace[] = [];
  const all = boards.map((_, seat) => seat);
  const own = all.filter((seat) => local.includes(seat));
  const opponents = all.filter((seat) => !local.includes(seat));
  const put = (seats: readonly number[], area: Box, grid: Grid) =>
    putGrid(seats, area, grid, boards, captions).places.forEach((place, i) => (places[seats[i]!] = local.includes(seats[i]!) ? place : { ...place, stats: null }));
  const bestFor = (seats: readonly number[], areaWidth: number, sides: GridRequest["sides"], areaHeight = height) => {
    const hasLocal = seats.some((seat) => local.includes(seat));
    return bestGrid({
      seats: seats.map((seat) => boards[seat]!), width: areaWidth, height: areaHeight, captions, sides, scale, hasStats: stats && hasLocal, isQuiet: own.length > 0 && !hasLocal,
    });
  };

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
    const stand = (factor: number, most: number, mostEnlarged: number) => putGrid(opponents, area, grid, boards, captions, { factor, seats: enlarged, most, mostEnlarged });
    enlarge(stand, ownGrid.size, NAME_WIDTH * Math.max(1, scale), opponents.map((seat) => enlarged.has(seat))).forEach((place, i) => (places[opponents[i]!] = place));
  }
  return places;
}

/**
 * The largest enlargement that shows: every enlarged board grows, and all others shrink alike, keep most of their size
 * and their captions. Where the grid has no room for that, the others shrink in their places instead. If everyone or
 * nobody is enlarged, all stay as they are.
 */
function enlarge(stand: (factor: number, most: number, mostEnlarged: number) => PlacedGrid, own: number, nameWidth: number, isEnlarged: readonly boolean[]): BoardPlace[] {
  const equal = stand(1, own * MOST_RATIO, own * MOST_RATIO);
  if (isEnlarged.every((is) => is === isEnlarged[0])) return equal.places;
  const size = equal.others.visible;
  for (const kept of KEPT) {
    for (const factor of ENLARGEMENTS) {
      // A row with an enlarged board has room for its neighbors to grow as well, but then it wouldn't stand out.
      const { places, others, enlarged } = stand(factor, size, own);
      const isFine = others.visible >= size * kept && enlarged.least > others.visible && places.every((place, i) => {
        const before = equal.places[i]!;
        if (before.caption && (!place.caption || place.slot.width < Math.min(before.slot.width, nameWidth))) return false;
        return isEnlarged[i] ? place.cell > before.cell : place.cell <= before.cell;
      });
      if (isFine) return places;
    }
  }
  return stand(1, size * SHRUNK, own * MOST_RATIO).places;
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
function captionHeight(slot: Size, captions: boolean, scale: number, isQuiet: boolean): number {
  if (!captions || !hasRoomForText(slot, scale)) return 0;
  if (!isQuiet && slot.height >= TALL_SLOT * scale && slot.width >= WIDE_SLOT * scale) return Math.round(LARGE_CAPTION * scale);
  return Math.max(16, Math.round((slot.height >= 200 * scale ? 22 : 16) * scale));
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
function divide(slot: Box, { hasSides, swapSide, stats: statsPlace, isQuiet, scale }: Omit<Grid, "columns" | "rows" | "size">, captions: boolean): { caption: Box | null; swap: Box | null; stats: Box | null; room: Box } {
  const captioned = captionHeight(slot, captions, scale, isQuiet);
  const margin = marginOf(slot, hasSides, scale);
  const statsLine = statsPlace === "under" ? statsHeight(slot, scale) : 0;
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

/** What a set of boards needs beside and above them. `column` is the width of what stands on each side, `lane` that of the bar at the left. */
function around(set: EqualBoards, hasSides: boolean): { side: number; column: number; lane: number; above: number } {
  const { unit, bar, barGap, stud } = edgeOf(set.visible);
  if (!hasSides && set.largestCell < DETAIL_CELL) return { side: 0, column: 0, lane: 0, above: set.hidden };
  const above = Math.max(set.hidden, moreHeight(unit));
  // The number above the bar stands in the margin too.
  if (!hasSides) return { side: 0, column: 0, lane: Math.max(bar + barGap + 2, LEAST_MORE + stud - 3), above };
  const lane = bar + barGap + Math.max(3, Math.round(unit * 0.18));
  const column = Math.max(LEAST_COLUMN, unit * SIDE_UNITS - lane);
  return { side: lane + column, column, lane, above };
}

const moreHeight = (unit: number) => Math.max(LEAST_MORE, Math.round(unit * 0.55));

/** The largest set of boards that fits into a room with all that is around them. */
function largestIn(heights: EqualHeights, room: Size, hasSides: boolean, most = Infinity, leastPart?: number): EqualBoards {
  return heights.largest((set) => {
    const { side, lane, above } = around(set, hasSides);
    // One pixel is for rounding. Elsewhere, that is in the margin.
    return set.visible <= most && set.visible + above <= room.height && set.width + (hasSides ? side * 2 + 1 : lane) <= room.width;
  }, leastPart);
}

/** Clock, combo and other boards, in a row above the board or in a column beside it. */
function placeSwap(area: Box, side: SwapSide, others: readonly BoardSize[], heights: EqualHeights, scale: number): SwapPlace {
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
      const set = heights.largest(({ visible, hidden, width }) => visible + hidden <= height && width <= box.width * 0.9);
      // Among a crowd of local players even one pixel per cell can be too much.
      const cell = Math.min(set.cellOf(board), (box.width * 0.9) / board.width, height / board.height);
      const top = set.hidden + set.visible - board.height * cell;
      return { name, x: Math.round(box.x + (box.width - board.width * cell) / 2), y: Math.round(box.y + name.height + 1 + (cell < 1 ? 0 : top)), cell };
    }),
  };
}

const allBoards = (seats: readonly SeatBoards[]) => seats.flatMap((seat): BoardSize[] => [seat, ...(seat.others ?? [])]);

interface GridRequest extends Size, Pick<Grid, "scale" | "isQuiet"> {
  seats: readonly SeatBoards[];
  captions: boolean;
  /** Whether there is always something beside the boards, or only where they stay large enough. */
  sides: "always" | "ifRoom";
  /** Whether somebody among them has the round's numbers. */
  hasStats: boolean;
}

/** Tries every number of columns, and takes the one whose boards are largest. */
function bestGrid({ seats, width, height, captions, sides, hasStats, scale, isQuiet }: GridRequest): Grid {
  const heights = equalHeights(allBoards(seats));
  const isSwap = seats.some((seat) => seat.others);
  const search = (hasSides: boolean, stats: Grid["stats"]): Grid => {
    let best: Grid = { columns: 1, rows: seats.length, hasSides, swapSide: null, stats, isQuiet, scale, size: 0 };
    let column = 0;
    for (const swapSide of hasSides && isSwap ? (["above", "beside"] as const) : [null]) {
      for (let columns = 1; columns <= seats.length; columns++) {
        const rows = Math.ceil(seats.length / columns);
        const grid = { hasSides, swapSide, stats, isQuiet, scale };
        const { room } = divide({ x: 0, y: 0, width: width / columns, height: height / rows }, grid, captions);
        const set = largestIn(heights, room, hasSides);
        if (set.least <= best.size) continue;
        best = { ...grid, columns, rows, size: set.least };
        column = around(set, hasSides).column;
      }
    }
    // Too narrow to read numbers in.
    return stats === "beside" && column < NUMBERS_COLUMN ? search(hasSides, "under") : best;
  };
  const withSides = search(true, hasStats ? "beside" : null);
  if (sides === "always") return withSides;
  const bare = search(false, null);
  // What stands beside a board is worth some of its size, but not half of it.
  return withSides.size >= bare.size * 0.6 && withSides.size >= 270 * scale ? withSides : bare;
}

interface Emphasis {
  /** An enlarged board's slot is this many times as wide and high as another in its row and column. */
  factor: number;
  seats: ReadonlySet<number>;
  /** The largest visible height in pixels, for the others and for these. */
  most: number;
  mostEnlarged: number;
}

interface PlacedGrid {
  places: BoardPlace[];
  others: EqualBoards;
  enlarged: EqualBoards;
}

const NO_EMPHASIS: Emphasis = { factor: 1, seats: new Set(), most: Infinity, mostEnlarged: Infinity };

/** A last row that isn't full stands in the middle. A row with an enlarged board is higher, and the others in it are narrower. */
function putGrid(
  seats: readonly number[], area: Box, grid: Grid, boards: readonly SeatBoards[], captions: boolean,
  { factor, seats: enlarged, most, mostEnlarged }: Emphasis = NO_EMPHASIS,
): PlacedGrid {
  const { columns, rows, hasSides } = grid;
  const weightOf = (seat: number) => (enlarged.has(seat) ? factor : 1);
  const sum = (weights: readonly number[]) => weights.reduce((total, weight) => total + weight, 0);
  const inRows = Array.from({ length: rows }, (_, row) => seats.slice(row * columns, (row + 1) * columns)).filter((row) => row.length > 0);
  const rowHeights = inRows.map((row) => Math.max(...row.map(weightOf)));
  const unitHeight = area.height / (sum(rowHeights) + rows - inRows.length);
  let y = area.y;
  const slots = inRows.map((row, i) => {
    const height = rowHeights[i]! * unitHeight;
    const unitWidth = area.width / Math.max(columns, sum(row.map(weightOf)));
    let x = area.x + (area.width - sum(row.map(weightOf)) * unitWidth) / 2;
    const top = y;
    y += height;
    return row.map((seat) => {
      const slot = { x, y: top, width: weightOf(seat) * unitWidth, height };
      x += slot.width;
      return { seat, isEnlarged: enlarged.has(seat), slot, parts: divide(slot, grid, captions) };
    });
  });

  const heights = equalHeights(allBoards(seats.map((seat) => boards[seat]!)));
  const setFor = (isEnlarged: boolean) => {
    const rooms = slots.flat().filter((one) => one.isEnlarged === isEnlarged).map(({ parts }) => parts.room);
    const room = { width: Math.min(...rooms.map(({ width }) => width)), height: Math.min(...rooms.map(({ height }) => height)) };
    return largestIn(heights, room, hasSides, isEnlarged ? mostEnlarged : most, isEnlarged && factor > 1 ? LEAST_PART_ENLARGED : undefined);
  };
  const others = setFor(slots.flat().every(({ isEnlarged }) => isEnlarged));
  const larger = slots.flat().some(({ isEnlarged }) => isEnlarged) ? setFor(true) : others;
  const places = slots.flatMap((row) => {
    const floorIn = (set: EqualBoards, { y, height }: Box) => Math.round(y + (height + around(set, hasSides).above + set.visible) / 2);
    const floor = Math.max(...row.map(({ isEnlarged, parts }) => floorIn(isEnlarged ? larger : others, parts.room)));
    return row.map(({ seat, isEnlarged, slot, parts }) => stand(boards[seat]!, isEnlarged ? larger : others, floor, slot, parts, grid, heights));
  });
  return { places, others, enlarged: larger };
}

/** A seat's board on its floor, and everything around it. */
function stand(board: SeatBoards, set: EqualBoards, floor: number, slot: Box, { caption, swap, stats, room }: ReturnType<typeof divide>, grid: Grid, heights: EqualHeights): BoardPlace {
  const { hasSides, swapSide, scale } = grid;
  const { side, column, lane, above } = around(set, hasSides);
  const cell = set.cellOf(board);
  const width = board.width * cell;
  const middle = room.x + (room.width + (hasSides ? 0 : lane)) / 2;
  const x = Math.round(middle - width / 2);
  const height = board.visibleHeight * cell;
  const top = floor - height;
  const { unit, bar, barGap, stud } = edgeOf(set.visible);

  const sides = !hasSides ? null : {
    left: { x: x - side, y: top, width: column, height },
    right: { x: x + width + side - column, y: top, width: column, height },
  };
  const barX = x - barGap - bar;
  const moreEnd = x - stud - 1;
  const moreStart = Math.max(slot.x, sides ? sides.left.x : moreEnd - unit * 2.5 - LEAST_MORE);
  const hasBar = hasSides || cell >= DETAIL_CELL;

  // As wide as any board of the group, so that a swap doesn't move it.
  const left = Math.round(middle - set.width / 2);
  // The clock and the other boards may stand at the right.
  const free = swapSide === "beside" ? { x: slot.x, width: room.x + room.width - slot.x } : hasSides ? { x: slot.x + CAPTION_GAP, width: slot.width - CAPTION_GAP * 2 } : slot;
  const wanted = Math.max(set.width, (hasSides ? CAPTION_WIDTH : NARROW_CAPTION_WIDTH) * Math.max(1, scale));
  const captionWidth = Math.min(free.width, wanted);

  const numbers = Math.max(LEAST_NUMBERS, Math.round(unit * NUMBERS_UNITS));
  return {
    x, cell, slot, sides,
    y: floor - board.height * cell,
    bar: hasBar ? { box: { x: barX, y: top, width: bar, height }, more: { x: moreStart, y: top - moreHeight(unit), width: moreEnd - moreStart, height: moreHeight(unit) } } : null,
    caption: caption && { x: Math.min(left, free.x + free.width - captionWidth), y: swapSide === "above" ? caption.y : floor - set.visible - above - caption.height, width: captionWidth, height: caption.height },
    stats: grid.stats === "beside" && sides
      ? { isBeside: true, box: { ...sides.left, y: floor - numbers, height: numbers } }
      // Right under the board, or the numbers would seem to belong to the name in the row below.
      : stats && { isBeside: false, box: { ...stats, y: Math.min(stats.y, floor + Math.max(STATS_GAP * 2, stud)) } },
    swap: swap && swapSide && placeSwap(swap, swapSide, board.others ?? [], heights, scale),
  };
}
