import { el } from "../dom";
import type { Menu } from "../menu";
import type { Screen } from "../screen";

/** A titled list over the current screen, for longer lists than Options. */
export function menuCard(name: string, title: string, menu: Menu, hint: string): Screen {
  return {
    element: el(
      "section",
      { class: "screen overlay compact", "data-screen": name },
      el("div", { class: "card" }, el("h2", {}, title), menu.element, el("p", { class: "hint" }, hint)),
    ),
    onNav: (command) => menu.onNav(command),
  };
}
