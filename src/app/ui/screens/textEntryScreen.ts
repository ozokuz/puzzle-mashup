import type { App } from "../../app";
import type { NavCommand } from "../../input/device";
import { el, onPointerMoved } from "../dom";
import type { Screen } from "../screen";

export interface TextEntry {
  title: string;
  initial: string;
  maxLength: number;
  /** The rows of keys on the screen. Left out, they suit a name. */
  characters?: readonly string[];
  /** Capitals only, and no space. */
  capitals?: boolean;
  /** Called with trimmed text, never empty, just before the screen closes. */
  onDone(text: string): void;
}

const CHARACTERS = ["1234567890", "ABCDEFGHIJ", "KLMNOPQRST", "UVWXYZ-_.!"];

interface Key {
  label: string;
  run(): void;
  /** A character key, whose case follows the "a / A" key. */
  letter?: boolean;
}

/** Text from a keyboard, typed directly, or from any other device through keys on the screen. */
export function textEntryScreen(app: App, { title, initial, maxLength, onDone, characters = CHARACTERS, capitals = false }: TextEntry): Screen {
  let text = initial;
  let upper = true;
  const shown = el("p", { class: "entry" });
  const close = () => app.screens.pop();

  const type = (added: string) => {
    if ([...text].length < maxLength) text += capitals ? added.toUpperCase().trim() : added;
    draw();
  };
  const erase = () => {
    text = [...text].slice(0, -1).join("");
    draw();
  };
  const done = () => {
    if (!text.trim()) return;
    app.sounds.play("menuConfirm");
    // Saved first, so the screen below shows it when this one closes.
    onDone(text.trim());
    close();
  };
  const cased = (letter: string) => (upper ? letter : letter.toLowerCase());
  const keys: Key[][] = [
    ...characters.map((row) => [...row].map((letter): Key => ({ label: letter, letter: true, run: () => type(cased(letter)) }))),
    [
      ...(capitals ? [] : [
        { label: "a / A", run: () => { upper = !upper; draw(); } },
        { label: "Space", run: () => type(" ") },
      ]),
      { label: "Erase", run: erase },
      { label: "Cancel", run: close },
      { label: "Done", run: done },
    ],
  ];
  // Done is focused at first and after typing, so Enter finishes for someone at a keyboard.
  const last = { row: keys.length - 1, column: keys.at(-1)!.length - 1 };
  let at = { ...last };

  const cells = keys.map((row, y) =>
    row.map((key, x) => {
      const cell = el("span", { class: "key", role: "button" }, key.label);
      onPointerMoved(cell, () => focus(y, x));
      cell.addEventListener("click", key.run);
      return cell;
    }),
  );
  const draw = () => {
    shown.textContent = `${text}▏`;
    keys.forEach((row, y) =>
      row.forEach((key, x) => {
        const cell = cells[y]![x]!;
        if (key.letter) cell.textContent = cased(key.label);
        cell.classList.toggle("focused", y === at.row && x === at.column);
      }),
    );
  };
  const focus = (row: number, column: number) => {
    if (row === at.row && column === at.column) return;
    at = { row, column };
    app.sounds.play("menuMove");
    draw();
  };
  const move = (command: NavCommand) => {
    const { row, column } = at;
    const width = keys[row]!.length;
    if (command === "left" || command === "right") focus(row, (column + (command === "left" ? -1 : 1) + width) % width);
    else {
      const next = (row + (command === "up" ? -1 : 1) + keys.length) % keys.length;
      // The nearest key by its place on the screen, because rows differ in width.
      focus(next, Math.round((column * (keys[next]!.length - 1)) / (width - 1)));
    }
  };
  draw();
  return {
    element: el(
      "section",
      { class: "screen overlay", "data-screen": "text-entry" },
      el(
        "div",
        { class: "card" },
        el("h2", {}, title),
        shown,
        el("div", { class: "keys" }, ...cells.map((row) => el("div", { class: "key-row" }, ...row))),
        el("p", { class: "hint" }, "Type it, or pick letters · Enter or Ⓐ select"),
      ),
    ),
    onNav: (command) => {
      if (command === "back") close();
      else if (command === "confirm") keys[at.row]![at.column]!.run();
      else move(command);
    },
    onPress: (press) => {
      if (press.input !== "Backspace" && press.text === undefined) return false;
      at = { ...last };
      if (press.input === "Backspace") erase();
      else type(press.text!);
      return true;
    },
  };
}
