import type { BoardSetup } from "../../../core/board";
import type { App } from "../../app";
import { randomSeed } from "../../room/randomSeed";
import { el } from "../dom";
import { delayedNav, Menu } from "../menu";
import { boardName } from "../names";
import { clock, wholeNumber } from "../roundNumbers";
import { ALONE_RESULT } from "../score";
import type { Screen } from "../screen";
import { playScreen, type RoundSummary } from "./playScreen";

/** One player until they top out, then their results. */
export function playAlone(app: App, board: BoardSetup): void {
  const seed = randomSeed();
  const controls = () => app.soloControls(board.gameMode);
  app.screens.show(
    playScreen(app, {
      play: app.sim.round({ matchType: "versus", seats: [{ board, handling: app.localHandling(0) }] }, seed, { matchSeed: seed, players: [0] }, [null], (recording) =>
        app.saveReplay({ players: [{ name: "Player 1", isOwn: true }], series: null, rounds: [recording] }),
      ),
      people: [0],
      controls: () => [controls()],
      pausers: () => [{ seat: 0, controls: controls(), mayPause: true }],
      onOver: (_finish, summary) => app.screens.push(soloResultsScreen(app, board, summary)),
    }),
  );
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
        el("h2", {}, ALONE_RESULT),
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
