import { el } from "../dom";
import type { Menu } from "../menu";
import type { Screen } from "../screen";
import { sidePanel } from "./sidePanel";

/** A titled list over the current screen, for longer lists than Options. `title` may be an element, for one that changes. */
export function menuCard(name: string, title: string | HTMLHeadingElement, menu: Menu, hint: string): Screen {
  return {
    element: sidePanel(name, typeof title === "string" ? el("h2", {}, title) : title, menu.element, el("p", { class: "hint" }, hint)),
    onNav: (command) => menu.onNav(command),
  };
}
