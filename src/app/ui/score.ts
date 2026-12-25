import type { Lobby } from "../../core/room/lobby";
import { currentRound, type MatchSeries } from "../../core/room/series";
import { el } from "./dom";
import { joinNames } from "./names";
import { standingsTable } from "./standings";

/** All that this needs of a lobby. A replay has no more. */
export interface NamedSeats {
  readonly seats: readonly { player: { name: string } }[];
}

/** Winners named in a title. */
const WINNERS_SHOWN = 4;

/** How every round ends for somebody who plays alone. */
export const ALONE_RESULT = "Topped out";

/** "Player 1 wins the round", or everyone who shares it. */
export function winnersText({ seats }: NamedSeats, winners: readonly number[], prize: string): string {
  const names = winners.map((seat) => seats[seat]!.player.name);
  return names.length === 1 ? `${names[0]} wins the ${prize}` : `${joinNames(names, WINNERS_SHOWN)} share the ${prize}`;
}

/**
 * The name and score of everyone who plays the next round, in the order of its seats, or of the seats in `shown`. In First-to there is one pip per
 * win needed, in Placement the points so far. The seats in `own` are marked as yours.
 */
export function scoreCaptions({ seats }: NamedSeats, series: MatchSeries, own: readonly number[] = [], shown = currentRound(series).players): HTMLElement[] {
  const { scoring } = series;
  const score = (seat: number) => {
    if (scoring.mode === "placement") return el("span", { class: "points" }, String(series.points[seat]));
    const wins = series.roundWins[seat]!;
    const pips = Array.from({ length: scoring.wins }, (_, i) => el("i", { class: i < wins ? "pip won" : "pip" }));
    return el("span", { class: "pips", "data-wins": String(wins) }, ...pips);
  };
  return shown.map((seat) => {
    const { player } = seats[seat]!;
    // What stands in brackets gives way where there is little room.
    const [short, ...rest] = (own.includes(seat) ? `${player.name} (you)` : player.name).split(" (");
    const name = el("span", { class: "name" }, short!, ...(rest.length > 0 ? [el("span", { class: "extra" }, ` (${rest.join(" (")}`)] : []));
    return el("div", { class: "caption" }, name, score(seat));
  });
}

/** The score after a round or a match: circles for First-to between two players, and otherwise the standings. */
export function scoreTable(lobby: Lobby, series: MatchSeries, own: readonly number[]): HTMLElement {
  if (!hasStandings(series)) return el("div", { class: "score" }, ...scoreCaptions(lobby, series, [], lobby.seats.map((_, seat) => seat)));
  return standingsTable(lobby, series, own);
}

export function hasStandings({ scoring, points }: MatchSeries): boolean {
  return scoring.mode === "placement" || points.length > 2;
}

/** The card around `scoreTable`. */
export function scoreCardClass(series: MatchSeries): string {
  return hasStandings(series) ? "card with-standings" : "card";
}
