import type { CpuLevel } from "../../core/cpu/levels";
import {
  addSeat, changeCpus, changeSetup, chooseBoard, cpuLevels, createLobby, HOST_COMPUTER, hostSeat, matchHandling, matchSetupOf, mayPause, removeSeat, scoringOf, setCpu,
  setCpuCount, setReady, type CpuChanges, type Lobby, type PlayerChoice, type SeatHandling, type SetupChanges,
} from "../../core/room/lobby";
import { createSeries, currentRound, recordRound, type MatchSeries } from "../../core/room/series";
import type { RoundRecording } from "../../core/replay/recording";
import type { App } from "../app";
import { scoreCaptions } from "../ui/score";
import { lobbyScreen, type LobbyFocus } from "../ui/screens/lobbyScreen";
import { matchResultsScreen } from "../ui/screens/matchResultsScreen";
import { playScreen } from "../ui/screens/playScreen";
import { roundResultScreen } from "../ui/screens/roundResultScreen";
import { randomSeed } from "./randomSeed";
import type { Room, SeatChoice } from "./room";
import { roundSeats } from "./roundSeats";

/** Takes players on this computer from the lobby through the rounds of a match to its results. */
export class LocalRoom implements Room {
  readonly isHost = true;
  readonly computer = HOST_COMPUTER;
  readonly leaveLabel = "Title screen";
  readonly watching = 0;
  readonly waitingForSeat = 0;
  private current: Lobby;
  /** Of the latest match, from its start on. */
  private handling: SeatHandling = [];

  /** The rounds of the match so far. */
  private recordings: RoundRecording[] = [];

  constructor(private readonly app: App) {
    this.current = createLobby(app.settings.lobbySetup);
    this.prepareCpus();
  }

  get lobby(): Lobby {
    return this.current;
  }

  get hostSeat(): number | null {
    return hostSeat(this.current.setup);
  }

  localPlayer(seat: number): number | null {
    const { player } = this.current.setup.seats[seat]!;
    return player.kind === "person" ? player.localPlayer : null;
  }

  /** Nobody is ready when the lobby opens, whether for the first time or after a match. */
  openLobby(focus?: LobbyFocus): void {
    this.current = createLobby(this.current.setup);
    this.app.screens.show(lobbyScreen(this.app, this, focus));
  }

  changeSetup(changes: SetupChanges): void {
    this.update(changeSetup(this.current, changes));
  }

  chooseBoard(seat: number | "shared", board: PlayerChoice): void {
    this.update(chooseBoard(this.current, seat, board));
  }

  setReady(seat: number, ready: boolean): void {
    this.update(setReady(this.current, seat, ready));
  }

  setPlayer(seat: number, choice: SeatChoice, level: CpuLevel): void {
    this.update(setCpu(this.current, seat, choice === "cpu" ? level : null));
  }

  addSeat(level: CpuLevel | null): void {
    this.update(addSeat(this.current, level));
  }

  removeSeat(seat: number): void {
    this.update(removeSeat(this.current, seat));
  }

  setCpuCount(count: number, added: CpuChanges): void {
    this.update(setCpuCount(this.current, count, added));
  }

  changeCpus(changes: CpuChanges): void {
    this.update(changeCpus(this.current, changes));
  }

  isAbsent(): boolean {
    return false;
  }

  canRemove(): boolean {
    return true;
  }

  /** Remembers the setup. */
  private update(lobby: Lobby): void {
    const changed = lobby.setup !== this.current.setup;
    this.current = lobby;
    if (changed) this.app.saveSettings({ lobbySetup: lobby.setup });
    this.prepareCpus();
  }

  private prepareCpus(): void {
    if (cpuLevels(this.current.setup).some((level) => level !== null)) this.app.sim.prepareCpus();
  }

  startMatch(): void {
    this.handling = matchHandling(this.current, (_, localPlayer) => this.app.localHandling(localPlayer));
    this.recordings = [];
    this.playRound(createSeries(this.current.seats.length, scoringOf(this.current.setup), randomSeed()));
  }

  private playRound(series: MatchSeries): void {
    const { app, current: lobby } = this;
    const { players, seed } = currentRound(series);
    const levels = cpuLevels(lobby.setup);
    const people = levels.flatMap((level, seat) => (level === null ? [seat] : []));
    const setup = matchSetupOf(lobby, players, this.handling);
    // Whoever isn't in a tiebreak round watches it, and can still pause.
    const { plan, controlsOn, watcherOn } = roundSeats(app, this, lobby, players, people);
    app.screens.show(
      playScreen(app, {
        play: app.sim.round(setup, seed, players.map((seat) => levels[seat] ?? null), (recording, finish) => this.keep(recording, recordRound(series, finish))),
        ...plan,
        pausers: (frame) =>
          people.length === 0 ? [{ seat: 0, controls: watcherOn(frame), mayPause: true }] : people.map((seat) => ({ seat, controls: controlsOn(frame, seat), mayPause: mayPause(lobby, seat) })),
        captions: scoreCaptions(lobby, series),
        onOver: (finish) => {
          const next = recordRound(series, finish);
          if (next.winners.length > 0) app.screens.push(matchResultsScreen(app, this, next));
          else app.screens.push(roundResultScreen(lobby, next, people, () => this.playRound(next)));
        },
      }),
    );
  }

  /** Saves the match as soon as it is over, because the app may close before the results are on the screen. */
  private keep(recording: RoundRecording, series: MatchSeries): void {
    this.recordings.push(recording);
    if (series.winners.length === 0) return;
    const players = this.current.seats.map(({ player }) => ({ name: player.name, isOwn: player.kind === "local" }));
    this.app.saveReplay({ players, series, rounds: this.recordings });
  }
}
