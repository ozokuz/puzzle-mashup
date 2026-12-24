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
}

/** Width of each column beside a board, in cells. */
export const SIDE_CELLS = 5;
/** Slots from this height on have the large caption and margin. */
const TALL_SLOT = 480;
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

interface Grid {
  columns: number;
  rows: number;
  hasSides: boolean;
  /** The height in pixels of the smallest board. */
  size: number;
}

/** One place per seat. The same request always gives the same places. */
export function placeBoards({ width, height, boards, local, captions }: LayoutRequest): BoardPlace[] {
  const places: BoardPlace[] = [];
  const all = boards.map((_, seat) => seat);
  const own = all.filter((seat) => local.includes(seat));
  const opponents = all.filter((seat) => !local.includes(seat));
  const put = (seats: readonly number[], area: Box, grid: Grid, most = Infinity) =>
    putGrid(seats, area, grid, boards, captions, most).forEach((place, i) => (places[seats[i]!] = place));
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
    put(opponents, { x: ownWidth, y: 0, width: width - ownWidth, height }, grid, ownGrid.size * MOST_RATIO);
  }
  return places;
}

function captionHeight(slot: { width: number; height: number }, captions: boolean): number {
  if (!captions || slot.height < CAPTION_SLOT || slot.width < CAPTION_SLOT) return 0;
  return slot.height >= TALL_SLOT ? 48 : slot.height >= 200 ? 26 : 16;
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

/** A last row that isn't full stands in the middle. */
function putGrid(seats: readonly number[], area: Box, { columns, rows, hasSides }: Grid, boards: readonly BoardSize[], captions: boolean, most: number): BoardPlace[] {
  const slotWidth = area.width / columns;
  const slotHeight = area.height / rows;
  return seats.map((seat, i): BoardPlace => {
    const board = boards[seat]!;
    const row = Math.floor(i / columns);
    const inRow = Math.min(columns, seats.length - row * columns);
    const slot = { x: area.x + (area.width - inRow * slotWidth) / 2 + (i % columns) * slotWidth, y: area.y + row * slotHeight, width: slotWidth, height: slotHeight };
    const cell = Math.max(1, Math.min(cellIn(slot, board, hasSides, captions), Math.floor(most / board.height)));
    const caption = captionHeight(slot, captions);
    return {
      x: Math.round(slot.x + (slot.width - board.width * cell) / 2),
      y: Math.round(slot.y + caption + (slot.height - caption - board.height * cell) / 2),
      cell,
      hasSides,
      slot,
      caption: caption > 0 ? { x: slot.x, y: slot.y, width: slot.width, height: caption } : null,
    };
  });
}
