import { FRAMES_PER_SECOND, type MatchSetup } from "../../../core/match";
import type { App } from "../../app";
import { el } from "../dom";
import { Menu } from "../menu";
import { GAME_NAMES, PRESET_NAMES } from "../names";
import type { Screen } from "../screen";

export interface RoundSummary {
  frames: number;
  lines: number;
  pieces: number;
  /** Blob only. */
  points: number;
  longestChain: number;
}

/** Keys mashed as the round ended must not pick an item before the player has seen it. */
const INPUT_DELAY_MS = 400;

function clock(frames: number): string {
  const seconds = Math.floor(frames / FRAMES_PER_SECOND);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function resultsScreen(app: App, setup: MatchSetup, summary: RoundSummary): Screen {
  const menu = new Menu(app.sounds, [
    { label: "Play again", run: () => app.play(setup) },
    { label: "Options", run: () => app.openOptions() },
    { label: "Title screen", run: () => app.showTitle() },
  ]);
  const { gameMode, rulePreset } = setup.seats[0]!.board;
  const row = (name: string, value: string) => el("div", {}, el("dt", {}, name), el("dd", {}, value));
  const openAt = performance.now() + INPUT_DELAY_MS;
  return {
    element: el(
      "section",
      { class: "screen overlay", "data-screen": "results" },
      el(
        "div",
        { class: "card" },
        el("h2", {}, "Topped out"),
        el("p", { class: "subtitle" }, `${GAME_NAMES[gameMode]} ${PRESET_NAMES[rulePreset]}`),
        el(
          "dl",
          { class: "stats" },
          row("Time", clock(summary.frames)),
          ...(gameMode === "blob"
            ? [
                row("Score", String(summary.points)),
                row("Longest chain", String(summary.longestChain)),
                row("Pairs", String(summary.pieces)),
              ]
            : [row("Lines", String(summary.lines)), row("Pieces", String(summary.pieces))]),
        ),
        menu.element,
      ),
    ),
    onNav: (command) => {
      if (performance.now() >= openAt) menu.onNav(command);
    },
  };
}
