import { FRAMES_PER_SECOND } from "../../core/match";
import type { RoundStats } from "../../core/roundStats";
import type { BoardPlace } from "../render/boardLayout";
import { el } from "./dom";
import { interfaceScale, SMALLEST_TEXT } from "./scale";

/** A large number with separators, such as "12,345". The game is in English whatever the computer's language is. */
export const wholeNumber = (value: number) => value.toLocaleString("en-US");

/** A length of time, such as "3:07". */
export function clock(frames: number): string {
  const seconds = Math.floor(frames / FRAMES_PER_SECOND);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** What a player sees of their round: name and value. Alone there is nobody to attack, so the score takes that place. */
export function roundNumbers({ pace, paceOf, score, apm, vs }: RoundStats, isAlone: boolean): [name: string, value: string][] {
  return [
    [paceOf === "swaps" ? "SPS" : "PPS", pace.toFixed(2)],
    ...(isAlone ? [["Score", wholeNumber(score)] satisfies [string, string]] : [["APM", apm.toFixed(1)] satisfies [string, string], ["VS Score", vs.toFixed(1)] satisfies [string, string]]),
  ];
}

/** The text is at most this large at a scale of 1, and small enough that three long numbers fit side by side. */
const LARGEST = 18;
const SIZE_BY_HEIGHT = 0.8;
const SIZE_BY_WIDTH = 1 / 14;

/** In a column, the numbers' size as a part of its height. */
const SIZE_IN_COLUMN = 0.14;

/** The numbers at the lower left of one player's board, or in a line under it. */
export class RoundNumbers {
  readonly element = el("dl", { class: "round-numbers", hidden: "" });
  private readonly items: { name: HTMLElement; value: HTMLElement }[] = [];

  show(stats: RoundStats, isAlone: boolean): void {
    roundNumbers(stats, isAlone).forEach(([name, value], i) => {
      if (!this.items[i]) {
        this.items[i] = { name: el("dt"), value: el("dd") };
        this.element.append(el("div", {}, this.items[i].value, this.items[i].name));
      }
      if (this.items[i].name.textContent !== name) {
        const [first, ...rest] = name.split(" ");
        this.items[i].name.replaceChildren(first!, ...(rest.length > 0 ? [el("span", { class: "extra" }, ` ${rest.join(" ")}`)] : []));
      }
      if (this.items[i].value.textContent !== value) this.items[i].value.textContent = value;
    });
  }

  place(stats: BoardPlace["stats"]): void {
    this.element.hidden = !stats;
    if (!stats) return;
    const { box: { x, y, width, height }, isBeside } = stats;
    const inLine = Math.min(LARGEST * interfaceScale(), height * SIZE_BY_HEIGHT, width * SIZE_BY_WIDTH);
    const size = Math.max(SMALLEST_TEXT, isBeside ? height * SIZE_IN_COLUMN : inLine);
    this.element.classList.toggle("beside", isBeside);
    // "VS Score" is as wide as a whole column of a small board.
    this.element.classList.toggle("short", !isBeside || width < size * 4.2);
    Object.assign(this.element.style, { left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px`, fontSize: `${size}px` });
  }
}
