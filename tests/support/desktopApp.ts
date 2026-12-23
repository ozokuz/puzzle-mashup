import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { _electron, type ElectronApplication, type Page } from "playwright-core";

const ROOT = resolve(import.meta.dirname, "../..");
const SCREENSHOTS = join(ROOT, "test-results/screenshots");

export function temporaryUserData(): { folder: string; remove(): void } {
  const folder = mkdtempSync(join(tmpdir(), "puzzle-mashup-test-"));
  return { folder, remove: () => rmSync(folder, { recursive: true, force: true }) };
}

/** One running copy of the built app. Input goes through the automation driver, so window focus doesn't matter. */
export class DesktopApp {
  /** Console errors, page errors and failed loads. Tests expect none. */
  readonly errors: string[] = [];

  private constructor(
    readonly electron: ElectronApplication,
    readonly page: Page,
  ) {
    page.on("console", (message) => {
      if (message.type() === "error" || message.type() === "warning") this.errors.push(message.text());
    });
    page.on("pageerror", (error) => this.errors.push(String(error)));
    page.on("requestfailed", (request) => this.errors.push(`Failed to load ${request.url()}`));
  }

  static async launch(userData: string): Promise<DesktopApp> {
    const electron = await _electron.launch({
      executablePath: createRequire(import.meta.url)("electron") as string,
      args: [ROOT],
      env: { ...(process.env as Record<string, string>), PUZZLE_MASHUP_USER_DATA: userData },
    });
    try {
      const app = new DesktopApp(electron, await electron.firstWindow());
      await app.screen("title");
      return app;
    } catch (error) {
      await electron.close();
      throw error;
    }
  }

  /** Waits for a screen to be on show. */
  async screen(name: string, timeout = 15_000): Promise<void> {
    await this.page.waitForSelector(`[data-screen="${name}"]`, { state: "attached", timeout });
  }

  async press(...keys: string[]): Promise<void> {
    for (const key of keys) await this.page.keyboard.press(key, { delay: 40 });
  }

  /** The focused menu item's text on the top screen. There must be exactly one, inside the window. */
  async focusedItem(): Promise<string> {
    return this.page.evaluate(() => {
      const items = [...document.querySelectorAll(".screen:last-child .focused")];
      if (items.length !== 1) throw new Error(`${items.length} focused items`);
      const box = items[0]!.getBoundingClientRect();
      if (box.top < 0 || box.left < 0 || box.bottom > innerHeight || box.right > innerWidth || box.height === 0) {
        throw new Error("The focused item is off screen");
      }
      return items[0]!.firstChild!.textContent!;
    });
  }

  /** How many clearly different colors the canvas shows. A blank canvas has one. */
  async canvasColors(): Promise<number> {
    return this.page.evaluate(
      () =>
        new Promise<number>((done) =>
          // Queued after the app's own draw, so the canvas still holds that frame.
          requestAnimationFrame(() => {
            const source = document.querySelector("canvas")!;
            const copy = new OffscreenCanvas(source.width, source.height).getContext("2d")!;
            copy.drawImage(source, 0, 0);
            const { data } = copy.getImageData(0, 0, source.width, source.height);
            const colors = new Set<number>();
            for (let i = 0; i < data.length; i += 4) {
              colors.add(((data[i]! >> 5) << 6) | ((data[i + 1]! >> 5) << 3) | (data[i + 2]! >> 5));
            }
            done(colors.size);
          }),
        ),
    );
  }

  async screenshot(name: string): Promise<void> {
    mkdirSync(SCREENSHOTS, { recursive: true });
    await this.page.screenshot({ path: join(SCREENSHOTS, `${name}.png`) });
  }

  async close(): Promise<void> {
    await this.electron.close();
  }
}
