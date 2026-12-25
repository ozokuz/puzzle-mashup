import { choiceOf, type Lobby } from "../../core/room/lobby";
import { standings, type MatchSeries, type Standing } from "../../core/room/series";
import { el } from "./dom";
import { gameIcon } from "./gameArt";
import { gamesOf, shortName } from "./names";
import { scoreOf } from "./score";

/** Players that a side panel has room for. */
const PANEL_ROWS = 10;
/** Round wins needed that leave room for a CPU's level beside their circles. */
const FEW_WINS = 5;

/** Nothing scrolls, so nobody is out of sight. */
function columnsFor(players: number): number {
  return players <= 10 ? 1 : players <= 24 ? 2 : players <= 60 ? 3 : 4;
}

/** Icons of games that a row has room for beside a name. */
const ICONS_BY_COLUMNS = [0, 4, 4, 2, 1] as const;

/** Those who fit into a side panel: everyone here, and the best of the others. */
export function leadersAndOwn(all: readonly Standing[], own: readonly number[]): Standing[] {
  const others = all.filter(({ seat }) => !own.includes(seat)).slice(0, Math.max(0, PANEL_ROWS - own.length));
  return all.filter((one) => own.includes(one.seat) || others.includes(one));
}

/** What a seat got from the latest round. A tiebreak round gives no points, only a way out of the tie. */
function lastText({ scoring, rounds, outOfMatch }: MatchSeries, seat: number, last: number): string {
  const { finish, isTiebreak } = rounds.at(-1)!;
  if (outOfMatch.includes(seat) && !finish.flat().includes(seat)) return "Out";
  if (isTiebreak) {
    if (!finish.flat().includes(seat)) return "";
    return !finish[0]!.includes(seat) ? "Out" : finish[0]!.length > 1 ? "Tied" : "Won";
  }
  if (scoring.mode === "firstTo") return last > 0 ? "Won" : "";
  return `+${last}`;
}

const cell = (name: string, ...content: (Node | string)[]) => el("span", { class: name }, ...content);
const header = (totalName: string) => el("li", { class: "standing header" }, cell("place"), cell("icons"), cell("name"), cell("last", "Round"), cell("total", totalName));

interface RowLook {
  series: MatchSeries;
  /** These are marked. */
  own: readonly number[];
  gamesOf(seat: number): readonly HTMLElement[];
  nameOf(seat: number): string;
  totalOf(standing: Standing): Node | string;
}

/** Position, games, name, the latest round and the total. */
function row({ seat, place, last, total }: Standing, { series, own, gamesOf, nameOf, totalOf }: RowLook): HTMLElement {
  return el(
    "li",
    { class: ["standing", ...(own.includes(seat) ? ["own"] : []), ...(place === 1 ? ["first"] : [])].join(" ") },
    cell("place", String(place)), cell("icons", ...gamesOf(seat)), cell("name", nameOf(seat)), cell("last", lastText(series, seat, last)), cell("total", totalOf({ seat, place, last, total })),
  );
}

/** Of `own`, whoever is worth marking: nobody if that is everyone. */
const marked = (own: readonly number[], players: number) => (own.length < players ? own : []);
const iconsOf = (lobby: Lobby, seat: number) => gamesOf(choiceOf(lobby, seat)).map((game) => gameIcon(game));

/** For the side panel after a round: everyone, or in a large match the leaders and the people here. */
export function roundStandings(lobby: Lobby, series: MatchSeries, own: readonly number[]): HTMLElement {
  const all = standings(series);
  const { scoring } = series;
  const isFirstTo = scoring.mode === "firstTo";
  const isTight = isFirstTo && scoring.wins > FEW_WINS;
  const name = (seat: number) => lobby.seats[seat]!.player.name;
  const look: RowLook = {
    series, own: marked(own, all.length), gamesOf: (seat) => iconsOf(lobby, seat), nameOf: (seat) => (isTight ? shortName(name(seat)) : name(seat)), totalOf: ({ seat }) => scoreOf(series, seat),
  };
  const shown = leadersAndOwn(all, own);
  const rows = shown.map((standing, i) => {
    const element = row(standing, look);
    // Others are left out above this one.
    if (i > 0 && all.indexOf(standing) > all.indexOf(shown[i - 1]!) + 1) element.classList.add("after-gap");
    return element;
  });
  return el("ul", { class: "standings brief" }, ...(isFirstTo ? [] : [header("Total")]), ...rows);
}

/** Everyone, best first, in as many columns as it takes. */
export function finalStandings(lobby: Lobby, series: MatchSeries, own: readonly number[]): HTMLElement {
  const all = standings(series);
  const columns = columnsFor(all.length);
  const rows = Math.ceil(all.length / columns);
  const icons = all.map(({ seat }) => iconsOf(lobby, seat));
  const most = Math.max(...icons.map(({ length }) => length));
  const hasIcons = most <= ICONS_BY_COLUMNS[columns]!;
  /** Several columns leave no room for a CPU's level. */
  const nameOf = (seat: number) => {
    const { player } = lobby.seats[seat]!;
    return columns > 1 && player.kind === "cpu" ? `CPU ${seat + 1}` : player.name;
  };
  const look: RowLook = {
    series, own: marked(own, all.length), gamesOf: (seat) => (hasIcons ? icons[all.findIndex((one) => one.seat === seat)]! : []), nameOf, totalOf: ({ total }) => String(total),
  };
  const lines = all.flatMap((standing, i) => (i % rows === 0 ? [header(series.scoring.mode === "firstTo" ? "Wins" : "Total"), row(standing, look)] : [row(standing, look)]));
  // They appear one after the other.
  lines.forEach((line, i) => line.style.setProperty("--order", String(i / lines.length)));
  const list = el("ul", { class: columns > 1 ? "standings many" : "standings" }, ...lines);
  for (const [name, value] of [["--rows", rows + 1], ["--columns", columns], ["--icons", hasIcons ? most : 0]] as const) list.style.setProperty(name, String(value));
  return list;
}
