export const GAME_MODES = ["tetra", "blob", "capsule", "panel"] as const;

export type GameMode = (typeof GAME_MODES)[number];

/** What a board can be: one game mode, or several combined in Fusion. */
export type BoardGame = GameMode | "fusion";

export const RULE_PRESETS = ["classic", "modern"] as const;

export type RulePreset = (typeof RULE_PRESETS)[number];
