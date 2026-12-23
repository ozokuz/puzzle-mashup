import { builtBoards } from "../../../core/board";
import type { App } from "../../app";
import { el } from "../dom";
import { Menu } from "../menu";
import { GAME_NAMES, PRESET_NAMES } from "../names";
import type { Screen } from "../screen";

export function titleScreen(app: App): Screen {
  const menu = new Menu(app.sounds, [
    ...builtBoards().map((board) => ({
      label: `${GAME_NAMES[board.gameMode]} ${PRESET_NAMES[board.rulePreset]}`,
      detail: "Play alone",
      run: () => app.play({ matchType: "versus", seats: [{ board }] }),
    })),
    { label: "Options", run: () => app.openOptions() },
    { label: "Quit", run: () => void window.desktop.quit() },
  ]);
  return {
    element: el(
      "section",
      { class: "screen title", "data-screen": "title" },
      el("h1", {}, el("span", {}, "Puzzle"), el("span", {}, "Mashup")),
      menu.element,
      el("p", { class: "hint" }, "↑ ↓ choose · Enter or Ⓐ select · F11 fullscreen"),
    ),
    onNav: (command) => menu.onNav(command),
  };
}
