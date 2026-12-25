import { choiceOf, sharedChoice } from "../../../core/room/lobby";
import { changeSwapBoard, playLater, SWAP_INTERVALS, type SwapChoice } from "../../../core/room/swapChoice";
import { SWAP_BOARDS } from "../../../core/swap";
import type { App } from "../../app";
import type { Room } from "../../room/room";
import { choice, cycle, Menu, type MenuItem } from "../menu";
import { boardName, choiceName, gamesOf } from "../names";
import type { Screen } from "../screen";
import type { SeatAt } from "./lobbyScreen";
import { menuCard } from "./menuCard";

const PLACES = ["First", "Second", "Third", "Fourth"];

/** What a seat plays in Swap, or null while the match has another type. */
function boardsAt(room: Room, at: SeatAt): SwapChoice | null {
  const seat = at();
  if (seat === null) return null;
  const now = seat === "shared" ? sharedChoice(room.lobby) : choiceOf(room.lobby, seat);
  return "boards" in now ? now : null;
}

/** Shows the games in order, and opens the list of them. */
export function swapBoardsItem(app: App, room: Room, seat: SeatAt): MenuItem {
  return {
    label: "Games",
    detail: () => {
      const boards = boardsAt(room, seat);
      return boards ? choiceName(boards) : "";
    },
    games: () => gamesOf(boardsAt(room, seat) ?? { boards: [] }),
    run: () => app.screens.push(swapBoardsScreen(app, room, seat)),
  };
}

export function swapIntervalItem(room: Room): MenuItem {
  const now = () => room.lobby.setup.swapSeconds;
  return choice("Swap every", () => `${now()} seconds`, (direction) =>
    room.changeSetup({ swapSeconds: cycle(SWAP_INTERVALS, SWAP_INTERVALS.indexOf(now()), direction) }));
}

/** The games of one seat, or of everyone, in the order they take turns. */
function swapBoardsScreen(app: App, room: Room, seat: SeatAt): Screen {
  /** The player may leave, or the host make it one choice for everyone. */
  const isOpen = () => (seat() === "shared") === (room.lobby.setup.selection === "shared") && boardsAt(room, seat) !== null;
  const boards = () => (isOpen() ? boardsAt(room, seat)! : { boards: [] });
  const change = (changed: SwapChoice) => {
    if (isOpen()) room.chooseBoard(seat()!, changed);
  };
  const close = () => app.screens.pop();

  const rows = PLACES.slice(0, SWAP_BOARDS.most).map((label, place): MenuItem => ({
    label,
    detail: () => {
      const board = boards().boards[place];
      return board ? boardName(board) : "No more games";
    },
    games: () => gamesOf({ boards: boards().boards.slice(place, place + 1) }),
    // One empty row at most, to add a game with.
    hidden: () => place >= SWAP_BOARDS.least && place > boards().boards.length,
    adjust: (direction) => change(changeSwapBoard(boards(), place, direction)),
    run: () => change(boards().boards[place] ? playLater(boards(), place) : changeSwapBoard(boards(), place, 1)),
  }));
  const menu = new Menu(app.sounds, [...rows, { label: "Back", run: close }], close);
  const first = seat();
  const title = typeof first === "number" ? `Games of ${room.lobby.seats[first]!.player.name}` : "Games for everyone";
  const screen: Screen = {
    ...menuCard("swap-boards", title, menu, "← → change · Select a game to play it one turn later"),
    onRoomChanged: () => {
      if (isOpen()) return menu.refresh();
      app.screens.returnTo(screen);
      close();
    },
  };
  return screen;
}
