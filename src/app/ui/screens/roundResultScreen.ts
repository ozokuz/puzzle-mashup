import type { Lobby } from "../../../core/room/lobby";
import type { MatchSeries } from "../../../core/room/series";
import { el } from "../dom";
import { scoreTable, winnersText } from "../score";
import type { Screen } from "../screen";

const SHOWN_MS = 2200;

/** The score between two rounds. Goes on by itself. */
export function roundResultScreen(lobby: Lobby, series: MatchSeries, next: () => void): Screen {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    element: el(
      "section",
      { class: "screen overlay", "data-screen": "round-result" },
      el(
        "div",
        { class: "card" },
        el("h2", {}, winnersText(lobby, series.rounds.at(-1)!, "round")),
        scoreTable(lobby, series),
        el("p", { class: "hint" }, `First to ${series.scoring.wins}`),
      ),
    ),
    onNav: () => {},
    onOpen: () => {
      timer = setTimeout(next, SHOWN_MS);
    },
    onClose: () => clearTimeout(timer),
  };
}
