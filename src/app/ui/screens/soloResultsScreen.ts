import type { BoardSetup } from "../../../core/board";
import { FRAMES_PER_SECOND } from "../../../core/match";
import type { App } from "../../app";
import { randomSeed } from "../../room/randomSeed";
import { el } from "../dom";
import { delayedNav, Menu } from "../menu";
import { boardName } from "../names";
import { wholeNumber } from "../roundNumbers";
import type { Screen } from "../screen";
import { playScreen, type RoundSummary } from "./playScreen";

/** One player until they top out, then their results. */
export function playAlone(app: App, board: BoardSetup): void {
  const controls = () => app.soloControls(board.gameMode);
  app.screens.show(
    playScreen(app, {
      play: app.sim.round({ matchType: "versus", seats: [{ board, handling: app.localHandling(0) }] }, randomSeed(), [null], (recording) =>
        app.saveReplay({ players: [{ name: "Player 1", isOwn: true }], series: null, rounds: [recording] }),
      ),
      people: [0],
      controls: () => [controls()],
      pausers: () => [{ seat: 0, controls: controls(), mayPause: true }],
      onOver: (_finish, summary) => app.screens.push(soloResultsScreen(app, board, summary)),
    }),
  );
}

/** A length of time, such as "3:07". */
export function clock(frames: number): string {
  const seconds = Math.floor(frames / FRAMES_PER_SECOND);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function soloResultsScreen(app: App, board: BoardSetup, summary: RoundSummary): Screen {
  const menu = new Menu(app.sounds, [
    { label: "Play again", run: () => app.playAlone(board) },
    { label: "Options", run: () => app.openOptions() },
    { label: "Title screen", run: () => app.showTitle() },
  ]);
  const row = (name: string, value: string) => el("div", {}, el("dt", {}, name), el("dd", {}, value));
  return {
    element: el(
      "section",
      { class: "screen overlay", "data-screen": "results" },
      el(
        "div",
        { class: "card" },
        el("h2", {}, "Topped out"),
        el("p", { class: "subtitle" }, boardName(board)),
        el(
          "dl",
          { class: "stats" },
          row("Time", clock(summary.frames)),
          row("Score", wholeNumber(summary.score)),
          ...(board.gameMode === "blob"
            ? [
                row("Longest chain", String(summary.longestChain)),
                row("Pairs", String(summary.pieces)),
              ]
            : board.gameMode === "capsule"
              ? [
                  row("Viruses", String(summary.viruses)),
                  row("Lines", String(summary.lines)),
                  row("Capsules", String(summary.pieces)),
                ]
            : board.gameMode === "panel"
              ? [
                  row("Panels", String(summary.panels)),
                  row("Longest chain", String(summary.longestChain)),
                  row("Swaps", String(summary.swaps)),
                ]
              : [row("Lines", String(summary.lines)), row("Pieces", String(summary.pieces))]),
        ),
        menu.element,
      ),
    ),
    onNav: delayedNav(menu),
  };
}
