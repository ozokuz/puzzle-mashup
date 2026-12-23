import { DEFAULT_LOBBY_SETUP, readLobbySetup, type LobbySetup } from "../../core/room/lobby";
import { readLocalPlayers, type LocalPlayer } from "./localPlayers";
import { DEFAULT_PROFILES, readProfiles, type Profile } from "./profiles";

/** What the app remembers between sessions. Add a field here with its default and its check. */
export interface Settings {
  fullscreen: boolean;
  /** 0 (silent) to 10. */
  soundVolume: number;
  /** The last match setup (GDD 5.1). */
  lobbySetup: LobbySetup;
  profiles: Profile[];
  /** What each local player plays with, by seat. The first also counts when playing alone. */
  localPlayers: LocalPlayer[];
}

export const MAX_VOLUME = 10;

export const DEFAULT_SETTINGS: Settings = {
  fullscreen: false,
  soundVolume: 7,
  lobbySetup: DEFAULT_LOBBY_SETUP,
  profiles: DEFAULT_PROFILES,
  localPlayers: readLocalPlayers(null, DEFAULT_PROFILES),
};

/** Reads settings from untrusted JSON. Anything missing or wrong falls back to its default. */
export function readSettings(raw: unknown): Settings {
  const source = (raw !== null && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const { fullscreen, soundVolume } = source;
  const profiles = readProfiles(source.profiles);
  const volumeFits = Number.isInteger(soundVolume) && Number(soundVolume) >= 0 && Number(soundVolume) <= MAX_VOLUME;
  return {
    fullscreen: typeof fullscreen === "boolean" ? fullscreen : DEFAULT_SETTINGS.fullscreen,
    soundVolume: volumeFits ? Number(soundVolume) : DEFAULT_SETTINGS.soundVolume,
    lobbySetup: readLobbySetup(source.lobbySetup),
    profiles,
    localPlayers: readLocalPlayers(source.localPlayers, profiles),
  };
}
