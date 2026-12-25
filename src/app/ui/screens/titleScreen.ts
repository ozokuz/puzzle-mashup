import { builtBoards } from "../../../core/board";
import type { App } from "../../app";
import { el } from "../dom";
import { logo } from "../gameArt";
import { Menu } from "../menu";
import { boardName } from "../names";
import type { Screen } from "../screen";
import { openReplays } from "./replaysScreen";

export function titleScreen(app: App, message = ""): Screen {
  const menu = new Menu(app.sounds, [
    { label: "Host", detail: "2 to 99 players", run: () => app.hostHere() },
    { label: "Join", detail: "A friend's room", run: () => app.openJoin() },
    // One row per game: Classic on the left, Modern on the right.
    ...builtBoards().map((board, i, all) => ({
      label: boardName(board),
      games: () => [board.gameMode],
      beside: all[i - 1]?.gameMode === board.gameMode,
      ...(i === 0 ? { heading: "Play alone" } : {}),
      run: () => app.playAlone(board),
    })),
    { label: "Replays", run: () => void openReplays(app) },
    { label: "Options", beside: true, run: () => app.openOptions() },
    { label: "Quit", run: () => void window.desktop.quit() },
  ]);
  return {
    element: el(
      "section",
      { class: "screen title", "data-screen": "title" },
      logo(),
      el("p", { class: "warning", role: "status" }, message),
      menu.element,
      el("p", { class: "hint" }, "↑ ↓ ← → choose · Enter or Ⓐ select · F11 fullscreen"),
    ),
    onNav: (command) => menu.onNav(command),
  };
}
