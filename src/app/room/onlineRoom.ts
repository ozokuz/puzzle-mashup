import type { CpuLevel } from "../../core/cpu/levels";
import {
  boardOf, createLobby, rememberedSetup, setCpu, type BoardChoice, type Lobby, type LobbySetup, type SetupChanges,
} from "../../core/room/lobby";
import { GUEST_SEAT, HOST_SEAT, mayPauseOnline, type LeaveReason, type RoomAction, type RoomState } from "../../net/room";
import type { App } from "../app";
import type { RoomCommand, RoomMessage } from "../sim/roomProtocol";
import type { RoundPlay, SimFrame } from "../sim/simProtocol";
import { scoreCaptions } from "../ui/score";
import { lobbyScreen } from "../ui/screens/lobbyScreen";
import { matchResultsScreen } from "../ui/screens/matchResultsScreen";
import { playScreen } from "../ui/screens/playScreen";
import { roundResultScreen } from "../ui/screens/roundResultScreen";
import { randomSeed } from "./randomSeed";
import type { Room, SeatChoice } from "./room";

/** Without letters that look like each other or like a digit. */
const CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
export const CODE_LENGTH = 4;

export function randomCode(): string {
  return Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[randomSeed() % CODE_LETTERS.length]).join("");
}

/**
 * This computer's side of an online room. The room itself runs in a worker and says how it stands. This
 * shows the screens that go with it, and passes on what people do.
 */
export class OnlineRoom implements Room {
  readonly online: { invitation: string | null; name: string; warning: string } = { invitation: null, name: "", warning: "" };
  /** An online room has two seats, until #33. */
  readonly canChangeSeats = false;
  readonly hostSeat = HOST_SEAT;
  private readonly worker = new Worker("roomWorker.js", { type: "module" });
  private state: RoomState | null = null;
  private onFrame: ((frame: SimFrame) => void) | null = null;
  private onPaused: ((by: number | null) => void) | null = null;
  private closed = false;

  constructor(
    private readonly app: App,
    readonly isHost: boolean,
    /** The room is gone, or was never entered. */
    private readonly onEnd: (reason: LeaveReason, wasIn: boolean) => void,
  ) {
    this.worker.onmessage = ({ data }: MessageEvent<RoomMessage>) => {
      if (this.closed) return;
      if (data.type === "state") this.show(data.state);
      else if (data.type === "frame") this.onFrame?.(data);
      else if (data.type === "ended") this.onEnd(data.reason, this.state !== null);
      else console.error(`Room crashed: ${data.message}`);
    };
    this.worker.onerror = (event) => console.error(`Room worker failed: ${event.message}`);
  }

  /** Opens the room at once. Friends can connect when the computer is listening. */
  async host(setup: LobbySetup): Promise<void> {
    const code = randomCode();
    this.online.invitation = "Opening the room…";
    this.send({ type: "host", setup, code });
    const result = await window.desktop.hostRoom();
    if (this.closed) return;
    if (result.ok) {
      const where = result.addresses.length > 0 ? result.addresses.join("  or  ") : "no network found";
      this.online.invitation = `Address  ${where}\nRoom code  ${code}`;
      this.online.name = result.name;
    } else {
      this.online.invitation = null;
      this.online.warning = "This computer couldn't open a room. Try again, or restart the game.";
    }
    this.app.screens.roomChanged();
  }

  join(code: string): void {
    this.send({ type: "join", code });
  }

  addConnection(port: MessagePort): void {
    this.worker.postMessage({ type: "link" } satisfies RoomCommand, [port]);
  }

  /** The host's room closes for everyone. */
  leave(): void {
    if (this.closed) return;
    this.closed = true;
    this.send({ type: "leave" });
    void window.desktop.closeRoom();
    // The worker still has to tell the others.
    setTimeout(() => this.worker.terminate(), 1000);
  }

  private send(command: RoomCommand): void {
    this.worker.postMessage(command);
  }

  private act(action: RoomAction): void {
    this.send({ type: "act", action });
  }

  private show(state: RoomState): void {
    const before = this.state;
    this.state = state;
    if (this.isHost) {
      if (before && before.lobby.setup !== state.lobby.setup) this.app.saveSettings({ lobbySetup: rememberedSetup(state.lobby.setup) });
      const notices = { guestLeft: "Your friend left the room.", guestLost: "The connection to your friend was lost.", guestBroke: "The connection to your friend failed." };
      if (state.notice !== before?.notice) this.online.warning = state.notice ? notices[state.notice] : "";
    }
    if (state.phase === "lobby") {
      // A host has just picked "Online friend", and may want to go on from there.
      const focus = this.isHost && !before ? { label: "Played by", seat: GUEST_SEAT } : undefined;
      if (before?.phase === "lobby") this.app.screens.roomChanged();
      else this.app.screens.show(lobbyScreen(this.app, this, focus));
    } else if (state.phase === "playing" && state.round !== before?.round) {
      this.playRound(state);
    } else {
      this.onPaused?.(state.pausedBy);
    }
  }

  private playRound({ lobby, series, ownSeat }: RoomState): void {
    const { app, isHost } = this;
    const controls = (seat: number) => app.localControls(this.localPlayer(seat) ?? 0, boardOf(lobby, seat).gameMode);
    const play: RoundPlay = {
      start: (onFrame, onPaused) => {
        this.onFrame = onFrame;
        this.onPaused = onPaused;
      },
      setButtons: (_seat, held) => this.send({ type: "buttons", held }),
      // A room for two has nobody to choose between.
      chooseTarget: () => {},
      pause: () => this.act({ type: "pause", paused: true }),
      resume: () => this.act({ type: "pause", paused: false }),
      stop: () => {
        this.onFrame = null;
        this.onPaused = null;
      },
    };
    app.screens.show(
      playScreen(app, {
        play,
        people: lobby.seats[ownSeat]!.player.kind === "cpu" ? [] : [ownSeat],
        controls,
        // The host can pause even when a CPU plays in their seat.
        pausers: () => [{ seat: ownSeat, controls: controls(ownSeat), mayPause: mayPauseOnline(lobby, ownSeat) }],
        captions: scoreCaptions(lobby, series!, ownSeat),
        pausedBy: (seat) => (seat === ownSeat ? "Paused" : `Paused by ${seat === HOST_SEAT ? "the host" : "your friend"}`),
        quitLabel: this.leaveLabel,
        onOver: () => {
          const after = this.state!.series!;
          if (after.winners.length > 0) app.screens.push(matchResultsScreen(app, this, after));
          else app.screens.push(roundResultScreen(lobby, after, () => isHost && this.act({ type: "nextRound" })));
        },
      }),
    );
  }

  get lobby(): Lobby {
    return this.state!.lobby;
  }

  get leaveLabel(): string {
    return this.isHost ? "Close the room" : "Leave the room";
  }

  localPlayer(seat: number): number | null {
    const { player } = this.lobby.setup.seats[seat]!;
    return seat === this.state!.ownSeat && player.kind === "person" ? player.localPlayer : null;
  }

  changeSetup(changes: SetupChanges): void {
    this.act({ type: "changeSetup", changes });
  }

  chooseBoard(_seat: number | "shared", board: BoardChoice): void {
    this.act({ type: "choose", board });
  }

  setReady(_seat: number, ready: boolean): void {
    this.act({ type: "ready", ready });
  }

  setPlayer(seat: number, choice: SeatChoice, level: CpuLevel): void {
    if (seat === HOST_SEAT) this.act({ type: "setCpu", level: choice === "cpu" ? level : null });
    else if (choice !== "online") {
      // Nobody can join any more.
      const alone = createLobby(rememberedSetup(this.lobby.setup));
      this.app.saveSettings({ lobbySetup: setCpu(alone, seat, choice === "cpu" ? level : null).setup });
      this.app.hostHere({ label: "Played by", seat });
    }
  }

  addSeat(): void {}

  removeSeat(): void {}

  startMatch(): void {
    this.act({ type: "startMatch" });
  }

  openLobby(): void {
    this.act({ type: "openLobby" });
  }
}
