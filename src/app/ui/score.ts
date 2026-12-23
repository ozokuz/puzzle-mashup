import type { Lobby } from "../../core/room/lobby";
import type { MatchSeries } from "../../core/room/series";
import { el } from "./dom";

/** "Player 1 wins the round", or everyone who shares it. */
export function winnersText(lobby: Lobby, winners: readonly number[], prize: string): string {
  const names = winners.map((seat) => lobby.seats[seat]!.player.name);
  return names.length === 1 ? `${names[0]} wins the ${prize}` : `${names.join(" and ")} share the ${prize}`;
}

/** Each player's name and round wins, one pip per win needed. `ownSeat` is marked, where only one person plays here. */
export function scoreCaptions(lobby: Lobby, series: MatchSeries, ownSeat?: number): HTMLElement[] {
  const needed = series.scoring.wins;
  return lobby.seats.map(({ player }, seat) => {
    const wins = series.roundWins[seat]!;
    const pips = Array.from({ length: needed }, (_, i) => el("i", { class: i < wins ? "pip won" : "pip" }));
    return el("div", { class: "caption" }, seat === ownSeat ? `${player.name} (you)` : player.name, el("span", { class: "pips", "data-wins": String(wins) }, ...pips));
  });
}

export function scoreTable(lobby: Lobby, series: MatchSeries): HTMLElement {
  return el("div", { class: "score" }, ...scoreCaptions(lobby, series));
}
