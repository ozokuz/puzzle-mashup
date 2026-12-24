import { Button } from "../buttons";
import { colorOf, formOf, isCapsuleTile, capsuleTile } from "../capsule/capsuleCells";
import { stepSideways, type SidewaysRepeat } from "../repeat";
import { Tile } from "../tiles";
import { BLOCKED, fusionTile, isLoose, partnerOf, unlinked, type FusionCells } from "./fusionCells";
import { FUSION_RULES, FUSION_VISIBLE_HEIGHT, FUSION_WIDTH } from "./fusionRules";

/** Panel's swapping in Fusion: the cursor, and how long it can still be used. */
export interface PanelSwapState {
  /** The left one of the two cells. */
  x: number;
  y: number;
  sideways: SidewaysRepeat;
  vertical: SidewaysRepeat;
  /** Frames left. */
  meter: number;
}

export const newPanelSwap = (): PanelSwapState => ({
  x: Math.floor(FUSION_WIDTH / 2) - 1, y: 1, sideways: { direction: 0, wait: 0 }, vertical: { direction: 0, wait: 0 }, meter: FUSION_RULES.swapMeterFrames,
});

export function moveCursor(swap: PanelSwapState, buttons: number, pressed: number): void {
  const { repeatDelay, repeatInterval } = FUSION_RULES;
  const upDown = (mask: number) => (mask & Button.Up ? Button.Right : 0) | (mask & Button.SoftDrop ? Button.Left : 0);
  const dx = stepSideways(swap.sideways, buttons, pressed, repeatDelay, repeatInterval);
  const dy = stepSideways(swap.vertical, upDown(buttons), upDown(pressed), repeatDelay, repeatInterval);
  swap.x = Math.max(0, Math.min(FUSION_WIDTH - 2, swap.x + dx));
  swap.y = Math.max(0, Math.min(FUSION_VISIBLE_HEIGHT - 1, swap.y + dy));
}

/**
 * Trades the two cells under the cursor. Only loose pieces move, into each other's place or an empty
 * one. A capsule half leaves its partner, unless both are under the cursor. False means nothing moved.
 */
export function swapCells(cells: FusionCells, { x, y }: Pick<PanelSwapState, "x" | "y">): boolean {
  const left = y * FUSION_WIDTH + x;
  const right = left + 1;
  const pair = [cells[left]!, cells[right]!];
  if (pair.includes(BLOCKED) || pair.every((tile) => tile === Tile.Empty)) return false;
  if (!pair.every((tile) => tile === Tile.Empty || (isLoose(tile) && fusionTile(tile)!.game !== null))) return false;
  if (partnerOf(cells, left) === right) {
    const [a, b] = pair as [number, number];
    cells[left] = capsuleTile(colorOf(b), formOf(a));
    cells[right] = capsuleTile(colorOf(a), formOf(b));
    return true;
  }
  for (const at of [left, right]) {
    const partner = partnerOf(cells, at);
    if (partner !== null && isCapsuleTile(cells[partner]!)) cells[partner] = unlinked(cells[partner]!);
  }
  cells[left] = unlinked(pair[1]!);
  cells[right] = unlinked(pair[0]!);
  return true;
}
