/** What the app remembers between sessions. Add a field here with its default and its check. */
export interface Settings {
  fullscreen: boolean;
  /** 0 (silent) to 10. */
  soundVolume: number;
}

export const MAX_VOLUME = 10;

export const DEFAULT_SETTINGS: Settings = {
  fullscreen: false,
  soundVolume: 7,
};

/** Reads settings from untrusted JSON. Anything missing or wrong falls back to its default. */
export function readSettings(raw: unknown): Settings {
  const source = (raw !== null && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const { fullscreen, soundVolume } = source;
  const volumeFits = Number.isInteger(soundVolume) && Number(soundVolume) >= 0 && Number(soundVolume) <= MAX_VOLUME;
  return {
    fullscreen: typeof fullscreen === "boolean" ? fullscreen : DEFAULT_SETTINGS.fullscreen,
    soundVolume: volumeFits ? Number(soundVolume) : DEFAULT_SETTINGS.soundVolume,
  };
}
