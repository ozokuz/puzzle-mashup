import type { MatchSeries } from "../../../core/room/series";
import type { App } from "../../app";
import type { Room } from "../../room/room";
import { el } from "../dom";
import { Menu, type MenuItem } from "../menu";
import { lostText } from "../names";
import { winnersHeading } from "../score";
import { matchText } from "../scoring";
import type { Screen } from "../screen";
import { finalStandings } from "../standings";
import { resultsScreen } from "./resultsScreen";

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
  return {
    ...resultsScreen("match-results", {
      about: matchText(series),
      heading: winnersHeading(room.lobby, series.winners, "match"),
      notes: [warning, hint],
      content: finalStandings(room.lobby, series, own),
      menu: new Menu(app.sounds, items),
    }),
    onRoomChanged: update,
  };
}
