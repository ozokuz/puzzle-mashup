import type { CpuLevel } from "../../core/cpu/levels";
import type { Lobby } from "../../core/room/lobby";
import { currentRound, type MatchSeries } from "../../core/room/series";
import { el } from "./dom";
import { joinNames, nameAndLevel } from "./names";

/** All that this needs of a lobby. A replay has no more. */
export interface NamedSeats {
  readonly seats: readonly { player: { name: string; level?: CpuLevel } }[];
}

/** Winners named in a title. */
const WINNERS_SHOWN = 4;

/** How every round ends for somebody who plays alone. */
export const ALONE_RESULT = "Topped out";

const namesOf = ({ seats }: NamedSeats, winners: readonly number[]) => joinNames(winners.map((seat) => seats[seat]!.player.name), WINNERS_SHOWN);
const deedOf = (winners: readonly number[], prize: string) => `${winners.length === 1 ? "wins" : "share"} the ${prize}`;

/** "Player 1 wins the round", or everyone who shares it. */
export function winnersText(seats: NamedSeats, winners: readonly number[], prize: string): string {
  return `${namesOf(seats, winners)} ${deedOf(winners, prize)}`;
}

/** The same as the heading of a whole screen, with the names large. */
export function winnersHeading(seats: NamedSeats, winners: readonly number[], prize: string): HTMLHeadingElement {
  const isShared = winners.length > 1;
  // A single winner's level is not the name.
  const [names, level] = isShared ? [namesOf(seats, winners), ""] : nameAndLevel(seats.seats[winners[0]!]!.player);
  return largeHeading(names, isShared, ...(level ? [el("span", { class: "level" }, level)] : []), ` ${deedOf(winners, prize)}`);
}

/** The lines that several names may take before they get smaller. */
const LINES = 5;

/** A heading over the left side of a whole screen: `large` as large as there is room for, and the rest under it. `isList` if it names several players. */
export function largeHeading(large: string, isList: boolean, ...rest: (Node | string)[]): HTMLHeadingElement {
  const heading = el("h2", {}, el("span", { class: "who" }, large), ...(rest.length > 0 ? [el("span", { class: "deed" }, ...rest)] : []));
  // A name stays in one line. Several can wrap between them.
  if (isList) heading.classList.add("several");
  heading.style.setProperty("--letters", String(isList ? Math.ceil(large.length / LINES) + 4 : large.length));
  return heading;
}

/**
 * The name and score of everyone who plays the next round, in the order of its seats, or of the seats in `shown`. In First-to there is one pip per
 * win needed, in Placement the points so far. The seats in `own` are marked as yours.
 */
export function scoreCaptions({ seats }: NamedSeats, series: MatchSeries, own: readonly number[] = [], shown = currentRound(series).players): HTMLElement[] {
  return shown.map((seat) => {
    const [short, level] = nameAndLevel(seats[seat]!.player);
    // It gives way where there is little room.
    const extra = level + (own.includes(seat) ? " (you)" : "");
    const name = el("span", { class: "name" }, short, ...(extra ? [el("span", { class: "extra" }, extra)] : []));
    return el("div", { class: "caption" }, name, scoreOf(series, seat));
  });
}

/** One circle for each win needed, or the points so far. */
export function scoreOf({ scoring, points, roundWins }: MatchSeries, seat: number): HTMLElement {
  if (scoring.mode === "placement") return el("span", { class: "points" }, String(points[seat]));
  const wins = roundWins[seat]!;
  const pips = Array.from({ length: scoring.wins }, (_, i) => el("i", { class: i < wins ? "pip won" : "pip" }));
  return el("span", { class: "pips", "data-wins": String(wins) }, ...pips);
}
