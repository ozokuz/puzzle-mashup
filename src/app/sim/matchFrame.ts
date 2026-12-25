import type { BoardView } from "../../core/boardView";
import type { MatchEvent } from "../../core/events";
import type { Match } from "../../core/match";
import type { SimFrame } from "./simProtocol";

/** In Swap, other boards take time to view, so only seats that show them have them. Null means that the screen hasn't said yet. */
export function viewsOf(match: Match, othersShown: ReadonlySet<number> | null): BoardView[] {
  return match.views((seat) => othersShown?.has(seat) ?? true);
}

/** Where a match stands, for the screen. `isHere` says whether a person at this computer plays the seat. */
export function frameOf(match: Match, views: BoardView[], events: MatchEvent[], isHere: (seat: number) => boolean): SimFrame {
  const { targets, choices, setup } = match;
  const seats = setup.seats.map((_, seat) => seat);
  return {
    type: "frame", frame: match.roundFrame, phase: match.phase, views, events,
    stats: seats.map((seat) => (isHere(seat) ? match.stats(seat) : null)),
    // Alone and between two players there is nothing to choose.
    ...(seats.length > 2 && { targeting: { targets, choices, attackers: seats.map((seat) => (isHere(seat) ? match.attackers(seat) : [])) } }),
  };
}
