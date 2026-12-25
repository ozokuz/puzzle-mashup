import { fields } from "../../core/plainData";
import { DEFAULT_LOBBY_SETUP, MAX_LOCAL_PLAYERS, readLobbySetup, type LobbySetup } from "../../core/room/lobby";
import { DEFAULTS_VERSION, renewTuning } from "../../core/tuning";
import { readLocalPlayers, type LocalPlayer } from "./localPlayers";
import { DEFAULT_PROFILES, readProfiles, type Profile } from "./profiles";
import { isSongList, type SongList } from "./songLists";
import { isTheme, type Theme } from "./themes";

export const MAX_MUSIC_VOLUME = 10;

/** How much moves and flashes on the boards (GDD 8). */
export const EFFECTS = ["full", "reduced"] as const;
export type Effects = (typeof EFFECTS)[number];

/** What the app remembers between sessions. Add a field here with its default and its check. */
export interface Settings {
  fullscreen: boolean;
  /** From 0, off, to MAX_MUSIC_VOLUME. */
  musicVolume: number;
  /** What each round's track is picked from. */
  songList: SongList;
  /** The colors of the menus and around the boards (GDD 8). */
  theme: Theme;
  effects: Effects;
  /** The last match setup (GDD 5.1). */
  lobbySetup: LobbySetup;
  /** The `DEFAULTS_VERSION` that `lobbySetup` was saved under. */
  tuningDefaultsVersion: number;
  profiles: Profile[];
  /** What each local player plays with. Seats say which of them they belong to. The first also counts when playing alone. */
  localPlayers: LocalPlayer[];
  /** Whether this computer's open rooms announce themselves on the local network (GDD 9.1). */
  findableOnLan: boolean;
  /** The local player who has the mouse, counted from 0 (GDD 6.3). */
  mousePlayer: number;
}

export const DEFAULT_SETTINGS: Settings = {
  fullscreen: false,
  musicVolume: 6,
  songList: "random",
  theme: "ocean",
  effects: "full",
  lobbySetup: DEFAULT_LOBBY_SETUP,
  tuningDefaultsVersion: DEFAULTS_VERSION,
  profiles: DEFAULT_PROFILES,
  localPlayers: readLocalPlayers(null, DEFAULT_PROFILES),
  findableOnLan: false,
  mousePlayer: 0,
};

/** Reads settings from untrusted JSON. Anything missing or wrong falls back to its default. */
export function readSettings(raw: unknown): Settings {
  const source = fields(raw);
  const { fullscreen, musicVolume, songList, theme, effects, mousePlayer } = source;
  const profiles = readProfiles(source.profiles);
  const lobbySetup = readLobbySetup(source.lobbySetup);
  return {
    fullscreen: typeof fullscreen === "boolean" ? fullscreen : DEFAULT_SETTINGS.fullscreen,
    musicVolume: isMusicVolume(musicVolume) ? musicVolume : DEFAULT_SETTINGS.musicVolume,
    songList: isSongList(songList) ? songList : DEFAULT_SETTINGS.songList,
    theme: isTheme(theme) ? theme : DEFAULT_SETTINGS.theme,
    effects: EFFECTS.find((known) => known === effects) ?? DEFAULT_SETTINGS.effects,
    lobbySetup: source.tuningDefaultsVersion === DEFAULTS_VERSION ? lobbySetup : { ...lobbySetup, tuning: renewTuning(lobbySetup.tuning) },
    tuningDefaultsVersion: DEFAULTS_VERSION,
    profiles,
    localPlayers: readLocalPlayers(source.localPlayers, profiles),
    findableOnLan: source.findableOnLan === true,
    mousePlayer: Number.isInteger(mousePlayer) && (mousePlayer as number) >= 0 && (mousePlayer as number) < MAX_LOCAL_PLAYERS ? (mousePlayer as number) : 0,
  };
}

function isMusicVolume(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 0 && (value as number) <= MAX_MUSIC_VOLUME;
}
