import type { GameMode } from "../../core/gameModes";
import { GARBAGE_SHAPES, UNITS_PER_ROW } from "../../core/garbage";
import { matchupPercent, type MatchTuning } from "../../core/tuning";
import { GAME_NAMES } from "./names";

export function multiplierText({ multiplierPercent }: MatchTuning): string {
  return `× ${multiplierPercent / 100}`;
}

export function limitText({ landingLimits }: MatchTuning, receiver: GameMode): string {
  const units = landingLimits[receiver];
  if (GARBAGE_SHAPES[receiver].whole === 1) return String(units);
  const rows = units / UNITS_PER_ROW;
  return `${rows} ${rows === 1 ? "row" : "rows"}`;
}

export function travelText({ travelFrames }: MatchTuning): string {
  return `${travelFrames} frames`;
}

export function openerText({ openerPlacements }: MatchTuning): string {
  return openerPlacements === 0 ? "Off" : `${openerPlacements} placements`;
}

/** The settings that count between these games, for everyone in the lobby to see. */
export function tuningSummary(tuning: MatchTuning, games: readonly GameMode[]): string {
  const different = [...new Set(games)];
  const matchups = games.flatMap((sender, i) =>
    games.flatMap((receiver, j) => (i === j ? [] : [`${GAME_NAMES[sender]} → ${GAME_NAMES[receiver]} ${matchupPercent(tuning, sender, receiver)}%`])),
  );
  return [
    `Garbage ${multiplierText(tuning)}`,
    ...new Set(matchups),
    `at once: ${different.map((game) => `${GAME_NAMES[game]} ${limitText(tuning, game)}`).join(", ")}`,
    `travels ${travelText(tuning)}`,
    `opener protection ${openerText(tuning).toLowerCase()}`,
  ].join(" · ");
}
