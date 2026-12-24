import type { Lobby } from "../../core/room/lobby";
import { standings, type MatchSeries } from "../../core/room/series";
import { el } from "./dom";

/** The most players in one column, by how many there are in all. Nothing scrolls, so nobody is out of sight. */
function rowsFor(players: number): number {
  const columns = players <= 10 ? 1 : players <= 24 ? 2 : players <= 45 ? 3 : players <= 68 ? 4 : 5;
  return Math.ceil(players / columns);
}

/** What a seat got from the latest round. A tiebreak round gives no points, only a way out of the tie. */
function lastText({ scoring, rounds }: MatchSeries, seat: number, last: number): string {
  const { finish, isTiebreak } = rounds.at(-1)!;
  if (isTiebreak) {
    if (!finish.flat().includes(seat)) return "";
    return !finish[0]!.includes(seat) ? "Out" : finish[0]!.length > 1 ? "Tied" : "Won";
  }
  if (scoring.mode === "firstTo") return last > 0 ? "Won" : "";
  return `+${last}`;
}

/** Everyone's position, the latest round and the total, best first. `own` are marked, unless that is everyone. */
export function standingsTable(lobby: Lobby, series: MatchSeries, own: readonly number[]): HTMLElement {
  const all = standings(series);
  const rows = rowsFor(all.length);
  const isMany = all.length > rows;
  /** Several columns leave no room for a CPU's level. */
  const nameOf = (seat: number) => {
    const { player } = lobby.seats[seat]!;
    return isMany && player.kind === "cpu" ? `CPU ${seat + 1}` : player.name;
  };
  const cells = (place: string, name: string, last: string, total: string) => [
    el("span", { class: "place" }, place), el("span", { class: "name" }, name), el("span", { class: "last" }, last), el("span", { class: "total" }, total),
  ];
  const totalName = series.scoring.mode === "firstTo" ? "Wins" : "Total";
  const lines = all.flatMap(({ seat, place, last, total }, i) => {
    const isOwn = own.length < all.length && own.includes(seat);
    const line = el("li", { class: isOwn ? "standing own" : "standing" }, ...cells(String(place), nameOf(seat), lastText(series, seat, last), String(total)));
    return i % rows === 0 ? [el("li", { class: "standing header" }, ...cells("", "", "Round", totalName)), line] : [line];
  });
  const list = el("ul", { class: isMany ? "standings many" : "standings" }, ...lines);
  list.style.setProperty("--rows", String(rows + 1));
  return list;
}
