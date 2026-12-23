export const GAME_MODES = ["tetra", "blob", "capsule", "panel"] as const;

export type GameMode = (typeof GAME_MODES)[number];
