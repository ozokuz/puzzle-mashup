import type { Settings } from "./settings";

/** What the UI may ask of the main process. The preload script exposes it as `window.desktop`. */
export interface DesktopBridge {
  loadSettings(): Promise<Settings>;
  saveSettings(changes: Partial<Settings>): Promise<void>;
  /** Switches fullscreen and remembers the choice. */
  toggleFullscreen(): Promise<void>;
  quit(): Promise<void>;
}

declare global {
  interface Window {
    desktop: DesktopBridge;
  }
}
