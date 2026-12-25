import { closeSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { SavedReplay } from "../shared/bridge";

/** GDD 7, "Replays". A new one takes the place of the oldest. */
export const MOST_REPLAYS = 50;

/** When it was saved, and something to tell two of the same moment apart. No other name reaches a file. */
const ID = /^\d{13,16}-[0-9a-f]{8}$/;
const ENDING = ".json";
/** Nobody plays a match as long as this. */
const MAX_BYTES = 64 * 1024 * 1024;
/** Enough for the first line of any match. */
const MAX_START_BYTES = 1024 * 1024;

/**
 * One file per match. The page decides what is in them. Everything is done before a call returns, so a match that the page
 * has handed over is safe even if the app closes next.
 */
export class ReplayStore {
  constructor(
    private readonly folder: string,
    private readonly now: () => number = Date.now,
  ) {}

  /** Newest first. */
  private ids(): string[] {
    try {
      return readdirSync(this.folder).filter((name) => name.endsWith(ENDING)).map((name) => name.slice(0, -ENDING.length)).filter((id) => ID.test(id)).sort(byAge);
    } catch {
      // There is no folder until the first match.
      return [];
    }
  }

  private file(id: string): string {
    return join(this.folder, id + ENDING);
  }

  /** Every file, whether it can be read or not. */
  list(): SavedReplay[] {
    return this.ids().map((id) => ({ id, start: this.startOf(id) }));
  }

  /** The first line, or all of a file that isn't laid out like ours. */
  private startOf(id: string): string {
    try {
      const file = openSync(this.file(id), "r");
      try {
        const buffer = Buffer.alloc(16 * 1024);
        const chunks: Buffer[] = [];
        for (let at = 0; at < MAX_START_BYTES; ) {
          const length = readSync(file, buffer, 0, buffer.length, at);
          if (length === 0) break;
          const end = buffer.subarray(0, length).indexOf("\n");
          chunks.push(Buffer.from(buffer.subarray(0, end < 0 ? length : end)));
          at += length;
          if (end >= 0) break;
        }
        const line = Buffer.concat(chunks).toString("utf8");
        return line.endsWith(",") ? line : (this.load(id) ?? "");
      } finally {
        closeSync(file);
      }
    } catch {
      return "";
    }
  }

  /** Null if there is no such replay, or if it can't be read. */
  load(id: unknown): string | null {
    if (typeof id !== "string" || !ID.test(id)) return null;
    try {
      return statSync(this.file(id)).size > MAX_BYTES ? null : readFileSync(this.file(id), "utf8");
    } catch {
      return null;
    }
  }

  /** Throws if it can't be written. Then nothing else has changed. */
  save(text: string): void {
    // Later than all others even if the clock was put back, or it would be the first to go.
    const time = Math.max(this.now(), ...this.ids().slice(0, 1).map((id) => timeOf(id) + 1));
    const id = `${time}-${crypto.randomUUID().slice(0, 8)}`;
    const file = this.file(id);
    mkdirSync(this.folder, { recursive: true });
    try {
      // Written beside and renamed, so a crash can't leave half a match.
      writeFileSync(`${file}.tmp`, text, { flush: true });
      renameSync(`${file}.tmp`, file);
    } catch (error) {
      rmSync(`${file}.tmp`, { force: true });
      throw error;
    }
    this.prune();
  }

  delete(id: unknown): void {
    if (typeof id === "string" && ID.test(id)) rmSync(this.file(id), { force: true });
  }

  private prune(): void {
    const leftovers = readdirSync(this.folder).filter((name) => name.endsWith(`${ENDING}.tmp`) && ID.test(name.slice(0, -`${ENDING}.tmp`.length)));
    for (const file of [...leftovers.map((name) => join(this.folder, name)), ...this.ids().slice(MOST_REPLAYS).map((id) => this.file(id))]) {
      try {
        rmSync(file, { force: true });
      } catch {
        // Something else has it open, for example. The next match tries again.
      }
    }
  }
}

const timeOf = (id: string) => Number(id.split("-")[0]);
const byAge = (a: string, b: string) => timeOf(b) - timeOf(a) || (a < b ? 1 : -1);
