import type { App } from "../../app";
import { el } from "../dom";
import { fallingPieces } from "../fallingPieces";
import { Menu, type MenuItem } from "../menu";
import type { Screen } from "../screen";
import { playAloneScreen } from "./playAloneScreen";
import { openReplays } from "./replaysScreen";

/** The menu on the left. It stays while something is open to its right. `message` says why somebody is back here. */
export function titleScreen(app: App, message = ""): Screen {
  /** The item whose screen is open. */
  let opened: string | null = null;
  const isOnTop = () => app.screens.top === screen;
  /** An item that opens something to the right of the menu. A click on it while that is open closes it. */
  const opens = (label: string, open: () => void): MenuItem => {
    const run = () => {
      const wasOpen = !isOnTop() && opened === label;
      leaveOpened();
      menu.focusItem(label, "");
      if (wasOpen) return;
      opened = label;
      open();
    };
    return { label, run, adjust: (direction) => direction === 1 && run() };
  };
  const leaveOpened = () => app.screens.returnTo(screen);
  const menu: Menu = new Menu(
    app.sounds,
    [
      opens("Play alone", () => app.screens.push(playAloneScreen(app))),
      { label: "Host a room", run: () => app.hostHere() },
      opens("Join a room", () => app.openJoin()),
      opens("Replays", () => void openReplays(app)),
      opens("Options", () => app.openOptions()),
      { label: "Quit", run: () => void window.desktop.quit() },
    ],
    undefined,
    isOnTop,
  );
  const key = (name: string) => el("kbd", {}, name);
  const screen: Screen = {
    element: el(
      "section",
      { class: "screen title", "data-screen": "title" },
      fallingPieces(),
      el(
        "div",
        { class: "rail" },
        el("h1", {}, "Puzzle ", el("br"), "Mashup"),
        el("p", { class: "warning", role: "status" }, message),
        menu.element,
        el("p", { class: "hint" }, el("span", {}, key("↑↓←→"), "choose"), el("span", {}, key("Enter"), key("Ⓐ"), "select"), el("span", {}, key("Esc"), "back")),
      ),
    ),
    fillsWindow: true,
    menuStays: true,
    onNav: (command) => menu.onNav(command),
    // Whatever was open has closed, also joining a room that hasn't answered yet.
    onReturn: () => app.leaveOnlineRoom(),
  };
  return screen;
}
