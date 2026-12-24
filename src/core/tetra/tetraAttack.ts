import type { ClearDetails } from "../events";
import { UNITS_PER_ROW } from "../garbage";
import type { TetraRules } from "./tetraRules";

/** Clears in a row. Both count from 1, so 0 means no streak. */
export interface TetraStreaks {
  /** Consecutive placements that cleared. GDD 2.1's combo index is one less. */
  combo: number;
  /** Consecutive quads and spins. */
  backToBack: number;
}

/** What this clear of a back-to-back streak adds. The second one adds a row, and each one after that one more unit. */
export function backToBackUnits(backToBack: number): number {
  return backToBack >= 2 ? UNITS_PER_ROW + backToBack - 2 : 0;
}

/** Scores a clear and moves the streaks on. */
export function scoreClear(
  rules: TetraRules,
  streaks: TetraStreaks,
  lines: number,
  spin: ClearDetails["spin"],
  boardEmpty: boolean,
): { details: ClearDetails; units: number } {
  const { bonuses } = rules;
  if (!bonuses) {
    return {
      details: { lines, spin: "none", combo: 0, backToBack: 0, perfectClear: false },
      units: rules.attackRows[lines]! * UNITS_PER_ROW,
    };
  }

  streaks.combo++;
  streaks.backToBack = lines === 4 || spin !== "none" ? streaks.backToBack + 1 : 0;

  const spinRows = spin === "none" ? undefined : (spin === "tSpin" ? bonuses.tSpinRows : bonuses.otherSpinRows)[lines];
  let rows = spinRows ?? rules.attackRows[lines]!;
  rows += Math.min(bonuses.maxComboRows, Math.floor((streaks.combo - 1) / 2));
  if (boardEmpty) rows += bonuses.perfectClearRows;

  return {
    details: { lines, spin, combo: streaks.combo, backToBack: streaks.backToBack, perfectClear: boardEmpty },
    units: rows * UNITS_PER_ROW + backToBackUnits(streaks.backToBack),
  };
}
