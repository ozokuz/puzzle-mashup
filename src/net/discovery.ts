import { fields } from "../core/plainData";
import { parseAddress } from "./address";

/** A room that announces itself on the local network. */
export interface FoundRoom {
  /** Random and new for each room, so that one heard over two networks is listed once. */
  id: string;
  /** The host's `PROTOCOL_VERSION`. */
  version: number;
  name: string;
  /** As `formatAddress` writes it. */
  address: string;
}

const GAME = "puzzle-mashup";
/** In bytes. */
export const MAX_ANNOUNCEMENT_SIZE = 512;
const MAX_NAME_LENGTH = 30;

/** Every version must understand this, so add fields but never change these. The room code is never in it. */
export function writeAnnouncement({ id, version, name, address }: FoundRoom): string {
  return JSON.stringify({ game: GAME, id, version, name, address });
}

/** Reads what anyone on the network may have sent. Null unless it is a room on the computer it came from. */
export function readAnnouncement(text: string, sender: string): FoundRoom | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  const { game, id, version, name, address } = fields(raw);
  if (game !== GAME) return null;
  if (typeof id !== "string" || !/^[0-9a-f]{16}$/.test(id)) return null;
  if (typeof version !== "number" || !Number.isSafeInteger(version) || version < 0) return null;
  // No control characters, nor any that turn the text around.
  if (typeof name !== "string" || !name.trim() || name.length > MAX_NAME_LENGTH || /\p{C}/u.test(name)) return null;
  if (typeof address !== "string" || parseAddress(address)?.host !== sender) return null;
  return { id, version, name, address };
}
