import type { Lobby } from "../../../core/room/lobby";
import type { MatchSeries } from "../../../core/room/series";
import { el } from "../dom";
import { winnersText } from "../score";
import { progressText } from "../scoring";
import type { Screen } from "../screen";
import { roundStandings } from "../standings";
import { sidePanel } from "./sidePanel";

const SHOWN_MS = 2200;
/** A table takes longer to read than two scores. */
const STANDINGS_SHOWN_MS = 4000;
const shownFor = ({ scoring, points }: MatchSeries) => (scoring.mode === "placement" || points.length > 2 ? STANDINGS_SHOWN_MS : SHOWN_MS);

/** Letters that take two lines. A longer one is smaller. */
const LONG_HEADING = 44;

/** The score between two rounds, beside the boards. Goes on by itself. `own` are the seats of the people here, and `lost` says who has lost their connection. */
export function roundResultScreen(lobby: Lobby, series: MatchSeries, own: readonly number[], next: () => void, lost: () => string = () => ""): Screen {
  const { finish, isTiebreak } = series.rounds.at(-1)!;
  const heading = winnersText(lobby, finish[0]!, isTiebreak ? "tiebreak round" : "round");
  const warning = el("p", { class: "warning", role: "status" }, lost());
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    element: sidePanel(
      "round-result",
      el("p", { class: "eyebrow" }, `Round ${series.rounds.length}`),
      el("h2", heading.length > LONG_HEADING ? { class: "long" } : {}, heading),
      roundStandings(lobby, series, own),
      el("p", { class: "hint" }, progressText(lobby, series)),
      warning,
    ),
    onNav: () => {},
    onRoomChanged: () => (warning.textContent = lost()),
    onOpen: () => {
      timer = setTimeout(next, shownFor(series));
    },
    onClose: () => clearTimeout(timer),
  };
}
