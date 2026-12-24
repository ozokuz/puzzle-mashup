import { createReadStream } from "node:fs";
import { stat, writeFile } from "node:fs/promises";
import { dialog, type BrowserWindow, type IpcMain } from "electron";
import type { ExportResult, ImportResult } from "../shared/bridge";
import { MAX_PROFILE_FILE_BYTES, readProfileFile, writeProfileFile } from "../shared/profileFile";
import type { SettingsStore } from "./settingsStore";

const FILE_TYPE = { name: "Player profile", extensions: ["json"] };

/** Only the player picks files, in the system's dialog. The page never names a path. */
export function serveProfileFiles(ipc: IpcMain, window: BrowserWindow, settings: SettingsStore): void {
  ipc.handle("profile:export", async (_event, id: unknown): Promise<ExportResult> => {
    const profile = settings.get().profiles.find((own) => own.id === id);
    if (!profile) return "failed";
    try {
      const { canceled, filePath } = await dialog.showSaveDialog(window, {
        title: `Export ${profile.name}`,
        defaultPath: `Puzzle Mashup - ${fileNamePart(profile.name)}.json`,
        filters: [FILE_TYPE],
        properties: ["showOverwriteConfirmation"],
      });
      if (canceled || !filePath) return "cancelled";
      await writeFile(filePath, writeProfileFile(profile));
      return "saved";
    } catch {
      return "failed";
    }
  });
  ipc.handle("profile:import", async (): Promise<ImportResult> => {
    try {
      const { canceled, filePaths } = await dialog.showOpenDialog(window, {
        title: "Import a profile",
        filters: [FILE_TYPE, { name: "All files", extensions: ["*"] }],
        properties: ["openFile"],
      });
      const [path] = filePaths;
      if (canceled || !path) return { ok: false, problem: "cancelled" };
      if (!(await stat(path)).isFile()) return { ok: false, problem: "unreadable" };
      // `end` is inclusive, so a file that is too large shows by one byte and is never read whole.
      const chunks: Buffer[] = await createReadStream(path, { end: MAX_PROFILE_FILE_BYTES }).toArray();
      return readProfileFile(Buffer.concat(chunks));
    } catch {
      return { ok: false, problem: "unreadable" };
    }
  });
}

/** Leaves out what some system doesn't allow in a file name. */
function fileNamePart(name: string): string {
  return name.replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "profile";
}
