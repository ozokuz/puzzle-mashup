import type { App } from "../../app";
import type { Press } from "../../input/device";
import { el } from "../dom";
import { Menu } from "../menu";
import type { Screen } from "../screen";

/** The inputs that may pause also resume. */
export function pauseScreen(app: App, isPause: (press: Press) => boolean, resume: () => void): Screen {
  const menu = new Menu(
    app.sounds,
    [
      { label: "Resume", run: resume },
      { label: "Options", run: () => app.openOptions() },
      { label: "Quit to title", run: () => app.showTitle() },
    ],
    resume,
  );
  return {
    element: el(
      "section",
      { class: "screen overlay", "data-screen": "pause" },
      el("div", { class: "card" }, el("h2", {}, "Paused"), menu.element),
    ),
    onNav: (command) => menu.onNav(command),
    // An input the menu needs only moves the menu, even if a player pauses with it.
    onPress: (press, nav) => {
      if (!nav && isPause(press)) resume();
    },
  };
}
