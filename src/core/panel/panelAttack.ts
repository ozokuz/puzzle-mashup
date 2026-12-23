import { PANEL_WIDTH } from "./panelRules";

/** GDD 2.4, "Combo size": the widths of the blocks for 4 to 11 panels. Each is one row high. */
const COMBO_BLOCKS: readonly (readonly number[])[] = [[3], [4], [5], [6], [3, 4], [4, 5], [5, 5], [6, 6]];
const SMALLEST_COMBO = 4;

/** The garbage blocks for this many panels cleared together. */
export function comboBlocks(panels: number): readonly number[] {
  if (panels < SMALLEST_COMBO) return [];
  return COMBO_BLOCKS[Math.min(panels - SMALLEST_COMBO, COMBO_BLOCKS.length - 1)]!;
}

/** One full-width block, a row shorter than the chain. */
export function chainUnits(chain: number): number {
  return PANEL_WIDTH * Math.max(0, chain - 1);
}
