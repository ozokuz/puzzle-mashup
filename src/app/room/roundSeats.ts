import { boardsOfSeat, swapFramesOf, type Lobby } from "../../core/room/lobby";
import { activeBoard } from "../../core/swap";
import type { App } from "../app";
import type { SeatControls } from "../input/seatControls";
import type { RoundPlan } from "../ui/screens/playScreen";
import type { Room } from "./room";
import { roundTargeting } from "./roundTargeting";

/**
 * What the people at this computer play a round with. `players` are the lobby's seats that play it, in the round's order,
 * and `own` those of the people here, whether they play it or not.
 */
export function roundSeats(app: App, room: Room, lobby: Lobby, players: readonly number[], own: readonly number[]) {
  const swapFrames = swapFramesOf(lobby.setup);
  /** The game that a seat of the lobby plays on a frame. */
  const gameOn = (frame: number, seat: number) => {
    const boards = boardsOfSeat(lobby, seat);
    return boards[activeBoard(swapFrames, boards.length, frame)]!.gameMode;
  };
  const plan: Pick<RoundPlan, "people" | "controls" | "targeting"> = {
    // Local player 1 first, whichever seat they have: their game picks the music.
    people: players.flatMap((seat, i) => (own.includes(seat) ? [i] : [])).sort((a, b) => room.localPlayer(players[a]!)! - room.localPlayer(players[b]!)!),
    controls: (i) => boardsOfSeat(lobby, players[i]!).map((board) => app.localControls(room.localPlayer(players[i]!)!, board.gameMode)),
    targeting: roundTargeting(app, room, players),
  };
  return {
    plan,
    /** For pausing: one of these people, by seat of the lobby. */
    controlsOn: (frame: number, seat: number): SeatControls => app.localControls(room.localPlayer(seat)!, gameOn(frame, seat)),
    /** For somebody who only watches, any device, as if from the first seat. */
    watcherOn: (frame: number): SeatControls => app.soloControls(gameOn(frame, 0)),
  };
}
