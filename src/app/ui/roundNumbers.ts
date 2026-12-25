import { FRAMES_PER_SECOND } from "../../core/match";
import type { RoundStats } from "../../core/roundStats";
import type { Box } from "../render/boardLayout";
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
    ...(isAlone ? [["Score", wholeNumber(score)] satisfies [string, string]] : [["APM", apm.toFixed(1)] satisfies [string, string], ["VS", vs.toFixed(1)] satisfies [string, string]]),
  ];
}

/** The text is at most this large at a scale of 1, and small enough that three long numbers fit side by side. */
const LARGEST = 18;
const SIZE_BY_HEIGHT = 0.8;
const SIZE_BY_WIDTH = 1 / 14;

/** The line of numbers under one player's board. */
export class RoundNumbers {
  readonly element = el("dl", { class: "round-numbers", hidden: "" });
  private readonly items: { name: HTMLElement; value: HTMLElement }[] = [];

  show(stats: RoundStats, isAlone: boolean): void {
    roundNumbers(stats, isAlone).forEach(([name, value], i) => {
      if (!this.items[i]) {
        this.items[i] = { name: el("dt"), value: el("dd") };
        this.element.append(el("div", {}, this.items[i].value, this.items[i].name));
      }
      if (this.items[i].name.textContent !== name) this.items[i].name.textContent = name;
      if (this.items[i].value.textContent !== value) this.items[i].value.textContent = value;
    });
  }

  place(box: Box | null): void {
    this.element.hidden = !box;
    if (!box) return;
    const { x, y, width, height } = box;
    const size = Math.max(SMALLEST_TEXT, Math.min(LARGEST * interfaceScale(), height * SIZE_BY_HEIGHT, width * SIZE_BY_WIDTH));
    Object.assign(this.element.style, { left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px`, fontSize: `${size}px` });
  }
}
