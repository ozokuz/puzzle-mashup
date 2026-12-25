import type { App } from "../../app";
import { el } from "../dom";
import { delayedNav, Menu } from "../menu";
import type { Screen } from "../screen";
import { sidePanel } from "./sidePanel";

/** Over whatever was on show when a guest's own connection broke, until they are back or give up. */
export function reconnectScreen(app: App): Screen {
  const menu = new Menu(app.sounds, [{ label: "Give up and leave", run: () => app.showTitle() }]);
  return {
    element: sidePanel(
      "reconnect",
      el("h2", {}, "Connection lost"),
      el("p", { role: "status" }, "Trying to get back into the room…"),
      menu.element,
      el("p", { class: "hint" }, "Your place is kept for you"),
    ),
    onNav: delayedNav(menu),
  };
}
