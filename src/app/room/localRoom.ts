import type { CpuLevel } from "../../core/cpu/levels";
import {
  addSeat, boardsOfSeat, changeCpus, changeSetup, chooseBoard, cpuLevels, createLobby, HOST_COMPUTER, hostSeat, matchSetupOf, mayPause, removeSeat, scoringOf, setCpu,
  setCpuCount, setReady, type CpuChanges, type Lobby, type PlayerChoice, type SetupChanges,
} from "../../core/room/lobby";
import { createSeries, currentRound, recordRound, type MatchSeries } from "../../core/room/series";
import { activeBoard } from "../../core/swap";
import type { App } from "../app";
import { scoreCaptions } from "../ui/score";
import { lobbyScreen, type LobbyFocus } from "../ui/screens/lobbyScreen";
import { matchResultsScreen } from "../ui/screens/matchResultsScreen";
import { playScreen, type Pauser } from "../ui/screens/playScreen";
import { roundResultScreen } from "../ui/screens/roundResultScreen";
import { randomSeed } from "./randomSeed";
import type { Room, SeatChoice } from "./room";
import { roundTargeting } from "./roundTargeting";

/** Takes players on this computer from the lobby through the rounds of a match to its results. */
export class LocalRoom implements Room {
  readonly isHost = true;
  readonly computer = HOST_COMPUTER;
  readonly leaveLabel = "Title screen";
  readonly watching = 0;
  readonly waitingForSeat = 0;
  private current: Lobby;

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
    this.playRound(createSeries(this.current.seats.length, scoringOf(this.current.setup), randomSeed()));
  }

  private playRound(series: MatchSeries): void {
    const { app, current: lobby } = this;
    const { players, seed } = currentRound(series);
    const levels = cpuLevels(lobby.setup);
    const people = levels.flatMap((level, seat) => (level === null ? [seat] : []));
    const setup = matchSetupOf(lobby, players);
    const controls = (seat: number) => boardsOfSeat(lobby, seat).map((board) => app.localControls(this.localPlayer(seat)!, board.gameMode));
    /** The game that a seat plays on a frame. */
    const gameOn = (frame: number, seat: number) => {
      const boards = boardsOfSeat(lobby, seat);
      return boards[activeBoard(setup.swapFrames, boards.length, frame)]!.gameMode;
    };
    // Whoever watches CPUs can pause with any device, as if from the first seat.
    const watcher = (frame: number): Pauser => ({ seat: 0, controls: app.soloControls(gameOn(frame, 0)), mayPause: true });
    app.screens.show(
      playScreen(app, {
        play: app.sim.round(setup, seed, players.map((seat) => levels[seat] ?? null)),
        // The round counts only those who play it. The others watch a tiebreak round, and can still pause.
        // Local player 1 first, whichever seat they have: their game picks the music.
        people: players.flatMap((seat, i) => (people.includes(seat) ? [i] : [])).sort((a, b) => this.localPlayer(players[a]!)! - this.localPlayer(players[b]!)!),
        controls: (i) => controls(players[i]!),
        targeting: roundTargeting(app, this, players),
        pausers: (frame) => (people.length === 0 ? [watcher(frame)] : people.map((seat) => ({ seat, controls: app.localControls(this.localPlayer(seat)!, gameOn(frame, seat)), mayPause: mayPause(lobby, seat) }))),
        captions: scoreCaptions(lobby, series),
        onOver: (finish) => {
          const next = recordRound(series, finish);
          if (next.winners.length > 0) app.screens.push(matchResultsScreen(app, this, next));
          else app.screens.push(roundResultScreen(lobby, next, people, () => this.playRound(next)));
        },
      }),
    );
  }
}
