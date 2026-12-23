export const GAME_MODES = ["tetra", "blob", "capsule", "panel"] as const;

export type GameMode = (typeof GAME_MODES)[number];

export const RULE_PRESETS = ["classic", "modern"] as const;

export type RulePreset = (typeof RULE_PRESETS)[number];
