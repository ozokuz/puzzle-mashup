import { builtBoards } from "../../../core/board";
import type { BoardGame } from "../../../core/gameModes";
import {
  DEFAULT_TUNING, matchupPercent, setLandingLimit, setMatchup, TUNING_CHOICES, type MatchTuning,
} from "../../../core/tuning";
import { boardOf } from "../../../core/room/lobby";
import type { App } from "../../app";
import type { Room } from "../../room/room";
import { choice, cycle, Menu, readOnly, type MenuItem } from "../menu";
import { GAME_NAMES } from "../names";
import type { Screen } from "../screen";
import { limitText, multiplierText, openerText, travelText } from "../tuning";
import { menuCard } from "./menuCard";

/** The five garbage settings of GDD 3.5. Opens over the lobby. */
export function tuningScreen(app: App, room: Room): Screen {
  const tuning = () => room.lobby.setup.tuning;
  const set = (changed: MatchTuning) => room.changeSetup({ tuning: changed });
  const close = () => app.screens.pop();
  const games: BoardGame[] = room.lobby.setup.matchType === "fusion" ? ["fusion"] : [...new Set(builtBoards().map((board) => board.gameMode))];

  const chosen = () => room.lobby.seats.map((_, seat) => boardOf(room.lobby, seat).gameMode);

  const number = (
    label: string,
    text: () => string,
    choices: readonly number[],
    get: () => number,
    change: (value: number) => MatchTuning,
  ): MenuItem => {
    const item = choice(label, text, (direction) => set(change(cycle(choices, choices.indexOf(get()), direction))));
    return room.isHost ? item : readOnly(item);
  };

  const menu = new Menu(
    app.sounds,
    [
      number("Overall multiplier", () => multiplierText(tuning()), TUNING_CHOICES.multiplierPercent, () => tuning().multiplierPercent,
        (multiplierPercent) => ({ ...tuning(), multiplierPercent })),
      number("Travel time", () => travelText(tuning()), TUNING_CHOICES.travelFrames, () => tuning().travelFrames,
        (travelFrames) => ({ ...tuning(), travelFrames })),
      number("Opener protection", () => openerText(tuning(), chosen()), TUNING_CHOICES.openerPlacements, () => tuning().openerPlacements,
        (openerPlacements) => ({ ...tuning(), openerPlacements })),
      ...games.flatMap((sender) =>
        games.map((receiver, i): MenuItem => ({
          ...number(`${GAME_NAMES[sender]} → ${GAME_NAMES[receiver]}`, () => `${matchupPercent(tuning(), sender, receiver)}%`,
            TUNING_CHOICES.matchup(sender, receiver), () => matchupPercent(tuning(), sender, receiver),
            (percent) => setMatchup(tuning(), sender, receiver, percent)),
          ...(sender === games[0] && i === 0 ? { heading: "Matchup percentages" } : {}),
        })),
      ),
      ...games.map((game, i): MenuItem => ({
        ...number(`To ${GAME_NAMES[game]}`, () => limitText(tuning(), game), TUNING_CHOICES.landingLimit(game),
          () => tuning().landingLimits[game], (units) => setLandingLimit(tuning(), game, units)),
        ...(i === 0 ? { heading: "Most that lands at once" } : {}),
      })),
      { heading: "Match tuning", label: "Restore defaults", hidden: () => !room.isHost, run: () => set(DEFAULT_TUNING) },
      { label: "Back", run: close },
    ],
    close,
  );
  const hint = room.isHost ? "← → change · Everyone sees these in the lobby" : "Only the host changes these";
  return { ...menuCard("tuning", "Match tuning", menu, hint), onRoomChanged: () => menu.refresh() };
}
