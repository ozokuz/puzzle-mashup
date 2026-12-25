import type { BoardSetup } from "../core/board";
import type { BoardGame } from "../core/gameModes";
import type { Handling } from "../core/handling";
import { createReplay, writeReplay, type FinishedMatch } from "../core/replay/replay";
import type { AssetSet } from "./assets/assets";
import { colorBlindAssets, drawnAssets } from "./assets/drawnAssets";
import { withTheme } from "./assets/themedAssets";
import { MOUSE_INPUTS } from "./input/bindings";
import { Controllers } from "./input/controllers";
import type { DeviceHandlers, InputDevice } from "./input/device";
import { Keyboard } from "./input/keyboard";
import { controlsFor, isConnected, type SeatControls } from "./input/seatControls";
import type { Point } from "./input/targetPicker";
import { BoardRenderer, EMPTY_SCENE, type BoardScene } from "./render/boardRenderer";
import type { LeaveReason, PlayedMatch } from "../net/room";
import { LocalRoom } from "./room/localRoom";
import { OnlineRoom } from "./room/onlineRoom";
import { ROOM_LINK } from "./shared/bridge";
import { readLocalPlayers, withLocalPlayer, type LocalPlayer } from "./shared/localPlayers";
import { bindingsOf, handlingOf, usesColorBlindLook, withColorBlindLook, type Profile } from "./shared/profiles";
import type { Settings } from "./shared/settings";
import type { Theme } from "./shared/themes";
import { SimClient } from "./sim/simClient";
import { MusicPlayer } from "./sound/musicPlayer";
import { SoundPlayer } from "./sound/soundPlayer";
import { useArtOf } from "./ui/gameArt";
import { ScreenStack } from "./ui/screen";
import { joinScreen, type JoinScreen } from "./ui/screens/joinScreen";
import type { LobbyFocus } from "./ui/screens/lobbyScreen";
import { optionsScreen } from "./ui/screens/optionsScreen";
import { playAlone } from "./ui/screens/soloResultsScreen";
import { titleScreen } from "./ui/screens/titleScreen";
import { applyTheme, loadFonts } from "./ui/theme";

const LEAVE_MESSAGES: Record<LeaveReason, string> = {
  version: "The host has a different version of the game. Everyone needs the same one.",
  code: "That room code is wrong. Check it with the host.",
  full: "The room is full. You may still get in as a spectator.",
  token: "The room has no place for you any more. Join again to get a new one.",
  removed: "The host removed you from the room.",
  hostLeft: "The host closed the room.",
  hostLost: "The connection to the host was lost.",
  hostBroke: "The connection to the host failed.",
};

/** Between two tries to get back into a room. The host's computer lets each address try twice per second. */
const RETRY_MS = 700;

/** Wires the parts together. Screens get this and nothing global. */
export class App {
  readonly sim = new SimClient();
  readonly sounds = new SoundPlayer(drawnAssets.sounds);
  readonly music: MusicPlayer;
  readonly screens: ScreenStack;
  readonly devices: readonly InputDevice[];
  /** What the canvas shows. */
  boards: BoardScene = EMPTY_SCENE;
  /** Where the mouse was last seen. */
  pointer: Point = { x: -1, y: -1 };
  private onlineRoom: OnlineRoom | null = null;
  private readonly renderer: BoardRenderer;
  /** What is on the screen now: a look in a theme. */
  private shown: { look: AssetSet; theme: Theme } | null = null;

  constructor(
    root: HTMLElement,
    canvas: HTMLCanvasElement,
    readonly settings: Settings,
  ) {
    this.music = new MusicPlayer(drawnAssets.music, settings.musicVolume);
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

    this.renderer = new BoardRenderer(canvas, drawnAssets);
    this.updateLook();
    const draw = () => {
      controllers.poll(performance.now());
      this.renderer.draw(this.boards, this.settings.effects === "reduced");
      requestAnimationFrame(draw);
    };
    window.addEventListener("pointermove", ({ clientX: x, clientY: y }) => (this.pointer = { x, y }));
    window.addEventListener("pointerdown", ({ clientX: x, clientY: y, button }) => {
      this.pointer = { x, y };
      const input = MOUSE_INPUTS[button];
      if (input) this.screens.top?.onMouse?.(input);
    });
    window.addEventListener("message", ({ data, source, ports }) => {
      if (data !== ROOM_LINK || source !== window || !ports[0]) return;
      if (this.onlineRoom) this.onlineRoom.addConnection(ports[0]);
      else ports[0].postMessage(null);
    });
    this.showTitle();
    draw();
  }

  /** Leaves an online room, if there is one. */
  showTitle(message = ""): void {
    this.leaveOnlineRoom();
    this.screens.show(titleScreen(this, message));
  }

  /** Also gives up joining one. */
  leaveOnlineRoom(): void {
    this.onlineRoom?.leave();
    this.onlineRoom = null;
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

  /** A local player's device and profile. They are chosen when the player first gets a seat, and then remembered. */
  localPlayer(index: number): LocalPlayer {
    const { localPlayers, profiles } = this.settings;
    if (index >= localPlayers.length) this.saveSettings({ localPlayers: withLocalPlayer(localPlayers, index, profiles, isConnected) });
    return this.settings.localPlayers[index]!;
  }

  setLocalPlayer(index: number, changes: Partial<LocalPlayer>): void {
    const localPlayers = this.settings.localPlayers.map((own, i) => (i === index ? { ...own, ...changes } : own));
    this.saveSettings({ localPlayers });
  }

  /** What a local player holds, with their profile's bindings for this game as they are now. */
  localControls(index: number, gameMode: BoardGame): SeatControls {
    const { device, profileId } = this.localPlayer(index);
    return controlsFor(device, bindingsOf(this.profile(profileId), gameMode), this.devices);
  }

  /** How a local player's profile handles falling pieces now. A match keeps what it started with. */
  localHandling(index: number): Handling {
    return handlingOf(this.profile(this.localPlayer(index).profileId));
  }

  /** The same for choosing targets, which is bound alike in every game. */
  localTargeting(index: number): SeatControls {
    const { device, profileId } = this.localPlayer(index);
    return controlsFor(device, bindingsOf(this.profile(profileId), "targeting"), this.devices);
  }

  /** Which of these local players has the mouse: its owner, or the first one if the owner isn't among them. */
  mouseOwner(players: readonly number[]): number {
    const { mousePlayer } = this.settings;
    return players.includes(mousePlayer) ? mousePlayer : (players[0] ?? 0);
  }

  /** Someone playing alone can use every device, with the first player's profile. */
  soloControls(gameMode: BoardGame): SeatControls {
    return { ...this.localControls(0, gameMode), devices: this.devices };
  }

  playAlone(board: BoardSetup): void {
    playAlone(this, board);
  }

  /** Opens the lobby with the last setup, for players at this computer. */
  hostHere(focus?: LobbyFocus): void {
    this.leaveOnlineRoom();
    new LocalRoom(this).openLobby(focus);
  }

  /** Opens the lobby with the last setup to guests at other computers. */
  hostOnline(): void {
    this.leaveOnlineRoom();
    this.onlineRoom = new OnlineRoom(this, true, () => {});
    void this.onlineRoom.host(this.settings.lobbySetup);
  }

  /** Opens over the title. */
  openJoin(): void {
    this.screens.push(joinScreen(this));
  }

  /** The address of the room that this computer has joined. */
  private roomAddress = "";

  /** When the latest try to get back into it began. */
  private triedAt = -Infinity;

  /** Goes on trying until there is a connection to the same room again, or the room is left. The first try is at once. */
  async reconnect(room: OnlineRoom): Promise<void> {
    while (this.onlineRoom === room) {
      // A connection can also break again as soon as it is made, which calls this anew.
      const wait = this.triedAt + RETRY_MS - performance.now();
      if (wait > 0) {
        await new Promise((done) => setTimeout(done, wait));
        continue;
      }
      this.triedAt = performance.now();
      if ((await window.desktop.joinRoom(this.roomAddress, true)) === "connected") return;
    }
  }

  /** Tries to enter a room. The join screen stays until the lobby can be shown, and says what went wrong. */
  async join(address: string, code: string, watches: boolean): Promise<void> {
    const screen = this.screens.top as JoinScreen;
    const fail = (message: string) => {
      this.leaveOnlineRoom();
      screen.fail(message);
    };
    this.leaveOnlineRoom();
    const room = new OnlineRoom(this, false, (reason, wasIn) => {
      if (wasIn) this.showTitle(LEAVE_MESSAGES[reason]);
      else fail(reason === "hostLeft" || reason === "hostLost" ? "The host's computer hung up. Try again." : LEAVE_MESSAGES[reason]);
    });
    this.onlineRoom = room;
    this.roomAddress = address;
    room.join(code, watches);
    const result = await window.desktop.joinRoom(address);
    if (this.onlineRoom !== room) return;
    if (result === "badAddress") fail("That isn't an address. It looks like 192.168.1.5 or 192.168.1.5:47600.");
    if (result === "unreachable") fail("Nobody answers at that address. Check it, and that the host's room is open.");
  }

  /** Saves every match that ends here or in a room that this computer is in. */
  saveMatch({ lobby, series, rounds }: PlayedMatch): void {
    this.saveReplay({ players: lobby.seats.map(({ player }) => ({ name: player.name, isOwn: player.kind === "local" })), series, rounds });
  }

  /** Play goes on if it can't be saved. */
  saveReplay(match: Omit<FinishedMatch, "playedAt">): void {
    const text = writeReplay(createReplay({ ...match, playedAt: Date.now() }));
    window.desktop.saveReplay(text).catch((error: unknown) => console.error(`Couldn't save a replay: ${error}`));
  }

  async toggleFullscreen(): Promise<void> {
    this.settings.fullscreen = await window.desktop.toggleFullscreen();
    this.screens.top?.onSettingsChanged?.();
  }

  setMusicVolume(musicVolume: number): void {
    this.saveSettings({ musicVolume });
    this.music.setVolume(musicVolume);
  }

  /** Everyone here shares one screen, so it follows the profile of the first local player. */
  get colorBlindLook(): boolean {
    return usesColorBlindLook(this.profile(this.settings.localPlayers[0]!.profileId));
  }

  setColorBlindLook(isOn: boolean): void {
    this.updateProfile(withColorBlindLook(this.profile(this.settings.localPlayers[0]!.profileId), isOn));
  }

  /** Everything that is open follows at once, also a round behind Options. */
  private updateLook(): void {
    const look = this.colorBlindLook ? colorBlindAssets : drawnAssets;
    const { theme } = this.settings;
    if (look === this.shown?.look && theme === this.shown.theme) return;
    this.shown = { look, theme };
    const assets = withTheme(look, theme);
    applyTheme(theme);
    this.renderer.use(assets);
    useArtOf(assets);
  }

  saveSettings(changes: Partial<Settings>): void {
    Object.assign(this.settings, changes);
    if (changes.profiles || changes.localPlayers) this.onlineRoom?.sendHandling();
    this.updateLook();
    this.screens.settingsChangedOnTop();
    void window.desktop.saveSettings(changes);
  }
}

const [settings] = await Promise.all([window.desktop.loadSettings(), loadFonts()]);
new App(document.querySelector("#screens")!, document.querySelector("canvas")!, settings);
