import type { Lobby } from "../../../core/room/lobby";
import type { MatchSeries } from "../../../core/room/series";
import { el } from "../dom";
import { hasStandings, scoreCardClass, scoreTable, winnersText } from "../score";
import { progressText } from "../scoring";
import type { Screen } from "../screen";

const SHOWN_MS = 2200;
/** A table takes longer to read than two scores. */
const STANDINGS_SHOWN_MS = 4000;

/** The score between two rounds. Goes on by itself. `own` are the seats of the people here, and `lost` says who has lost their connection. */
export function roundResultScreen(lobby: Lobby, series: MatchSeries, own: readonly number[], next: () => void, lost: () => string = () => ""): Screen {
  const { finish, isTiebreak } = series.rounds.at(-1)!;
  const warning = el("p", { class: "warning", role: "status" }, lost());
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    element: el(
      "section",
      { class: "screen overlay", "data-screen": "round-result" },
      el(
        "div",
        { class: scoreCardClass(series) },
        el("h2", {}, winnersText(lobby, finish[0]!, isTiebreak ? "tiebreak round" : "round")),
        scoreTable(lobby, series, own),
        warning,
        el("p", { class: "hint" }, progressText(lobby, series)),
      ),
    ),
    onNav: () => {},
    onRoomChanged: () => (warning.textContent = lost()),
    onOpen: () => {
      timer = setTimeout(next, hasStandings(series) ? STANDINGS_SHOWN_MS : SHOWN_MS);
    },
    onClose: () => clearTimeout(timer),
  };
}
