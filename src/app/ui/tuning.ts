import type { BoardGame } from "../../core/gameModes";
import { GARBAGE_SHAPES, UNITS_PER_ROW } from "../../core/garbage";
import type { BoardChoice } from "../../core/room/lobby";
import { matchupPercent, openerActions, type MatchTuning } from "../../core/tuning";
import { boardName, GAME_NAMES } from "./names";

export function multiplierText({ multiplierPercent }: MatchTuning): string {
  return `× ${multiplierPercent / 100}`;
}

export function limitText({ landingLimits }: MatchTuning, receiver: BoardGame): string {
  const units = landingLimits[receiver];
  if (GARBAGE_SHAPES[receiver].whole === 1) return String(units);
  const rows = units / UNITS_PER_ROW;
  return `${rows} ${rows === 1 ? "row" : "rows"}`;
}

export function travelText({ travelFrames }: MatchTuning): string {
  return `${travelFrames} frames`;
}

export function openerText(tuning: MatchTuning, games: readonly BoardGame[]): string {
  const { openerPlacements } = tuning;
  if (openerPlacements === 0) return "Off";
  const swaps = `${openerActions(tuning, "panel")} swaps`;
  const others = `${openerPlacements} placements`;
  if (!games.includes("panel")) return others;
  return games.every((game) => game === "panel") ? swaps : `${others}, ${swaps} in Panel`;
}

/** More than three games make too many percentages for the summary. */
const MATCHUPS_SHOWN = 9;

/**
 * The settings that count between these boards, for everyone in the lobby to see. The receiver's rule preset
 * decides a percentage, so it is named when the players use different ones.
 */
export function tuningSummary(tuning: MatchTuning, all: readonly BoardChoice[]): string {
  // Many players still play only a few different games.
  const boards = [...new Map(all.map((board) => [boardName(board), board])).values()];
  const hasTwo = (board: BoardChoice) => all.filter((other) => boardName(other) === boardName(board)).length > 1;
  const games = boards.map((board) => board.gameMode);
  const isMixed = new Set(boards.map((board) => (board.gameMode === "fusion" ? null : board.rulePreset))).size > 1;
  const matchups = games.flatMap((sender, i) =>
    boards.flatMap((receiver, j) => {
      const name = isMixed ? boardName(receiver) : GAME_NAMES[receiver.gameMode];
      return i === j && !hasTwo(receiver) ? [] : [`${GAME_NAMES[sender]} → ${name} ${matchupPercent(tuning, sender, receiver)}%`];
    }),
  );
  const shown = [...new Set(matchups)];
  return [
    `Garbage ${multiplierText(tuning)}`,
    ...(shown.length > MATCHUPS_SHOWN ? [`${shown.length} matchup percentages under Match tuning`] : shown),
    `at once: ${[...new Set(games)].map((game) => `${GAME_NAMES[game]} ${limitText(tuning, game)}`).join(", ")}`,
    `travels ${travelText(tuning)}`,
    `opener protection ${openerText(tuning, games).replace("Off", "off")}`,
  ].join(" · ");
}
