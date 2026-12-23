/** What the app remembers between sessions. Add a field here with its default and its check. */
export interface Settings {
  fullscreen: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  fullscreen: false,
};

/** Reads settings from untrusted JSON. Anything missing or wrong falls back to its default. */
export function readSettings(raw: unknown): Settings {
  const source = (raw !== null && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    fullscreen: typeof source.fullscreen === "boolean" ? source.fullscreen : DEFAULT_SETTINGS.fullscreen,
  };
}
