import { builtBoards } from "../../../core/board";
import { RULE_PRESETS, type BoardGame, type RulePreset } from "../../../core/gameModes";
import {
  DEFAULT_TUNING, matchupPercent, setLandingLimit, setMatchup, TUNING_CHOICES, type GarbageReceiver, type MatchTuning,
} from "../../../core/tuning";
import { boardsOfSeat } from "../../../core/room/lobby";
import type { App } from "../../app";
import type { Room } from "../../room/room";
import { choice, cycle, Menu, readOnly, type MenuItem } from "../menu";
import { GAME_NAMES, PRESET_NAMES } from "../names";
import type { Screen } from "../screen";
import { limitText, multiplierText, openerText, travelText } from "../tuning";
import { menuCard } from "./menuCard";

/** The five garbage settings of GDD 3.5. Opens over the lobby. Matchup percentages are shown for one rule preset at a time. */
export function tuningScreen(app: App, room: Room): Screen {
  const tuning = () => room.lobby.setup.tuning;
  const set = (changed: MatchTuning) => room.changeSetup({ tuning: changed });
  const close = () => app.screens.pop();
  const games: BoardGame[] = room.lobby.setup.matchType === "fusion" ? ["fusion"] : [...new Set(builtBoards().map((board) => board.gameMode))];

  const chosen = () => room.lobby.seats.flatMap((_, seat) => boardsOfSeat(room.lobby, seat).map((board) => board.gameMode));

  /** Only what this screen shows, so everyone may change it. */
  const { selection, shared, seats } = room.lobby.setup;
  let shownPreset: RulePreset = ((selection === "shared" ? undefined : seats[0]?.choices) ?? shared).versus.rulePreset;
  const receiverOf = (gameMode: BoardGame): GarbageReceiver => (gameMode === "fusion" ? { gameMode } : { gameMode, rulePreset: shownPreset });

  const number = (
    label: string,
    text: () => string,
    choices: () => readonly number[],
    get: () => number,
    change: (value: number) => MatchTuning,
  ): MenuItem => {
    const item = choice(label, text, (direction) => set(change(cycle(choices(), choices().indexOf(get()), direction))));
    return room.isHost ? item : readOnly(item);
  };

  const matchups = games.flatMap((sender) =>
    games.map((receiver): MenuItem => {
      const percent = () => matchupPercent(tuning(), sender, receiverOf(receiver));
      return number(`${GAME_NAMES[sender]} → ${GAME_NAMES[receiver]}`, () => `${percent()}%`,
        () => TUNING_CHOICES.matchup(sender, receiverOf(receiver)), percent,
        (chosenPercent) => setMatchup(tuning(), sender, receiverOf(receiver), chosenPercent));
    }),
  );
  if (!games.includes("fusion")) {
    matchups.unshift(choice("Receiver's rule preset", () => PRESET_NAMES[shownPreset], (direction) => {
      shownPreset = cycle(RULE_PRESETS, RULE_PRESETS.indexOf(shownPreset), direction);
    }));
  }

  const menu = new Menu(
    app.sounds,
    [
      number("Overall multiplier", () => multiplierText(tuning()), () => TUNING_CHOICES.multiplierPercent, () => tuning().multiplierPercent,
        (multiplierPercent) => ({ ...tuning(), multiplierPercent })),
      number("Travel time", () => travelText(tuning()), () => TUNING_CHOICES.travelFrames, () => tuning().travelFrames,
        (travelFrames) => ({ ...tuning(), travelFrames })),
      number("Opener protection", () => openerText(tuning(), chosen()), () => TUNING_CHOICES.openerPlacements, () => tuning().openerPlacements,
        (openerPlacements) => ({ ...tuning(), openerPlacements })),
      ...matchups.map((item, i): MenuItem => (i === 0 ? { ...item, heading: "Matchup percentages" } : item)),
      ...games.map((game, i): MenuItem => ({
        ...number(`To ${GAME_NAMES[game]}`, () => limitText(tuning(), game), () => TUNING_CHOICES.landingLimit(game),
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
