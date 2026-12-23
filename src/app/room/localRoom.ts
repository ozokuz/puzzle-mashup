import { boardOf, createLobby, matchSetupOf, mayPause, type Lobby } from "../../core/room/lobby";
import { createSeries, currentRound, recordRound, type MatchSeries } from "../../core/room/series";
import type { App } from "../app";
import type { SeatControls } from "../input/seatControls";
import { scoreCaptions } from "../ui/score";
import { lobbyScreen } from "../ui/screens/lobbyScreen";
import { matchResultsScreen } from "../ui/screens/matchResultsScreen";
import { playScreen } from "../ui/screens/playScreen";
import { roundResultScreen } from "../ui/screens/roundResultScreen";
import { randomSeed } from "./randomSeed";

/** Takes players on this computer from the lobby through the rounds of a match to its results. */
export class LocalRoom {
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

  /** Nobody is ready when the lobby opens, whether for the first time or after a match. */
  openLobby(): void {
    this.current = createLobby(this.current.setup);
    this.app.screens.show(lobbyScreen(this.app, this));
  }

  /** Takes a lobby made by the functions in core/room/lobby.ts, and remembers its setup. */
  update(lobby: Lobby): void {
    const changed = lobby.setup !== this.current.setup;
    this.current = lobby;
    if (changed) this.app.saveSettings({ lobbySetup: lobby.setup });
  }

  /** Also a rematch: the same setup from the first round. */
  startMatch(): void {
    this.playRound(createSeries(this.current.seats.length, this.current.setup.scoring, randomSeed()));
  }

  private playRound(series: MatchSeries): void {
    const { app, current: lobby } = this;
    app.screens.show(
      playScreen(app, {
        setup: matchSetupOf(lobby),
        seed: currentRound(series).seed,
        cpus: lobby.setup.cpus,
        controls: () => this.controls(),
        captions: scoreCaptions(lobby, series),
        mayPause: (seat) => mayPause(lobby, seat),
        onOver: (winners) => {
          const next = recordRound(series, winners);
          if (next.winners.length > 0) app.screens.push(matchResultsScreen(app, this, next));
          else app.screens.push(roundResultScreen(lobby, next, () => this.playRound(next)));
        },
      }),
    );
  }
}
