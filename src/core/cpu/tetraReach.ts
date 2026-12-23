// Where a Tetra piece can go with slides, soft drops and turns, kicks included. For Modern's rules.
import type { PlacedTile } from "../boardView";
import { Button } from "../buttons";
import type { ClearDetails } from "../events";
import { kicksFor, LAST_QUARTER_KICK } from "../tetra/tetraKicks";
import { TETRA_LETTERS, TETRA_PIECES } from "../tetra/tetraPieces";
import { TETRA_HEIGHT, TETRA_WIDTH } from "../tetra/tetraRules";
import { judgeTSpin } from "../tetra/tetraSpins";
import { FULL_ROW, type Shape } from "./tetraRating";

export type Spin = ClearDetails["spin"];

/** A piece in its box, whose bottom-left is at x, y. */
interface Pose {
  rotation: number;
  x: number;
  y: number;
}

/** Where a piece comes to rest. */
export interface Rest {
  shape: Shape;
  /** Its leftmost column and lowest row. */
  column: number;
  row: number;
  spin: Spin;
}

/** The presses that lead to a place. What follows is a hard drop. */
export interface Route {
  /** Every pose on the way, and the button for each. The last is a hard drop. */
  steps: { pose: number; button: number }[];
  /** The step that comes next. */
  next: number;
}

export const T_PIECE = TETRA_LETTERS.indexOf("T");

/** How a piece looks in each rotation, and where that is in its box. Rotations that look alike share a shape. */
interface Look {
  shape: Shape;
  left: number;
  bottom: number;
}

const LOOKS: readonly Look[][] = TETRA_PIECES.map(({ rotations }, piece) => {
  const looks: Look[] = [];
  rotations.forEach((cells, rotation) => {
    const text = shapeText(cells.map(([x, y]) => ({ x, y })));
    const left = Math.min(...cells.map(([x]) => x));
    const bottom = Math.min(...cells.map(([, y]) => y));
    const known = looks.find(({ shape }) => shape.text === text);
    looks.push({ shape: known?.shape ?? shapeOf(cells, rotation, text, TETRA_LETTERS[piece] === "T"), left, bottom });
  });
  return looks;
});

/** By piece, every way it can look. */
export const SHAPES: readonly Shape[][] = LOOKS.map((looks) => [...new Set(looks.map(({ shape }) => shape))]);

function shapeOf(cells: readonly (readonly [number, number])[], rotation: number, text: string, isT: boolean): Shape {
  const left = Math.min(...cells.map(([x]) => x));
  const bottom = Math.min(...cells.map(([, y]) => y));
  const width = Math.max(...cells.map(([x]) => x)) - left + 1;
  const height = Math.max(...cells.map(([, y]) => y)) - bottom + 1;
  const rows = Array.from({ length: height }, () => 0);
  const bottoms = Array.from({ length: width }, () => height);
  for (const [x, y] of cells) {
    rows[y - bottom]! |= 1 << (x - left);
    bottoms[x - left] = Math.min(bottoms[x - left]!, y - bottom);
  }
  return { rotation, text, isT, width, height, rows, bottoms };
}

export function shapeText(cells: readonly { x: number; y: number }[]): string {
  const left = Math.min(...cells.map(({ x }) => x));
  const bottom = Math.min(...cells.map(({ y }) => y));
  return cells.map(({ x, y }) => `${x - left},${y - bottom}`).sort().join(" ");
}

/** A box can stick out of the board by this much at the left and below. */
const LEFT = 3;
const BELOW = 2;
const ROWS = TETRA_HEIGHT + BELOW + 3;
/** Kicks lift a piece by up to 2 rows, and a box has up to 4. Above this height, too little room is left. */
const HIGHEST = TETRA_HEIGHT - 6;

interface Turn {
  to: number;
  button: number;
  kicks: readonly { dx: number; dy: number; isLast: boolean }[];
}

const QUARTERS = [[1, Button.RotateCw], [3, Button.RotateCcw], [2, Button.Rotate180]] as const;

/** By piece and rotation. The O has none, because they change nothing. */
const TURNS: readonly (readonly Turn[])[][] = TETRA_PIECES.map((_, piece) =>
  [0, 1, 2, 3].map((from) => {
    const letter = TETRA_LETTERS[piece]!;
    if (letter === "O") return [];
    return QUARTERS.map(([quarters, button]) => {
      const to = (from + quarters) & 3;
      const kicks = kicksFor(letter, from, to).map(([dx, dy], i) => ({ dx, dy, isLast: quarters !== 2 && i === LAST_QUARTER_KICK }));
      return { to, button, kicks };
    });
  }),
);

const at = (rotation: number, y: number) => (y + BELOW) * 4 + rotation;
const shift = (mask: number, by: number) => (by >= 0 ? mask << by : mask >> -by) & 0xffff;

// By rotation and row, a mask of the columns of the box. Reused, because CPUs search very many boards.
const fits = new Uint16Array(4 * ROWS);
const reached = new Uint16Array(4 * ROWS);
const turned = new Uint16Array(4 * ROWS);
const lastKicked = new Uint16Array(4 * ROWS);

function measureFits(rows: Uint16Array, piece: number, top: number): void {
  fits.fill(0);
  TETRA_PIECES[piece]!.rotations.forEach((cells, rotation) => {
    for (let y = -BELOW; y <= top; y++) {
      let mask = 0xffff;
      for (const [cx, cy] of cells) {
        const row = y + cy;
        mask &= row < 0 || row >= TETRA_HEIGHT ? 0 : ((FULL_ROW & ~rows[row]!) << LEFT) >> cx;
      }
      fits[at(rotation, y)] = mask;
    }
  });
}

function isSolidIn(rows: Uint16Array): (x: number, y: number) => boolean {
  return (x, y) => x < 0 || x >= TETRA_WIDTH || y < 0 || (y < TETRA_HEIGHT && (rows[y]! & (1 << x)) !== 0);
}

/** What the board would call it if the piece locked here right after a turn. */
function spinAt(rows: Uint16Array, piece: number, pose: Pose, lastKick: boolean): Spin {
  if (piece === T_PIECE) return judgeTSpin(isSolidIn(rows), pose, lastKick);
  const bit = 1 << (pose.x + LEFT);
  const row = at(pose.rotation, pose.y);
  const canMove = (fits[row]! & ((bit << 1) | (bit >> 1))) | ((fits[row + 4]! | (pose.y > -BELOW ? fits[row - 4]! : 0)) & bit);
  return canMove === 0 ? "other" : "none";
}

/**
 * Every resting place that needs a slide or a turn on the way down, spins included. A piece may start
 * anywhere above the stack, whose highest column is `highest`.
 */
export function restsBelow(rows: Uint16Array, highest: number, piece: number): Rest[] {
  if (highest > HIGHEST) return [];
  measureFits(rows, piece, highest + 3);
  flood(piece, highest);
  const found: Rest[] = [];
  LOOKS[piece]!.forEach(({ shape, left, bottom }, rotation) => {
    /** The columns from which a plain drop leads here. */
    let open = 0xffff;
    for (let y = highest; y >= -BELOW; y--) {
      const here = at(rotation, y);
      open &= fits[here]!;
      const resting = reached[here]! & (y > -BELOW ? ~fits[here - 4]! : 0xffff);
      for (let rest = resting & (~open | turned[here]!); rest !== 0; rest &= rest - 1) {
        const bit = rest & -rest;
        const x = 31 - Math.clz32(bit) - LEFT;
        const spin = turned[here]! & bit ? spinAt(rows, piece, { rotation, x, y }, (lastKicked[here]! & bit) !== 0) : "none";
        if (open & bit && spin === "none") continue;
        const place: Rest = { shape, column: x + left, row: y + bottom, spin };
        const same = found.find((own) => own.shape === shape && own.column === place.column && own.row === place.row);
        if (!same) found.push(place);
        else if (same.spin === "none") same.spin = spin;
      }
    }
  });
  return found;
}

/** Follows every move at once, with one bit per column. */
function flood(piece: number, top: number): void {
  reached.fill(0);
  turned.fill(0);
  lastKicked.fill(0);
  for (let rotation = 0; rotation < 4; rotation++) reached[at(rotation, top)] = fits[at(rotation, top)]!;
  const turns = TURNS[piece]!;
  for (let again = true; again; ) {
    again = false;
    for (let y = top; y >= -BELOW; y--) {
      for (let changed = true; changed; ) {
        changed = false;
        for (let rotation = 0; rotation < 4; rotation++) {
          const here = at(rotation, y);
          let mask = reached[here]!;
          if (mask === 0) continue;
          for (let before = 0; before !== mask; ) {
            before = mask;
            mask |= ((mask << 1) | (mask >> 1)) & fits[here]!;
          }
          reached[here] = mask;
          for (const { to, kicks } of turns[rotation]!) {
            let left = mask;
            for (const { dx, dy, isLast } of kicks) {
              const target = at(to, y + dy);
              if (y + dy < -BELOW) continue;
              const landed = shift(left, dx) & fits[target]!;
              if (landed === 0) continue;
              left &= ~shift(landed, -dx);
              turned[target]! |= landed;
              if (isLast) lastKicked[target]! |= landed;
              if ((landed & ~reached[target]!) !== 0 && y + dy <= top) {
                reached[target]! |= landed;
                if (dy === 0) changed = true;
                else if (dy > 0) again = true;
              }
              if (left === 0) break;
            }
          }
        }
      }
      if (y > -BELOW) for (let rotation = 0; rotation < 4; rotation++) reached[at(rotation, y - 1)]! |= reached[at(rotation, y)]! & fits[at(rotation, y - 1)]!;
    }
  }
}

/** Reads the pose from the board. The cells come in the order of the piece's own, which also tells apart turns that look alike. */
function poseOf(piece: number, falling: readonly PlacedTile[]): Pose | null {
  for (let rotation = 0; rotation < 4; rotation++) {
    const cells = TETRA_PIECES[piece]!.rotations[rotation]!;
    const x = falling[0]!.x - cells[0]![0];
    const y = falling[0]!.y - cells[0]![1];
    if (cells.every(([cx, cy], i) => falling[i]!.x === x + cx && falling[i]!.y === y + cy)) return { rotation, x, y };
  }
  return null;
}

const COLUMNS = 16;
const keyOf = ({ rotation, x, y }: Pose) => ((y + BELOW) * 4 + rotation) * COLUMNS + x + LEFT;
const cameFrom = new Int16Array(4 * ROWS * COLUMNS);
const pressed = new Uint16Array(4 * ROWS * COLUMNS);

/** The fewest presses from one pose to a place. Of equally short ways, it moves high up rather than between blocks. */
function findRoute(rows: Uint16Array, piece: number, start: Pose, goal: Rest): Route | null {
  measureFits(rows, piece, TETRA_HEIGHT);
  const isGoal = ({ rotation, x, y }: Pose, spin: Spin) => {
    const { shape, left, bottom } = LOOKS[piece]![rotation]!;
    return shape === goal.shape && x + left === goal.column && y + bottom === goal.row && (goal.spin === "none" || spin === goal.spin);
  };
  const first = keyOf(start);
  if (isGoal(start, "none")) return { steps: [{ pose: first, button: Button.HardDrop }], next: 0 };
  cameFrom.fill(-1);
  cameFrom[first] = first;
  const routeOver = (last: number, button: number, end: number): Route => {
    const steps = [{ pose: last, button }];
    for (let key = last; key !== first; key = cameFrom[key]!) steps.push({ pose: cameFrom[key]!, button: pressed[key]! });
    steps.reverse();
    // A hard drop from where only falling is left.
    let pose = end;
    while (steps.at(-1)?.button === Button.SoftDrop) pose = steps.pop()!.pose;
    steps.push({ pose, button: Button.HardDrop });
    return { steps, next: 0 };
  };
  const queue: Pose[] = [start];
  for (const pose of queue) {
    const from = keyOf(pose);
    for (const { to, button, spin } of movesFrom(rows, piece, pose)) {
      const key = keyOf(to);
      if (isGoal(to, spin)) return routeOver(from, button, key);
      if (cameFrom[key] !== -1) continue;
      cameFrom[key] = from;
      pressed[key] = button;
      queue.push(to);
    }
  }
  return null;
}

/** What each button does, with `spin` as the board would judge the piece if it locked there. */
function* movesFrom(rows: Uint16Array, piece: number, { rotation, x, y }: Pose): Generator<{ to: Pose; button: number; spin: Spin }> {
  const doesFit = (turn: number, column: number, row: number) =>
    column >= -LEFT && row >= -BELOW && (fits[at(turn, row)]! & (1 << (column + LEFT))) !== 0;
  if (doesFit(rotation, x - 1, y)) yield { to: { rotation, x: x - 1, y }, button: Button.Left, spin: "none" };
  if (doesFit(rotation, x + 1, y)) yield { to: { rotation, x: x + 1, y }, button: Button.Right, spin: "none" };
  for (const { to: turn, button, kicks } of TURNS[piece]![rotation]!) {
    const kick = kicks.find(({ dx, dy }) => doesFit(turn, x + dx, y + dy));
    if (!kick) continue;
    const to = { rotation: turn, x: x + kick.dx, y: y + kick.dy };
    yield { to, button, spin: spinAt(rows, piece, to, kick.isLast) };
  }
  if (doesFit(rotation, x, y - 1)) yield { to: { rotation, x, y: y - 1 }, button: Button.SoftDrop, spin: "none" };
}

/**
 * The next button on the way to a place. It keeps the route in `plan`, and looks for another when gravity has moved the piece off it. Null means no way is left.
 */
export function nextPress(plan: { route: Route | null }, rows: Uint16Array, piece: number, falling: readonly PlacedTile[], goal: Rest): number | null {
  const pose = poseOf(piece, falling);
  if (!pose) return null;
  const key = keyOf(pose);
  const { route } = plan;
  if (route?.steps[route.next + 1]?.pose === key) route.next++;
  else if (route?.steps[route.next]!.pose !== key) plan.route = findRoute(rows, piece, pose, goal);
  return plan.route ? plan.route.steps[plan.route.next]!.button : null;
}
