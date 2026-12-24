import { fields } from "../../core/plainData";
import { readChanges, readHandling, type Profile } from "./profiles";

/** What a file holds of a profile. Its id counts only on its own computer. */
export type ProfileContent = Pick<Profile, "name" | "changes" | "colorBlindLook" | "handling">;
export type ProfileFileProblem = "tooLarge" | "damaged" | "notAProfile" | "newer";
export type ProfileFileResult = { ok: true; profile: ProfileContent } | { ok: false; problem: ProfileFileProblem };

const FORMAT = "puzzle-mashup-profile";
/** Raise it when an older app would misread the file. New binding sets, actions, inputs and handling settings need no new version. */
const VERSION = 1;
/** Several times the largest profile. */
export const MAX_PROFILE_FILE_BYTES = 512 * 1024;

export function writeProfileFile({ name, changes, colorBlindLook, handling }: Profile): string {
  return `${JSON.stringify({ format: FORMAT, version: VERSION, profile: { name, changes, colorBlindLook, handling } }, null, 2)}\n`;
}

/** Reads an untrusted file. A wrong shape refuses the whole file. Inputs and actions that this app can't bind are left out, and so are handling settings with values it doesn't have. */
export function readProfileFile(bytes: Uint8Array): ProfileFileResult {
  const refuse = (problem: ProfileFileProblem): ProfileFileResult => ({ ok: false, problem });
  if (bytes.length > MAX_PROFILE_FILE_BYTES) return refuse("tooLarge");
  let raw: unknown;
  try {
    raw = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return refuse("damaged");
  }
  const { format, version, profile } = fields(raw);
  if (format !== FORMAT) return refuse("notAProfile");
  if (!Number.isInteger(version) || (version as number) < 1) return refuse("damaged");
  if ((version as number) > VERSION) return refuse("newer");
  const { name, changes, colorBlindLook, handling = {} } = fields(profile);
  if (typeof name !== "string" || !name.trim() || !hasShapeOfChanges(changes) || !isRecordOf(handling, () => true)) return refuse("damaged");
  return { ok: true, profile: { name, changes: readChanges(changes), ...(colorBlindLook === true ? { colorBlindLook } : {}), handling: readHandling(handling) } };
}

/** Lists of inputs, by binding set, device and action, whichever those are. */
function hasShapeOfChanges(raw: unknown): boolean {
  return isRecordOf(raw, (set) => isRecordOf(set, (device) => isRecordOf(device, Array.isArray)));
}

function isRecordOf(raw: unknown, check: (value: unknown) => boolean): boolean {
  return raw !== null && typeof raw === "object" && !Array.isArray(raw) && Object.values(raw).every(check);
}
