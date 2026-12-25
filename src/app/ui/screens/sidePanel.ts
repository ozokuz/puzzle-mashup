import { el } from "../dom";

/**
 * A panel at the right edge, over the lobby or the boards, which are dimmed but stay in view. The style sheet makes a
 * panel of everything that opens there, so screens that open from the title too look right in both places.
 */
export function sidePanel(name: string, ...content: (Node | string)[]): HTMLElement {
  return el("section", { class: "screen overlay compact", "data-screen": name }, el("div", { class: "card" }, ...content));
}
