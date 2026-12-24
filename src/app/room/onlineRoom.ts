import type { CpuLevel } from "../../core/cpu/levels";
import { boardsOfSeat, hostSeat, matchSetupOf, rememberedSetup, type PlayerChoice, type Lobby, type LobbySetup, type SetupChanges } from "../../core/room/lobby";
import { activeBoard } from "../../core/swap";
import { currentRound } from "../../core/room/series";
import { LobbyForecast } from "../../net/lobbyForecast";
import { mayPauseOnline, NO_SEAT, type LeaveReason, type RoomAction, type RoomNotice, type RoomState } from "../../net/room";
import type { App } from "../app";
import type { RoomCommand, RoomMessage } from "../sim/roomProtocol";
import type { RoundPlay, SimFrame } from "../sim/simProtocol";
import { joinNames } from "../ui/names";
import { scoreCaptions } from "../ui/score";
import { GUESTS_FOCUS, lobbyScreen } from "../ui/screens/lobbyScreen";
import { matchResultsScreen } from "../ui/screens/matchResultsScreen";
import { playScreen, type Pauser } from "../ui/screens/playScreen";
import { roundResultScreen } from "../ui/screens/roundResultScreen";
import { randomSeed } from "./randomSeed";
import type { Room, SeatChoice } from "./room";
import { roundTargeting } from "./roundTargeting";

/** How many names of a guest's players a notice has room for. */
const NOTICE_NAMES = 3;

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
  readonly online: { invitation: string | null; warning: string } = { invitation: null, warning: "" };
  private readonly worker = new Worker("roomWorker.js", { type: "module" });
  private state: RoomState | null = null;
  private readonly forecast = new LobbyForecast();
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
    this.send({ type: "act", action: this.forecast.act(action, this.state) });
  }

  private show(state: RoomState): void {
    const before = this.state;
    this.state = state;
    if (this.isHost) {
      if (before && before.lobby.setup !== state.lobby.setup) this.app.saveSettings({ lobbySetup: rememberedSetup(state.lobby.setup) });
      // No notice yet must not hide that the room couldn't be opened.
      if (before && state.notice !== before.notice) this.online.warning = state.notice ? noticeText(state.notice) : "";
    }
    if (state.phase === "lobby") {
      // A host has just opened the room, and may want to go on from there.
      if (before?.phase === "lobby") this.app.screens.roomChanged();
      else this.app.screens.show(lobbyScreen(this.app, this, this.isHost && !before ? GUESTS_FOCUS : undefined));
    } else if (state.phase === "playing" && state.round !== before?.round) {
      this.playRound(state);
    } else {
      this.onPaused?.(state.pausedBy);
    }
  }

  private playRound({ lobby, series }: RoomState): void {
    const { app, isHost } = this;
    const { players } = currentRound(series!);
    const own = lobby.seats.flatMap((_, seat) => (this.localPlayer(seat) === null ? [] : [seat]));
    const { swapFrames } = matchSetupOf(lobby, players);
    const controls = (seat: number) => boardsOfSeat(lobby, seat).map((board) => app.localControls(this.localPlayer(seat)!, board.gameMode));
    const activeOn = (frame: number, seat: number) => activeBoard(swapFrames, boardsOfSeat(lobby, seat).length, frame);
    const pausers = (frame: number): Pauser[] => [
      ...own.map((seat) => ({ seat, controls: controls(seat)[activeOn(frame, seat)]!, mayPause: mayPauseOnline(lobby, seat) })),
      // A host without a seat still runs the match.
      ...(isHost && this.hostSeat === null
        ? [{ seat: NO_SEAT, controls: app.soloControls(boardsOfSeat(lobby, 0)[activeOn(frame, 0)]!.gameMode), mayPause: mayPauseOnline(lobby, NO_SEAT) }]
        : []),
    ];
    const pausedBy = (seat: number) => {
      if (own.length === 1 && seat === own[0]) return "Paused";
      if (seat === NO_SEAT) return isHost ? "Paused" : "Paused by the host";
      return `Paused by ${seat === hostSeat(lobby.setup) ? "the host" : lobby.seats[seat]!.player.name}`;
    };
    const play: RoundPlay = {
      start: (onFrame, onPaused) => {
        this.onFrame = onFrame;
        this.onPaused = onPaused;
      },
      setButtons: (seat, held) => this.send({ type: "buttons", seat, held }),
      showOthers: (seats) => this.send({ type: "showOthers", seats }),
      chooseTarget: (seat, choice) => this.send({ type: "target", seat, choice }),
      pause: (seat) => this.act({ type: "pause", seat, paused: true }),
      resume: () => {
        const pauser = pausers(0).find(({ mayPause }) => mayPause);
        if (pauser) this.act({ type: "pause", seat: pauser.seat, paused: false });
      },
      stop: () => {
        this.onFrame = null;
        this.onPaused = null;
      },
    };
    app.screens.show(
      playScreen(app, {
        play,
        // Those who only watch a tiebreak round can still pause.
        people: players.flatMap((seat, i) => (own.includes(seat) ? [i] : [])),
        controls: (i) => controls(players[i]!),
        targeting: roundTargeting(app, this, players),
        pausers,
        captions: scoreCaptions(lobby, series!, own),
        pausedBy,
        quitLabel: this.leaveLabel,
        onOver: () => {
          const after = this.state!.series!;
          if (after.winners.length > 0) app.screens.push(matchResultsScreen(app, this, after));
          else app.screens.push(roundResultScreen(lobby, after, own, () => isHost && this.act({ type: "nextRound" })));
        },
      }),
    );
  }

  get computer(): number {
    return this.state!.computer;
  }

  get hostSeat(): number | null {
    return hostSeat(this.lobby.setup);
  }

  /** With the presses here that the room hasn't answered yet, so that the next one goes on from them. */
  get lobby(): Lobby {
    return this.forecast.lobby(this.state!);
  }

  get leaveLabel(): string {
    return this.isHost ? "Close the room" : "Leave the room";
  }

  localPlayer(seat: number): number | null {
    const { player } = this.lobby.setup.seats[seat]!;
    return player.kind === "person" && player.computer === this.computer ? player.localPlayer : null;
  }

  changeSetup(changes: SetupChanges): void {
    this.act({ type: "changeSetup", changes });
  }

  chooseBoard(seat: number | "shared", board: PlayerChoice): void {
    this.act({ type: "choose", seat, board });
  }

  setReady(seat: number, ready: boolean): void {
    this.act({ type: "ready", seat, ready });
  }

  setPlayer(seat: number, choice: SeatChoice, level: CpuLevel): void {
    this.act({ type: "setCpu", seat, level: choice === "cpu" ? level : null });
  }

  addSeat(level: CpuLevel | null): void {
    this.act({ type: "addSeat", level });
  }

  removeSeat(seat: number): void {
    this.act({ type: "removeSeat", seat });
  }

  /** A guest's last player goes by leaving the room. */
  canRemove(seat: number): boolean {
    if (this.isHost) return true;
    return this.localPlayer(seat) !== null && this.lobby.seats.filter((_, other) => this.localPlayer(other) !== null).length > 1;
  }

  startMatch(): void {
    this.act({ type: "startMatch" });
  }

  openLobby(): void {
    this.act({ type: "openLobby" });
  }
}

function noticeText({ what, players }: RoomNotice): string {
  const names = joinNames(players, NOTICE_NAMES);
  if (what === "left") return `${names} left the room.`;
  return `The connection to ${names} ${what === "lost" ? "was lost" : "failed"}.`;
}
