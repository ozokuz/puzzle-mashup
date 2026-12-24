import type { MatchSeries } from "../../../core/room/series";
import type { App } from "../../app";
import type { Room } from "../../room/room";
import { el } from "../dom";
import { delayedNav, Menu, type MenuItem } from "../menu";
import { lostText } from "../names";
import { hasStandings, scoreCardClass, scoreTable, winnersText } from "../score";
import type { Screen } from "../screen";

export function matchResultsScreen(app: App, room: Room, series: MatchSeries): Screen {
  const own = room.lobby.seats.flatMap((_, seat) => (room.localPlayer(seat) === null ? [] : [seat]));
  const lost = () => lostText(room.lobby.seats.flatMap(({ player }, seat) => (room.isAbsent(seat) ? [player.name] : [])));
  const warning = el("p", { class: "warning", role: "status" });
  const hintText = () => {
    const { waitingForSeat } = room;
    if (room.isHost) return waitingForSeat > 0 ? `${waitingForSeat} more ${waitingForSeat === 1 ? "wants" : "want"} to play, so a rematch opens the match setup first` : "";
    return waitingForSeat > 0 ? "You get a seat once the host goes on" : "Waiting for the host to choose a rematch or a new setup";
  };
  const hint = el("p", { class: "hint" });
  const update = () => {
    warning.textContent = lost();
    hint.textContent = hintText();
    hint.hidden = hint.textContent === "";
  };
  update();
  const items: MenuItem[] = [
    // The host decides for everyone.
    ...(room.isHost
      ? [
          { label: "Rematch", run: () => room.startMatch() },
          { label: "Match setup", run: () => room.openLobby() },
        ]
      : []),
    { label: "Options", run: () => app.openOptions() },
    { label: room.leaveLabel, run: () => app.showTitle() },
  ];
  // Beside a table there is room for two short rows.
  const menu = new Menu(app.sounds, hasStandings(series) ? items.map((item, i) => (i % 2 === 1 ? { ...item, beside: true } : item)) : items);
  return {
    element: el(
      "section",
      { class: "screen overlay", "data-screen": "match-results" },
      el(
        "div",
        { class: scoreCardClass(series) },
        el("h2", {}, winnersText(room.lobby, series.winners, "match")),
        scoreTable(room.lobby, series, own),
        warning,
        menu.element,
        hint,
      ),
    ),
    onNav: delayedNav(menu),
    onRoomChanged: update,
  };
}
