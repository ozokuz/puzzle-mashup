import { el } from "../dom";
import { fallingPieces } from "../fallingPieces";
import { delayedNav, type Menu } from "../menu";
import type { Screen } from "../screen";

export interface ResultsParts {
  /** What was played, above the heading. */
  about: string;
  heading: HTMLHeadingElement;
  /** Under the heading. */
  notes?: readonly HTMLElement[];
  /** On the right. */
  content: HTMLElement;
  menu: Menu;
}

/** The whole window after a match, or after a round played alone. The name of each such screen ends in "results", which the style sheet goes by. */
export function resultsScreen(name: `${string}results`, { about, heading, notes = [], content, menu }: ResultsParts): Screen {
  return {
    fillsWindow: true,
    element: el(
      "section",
      { class: "screen overlay", "data-screen": name },
      fallingPieces(),
      el("div", { class: "outcome" }, el("p", { class: "eyebrow" }, about), heading, ...notes, menu.element),
      el("div", { class: "card" }, content),
    ),
    onNav: delayedNav(menu),
  };
}
