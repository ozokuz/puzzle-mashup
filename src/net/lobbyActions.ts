import { checksumPlain } from "../core/plainData";
import {
  addSeat, changeSetup, chooseBoard, HOST_COMPUTER, hostSeat, removeSeat, setCpu, setReady, type Lobby, type LobbySetup, type SeatPlayer,
} from "../core/room/lobby";
import { seatOf, type RoomAction } from "./room";

/** What someone at a computer does to the lobby. */
export type LobbyAction = Extract<RoomAction, { type: "choose" | "ready" | "addSeat" | "removeSeat" | "changeSetup" | "setCpu" }>;

export function isLobbyAction(action: RoomAction): action is LobbyAction {
  return ["choose", "ready", "addSeat", "removeSeat", "changeSetup", "setCpu"].includes(action.type);
}

/** Where the player that an action was meant for sits now, or null if they are gone. Without a player it is whoever has the seat. */
function seatNow(setup: LobbySetup, seat: number, player?: SeatPlayer): number | null {
  if (player?.kind === "person") return seatOf(setup, player.computer, player.localPlayer);
  const now = setup.seats[seat]?.player;
  return now && (!player || now.kind === "cpu") ? seat : null;
}

/**
 * The lobby after an action from this computer, or the same one if the computer may not do that. The host decides with
 * it, and every screen foresees the answer with it.
 */
export function applyLobbyAction(lobby: Lobby, action: LobbyAction, computer: number): Lobby {
  const { setup } = lobby;
  const isHost = computer === HOST_COMPUTER;
  if (action.type === "changeSetup") return isHost ? changeSetup(lobby, action.changes) : lobby;
  if (action.type === "addSeat") return isHost || action.level === null ? addSeat(lobby, action.level, computer) : lobby;
  if (action.type === "choose" && (action.board.gameMode === "fusion") !== (setup.matchType === "fusion")) return lobby;
  if (action.type === "choose" && action.seat === "shared") return isHost ? chooseBoard(lobby, "shared", action.board) : lobby;

  const seat = action.seat === "shared" ? null : seatNow(setup, action.seat, action.player);
  if (seat === null) return lobby;
  const player = setup.seats[seat]!.player;
  const isOwn = player.kind === "person" ? player.computer === computer : isHost;
  switch (action.type) {
    case "choose":
      return isOwn && setup.selection === "perPlayer" ? chooseBoard(lobby, seat, action.board) : lobby;
    case "setCpu":
      return isOwn && isHost ? setCpu(lobby, seat, action.level) : lobby;
    case "removeSeat": {
      // A guest leaves the room instead of removing their last player.
      const own = setup.seats.filter((other) => other.player.kind === "person" && other.player.computer === computer).length;
      return isHost || (isOwn && own > 1) ? removeSeat(lobby, seat) : lobby;
    }
    case "ready": {
      const { ready, setup: agreedTo } = action;
      // A change of setup leaves the host ready (GDD 5.1), so one on the way doesn't matter to them.
      const isOutdated = ready && seat !== hostSeat(setup) && agreedTo !== undefined && agreedTo !== checksumPlain(setup);
      return isOwn && player.kind === "person" && !isOutdated && lobby.seats[seat]!.ready !== ready ? setReady(lobby, seat, ready) : lobby;
    }
  }
}
