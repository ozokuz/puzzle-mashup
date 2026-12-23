import type { NavCommand } from "../input/device";
import type { SoundPlayer } from "../sound/soundPlayer";
import { el } from "./dom";

export interface MenuItem {
  label: string;
  /** Smaller text beside the label. A function is read again after every change. */
  detail?: string | (() => string);
  run?(): void;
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
    this.element.append(...this.rows.map(({ row }) => row));
    this.refresh();
    this.focus(0);
  }

  onNav(command: NavCommand): void {
    const count = this.items.length;
    const item = this.items[this.focused]!;
    if (command === "up") this.focus((this.focused + count - 1) % count);
    else if (command === "down") this.focus((this.focused + 1) % count);
    else if (command === "confirm") this.select(item);
    else if (command === "back") this.onBack?.();
    else if (item.adjust) {
      item.adjust(command === "left" ? -1 : 1);
      this.changed();
    }
  }

  /** Reads every detail again. */
  refresh(): void {
    this.items.forEach(({ detail }, i) => {
      this.rows[i]!.detail.textContent = (typeof detail === "function" ? detail() : detail) ?? "";
    });
  }

  private select(item: MenuItem): void {
    if (!item.run) return;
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
