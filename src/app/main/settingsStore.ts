import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { readSettings, type Settings } from "../shared/settings";

/** Keeps settings in one JSON file. Written beside and renamed, so a crash can't leave half a file. */
export class SettingsStore {
  private current: Settings;

  constructor(private readonly file: string) {
    let raw: unknown = null;
    try {
      raw = JSON.parse(readFileSync(file, "utf8"));
    } catch {
      // First start, or a damaged file: use the defaults.
    }
    this.current = readSettings(raw);
  }

  get(): Settings {
    return this.current;
  }

  update(changes: unknown): void {
    this.current = readSettings({ ...this.current, ...(changes as object) });
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(`${this.file}.tmp`, JSON.stringify(this.current, null, 2));
    renameSync(`${this.file}.tmp`, this.file);
  }
}
