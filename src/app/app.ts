import type { BoardView } from "../core/boardView";
import type { MatchSetup } from "../core/match";
import { drawnAssets } from "./assets/drawnAssets";
import { Controllers } from "./input/controllers";
import type { DeviceHandlers, InputDevice } from "./input/device";
import { Keyboard } from "./input/keyboard";
import { BoardRenderer } from "./render/boardRenderer";
import "./shared/bridge";
import { MAX_VOLUME, type Settings } from "./shared/settings";
import { SimClient } from "./sim/simClient";
import { SoundPlayer } from "./sound/soundPlayer";
import type { Notice } from "./ui/notices";
import { ScreenStack } from "./ui/screen";
import { optionsScreen } from "./ui/screens/optionsScreen";
import { playScreen } from "./ui/screens/playScreen";
import { titleScreen } from "./ui/screens/titleScreen";

/** Wires the parts together. Screens get this and nothing global. */
export class App {
  readonly sim = new SimClient();
  readonly sounds = new SoundPlayer(drawnAssets.sounds);
  readonly screens: ScreenStack;
  readonly devices: readonly InputDevice[];
  /** What the canvas shows, one entry per board. */
  views: readonly BoardView[] = [];
  notices: readonly (Notice | null)[] = [];

  constructor(
    root: HTMLElement,
    canvas: HTMLCanvasElement,
    readonly settings: Settings,
  ) {
    const handlers: DeviceHandlers = {
      onInput: (press, nav) => {
        if (press?.input === "F11") {
          void this.toggleFullscreen();
          return;
        }
        // A press that opens or closes a screen must not also act on the next one.
        const screen = this.screens.top;
        if (press) screen?.onPress?.(press);
        if (nav && this.screens.top === screen) screen?.onNav(nav);
      },
      onChange: () => this.screens.top?.onHeldChanged?.(),
    };
    const controllers = new Controllers(handlers);
    this.devices = [new Keyboard(window, handlers), controllers];
    this.screens = new ScreenStack(root, () => this.devices.forEach((device) => device.releaseAll()));
    this.sounds.volume = settings.soundVolume / MAX_VOLUME;

    const renderer = new BoardRenderer(canvas, drawnAssets);
    const draw = () => {
      controllers.poll(performance.now());
      renderer.draw(this.views, this.notices);
      requestAnimationFrame(draw);
    };
    this.showTitle();
    draw();
  }

  showTitle(): void {
    this.screens.show(titleScreen(this));
  }

  openOptions(): void {
    this.screens.push(optionsScreen(this));
  }

  play(setup: MatchSetup): void {
    this.screens.show(playScreen(this, setup));
  }

  async toggleFullscreen(): Promise<void> {
    this.settings.fullscreen = await window.desktop.toggleFullscreen();
    this.screens.top?.onSettingsChanged?.();
  }

  setSoundVolume(volume: number): void {
    this.settings.soundVolume = Math.max(0, Math.min(MAX_VOLUME, volume));
    this.sounds.volume = this.settings.soundVolume / MAX_VOLUME;
    void window.desktop.saveSettings({ soundVolume: this.settings.soundVolume });
  }
}

const settings = await window.desktop.loadSettings();
new App(document.querySelector("#screens")!, document.querySelector("canvas")!, settings);
