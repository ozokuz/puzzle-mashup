import type { NavCommand } from "../input/device";
import type { SoundPlayer } from "../sound/soundPlayer";
import { el } from "./dom";

export interface MenuItem {
  label: string;
  /** Smaller text beside the label. A function is read again after every change. */
  detail?: string | (() => string);
  run?(): void;
  /** A heading above this item. Items after it belong to the same group. */
  heading?: string;
  /** Left out of the list for now. Read again after every change. */
  hidden?(): boolean;
  /** Dimmed, because selecting it does nothing for now. */
  dimmed?(): boolean;
  /** Left and right change a value. */
  adjust?(direction: -1 | 1): void;
}

/** A vertical list with exactly one focused item. Focus is ours, not the browser's, so any device can move it. */
export class Menu {
  readonly element = el("ul", { class: "menu", role: "menu" });
  private focused = 0;
  private readonly rows: { row: HTMLElement; detail: HTMLElement }[];

  constructor(
    private readonly sounds: SoundPlayer,
    private readonly items: readonly MenuItem[],
    private readonly onBack?: () => void,
  ) {
    this.rows = items.map((item, i) => {
      const detail = el("small");
      const row = el("li", { class: "menu-item", role: "menuitem" }, item.label, detail);
      row.addEventListener("pointermove", () => this.focus(i));
      row.addEventListener("click", () => this.select(item));
      return { row, detail };
    });
    let group = "";
    items.forEach(({ heading }, i) => {
      if (heading) this.element.append(el("li", { class: "menu-heading", role: "presentation" }, (group = heading)));
      const { row } = this.rows[i]!;
      row.dataset.group = group;
      this.element.append(row);
    });
    this.refresh();
    this.focus(0);
  }

  onNav(command: NavCommand): void {
    const item = this.items[this.focused]!;
    if (command === "up") this.focus(this.nextShown(-1));
    else if (command === "down") this.focus(this.nextShown(1));
    else if (command === "confirm") this.select(item);
    else if (command === "back") this.onBack?.();
    else if (item.adjust) {
      item.adjust(command === "left" ? -1 : 1);
      this.changed();
    }
  }

  /** Reads every detail again, and which items are shown. */
  refresh(): void {
    this.items.forEach(({ detail, hidden, dimmed }, i) => {
      const { row, detail: text } = this.rows[i]!;
      text.textContent = (typeof detail === "function" ? detail() : detail) ?? "";
      row.hidden = hidden?.() ?? false;
      row.classList.toggle("dimmed", dimmed?.() ?? false);
    });
  }

  private nextShown(direction: -1 | 1): number {
    const count = this.items.length;
    let index = this.focused;
    do index = (index + direction + count) % count;
    while (this.rows[index]!.row.hidden);
    return index;
  }

  private select(item: MenuItem): void {
    if (!item.run || item.dimmed?.()) return;
    this.sounds.play("menuConfirm");
    item.run();
    this.refresh();
  }

  private changed(): void {
    this.refresh();
    this.sounds.play("menuMove");
  }

  private focus(index: number): void {
    if (index !== this.focused) this.sounds.play("menuMove");
    this.focused = index;
    this.rows.forEach(({ row }, i) => row.classList.toggle("focused", i === index));
    this.rows[index]!.row.scrollIntoView({ block: "nearest" });
  }
}

/** Keys mashed as a round ended must not pick an item before the player has seen it. */
const INPUT_DELAY_MS = 400;

/** A menu's onNav that ignores input at first. */
export function delayedNav(menu: Menu): (command: NavCommand) => void {
  const openAt = performance.now() + INPUT_DELAY_MS;
  return (command) => {
    if (performance.now() >= openAt) menu.onNav(command);
  };
}
