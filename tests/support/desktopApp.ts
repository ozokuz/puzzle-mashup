import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { _electron, type ElectronApplication, type Page } from "playwright-core";
import type { PreparedBoard } from "../../src/core/board";
import type { BoardView } from "../../src/core/boardView";
import type { MatchEvent } from "../../src/core/events";

const ROOT = resolve(import.meta.dirname, "../..");
const SCREENSHOTS = join(ROOT, "test-results/screenshots");

/** Standard gamepad layout. */
const PAD = {
  A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, Start: 9, DpadUp: 12, DpadDown: 13, DpadLeft: 14, DpadRight: 15,
} as const;

export function temporaryUserData(): { folder: string; remove(): void } {
  const folder = mkdtempSync(join(tmpdir(), "puzzle-mashup-test-"));
  return { folder, remove: () => rmSync(folder, { recursive: true, force: true }) };
}

/** Room discovery stays inside this computer, apart from other test runs. */
export const DISCOVERY = { host: "127.0.0.1", port: 20_000 + (process.pid % 10_000) };

/** One layer of a track that started to play. Every track has its own length. */
export interface MusicLoop {
  seconds: number;
  /** On the clock of the music, which stands still in a pause. */
  when: number;
  /** Seconds into the track. */
  offset: number;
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

  static async launch(userData: string, discovery = DISCOVERY): Promise<DesktopApp> {
    const electron = await _electron.launch({
      executablePath: createRequire(import.meta.url)("electron") as string,
      // Nobody wants to hear the tests. The app itself doesn't notice.
      args: ["--mute-audio", ROOT],
      env: { ...(process.env as Record<string, string>), PUZZLE_MASHUP_USER_DATA: userData, PUZZLE_MASHUP_DISCOVERY: `${discovery.host}:${discovery.port}` },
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

  /** Answers the system's file dialogs with this path from now on, or cancels them. Swapped from outside, so the app has no such switch. */
  async answerFileDialogs(path: string | null): Promise<void> {
    await this.electron.evaluate(({ dialog }, path) => {
      dialog.showSaveDialog = async () => ({ canceled: path === null, filePath: path ?? "" });
      dialog.showOpenDialog = async () => ({ canceled: path === null, filePaths: path === null ? [] : [path] });
    }, path);
  }

  /** Waits for a screen to be on show. */
  async screen(name: string, timeout = 15_000): Promise<void> {
    await this.page.waitForSelector(`[data-screen="${name}"]`, { state: "attached", timeout });
  }

  async press(...keys: string[]): Promise<void> {
    for (const key of keys) await this.page.keyboard.press(key, { delay: 40 });
  }

  /** Starts the next rounds from these boards, one per seat of the round, or in Swap a list for each seat. Calling it again changes them. */
  async prepare(...starts: (PreparedBoard | PreparedBoard[])[]): Promise<void> {
    await this.changeStart({ starts });
  }

  /** Plays the next rounds with this seed. */
  async fixSeed(seed: number): Promise<void> {
    await this.changeStart({ seed });
  }

  /** Changes the message that starts a round on its way to the simulation. */
  private async changeStart(changes: { starts?: (PreparedBoard | PreparedBoard[])[]; seed?: number }): Promise<void> {
    await this.page.evaluate(({ starts, seed }) => {
      const scope = window as unknown as { testStart?: { starts?: object[]; seed?: number } };
      const isPatched = scope.testStart !== undefined;
      scope.testStart = { ...scope.testStart, ...(starts ? { starts } : {}), ...(seed === undefined ? {} : { seed }) };
      if (isPatched) return;
      const post = Worker.prototype.postMessage as (message: unknown) => void;
      Worker.prototype.postMessage = function (message: { type: string; seed?: number; match?: { matchSeed: number }; setup?: { seats: { board: object; otherBoards?: object[] }[] } }) {
        if (message.type === "start") {
          const seen = { events: [] as unknown[], views: [] as unknown[] };
          if (!("seenRound" in scope)) {
            this.addEventListener("message", ({ data }: MessageEvent<{ type: string; events: unknown[]; views: unknown[] }>) => {
              if (data.type !== "frame") return;
              const { seenRound } = scope as unknown as { seenRound: typeof seen };
              seenRound.events.push(...data.events);
              seenRound.views = data.views;
            });
          }
          Object.assign(scope, { seenRound: seen });
          const now = scope.testStart!;
          if (now.starts) {
            message.setup!.seats.forEach(({ board, otherBoards = [] }, i) => {
              const starts = [now.starts![i]].flat();
              [board, ...otherBoards].forEach((own, turn) => starts[turn] && Object.assign(own, { start: starts[turn] }));
            });
          }
          if (now.seed !== undefined) {
            message.seed = now.seed;
            // It decides who the CPUs are.
            message.match!.matchSeed = now.seed;
          }
        }
        post.call(this, message);
      };
    }, changes);
  }

  /** Follows online rounds from now on, for `matchEvents` and `views`. Call it before hosting or joining, and only for one round. */
  async watchOnline(): Promise<void> {
    await this.page.evaluate(() => {
      const seenRound = { events: [] as unknown[], views: [] as unknown[] };
      Object.assign(window, { seenRound });
      const watched = new WeakSet<Worker>();
      const post = Worker.prototype.postMessage as (...args: unknown[]) => void;
      Worker.prototype.postMessage = function (...args: unknown[]) {
        if (!watched.has(this)) {
          watched.add(this);
          this.addEventListener("message", ({ data }: MessageEvent<{ type: string; events: unknown[]; views: unknown[] }>) => {
            if (data.type !== "frame") return;
            seenRound.events.push(...data.events);
            seenRound.views = data.views;
          });
        }
        post.apply(this, args);
      };
    });
  }

  /** Everything that has happened in the round so far, if it began after `prepare`, `fixSeed` or `watchOnline`. */
  async matchEvents(): Promise<MatchEvent[]> {
    return this.page.evaluate(() => (window as unknown as { seenRound?: { events: MatchEvent[] } }).seenRound?.events ?? []);
  }

  /** The newest views that the screen has got of it. */
  async views(): Promise<BoardView[]> {
    return this.page.evaluate(() => (window as unknown as { seenRound: { views: BoardView[] } }).seenRound.views);
  }

  /** Plugs in a pretend controller. The browser offers no virtual one. */
  async connectController(): Promise<void> {
    await this.page.evaluate(() => {
      const pad = {
        id: "Test controller", index: 0, connected: true, mapping: "standard", timestamp: 0, axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
      };
      Object.assign(window, { testPad: pad });
      navigator.getGamepads = () => [pad as unknown as Gamepad, null, null, null];
    });
  }

  /** Holds or releases a button by its place in the standard layout, long enough for the app to see it. */
  async setPadButton(name: keyof typeof PAD, pressed: boolean): Promise<void> {
    await this.page.evaluate(
      ([index, down]) => {
        const { testPad } = window as unknown as { testPad: { buttons: { pressed: boolean }[] } };
        testPad.buttons[index]!.pressed = down;
        return new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
      },
      [PAD[name], pressed] as const,
    );
  }

  /** The left stick, and the right one. */
  async setStick(x: number, y: number, rightX = 0, rightY = 0): Promise<void> {
    await this.page.evaluate(
      (axes) => {
        (window as unknown as { testPad: { axes: number[] } }).testPad.axes = axes;
        return new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
      },
      [x, y, rightX, rightY],
    );
  }

  async pressPad(...names: (keyof typeof PAD)[]): Promise<void> {
    for (const name of names) {
      await this.setPadButton(name, true);
      await this.setPadButton(name, false);
    }
  }

  /** Notes every synthesized tone from now on. Returns how many have started since the last call. */
  async countTones(): Promise<number> {
    return this.page.evaluate(() => {
      const scope = window as unknown as { tones?: number };
      if (scope.tones === undefined) {
        const start = OscillatorNode.prototype.start;
        OscillatorNode.prototype.start = function (when) {
          scope.tones!++;
          start.call(this, when);
        };
      }
      const heard = scope.tones ?? 0;
      scope.tones = 0;
      return heard;
    });
  }

  /** Starts the page again with something listening to all music, for `music()`. */
  async listenToMusic(): Promise<void> {
    await this.page.addInitScript(() => {
      const analysers = new Map<BaseAudioContext, AnalyserNode>();
      const heard = { starts: 0, analysers, context: null as BaseAudioContext | null, loops: [] as MusicLoop[], made: [] as number[], pitches: [] as number[] };
      const createBuffer = BaseAudioContext.prototype.createBuffer;
      BaseAudioContext.prototype.createBuffer = function (channels, length, rate) {
        heard.made.push(length / rate);
        return createBuffer.call(this, channels, length, rate);
      };
      // Sounds set the pitch of each tone once, and nothing else has a value above 20.
      const setValueAtTime = AudioParam.prototype.setValueAtTime;
      AudioParam.prototype.setValueAtTime = function (value, at) {
        if (value > 20) heard.pitches.push(value);
        return setValueAtTime.call(this, value, at);
      };
      const connect = AudioNode.prototype.connect as (this: AudioNode, to: AudioNode) => AudioNode;
      AudioNode.prototype.connect = function (this: AudioNode, to: AudioNode) {
        if (to instanceof AudioDestinationNode) {
          const analyser = new AnalyserNode(this.context, { fftSize: 32_768 });
          analysers.set(this.context, analyser);
          connect.call(this, analyser);
        }
        return connect.call(this, to);
      } as typeof AudioNode.prototype.connect;
      // Only music loops.
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (when = 0, offset = 0) {
        if (this.loop) {
          heard.starts++;
          heard.context = this.context;
          heard.loops.push({ seconds: this.buffer!.duration, when, offset });
        }
        start.call(this, when, offset);
      };
      Object.assign(window, { heardMusic: heard });
    });
    await this.page.reload();
    await this.screen("title");
  }

  /** Every layer of a track that has started since `listenToMusic()`. */
  async musicLoops(): Promise<MusicLoop[]> {
    return this.page.evaluate(() => (window as unknown as { heardMusic: { loops: MusicLoop[] } }).heardMusic.loops);
  }

  /** The length in seconds of every layer that has been made since then, heard or not. */
  async musicMade(): Promise<number[]> {
    return this.page.evaluate(() => (window as unknown as { heardMusic: { made: number[] } }).heardMusic.made);
  }

  /** The pitch in hertz of every tone since then that a sound began with. */
  async soundPitches(): Promise<number[]> {
    return this.page.evaluate(() => (window as unknown as { heardMusic: { pitches: number[] } }).heardMusic.pitches);
  }

  /** How loud the music is on its way to the speakers over the next seconds, 0 when it stands still, and how many loops have started. */
  async music(seconds = 0.7): Promise<{ loudness: number; starts: number }> {
    // The analyser hears the last two thirds of a second.
    const powers: number[] = [];
    let starts = 0;
    for (let i = 0; i < Math.round(seconds / 0.7); i++) {
      await this.page.waitForTimeout(700);
      const now = await this.page.evaluate(() => {
        type Heard = { starts: number; analysers: Map<BaseAudioContext, AnalyserNode>; context: BaseAudioContext | null };
        const { starts, analysers, context } = (window as unknown as { heardMusic: Heard }).heardMusic;
        if (context?.state !== "running") return { power: 0, starts };
        const samples = new Float32Array(32_768);
        analysers.get(context)!.getFloatTimeDomainData(samples);
        return { power: samples.reduce((sum, value) => sum + value * value, 0) / samples.length, starts };
      });
      powers.push(now.power);
      starts = now.starts;
    }
    return { loudness: Math.sqrt(powers.reduce((sum, power) => sum + power, 0) / powers.length), starts };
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
      const list = items[0]!.closest(".menu")?.getBoundingClientRect();
      if (list && (box.top < list.top || box.bottom > list.bottom)) throw new Error("The focused item is scrolled out of its list");
      return items[0]!.firstChild!.textContent!;
    });
  }

  /** Whether an item is so far down the top menu that going up is quicker. */
  private async isFarDown(label: string, group?: string): Promise<boolean> {
    return this.page.locator(".screen:last-child .menu-item:not([hidden])").evaluateAll((items, [name, heading]) => {
      const from = items.findIndex((item) => item.classList.contains("focused"));
      const down = items.findIndex((_, i) => {
        const item = items[(from + i) % items.length] as HTMLElement;
        return item.firstChild!.textContent === name && (heading === undefined || item.dataset.group === heading);
      });
      return down > 40 && items.length - down < down;
    }, [label, group] as const);
  }

  /** On the title, the games are a step further, on cards beside each other. "Host" and "Join" are short for what the menu says. */
  private async focusOnTitle(label: string): Promise<void> {
    const [, game, preset] = /^(Tetra|Blob|Capsule|Panel) (Classic|Modern)$/.exec(label)!;
    await this.choose("Play alone");
    await this.screen("play-alone");
    for (let i = 0; i < 8; i++) {
      const isGame = (await this.page.locator(".screen:last-child .focused").getAttribute("data-group")) === game;
      if (isGame && (await this.focusedItem()) === preset) return;
      await this.press("ArrowRight");
    }
    throw new Error(`No card for ${label}`);
  }

  /** The same with a controller, from the title to the start of the round. */
  async playAloneByPad(game: string, preset: "Classic" | "Modern"): Promise<void> {
    while ((await this.focusedItem()) !== "Play alone") await this.pressPad("DpadUp");
    await this.pressPad("A");
    await this.screen("play-alone");
    const focused = this.page.locator(".screen:last-child .focused");
    for (let i = 0; i < 8 && ((await focused.getAttribute("data-group")) !== game || (await this.focusedItem()) !== preset); i++) await this.pressPad("DpadRight");
    await this.pressPad("A");
  }

  /** Moves down the top menu to an item, or up if that is much shorter. `group` is the heading it stands under. */
  async focus(label: string, group?: string): Promise<void> {
    if ((await this.topScreen()) === "title") {
      if (/ (Classic|Modern)$/.test(label)) return this.focusOnTitle(label);
      if (label === "Host" || label === "Join") label += " a room";
    }
    const towards = (await this.isFarDown(label, group)) ? "ArrowUp" : "ArrowDown";
    for (let i = 0; i < 60; i++) {
      const heading = await this.page.locator(".screen:last-child .focused").getAttribute("data-group");
      if ((await this.focusedItem()) === label && (group === undefined || heading === group)) return;
      // Some items stand two to a row.
      const isPaired = await this.page.locator(".screen:last-child .focused.paired").count();
      if (isPaired > 0) {
        await this.press("ArrowRight");
        if ((await this.focusedItem()) === label) return;
        await this.press("ArrowLeft");
      }
      await this.press(towards);
    }
    throw new Error(`No menu item ${group ?? ""} ${label}`);
  }

  /** Selects an item of the top menu by its label. */
  async choose(label: string, group?: string): Promise<void> {
    await this.focus(label, group);
    await this.press("Enter");
  }

  /** The text beside the focused item. */
  async focusedDetail(): Promise<string> {
    return (await this.page.locator(".screen:last-child .focused small").textContent()) ?? "";
  }

  /** The screen that gets input. */
  async topScreen(): Promise<string> {
    return this.page.evaluate(() => document.querySelector<HTMLElement>(".screen:last-child")!.dataset.screen!);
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

  /** Changes the window's size and waits until it is drawn: only then has a menu scrolled to its focused item again. */
  async resize(width: number, height: number): Promise<void> {
    await this.page.setViewportSize({ width, height });
    await this.page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  }

  /** The same screen in a new window's size and in the smallest one, whatever the desktop made of the real window. */
  async screenshotSizes(name: string): Promise<void> {
    for (const [width, height] of [[960, 600], [1280, 800]] as const) {
      await this.resize(width, height);
      await this.screenshot(`${name}-${width}x${height}`);
    }
  }

  async screenshot(name: string): Promise<void> {
    mkdirSync(SCREENSHOTS, { recursive: true });
    await this.page.screenshot({ path: join(SCREENSHOTS, `${name}.png`) });
  }

  async close(): Promise<void> {
    await this.electron.close();
  }
}
