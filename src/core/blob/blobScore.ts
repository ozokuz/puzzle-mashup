import type { BlobGroup } from "./blobCells";

/** GDD 2.2, "Score" and "Attack". */
export const POINTS_PER_UNIT = 70;

const CHAIN_POWER = [0, 8, 16, 32, 64, 96];
const CHAIN_POWER_STEP = 32;
const MAX_CHAIN_POWER = 512;
const COLOR_BONUS = [0, 0, 3, 6, 12, 24];
/** For groups of 4 to 10. */
const GROUP_BONUS = [0, 2, 3, 4, 5, 6, 7];
const LARGE_GROUP_BONUS = 10;

function chainPower(link: number): number {
  const last = CHAIN_POWER.length;
  if (link <= last) return CHAIN_POWER[link - 1]!;
  return Math.min(MAX_CHAIN_POWER, CHAIN_POWER[last - 1]! + CHAIN_POWER_STEP * (link - last));
}

/** Points for everything that pops together as one link. Links count from 1. */
export function linkPoints(link: number, groups: readonly Pick<BlobGroup, "tile" | "cells">[]): number {
  const blobs = groups.reduce((sum, g) => sum + g.cells.length, 0);
  const colors = new Set(groups.map((g) => g.tile)).size;
  const groupBonus = groups.reduce((sum, g) => sum + (GROUP_BONUS[g.cells.length - 4] ?? LARGE_GROUP_BONUS), 0);
  const bonus = chainPower(link) + COLOR_BONUS[colors]! + groupBonus;
  return 10 * blobs * Math.min(999, Math.max(1, bonus));
}
