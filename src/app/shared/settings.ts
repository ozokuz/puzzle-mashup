import { DEFAULT_LOBBY_SETUP, readLobbySetup, type LobbySetup } from "../../core/room/lobby";
import { DEFAULT_LOCAL_INPUTS, readLocalInputs, type InputChoice } from "./inputChoices";

/** What the app remembers between sessions. Add a field here with its default and its check. */
export interface Settings {
  fullscreen: boolean;
  /** 0 (silent) to 10. */
  soundVolume: number;
  /** The last match setup (GDD 5.1). */
  lobbySetup: LobbySetup;
  /** What each local player plays with, by seat. */
  localInputs: InputChoice[];
}

export const MAX_VOLUME = 10;

export const DEFAULT_SETTINGS: Settings = {
  fullscreen: false,
  soundVolume: 7,
  lobbySetup: DEFAULT_LOBBY_SETUP,
  localInputs: DEFAULT_LOCAL_INPUTS,
};

/** Reads settings from untrusted JSON. Anything missing or wrong falls back to its default. */
export function readSettings(raw: unknown): Settings {
  const source = (raw !== null && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const { fullscreen, soundVolume } = source;
  const volumeFits = Number.isInteger(soundVolume) && Number(soundVolume) >= 0 && Number(soundVolume) <= MAX_VOLUME;
  return {
    fullscreen: typeof fullscreen === "boolean" ? fullscreen : DEFAULT_SETTINGS.fullscreen,
    soundVolume: volumeFits ? Number(soundVolume) : DEFAULT_SETTINGS.soundVolume,
    lobbySetup: readLobbySetup(source.lobbySetup),
    localInputs: readLocalInputs(source.localInputs),
  };
}
