import { checksumPlain } from "../core/plainData";
import {
  addSeat, changeCpus, changeSetup, chooseBoard, HOST_COMPUTER, hostSeat, removeSeat, setCpu, setCpuCount, setReady, type BoardChoice, type Lobby,
  type LobbySetup, type SeatPlayer,
} from "../core/room/lobby";
import { seatOf, type RoomAction } from "./room";

const LOBBY_ACTIONS = ["choose", "ready", "addSeat", "removeSeat", "changeSetup", "setCpu", "setCpuCount", "changeCpus"] as const;

/** What someone at a computer does to the lobby. */
export type LobbyAction = Extract<RoomAction, { type: (typeof LOBBY_ACTIONS)[number] }>;

export function isLobbyAction(action: RoomAction): action is LobbyAction {
  return LOBBY_ACTIONS.some((type) => type === action.type);
}

/** The match type may have changed since the games were chosen. */
const fits = (board: BoardChoice, { matchType }: LobbySetup) => (board.gameMode === "fusion") === (matchType === "fusion");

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
  if (action.type === "setCpuCount" || action.type === "changeCpus") {
    const changes = action.type === "changeCpus" ? action.changes : action.added;
    if (!isHost || !(changes.boards ?? []).every((board) => fits(board, setup))) return lobby;
    return action.type === "changeCpus" ? changeCpus(lobby, changes) : setCpuCount(lobby, action.count, changes);
  }
  if (action.type === "choose" && !fits(action.board, setup)) return lobby;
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
    case "removeSeat":
      return isHost || isOwn ? removeSeat(lobby, seat) : lobby;
    case "ready": {
      const { ready, setup: agreedTo } = action;
      // A change of setup leaves the host ready (GDD 5.1), so one on the way doesn't matter to them.
      const isOutdated = ready && seat !== hostSeat(setup) && agreedTo !== undefined && agreedTo !== checksumPlain(setup);
      return isOwn && player.kind === "person" && !isOutdated && lobby.seats[seat]!.ready !== ready ? setReady(lobby, seat, ready) : lobby;
    }
  }
}
