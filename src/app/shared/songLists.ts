const CALM_TRACKS = ["march", "bounce", "sneak", "sprint"] as const;
const BATTLE_TRACKS = ["clash", "surge", "chase", "storm"] as const;
/** Every music track. They belong to no game. */
export const TRACKS = [...CALM_TRACKS, ...BATTLE_TRACKS] as const;
export type TrackName = (typeof TRACKS)[number];

/** In the order Options shows them. */
export const SONG_LISTS = ["calm", "battle", "random"] as const;
/** Which tracks a round's music is picked from. */
export type SongList = (typeof SONG_LISTS)[number];

const TRACKS_OF: Record<SongList, readonly TrackName[]> = { calm: CALM_TRACKS, battle: BATTLE_TRACKS, random: TRACKS };

export function isSongList(value: unknown): value is SongList {
  return SONG_LISTS.includes(value as SongList);
}

/** One round's track. `random` gives a number from 0 to just below 1. */
export function pickTrack(list: SongList, random: () => number = Math.random): TrackName {
  const tracks = TRACKS_OF[list];
  return tracks[Math.floor(random() * tracks.length)]!;
}
