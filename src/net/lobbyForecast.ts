import { checksumPlain } from "../core/plainData";
import { createLobby, setReady, type Lobby } from "../core/room/lobby";
import { applyLobbyAction, isLobbyAction, type LobbyAction } from "./lobbyActions";
import type { RoomAction, RoomState } from "./room";

/**
 * A screen's view of the lobby, ahead of the room's answers. The room runs elsewhere, so every answer takes a while.
 * Until then the presses that have none yet are applied to the last state that arrived. So the next press goes on from what
 * is on the screen, and none is lost. Once an action is answered, only the room's state counts, whatever it says.
 */
export class LobbyForecast {
  private acted = 0;
  private waiting: { number: number; action: LobbyAction }[] = [];
  /** A screen asks for it many times over. */
  private made: { from: RoomState; lobby: Lobby } | null = null;

  /** Takes every action on its way to the room, in order. Returns it with what the person saw. */
  act(action: RoomAction, state: RoomState | null): RoomAction {
    this.acted++;
    if (!state || !isLobbyAction(action)) return action;
    const { setup } = this.lobby(state);
    let meant = action;
    if ("seat" in meant && meant.seat !== "shared") {
      const player = setup.seats[meant.seat]?.player;
      if (player) meant = { ...meant, player };
    }
    if (meant.type === "ready") meant = { ...meant, setup: checksumPlain(setup) };
    this.waiting.push({ number: this.acted, action: meant });
    this.made = null;
    return meant;
  }

  lobby(state: RoomState): Lobby {
    if (this.made?.from !== state) this.made = { from: state, lobby: this.foresee(state) };
    return this.made.lobby;
  }

  private foresee({ phase, lobby, computer, answered }: RoomState): Lobby {
    this.waiting = this.waiting.filter(({ number }) => number > answered);
    if (phase !== "lobby" || this.waiting.length === 0) return lobby;
    const { setup, seats } = this.waiting.reduce((now, { action }) => applyLobbyAction(now, action, computer), lobby);
    // Who is here and who is elsewhere depends on this computer.
    return seats.reduce((now, { ready }, seat) => setReady(now, seat, ready), createLobby(setup, computer));
  }
}
