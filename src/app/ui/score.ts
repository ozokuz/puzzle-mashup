import type { Lobby } from "../../core/room/lobby";
import type { MatchSeries } from "../../core/room/series";
import { el } from "./dom";
import { joinNames } from "./names";

/** Winners named in a title. */
const WINNERS_SHOWN = 4;
/** From this many players on, the score takes several columns. */
const MANY_PLAYERS = 9;

/** "Player 1 wins the round", or everyone who shares it. */
export function winnersText(lobby: Lobby, winners: readonly number[], prize: string): string {
  const names = winners.map((seat) => lobby.seats[seat]!.player.name);
  return names.length === 1 ? `${names[0]} wins the ${prize}` : `${joinNames(names, WINNERS_SHOWN)} share the ${prize}`;
}

/** Each player's name and round wins, one pip per win needed. `ownSeat` is marked, where only one person plays here. */
export function scoreCaptions(lobby: Lobby, series: MatchSeries, ownSeat?: number): HTMLElement[] {
  const needed = series.scoring.wins;
  return lobby.seats.map(({ player }, seat) => {
    const wins = series.roundWins[seat]!;
    const pips = Array.from({ length: needed }, (_, i) => el("i", { class: i < wins ? "pip won" : "pip" }));
    // What stands in brackets gives way where there is little room.
    const [short, ...rest] = (seat === ownSeat ? `${player.name} (you)` : player.name).split(" (");
    const name = el("span", { class: "name" }, short!, ...(rest.length > 0 ? [el("span", { class: "extra" }, ` (${rest.join(" (")}`)] : []));
    return el("div", { class: "caption" }, name, el("span", { class: "pips", "data-wins": String(wins) }, ...pips));
  });
}

/** Everyone, with the most round wins first. */
export function scoreTable(lobby: Lobby, series: MatchSeries): HTMLElement {
  const captions = scoreCaptions(lobby, series);
  const isLong = captions.length >= MANY_PLAYERS;
  if (isLong) for (const caption of captions) caption.classList.add("small");
  const order = captions.map((_, seat) => seat).sort((a, b) => series.roundWins[b]! - series.roundWins[a]! || a - b);
  return el("div", { class: isLong ? "score many" : "score" }, ...order.map((seat) => captions[seat]!));
}
