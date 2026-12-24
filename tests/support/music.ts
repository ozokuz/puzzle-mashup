import type { TrackName } from "../../src/app/shared/songLists";

/** How long each track is: 16 bars of four beats at its speed. Rounded to seconds, it tells them apart. */
export const TRACK_SECONDS: Record<TrackName, number> = {
  march: (64 * 60) / 132,
  bounce: (64 * 60) / 112,
  sneak: (64 * 60) / 120,
  sprint: (64 * 60) / 144,
  clash: (64 * 60) / 152,
  surge: (64 * 60) / 160,
  chase: (64 * 60) / 168,
  storm: (64 * 60) / 176,
};
