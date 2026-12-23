import { builtBoards } from "../../../core/board";
import type { App } from "../../app";
import { el } from "../dom";
import { Menu } from "../menu";
import { boardName } from "../names";
import type { Screen } from "../screen";

export function titleScreen(app: App, message = ""): Screen {
  const menu = new Menu(app.sounds, [
    { label: "Host", detail: "2 players", run: () => app.hostHere() },
    { label: "Join", detail: "A friend's room", run: () => app.openJoin() },
    ...builtBoards().map((board) => ({
      label: boardName(board),
      detail: "Play alone",
      run: () => app.playAlone(board),
    })),
    { label: "Options", run: () => app.openOptions() },
    { label: "Quit", run: () => void window.desktop.quit() },
  ]);
  return {
    element: el(
      "section",
      { class: "screen title", "data-screen": "title" },
      el("h1", {}, el("span", {}, "Puzzle"), el("span", {}, "Mashup")),
      el("p", { class: "warning", role: "status" }, message),
      menu.element,
      el("p", { class: "hint" }, "↑ ↓ choose · Enter or Ⓐ select · F11 fullscreen"),
    ),
    onNav: (command) => menu.onNav(command),
  };
}
