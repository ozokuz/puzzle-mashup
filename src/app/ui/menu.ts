import type { NavCommand } from "../input/device";
import type { BoardGame } from "../../core/gameModes";
import type { SoundPlayer } from "../sound/soundPlayer";
import { el, onPointerMoved } from "./dom";
import { gameIcon } from "./gameArt";

export interface MenuItem {
  label: string;
  /** Smaller text beside the label. A function is read again after every change. */
  detail?: string | (() => string);
  /** The games that the item is about, shown as icons. Read again after every change. */
  games?(): readonly BoardGame[];
  run?(): void;
  /** A heading above this item. Items after it belong to the same group. */
  heading?: string;
  /** Left out of the list for now. Read again after every change. */
  hidden?(): boolean;
  /** Dimmed, because selecting it does nothing for now. */
  dimmed?(): boolean;
  /** Stands to the right of the item before it. Left and right go between the two. */
  beside?: boolean;
  /** Names the item in lists that change by themselves, so that focus stays on it. */
  key?: string;
  /** Left and right change a value. */
  adjust?(direction: -1 | 1): void;
  /** Stands under the label and the detail, over the whole width of the item. */
  below?: HTMLElement;
  /** Where the item and its heading go, for a menu that isn't one list. They are added after what is there. */
  into?: HTMLElement;
}

/** The value after or before this one, going around. */
export function cycle<T>(values: readonly T[], at: number, direction: number): T {
  return values[(at + direction + values.length) % values.length]!;
}

/** A value that left and right change. Selecting it moves on to the next. */
export function choice(label: string, detail: () => string, adjust: (direction: -1 | 1) => void): MenuItem {
  return { label, detail, adjust, run: () => adjust(1) };
}

/** The same item as something to look at, for people who may not change it. */
export function readOnly({ adjust: _adjust, run: _run, ...item }: MenuItem): MenuItem {
  return { ...item, dimmed: () => true };
}

/** A vertical list with exactly one focused item. Focus is ours, not the browser's, so any device can move it. */
export class Menu {
  readonly element = el("ul", { class: "menu", role: "menu" });
  /** For what a screen shows beside the list. Runs whenever the details are read again. */
  onRefresh?: () => void;
  private focused = 0;
  /** Which side of a pair was focused last, so that moving up and down stays in one column. */
  private rightSide = false;
  private items: readonly MenuItem[] = [];
  private rows: { row: HTMLElement; detail: HTMLElement; icons: HTMLElement | null }[] = [];

  constructor(
    private readonly sounds: SoundPlayer,
    items: readonly MenuItem[],
    private readonly onBack?: () => void,
    /** Asked before the mouse moves the focus: a menu that stays on show under another screen can only be clicked. */
    private readonly takesFocus: () => boolean = () => true,
  ) {
    this.setItems(items);
    // The list gets shorter when the window does, or when something appears beside it.
    new ResizeObserver(() => this.showFocused()).observe(this.element);
  }

  /** Replaces the whole list. Focus stays on the item with the same key, or else at the same place. */
  setItems(items: readonly MenuItem[]): void {
    const key = this.items[this.focused]?.key;
    const kept = key === undefined ? -1 : items.findIndex((item) => item.key === key);
    if (kept >= 0) this.focused = kept;
    this.items = items;
    this.element.replaceChildren();
    this.rows = items.map((item, i) => {
      const detail = el("small");
      const icons = item.games ? el("span", { class: "game-icons" }) : null;
      const row = el("li", { class: "menu-item", role: "menuitem" }, item.label, ...(icons ? [icons] : []), detail, ...(item.below ? [item.below] : []));
      onPointerMoved(row, () => {
        if (!this.takesFocus()) return;
        if (this.partnerOf(i) !== null) this.rightSide = item.beside ?? false;
        this.focus(i);
      });
      row.addEventListener("click", () => this.select(item));
      return { row, detail, icons };
    });
    let group = "";
    items.forEach(({ heading, into = this.element }, i) => {
      if (heading) into.append(el("li", { class: "menu-heading", role: "presentation" }, (group = heading)));
      const { row } = this.rows[i]!;
      row.dataset.group = group;
      if (this.partnerOf(i) !== null) row.classList.add("paired");
      into.append(row);
    });
    this.refresh();
    this.focused = Math.min(this.focused, items.length - 1);
    if (this.rows[this.focused]!.row.hidden) this.focused = this.nextShown(1);
    this.focus(this.focused);
  }

  /** Replaces the list and stays on the same item, wherever it is now. Without it, focus stays at the same place. */
  replaceItems(items: readonly MenuItem[]): void {
    const { label } = this.items[this.focused]!;
    const { group } = this.rows[this.focused]!.row.dataset;
    this.setItems(items);
    this.focusItem(label, group ?? "");
  }

  /** Its place among the items. */
  get focusedIndex(): number {
    return this.focused;
  }

  onNav(command: NavCommand): void {
    const item = this.items[this.focused]!;
    const partner = this.partnerOf(this.focused);
    if (command === "up") this.focus(this.nextRow(-1));
    else if (command === "down") this.focus(this.nextRow(1));
    else if (command === "confirm") this.select(item);
    else if (command === "back") this.onBack?.();
    else if (partner !== null) {
      this.rightSide = partner > this.focused;
      this.focus(partner);
    } else if (item.adjust) {
      item.adjust(command === "left" ? -1 : 1);
      this.changed();
    }
  }

  /** Reads every detail again, and which items are shown. */
  refresh(): void {
    this.items.forEach(({ detail, hidden, dimmed, games }, i) => {
      const { row, detail: text, icons } = this.rows[i]!;
      text.textContent = (typeof detail === "function" ? detail() : detail) ?? "";
      const shown = games?.() ?? [];
      if (icons && icons.dataset.games !== shown.join(" ")) {
        icons.dataset.games = shown.join(" ");
        icons.replaceChildren(...shown.map((game) => gameIcon(game)));
      }
      row.hidden = hidden?.() ?? false;
      row.classList.toggle("dimmed", dimmed?.() ?? false);
    });
    this.onRefresh?.();
    // Somebody on another computer may have changed what the list shows.
    if (this.rows[this.focused]?.row.hidden) this.focus(this.nextShown(1));
  }

  /** Focuses an item by its label and the heading it stands under. */
  focusItem(label: string, group: string): void {
    const index = this.items.findIndex((item, i) => item.label === label && this.rows[i]!.row.dataset.group === group);
    if (index >= 0) this.focus(index);
  }

  /** The other item of a pair. */
  private partnerOf(index: number): number | null {
    if (this.items[index]!.beside) return index - 1;
    return this.items[index + 1]?.beside ? index + 1 : null;
  }

  private nextRow(direction: -1 | 1): number {
    const from = this.focused;
    let index = this.nextShown(direction);
    if (index === this.partnerOf(from)) {
      this.focused = index;
      index = this.nextShown(direction);
      this.focused = from;
    }
    const partner = this.partnerOf(index);
    return partner !== null && (this.items[index]!.beside ?? false) !== this.rightSide ? partner : index;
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
    this.showFocused();
  }

  private showFocused(): void {
    this.rows[this.focused]!.row.scrollIntoView({ block: "nearest" });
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
