import type { BoardView } from "../core/boardView";
import type { BoardSetup } from "../core/board";
import type { GameMode } from "../core/gameModes";
import { drawnAssets } from "./assets/drawnAssets";
import { Controllers } from "./input/controllers";
import type { DeviceHandlers, InputDevice } from "./input/device";
import { Keyboard } from "./input/keyboard";
import { controlsFor, type SeatControls } from "./input/seatControls";
import { BoardRenderer } from "./render/boardRenderer";
import { LocalRoom } from "./room/localRoom";
import "./shared/bridge";
import { readLocalPlayers, type LocalPlayer } from "./shared/localPlayers";
import { bindingsOf, type Profile } from "./shared/profiles";
import { MAX_VOLUME, type Settings } from "./shared/settings";
import { SimClient } from "./sim/simClient";
import { SoundPlayer } from "./sound/soundPlayer";
import type { Notice } from "./ui/notices";
import { ScreenStack } from "./ui/screen";
import { optionsScreen } from "./ui/screens/optionsScreen";
import { playAlone } from "./ui/screens/soloResultsScreen";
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
        const handled = press && screen?.onPress?.(press, nav);
        if (nav && !handled && this.screens.top === screen) screen?.onNav(nav);
      },
      onChange: () => this.screens.top?.onHeldChanged?.(),
    };
    const controllers = new Controllers(handlers);
    this.devices = [new Keyboard(window, handlers), ...controllers.all];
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

  profile(id: string): Profile {
    return this.settings.profiles.find((profile) => profile.id === id) ?? this.settings.profiles[0]!;
  }

  /** Remembers the profiles. Players whose profile is gone get the first one. */
  saveProfiles(profiles: Profile[]): void {
    this.saveSettings({ profiles, localPlayers: readLocalPlayers(this.settings.localPlayers, profiles) });
  }

  updateProfile(changed: Profile): void {
    this.saveProfiles(this.settings.profiles.map((profile) => (profile.id === changed.id ? changed : profile)));
  }

  setLocalPlayer(seat: number, changes: Partial<LocalPlayer>): void {
    const localPlayers = this.settings.localPlayers.map((own, i) => (i === seat ? { ...own, ...changes } : own));
    this.saveSettings({ localPlayers });
  }

  /** What a local player holds, with their profile's bindings for this game as they are now. */
  localControls(seat: number, gameMode: GameMode): SeatControls {
    const { device, profileId } = this.settings.localPlayers[seat]!;
    return controlsFor(device, bindingsOf(this.profile(profileId), gameMode), this.devices);
  }

  /** Someone playing alone can use every device, with the first player's profile. */
  soloControls(gameMode: GameMode): SeatControls {
    return { ...this.localControls(0, gameMode), devices: this.devices };
  }

  playAlone(board: BoardSetup): void {
    playAlone(this, board);
  }

  /** Opens a room with a lobby on this computer. */
  host(): void {
    new LocalRoom(this).openLobby();
  }

  async toggleFullscreen(): Promise<void> {
    this.settings.fullscreen = await window.desktop.toggleFullscreen();
    this.screens.top?.onSettingsChanged?.();
  }

  setSoundVolume(volume: number): void {
    this.settings.soundVolume = Math.max(0, Math.min(MAX_VOLUME, volume));
    this.sounds.volume = this.settings.soundVolume / MAX_VOLUME;
    this.saveSettings({ soundVolume: this.settings.soundVolume });
  }

  saveSettings(changes: Partial<Settings>): void {
    Object.assign(this.settings, changes);
    void window.desktop.saveSettings(changes);
  }
}

const settings = await window.desktop.loadSettings();
new App(document.querySelector("#screens")!, document.querySelector("canvas")!, settings);
