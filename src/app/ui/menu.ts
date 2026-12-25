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
  /** Stands to the right of the item before it. Left and right go between those of a row. */
  beside?: boolean;
  /** Which part of a screen it stands in, for a screen that shows one list in several places. See `Menu.part`. */
  part?: string;
  /** Where the focus lands when it comes to this row from another one. */
  landing?: boolean;
  /** More about the item, each in a place of its own between the label and the detail. Read again after every change. */
  columns?: readonly { name: string; text(): string }[];
  /** What the detail means, for its color. Read again after every change. */
  tone?(): "good" | "warning" | null;
  /** Names the item in lists that change by themselves, so that focus stays on it. */
  key?: string;
  /** Left and right change a value. */
  adjust?(direction: -1 | 1): void;
  /** It has a value that others can change, so left and right do nothing instead of going across. */
  locked?: boolean;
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
export function readOnly({ adjust, run: _run, ...item }: MenuItem): MenuItem {
  return { ...item, dimmed: () => true, locked: adjust !== undefined };
}

/** A vertical list with exactly one focused item. Focus is ours, not the browser's, so any device can move it. */
export class Menu {
  readonly element = el("ul", { class: "menu", role: "menu" });
  /** For what a screen shows beside the list. Runs whenever the details are read again. */
  onRefresh?: () => void;
  /** Left or right on an item without a value and with nothing beside it there. */
  onAcross?: (direction: -1 | 1) => void;
  private focused = 0;
  /** Which place in a row was focused last, so that moving up and down stays in one column. */
  private column = 0;
  private items: readonly MenuItem[] = [];
  private rows: { row: HTMLElement; detail: HTMLElement; icons: HTMLElement | null; columns: HTMLElement[] }[] = [];
  private readonly parts = new Map<string, HTMLUListElement>();
  /** The item that was focused last in each part. */
  private readonly lastIn = new Map<string, string>();
  private readonly resized = new ResizeObserver(() => this.showFocused());

  constructor(
    private readonly sounds: SoundPlayer,
    items: readonly MenuItem[],
    private readonly onBack?: () => void,
    /** Asked before the mouse moves the focus: a menu that stays on show under another screen can only be clicked. */
    private readonly takesFocus: () => boolean = () => true,
  ) {
    this.setItems(items);
    // The list gets shorter when the window does, or when something appears beside it.
    this.resized.observe(this.element);
  }

  /** The list of the items of one part, to put wherever the screen wants it. Up and down go on from one part to the next. */
  part(name: string): HTMLUListElement {
    let list = this.parts.get(name);
    if (!list) {
      list = el("ul", { class: "menu", role: "menu" });
      this.parts.set(name, list);
      this.resized.observe(list);
    }
    return list;
  }

  /** Goes to a part: always to its landing if it has one, or else to the item that was focused there last, or the first. */
  goTo(part: string): void {
    const shown = this.items.flatMap((item, i) => (item.part === part && !this.rows[i]!.row.hidden ? [i] : []));
    const last = this.lastIn.get(part);
    const index = shown.find((i) => this.items[i]!.landing) ?? shown.find((i) => this.nameOf(i) === last) ?? shown[0];
    if (index !== undefined) this.focus(index);
  }

  /** Goes to the next part that shows anything, in the order of the list. */
  nextPart(direction: -1 | 1): void {
    const parts = [...new Set(this.items.flatMap(({ part }, i) => (part && !this.rows[i]!.row.hidden ? [part] : [])))];
    const at = parts.indexOf(this.items[this.focused]!.part ?? "");
    if (parts.length > 0) this.goTo(cycle(parts, at, direction));
  }

  get focusedPart(): string {
    return this.items[this.focused]!.part ?? "";
  }

  /** Replaces the whole list. Focus stays on the item with the same key, or else at the same place. */
  setItems(items: readonly MenuItem[]): void {
    const key = this.items[this.focused]?.key;
    const kept = key === undefined ? -1 : items.findIndex((item) => item.key === key);
    if (kept >= 0) this.focused = kept;
    this.items = items;
    for (const list of [this.element, ...this.parts.values()]) list.replaceChildren();
    this.rows = items.map((item, i) => {
      const detail = el("small");
      const icons = item.games ? el("span", { class: "game-icons" }) : null;
      const columns = (item.columns ?? []).map(({ name }) => el("span", { class: name }));
      const row = el("li", { class: "menu-item", role: "menuitem" }, item.label, ...(icons ? [icons] : []), ...columns, detail, ...(item.below ? [item.below] : []));
      if (item.key !== undefined) row.dataset.key = item.key;
      onPointerMoved(row, () => {
        if (!this.takesFocus()) return;
        this.keepColumn(i);
        this.focus(i);
      });
      row.addEventListener("click", () => this.select(item));
      return { row, detail, icons, columns };
    });
    let group = "";
    let list = this.element;
    items.forEach(({ heading, part, into }, i) => {
      if (part !== undefined && list !== this.part(part)) [list, group] = [this.part(part), part];
      const home = into ?? list;
      if (heading) home.append(el("li", { class: "menu-heading", role: "presentation" }, (group = heading)));
      const { row } = this.rows[i]!;
      row.dataset.group = group;
      if (this.rowAt(i).length > 1) row.classList.add("paired");
      home.append(row);
    });
    this.refresh();
    this.focused = Math.min(this.focused, items.length - 1);
    if (this.rows[this.focused]!.row.hidden) this.focused = this.nextShown(1);
    this.focus(this.focused);
  }

  /** Replaces the list and stays on the same item, wherever it is now. Without it, focus stays at the same place. */
  replaceItems(items: readonly MenuItem[]): void {
    const { label, key } = this.items[this.focused]!;
    if (key !== undefined && items.some((item) => item.key === key)) return this.setItems(items);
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
    if (command === "up") this.focus(this.nextRow(-1));
    else if (command === "down") this.focus(this.nextRow(1));
    else if (command === "confirm") this.select(item);
    else if (command === "back") this.onBack?.();
    else this.sideways(item, command === "left" ? -1 : 1);
  }

  private sideways(item: MenuItem, direction: -1 | 1): void {
    const row = this.shownBeside(this.focused);
    const next = row.indexOf(this.focused) + direction;
    // Where there is something across, a row has two ends. Elsewhere it goes around.
    const beside = this.onAcross ? row[next] : cycle(row, row.indexOf(this.focused), direction);
    if (row.length > 1 && beside !== undefined) {
      this.keepColumn(beside);
      this.focus(beside);
    } else if (row.length === 1 && item.adjust) {
      item.adjust(direction);
      this.changed();
    } else if (!item.locked) this.onAcross?.(direction);
  }

  /** Reads every detail again, and which items are shown. */
  refresh(): void {
    this.items.forEach(({ detail, hidden, dimmed, games, columns = [], tone }, i) => {
      const { row, detail: text, icons, columns: texts } = this.rows[i]!;
      columns.forEach(({ text: read }, at) => (texts[at]!.textContent = read()));
      const meant = tone?.();
      text.className = meant ? `tone-${meant}` : "";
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

  /** Focuses an item by its key. */
  focusKey(key: string): void {
    const index = this.items.findIndex((item) => item.key === key);
    if (index >= 0) this.focus(index);
  }

  private nameOf(index: number): string {
    return this.items[index]!.key ?? this.items[index]!.label;
  }

  /** All items that stand in one row with this one. */
  private rowAt(index: number): number[] {
    let start = index;
    while (this.items[start]!.beside) start--;
    let end = index + 1;
    while (this.items[end]?.beside) end++;
    return Array.from({ length: end - start }, (_, i) => start + i);
  }

  private shownBeside(index: number): number[] {
    return this.rowAt(index).filter((i) => !this.rows[i]!.row.hidden);
  }

  private keepColumn(index: number): void {
    const row = this.shownBeside(index);
    if (row.length > 1) this.column = row.indexOf(index);
  }

  private nextRow(direction: -1 | 1): number {
    const from = this.focused;
    const own = this.rowAt(from);
    let index = from;
    do {
      this.focused = index;
      index = this.nextShown(direction);
    } while (own.includes(index) && index !== from);
    this.focused = from;
    const row = this.shownBeside(index);
    return row.find((i) => this.items[i]!.landing) ?? row[Math.min(this.column, row.length - 1)]!;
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
    const { part } = this.items[index]!;
    if (part !== undefined) this.lastIn.set(part, this.nameOf(index));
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
