import { linkPoints, POINTS_PER_UNIT } from "../blob/blobScore";
import { UNITS_PER_ROW } from "../garbage";
import type { GameMode } from "../gameModes";
import { TETRA_RULES } from "../tetra/tetraRules";
import type { FusionMatch } from "./fusionCells";
import { FUSION_RULES } from "./fusionRules";

/** What scoring carries from one clear to the next. */
export interface FusionScore {
  /** Blob points that haven't made up a whole garbage unit yet. */
  sparePoints: number;
}

/** A game's normal attack for its own matches of one link, in units. */
type Attack = (matches: readonly FusionMatch[], chain: number, score: FusionScore) => number;

const ATTACKS: Partial<Record<GameMode, Attack>> = {
  tetra: (lines) => (TETRA_RULES.modern.attackRows[lines.length] ?? lines.length) * UNITS_PER_ROW,
  // Its power table already grows with the shared chain.
  blob(groups, chain, score) {
    score.sparePoints += linkPoints(chain, groups.map(({ color, cells }) => ({ tile: color, cells })));
    const units = Math.floor(score.sparePoints / POINTS_PER_UNIT);
    score.sparePoints %= POINTS_PER_UNIT;
    return units;
  },
};

/** GDD 4.3: each game's normal attack. Later links add units once, however many games other than Blob clear in them. */
export function linkAttack(matches: readonly FusionMatch[], chain: number, score: FusionScore): number {
  const games = [...new Set(matches.map(({ game }) => game))];
  const units = games.reduce((sum, game) => sum + (ATTACKS[game]?.(matches.filter((m) => m.game === game), chain, score) ?? 0), 0);
  return units + (games.some((game) => game !== "blob") ? FUSION_RULES.unitsPerEarlierLink * (chain - 1) : 0);
}
