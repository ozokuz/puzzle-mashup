import type { FoundRoom } from "../../net/discovery";
import type { ProfileContent, ProfileFileProblem } from "./profileFile";
import type { Settings } from "./settings";

export type HostResult = { ok: true; addresses: string[]; port: number; /** What a search on the local network calls the room. */ name: string } | { ok: false };
export type JoinResult = "connected" | "badAddress" | "unreachable" | "cancelled";
export type ExportResult = "saved" | "cancelled" | "failed";
export type ImportResult = { ok: true; profile: ProfileContent } | { ok: false; problem: ProfileFileProblem | "cancelled" | "unreadable" };

/** A replay file as a list needs it. */
export interface SavedReplay {
  id: string;
  /** Its first line, for `readReplayHeader`. Empty if the file can't be read. */
  start: string;
}

/** The window message that brings the port of a new connection. */
export const ROOM_LINK = "puzzle-mashup:room-link";

/** GDD 7, "Replays". A new one takes the place of the oldest. */
export const MOST_REPLAYS = 50;

/** What the UI may ask of the main process. The preload script exposes it as `window.desktop`. */
export interface DesktopBridge {
  loadSettings(): Promise<Settings>;
  saveSettings(changes: Partial<Settings>): Promise<void>;
  /** Switches fullscreen, remembers the choice and returns it. */
  toggleFullscreen(): Promise<boolean>;
  quit(): Promise<void>;
  /** Asks the player for a file and saves this profile there, as last saved in the settings. */
  exportProfile(id: string): Promise<ExportResult>;
  /** Asks the player for a file and reads the profile in it. Adding it is up to the page. */
  importProfile(): Promise<ImportResult>;
  /** Writes a match to its own file. Beyond 50 of them the oldest goes. */
  saveReplay(text: string): Promise<void>;
  /** Newest first. */
  listReplays(): Promise<SavedReplay[]>;
  /** The whole file, or null if there is none. */
  loadReplay(id: string): Promise<string | null>;
  deleteReplay(id: string): Promise<void>;
  /** Listens for guests. Each one arrives as a ROOM_LINK message. */
  hostRoom(): Promise<HostResult>;
  /** Connects to a host. The connection arrives as a ROOM_LINK message. A computer that returns gives up sooner, to try again. */
  joinRoom(address: string, isReturn?: boolean): Promise<JoinResult>;
  /** Stops listening, or gives up connecting. */
  closeRoom(): Promise<void>;
  /** Looks for rooms on the local network until `stopSearch`, and reports every change. Null means that it can't. */
  searchRooms(onRooms: (rooms: FoundRoom[] | null) => void): Promise<void>;
  stopSearch(): Promise<void>;
}

declare global {
  interface Window {
    desktop: DesktopBridge;
  }
}

/** The last thing the main process says on a connection's port. */
export interface PortClosed {
  /** The connection broke off, rather than being closed by the other side. */
  lost: boolean;
}
