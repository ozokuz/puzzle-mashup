import type { GameMode, RulePreset } from "../../core/gameModes";

export const GAME_NAMES: Record<GameMode, string> = {
  tetra: "Tetra",
  blob: "Blob",
  capsule: "Capsule",
  panel: "Panel",
};

export const PRESET_NAMES: Record<RulePreset, string> = { classic: "Classic", modern: "Modern" };
