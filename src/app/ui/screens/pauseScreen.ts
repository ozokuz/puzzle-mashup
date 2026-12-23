import type { App } from "../../app";
import { type Bindings, isBoundTo } from "../../input/bindings";
import { el } from "../dom";
import { Menu } from "../menu";
import type { Screen } from "../screen";

/** The pause inputs also resume. */
export function pauseScreen(app: App, bindings: readonly Bindings[], resume: () => void): Screen {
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
    onPress: (press) => {
      if (bindings.some((b) => isBoundTo(b, "Pause", press))) resume();
    },
  };
}
