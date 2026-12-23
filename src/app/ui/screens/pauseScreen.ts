import type { App } from "../../app";
import { el } from "../dom";
import { Menu } from "../menu";
import type { Screen } from "../screen";

/** The pause keys also resume. */
export function pauseScreen(app: App, pauseKeys: readonly string[], resume: () => void): Screen {
  const menu = new Menu(
    [
      { label: "Resume", run: resume },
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
    onPress: (code) => {
      if (pauseKeys.includes(code)) resume();
    },
  };
}
