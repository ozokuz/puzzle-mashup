import { linkPoints, POINTS_PER_UNIT } from "../blob/blobScore";
import { capsuleAttack } from "../capsule/capsuleRules";
import { UNITS_PER_ROW } from "../garbage";
import type { GameMode } from "../gameModes";
import { comboBlocks } from "../panel/panelAttack";
import { TETRA_RULES } from "../tetra/tetraRules";
import { countViruses, isVirus, type FusionCells, type FusionMatch } from "./fusionCells";
import { FUSION_RULES } from "./fusionRules";

/** What scoring carries from one clear to the next. */
export interface FusionScore {
  /** Blob points that haven't made up a whole garbage unit yet. */
  sparePoints: number;
}

/** A game's normal attack for its own matches of one link, in units. */
type Attack = (matches: readonly FusionMatch[], chain: number, score: FusionScore, cells: FusionCells) => number;

const ATTACKS: Record<GameMode, Attack> = {
  tetra: (lines) => (TETRA_RULES.modern.attackRows[lines.length] ?? lines.length) * UNITS_PER_ROW,
  // Its power table already grows with the shared chain.
  blob(groups, chain, score) {
    score.sparePoints += linkPoints(chain, groups.map(({ color, cells }) => ({ tile: color, cells })));
    const units = Math.floor(score.sparePoints / POINTS_PER_UNIT);
    score.sparePoints %= POINTS_PER_UNIT;
    return units;
  },
  capsule(lines, _, __, cells) {
    const viruses = distinct(lines).filter((at) => isVirus(cells[at]!)).length;
    return capsuleAttack({ lines: lines.length, viruses, emptied: viruses > 0 && viruses === countViruses(cells) }).units;
  },
  // Panel's own chain blocks are left out, because the shared chain's bonus is the same: 6 units per earlier link.
  panel: (lines) => comboBlocks(distinct(lines).length).reduce((sum, width) => sum + width, 0),
};

const distinct = (matches: readonly FusionMatch[]) => [...new Set(matches.flatMap(({ cells }) => cells))];

/** GDD 4.3: each game's normal attack. Later links add units once, however many games other than Blob clear in them. `cells` still hold the matches. */
export function linkAttack(matches: readonly FusionMatch[], chain: number, score: FusionScore, cells: FusionCells): number {
  const games = [...new Set(matches.map(({ game }) => game))];
  const units = games.reduce((sum, game) => sum + ATTACKS[game](matches.filter((m) => m.game === game), chain, score, cells), 0);
  return units + (games.some((game) => game !== "blob") ? FUSION_RULES.unitsPerEarlierLink * (chain - 1) : 0);
}
