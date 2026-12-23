import type { MatchSeries } from "../../../core/room/series";
import type { App } from "../../app";
import type { LocalRoom } from "../../room/localRoom";
import { el } from "../dom";
import { delayedNav, Menu } from "../menu";
import { scoreTable, winnersText } from "../score";
import type { Screen } from "../screen";

export function matchResultsScreen(app: App, room: LocalRoom, series: MatchSeries): Screen {
  const menu = new Menu(app.sounds, [
    { label: "Rematch", run: () => room.startMatch() },
    { label: "Match setup", run: () => room.openLobby() },
    { label: "Options", run: () => app.openOptions() },
    { label: "Title screen", run: () => app.showTitle() },
  ]);
  return {
    element: el(
      "section",
      { class: "screen overlay", "data-screen": "match-results" },
      el(
        "div",
        { class: "card" },
        el("h2", {}, winnersText(room.lobby, series.winners, "match")),
        scoreTable(room.lobby, series),
        menu.element,
      ),
    ),
    onNav: delayedNav(menu),
  };
}
