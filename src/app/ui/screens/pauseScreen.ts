import type { App } from "../../app";
import type { Press } from "../../input/device";
import { el } from "../dom";
import { Menu } from "../menu";
import type { Screen } from "../screen";

export interface PauseOptions {
  title: string;
  /** The inputs that may pause also resume. */
  isPause(press: Press): boolean;
  /** Null if only someone at another computer may resume. */
  resume: (() => void) | null;
  quitLabel?: string;
}

export function pauseScreen(app: App, { title, isPause, resume, quitLabel = "Quit to title" }: PauseOptions): Screen {
  const menu = new Menu(
    app.sounds,
    [
      ...(resume ? [{ label: "Resume", run: resume }] : []),
      { label: "Options", run: () => app.openOptions() },
      { label: quitLabel, run: () => app.showTitle() },
    ],
    () => resume?.(),
  );
  return {
    element: el(
      "section",
      { class: "screen overlay", "data-screen": "pause" },
      el(
        "div",
        { class: "card" },
        el("h2", {}, title),
        menu.element,
        ...(resume ? [] : [el("p", { class: "hint" }, "Only the host can resume")]),
      ),
    ),
    onNav: (command) => menu.onNav(command),
    // An input the menu needs only moves the menu, even if a player pauses with it.
    onPress: (press, nav) => {
      if (!nav && isPause(press)) resume?.();
    },
  };
}
