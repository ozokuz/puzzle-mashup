import type { TargetingFrame } from "../../core/targeting";
import type { BoardMark } from "../render/boardRenderer";
import { STRATEGY_NAMES } from "./names";

/** What each board is to these seats, which people at this computer play. Someone who is out neither aims nor is attacked. */
export function boardMarks({ targets, attackers }: TargetingFrame, people: readonly number[]): BoardMark[] {
  const attacking = new Set(people.flatMap((seat) => attackers[seat] ?? []));
  return targets.map((_, seat) => ({
    aimedAtBy: people.flatMap((own, i) => (targets[own] === seat ? [i] : [])),
    isAttacker: attacking.has(seat),
  }));
}

/** The strategy and whom it has picked, or just the opponent that the player picked. Empty for someone who is out. */
export function targetText({ targets, choices }: TargetingFrame, seat: number, names: readonly string[]): string {
  const target = targets[seat]!;
  const choice = choices[seat]!;
  if (target < 0) return "";
  return typeof choice === "number" ? names[target]! : `${STRATEGY_NAMES[choice]}: ${names[target]}`;
}
