import type { GameMode } from "../../src/core/gameModes";

/** How long each game's track is: 16 bars of four beats at its speed. It tells them apart. */
export const TRACK_SECONDS: Record<GameMode, number> = {
  tetra: (64 * 60) / 132,
  blob: (64 * 60) / 112,
  capsule: (64 * 60) / 120,
  panel: (64 * 60) / 144,
};
