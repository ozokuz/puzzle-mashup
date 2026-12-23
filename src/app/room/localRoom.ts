import type { CpuLevel } from "../../core/cpu/levels";
import {
  boardOf, changeSetup, chooseBoard, createLobby, matchSetupOf, mayPause, setCpu, setReady, type BoardChoice, type Lobby, type LobbySetup,
} from "../../core/room/lobby";
import { createSeries, currentRound, recordRound, type MatchSeries } from "../../core/room/series";
import type { App } from "../app";
import type { SeatControls } from "../input/seatControls";
import { scoreCaptions } from "../ui/score";
import { lobbyScreen, type LobbyFocus } from "../ui/screens/lobbyScreen";
import { matchResultsScreen } from "../ui/screens/matchResultsScreen";
import { playScreen } from "../ui/screens/playScreen";
import { roundResultScreen } from "../ui/screens/roundResultScreen";
import { randomSeed } from "./randomSeed";
import type { Room, SeatChoice } from "./room";

/** Takes players on this computer from the lobby through the rounds of a match to its results. */
export class LocalRoom implements Room {
  readonly isHost = true;
  readonly leaveLabel = "Title screen";
  private current: Lobby;

  constructor(private readonly app: App) {
    this.current = createLobby(app.settings.lobbySetup);
  }

  get lobby(): Lobby {
    return this.current;
  }

  /** What each seat is played with, for the game it has chosen. */
  controls(): SeatControls[] {
    return this.current.seats.map((_, seat) => this.app.localControls(seat, boardOf(this.current, seat).gameMode));
  }

  localPlayer(seat: number): number {
    return seat;
  }

  /** Nobody is ready when the lobby opens, whether for the first time or after a match. */
  openLobby(focus?: LobbyFocus): void {
    this.current = createLobby(this.current.setup);
    this.app.screens.show(lobbyScreen(this.app, this, focus));
  }

  changeSetup(changes: Partial<LobbySetup>): void {
    this.update(changeSetup(this.current, changes));
  }

  chooseBoard(seat: number, board: BoardChoice): void {
    this.update(chooseBoard(this.current, seat, board));
  }

  setReady(seat: number, ready: boolean): void {
    this.update(setReady(this.current, seat, ready));
  }

  setPlayer(seat: number, choice: SeatChoice, level: CpuLevel): void {
    if (choice === "online") this.app.hostOnline();
    else this.update(setCpu(this.current, seat, choice === "cpu" ? level : null));
  }

  /** Remembers the setup. */
  private update(lobby: Lobby): void {
    const changed = lobby.setup !== this.current.setup;
    this.current = lobby;
    if (changed) this.app.saveSettings({ lobbySetup: lobby.setup });
  }

  startMatch(): void {
    this.playRound(createSeries(this.current.seats.length, this.current.setup.scoring, randomSeed()));
  }

  private playRound(series: MatchSeries): void {
    const { app, current: lobby } = this;
    const { cpus } = lobby.setup;
    const people = cpus.flatMap((level, seat) => (level === null ? [seat] : []));
    app.screens.show(
      playScreen(app, {
        play: app.sim.round(matchSetupOf(lobby), currentRound(series).seed, cpus),
        people,
        // Whoever watches two CPUs can pause with either player's inputs.
        pausers: people.length > 0 ? people : cpus.map((_, seat) => seat),
        controls: () => this.controls(),
        captions: scoreCaptions(lobby, series),
        mayPause: (seat) => people.length === 0 || mayPause(lobby, seat),
        onOver: (winners) => {
          const next = recordRound(series, winners);
          if (next.winners.length > 0) app.screens.push(matchResultsScreen(app, this, next));
          else app.screens.push(roundResultScreen(lobby, next, () => this.playRound(next)));
        },
      }),
    );
  }
}
