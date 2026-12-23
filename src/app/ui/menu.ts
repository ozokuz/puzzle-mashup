import type { NavCommand } from "../input/keyboard";
import { el } from "./dom";

export interface MenuItem {
  label: string;
  /** Smaller text under the label. */
  detail?: string;
  run(): void;
}

/** A vertical list with exactly one focused item. Focus is ours, not the browser's, so any device can move it. */
export class Menu {
  readonly element = el("ul", { class: "menu", role: "menu" });
  private focused = 0;
  private readonly rows: HTMLElement[];

  constructor(
    private readonly items: readonly MenuItem[],
    private readonly onBack?: () => void,
  ) {
    this.rows = items.map((item, i) => {
      const row = el("li", { class: "menu-item", role: "menuitem" }, item.label);
      if (item.detail) row.append(el("small", {}, item.detail));
      row.addEventListener("pointermove", () => this.focus(i));
      row.addEventListener("click", () => item.run());
      return row;
    });
    this.element.append(...this.rows);
    this.focus(0);
  }

  onNav(command: NavCommand): void {
    const count = this.items.length;
    if (command === "up") this.focus((this.focused + count - 1) % count);
    else if (command === "down") this.focus((this.focused + 1) % count);
    else if (command === "confirm") this.items[this.focused]!.run();
    else if (command === "back") this.onBack?.();
  }

  private focus(index: number): void {
    this.focused = index;
    this.rows.forEach((row, i) => row.classList.toggle("focused", i === index));
    this.rows[index]!.scrollIntoView({ block: "nearest" });
  }
}
