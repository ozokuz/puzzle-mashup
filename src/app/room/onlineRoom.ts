import type { CpuLevel } from "../../core/cpu/levels";
import {
  hostSeat, rememberedSetup, type CpuChanges, type Lobby, type LobbySetup, type PlayerChoice, type SetupChanges,
} from "../../core/room/lobby";
import { currentRound } from "../../core/room/series";
import { LobbyForecast } from "../../net/lobbyForecast";
import { absentSeats, mayPauseOnline, NO_SEAT, seatsInMatch, type LeaveReason, type RoomAction, type RoomNotice, type RoomState } from "../../net/room";
import type { App } from "../app";
import type { Pauser } from "../input/seatControls";
import type { RoomCommand, RoomMessage } from "../sim/roomProtocol";
import type { RoundPause, RoundPlay, SimFrame } from "../sim/simProtocol";
import { joinNames, lostText } from "../ui/names";
import { scoreCaptions } from "../ui/score";
import { GUESTS_FOCUS, lobbyScreen } from "../ui/screens/lobbyScreen";
import { matchResultsScreen } from "../ui/screens/matchResultsScreen";
import { playScreen } from "../ui/screens/playScreen";
import { reconnectScreen } from "../ui/screens/reconnectScreen";
import { roundResultScreen } from "../ui/screens/roundResultScreen";
import type { Screen } from "../ui/screen";
import { randomSeed } from "./randomSeed";
import type { Room, SeatChoice } from "./room";
import { roundSeats } from "./roundSeats";

/** How many names of a guest's players a notice has room for. */
const NOTICE_NAMES = 3;

/** Longer than the main process leaves a closed room's connections open. */
const FAREWELL_MS = 3000;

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
  private readonly worker = new Worker("roomWorker.js", { type: "module" });
  private state: RoomState | null = null;
  private readonly forecast = new LobbyForecast();
  private onFrame: ((frame: SimFrame) => void) | null = null;
  private onPaused: ((pause: RoundPause | null) => void) | null = null;
  /** On show while this guest's own connection is gone. */
  private reconnecting: Screen | null = null;
  /** The score after the latest round, once it has been shown. */
  private roundResult: Screen | null = null;
  private closed = false;

  constructor(
    private readonly app: App,
    readonly isHost: boolean,
    /** The room is gone, or was never entered. */
    private readonly onEnd: (reason: LeaveReason, wasIn: boolean) => void,
  ) {
    this.worker.onmessage = ({ data }: MessageEvent<RoomMessage>) => {
      if (data.type === "replay") {
        const { lobby, series, rounds } = data.match;
        return app.saveReplay({ players: lobby.seats.map(({ player }) => ({ name: player.name, isOwn: player.kind === "local" })), series, rounds });
      }
      if (this.closed) return;
      if (data.type === "state") this.show(data.state);
      else if (data.type === "frame") this.onFrame?.(data);
      else if (data.type === "cutOff") void app.reconnect(this);
      else if (data.type === "ended") this.onEnd(data.reason, this.state !== null);
      else console.error(`Room crashed: ${data.message}`);
    };
    this.sendHandling();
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

  join(code: string, watches: boolean): void {
    this.send({ type: "join", code, watches });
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
    // The worker still has to tell the others, and to get or hand out the replay of a match that has just ended.
    setTimeout(() => this.worker.terminate(), FAREWELL_MS);
  }

  /** Tells the room how the people here play, by their number on this computer. It counts from the next match on. */
  sendHandling(): void {
    this.send({ type: "handling", handling: this.app.settings.localPlayers.map((_, index) => this.app.localHandling(index)) });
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
    if (state.cutOff) return this.showReconnecting();
    if (this.reconnecting) this.app.screens.close(this.reconnecting);
    this.reconnecting = null;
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
      this.onPaused?.(this.pauseOf(state));
    } else {
      this.onPaused?.(this.pauseOf(state));
      if (state.phase === "matchOver" && before?.phase === "roundOver" && this.roundResult) {
        // Only one player was left after somebody went.
        this.app.screens.close(this.roundResult);
        this.roundResult = null;
        this.app.screens.push(matchResultsScreen(this.app, this, state.series!));
      }
      if (state.absent !== before?.absent || state.waitingForSeat !== before.waitingForSeat) this.app.screens.roomChanged();
    }
  }

  /** On top of everything else. */
  private showReconnecting(): void {
    if (this.reconnecting) this.app.screens.close(this.reconnecting);
    this.reconnecting = reconnectScreen(this.app);
    this.app.screens.push(this.reconnecting);
  }

  private lostText(): string {
    return lostText(absentSeats(this.state!).map((seat) => this.lobby.seats[seat]!.player.name));
  }

  /** GDD 5.4 in words. Null while play goes on. */
  private pauseOf(state: RoomState): RoundPause | null {
    const pause = this.reasonOf(state);
    if (!pause || !this.isHost) return pause;
    const kicks = absentSeats(state).map((seat) => ({ name: this.lobby.seats[seat]!.player.name, kick: () => this.act({ type: "kick", seat }) }));
    return { ...pause, kicks };
  }

  private reasonOf({ phase, lobby, pausedBy, interruption }: RoomState): RoundPause | null {
    if (phase !== "playing") return null;
    const { isHost } = this;
    const lost = this.lostText();
    if (interruption && lost) return { title: lost, note: "Play goes on when everyone is back", canResume: false, countdown: null };
    if (interruption?.countdown) return { title: "", note: "", canResume: false, countdown: interruption.countdown };
    if (interruption?.needsHost) return { title: "Everyone is back", note: isHost ? "" : "Waiting for the host to resume", canResume: isHost, countdown: null };
    if (pausedBy === null) return interruption && { title: "Everyone is back", note: "", canResume: false, countdown: null };
    const own = lobby.seats.flatMap((_, seat) => (this.localPlayer(seat) === null ? [] : [seat]));
    const canResume = isHost || own.some((seat) => mayPauseOnline(this.state!, seat));
    const isMe = pausedBy === NO_SEAT ? isHost : own.length === 1 && pausedBy === own[0];
    const by = pausedBy === NO_SEAT || pausedBy === this.hostSeat ? "the host" : lobby.seats[pausedBy]!.player.name;
    return { title: isMe ? "Paused" : `Paused by ${by}`, note: canResume ? "" : "Only the host can resume", canResume, countdown: null };
  }

  /** What somebody who watches a match waits for, if anything. */
  private get watchingNote(): string {
    if (this.state!.outOfMatch.some((seat) => this.localPlayer(seat) !== null)) return "You are out of this match, and can play the next one";
    return this.waitingForSeat > 0 ? "You get a seat once the match is over" : "";
  }

  private playRound({ lobby, series }: RoomState): void {
    const { app, isHost } = this;
    this.roundResult = null;
    const { players } = currentRound(series!);
    const own = lobby.seats.flatMap((_, seat) => (this.localPlayer(seat) === null ? [] : [seat]));
    // Those who only watch a tiebreak round can still pause.
    const { plan, controlsOn, watcherOn } = roundSeats(app, this, lobby, players, own);
    /** They can be kicked during the round, and come back to it. */
    const isWatching = () => !isHost && seatsInMatch(this.state!).length === 0;
    const pausers = (frame: number): Pauser[] => [
      ...seatsInMatch(this.state!).map((seat) => ({ seat, controls: controlsOn(frame, seat), mayPause: mayPauseOnline(this.state!, seat) })),
      // A host without a seat still runs the match. A guest without one can't pause.
      ...((isHost && this.hostSeat === null) || isWatching()
        ? [{ seat: NO_SEAT, controls: watcherOn(frame), mayPause: isHost && mayPauseOnline(this.state!, NO_SEAT) }]
        : []),
    ];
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
        if (this.state?.interruption?.needsHost) return this.act({ type: "resume" });
        // Who it is doesn't depend on the frame, only what they press.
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
        ...plan,
        pausers,
        isWatching,
        menuText: () => (isWatching() ? { title: "You are watching", note: this.watchingNote } : { title: "The round goes on", note: "Only the host can pause" }),
        captions: scoreCaptions(lobby, series!, own),
        quitLabel: this.leaveLabel,
        onOver: () => {
          const after = this.state!.series!;
          if (after.winners.length > 0) app.screens.push(matchResultsScreen(app, this, after));
          else {
            this.roundResult = roundResultScreen(lobby, after, own, () => isHost && this.act({ type: "nextRound" }), () => this.lostText());
            app.screens.push(this.roundResult);
          }
          if (this.reconnecting) this.showReconnecting();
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

  isAbsent(seat: number): boolean {
    return absentSeats({ ...this.state!, lobby: this.lobby }).includes(seat);
  }

  get watching(): number {
    return this.state!.watching;
  }

  get waitingForSeat(): number {
    return this.state!.waitingForSeat;
  }

  canRemove(seat: number): boolean {
    return this.isHost || this.localPlayer(seat) !== null;
  }

  setCpuCount(count: number, added: CpuChanges): void {
    this.act({ type: "setCpuCount", count, added });
  }

  changeCpus(changes: CpuChanges): void {
    this.act({ type: "changeCpus", changes });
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
  return `The connection to ${names} failed.`;
}
