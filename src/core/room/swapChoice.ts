import { builtBoards, type GameBoardSetup } from "../board";
import { GAME_MODES } from "../gameModes";
import { fields } from "../plainData";
import { SWAP_BOARDS, SWAP_SECONDS } from "../swap";

/** A game with its rule preset. */
export type GameChoice = Omit<GameBoardSetup, "start">;

/** What a player picks in Swap: different games, in the order they take turns. */
export interface SwapChoice {
  boards: GameChoice[];
}

const STEP_SECONDS = 5;
/** The intervals between swaps that a host can pick. */
export const SWAP_INTERVALS: readonly number[] = Array.from(
  { length: (SWAP_SECONDS.most - SWAP_SECONDS.least) / STEP_SECONDS + 1 }, (_, i) => SWAP_SECONDS.least + i * STEP_SECONDS,
);

/** Every set of games that a seat can play, for giving many CPUs one at once. Modern rules where a game has them. */
export function swapChoices(): SwapChoice[] {
  const games = GAME_MODES.flatMap((gameMode): GameChoice[] => {
    const built = builtBoards().filter((board) => board.gameMode === gameMode);
    return [...built.filter((board) => board.rulePreset === "modern"), ...built].slice(0, 1);
  });
  const sets = Array.from({ length: 2 ** games.length }, (_, bits) => games.filter((_, i) => bits & (1 << i)));
  return sets.filter((boards) => boards.length >= SWAP_BOARDS.least && boards.length <= SWAP_BOARDS.most).map((boards) => ({ boards }));
}

const isSame = (a: GameChoice, b: GameChoice) => a.gameMode === b.gameMode && a.rulePreset === b.rulePreset;

/**
 * What can stand at a place of the order: every game that no other place has, and nothing where the player would
 * still have enough. A place after the last board adds one.
 */
export function swapOptions({ boards }: SwapChoice, place: number): (GameChoice | null)[] {
  const isFree = (choice: GameChoice) => boards.every((other, i) => i === place || other.gameMode !== choice.gameMode);
  const mayBeEmpty = place >= SWAP_BOARDS.least || (place < boards.length && boards.length > SWAP_BOARDS.least);
  return [...(mayBeEmpty ? [null] : []), ...builtBoards().filter(isFree)];
}

/** The choice after or before the present one at a place. Taking a board out moves the later ones up. */
export function changeSwapBoard(choice: SwapChoice, place: number, direction: number): SwapChoice {
  const options = swapOptions(choice, place);
  const now = choice.boards[place] ?? null;
  const at = options.findIndex((option) => (option && now ? isSame(option, now) : option === now));
  const next = options[(at + direction + options.length) % options.length]!;
  const boards = [...choice.boards];
  boards.splice(place, 1, ...(next ? [next] : []));
  return { boards };
}

/** Lets a board and the one after it change places. The last one goes to the front. */
export function playLater({ boards }: SwapChoice, place: number): SwapChoice {
  const moved = [...boards];
  const [board] = moved.splice(place, 1);
  if (board) moved.splice((place + 1) % boards.length, 0, board);
  return { boards: moved };
}

/** Undefined for anything that can't be played, from untrusted JSON. */
export function readSwapChoice(raw: unknown): SwapChoice | undefined {
  const { boards } = fields(raw);
  if (!Array.isArray(boards) || boards.length < SWAP_BOARDS.least || boards.length > SWAP_BOARDS.most) return undefined;
  const read = boards.flatMap((board) => readGame(board) ?? []);
  return read.length === boards.length && new Set(read.map((board) => board.gameMode)).size === read.length ? { boards: read } : undefined;
}

export function readGame(raw: unknown): GameChoice | undefined {
  const { gameMode, rulePreset } = fields(raw);
  return builtBoards().find((built) => built.gameMode === gameMode && built.rulePreset === rulePreset);
}
