import { choiceOf, sharedChoice } from "../../../core/room/lobby";
import { changeSwapBoard, playLater, SWAP_INTERVALS, type SwapChoice } from "../../../core/room/swapChoice";
import { SWAP_BOARDS } from "../../../core/swap";
import type { App } from "../../app";
import type { Room } from "../../room/room";
import { choice, cycle, Menu, type MenuItem } from "../menu";
import { boardName, choiceName, gamesOf } from "../names";
import type { Screen } from "../screen";
import { menuCard } from "./menuCard";

const PLACES = ["First", "Second", "Third", "Fourth"];

/** What a seat plays in Swap, or null while the match has another type. */
function boardsAt(room: Room, seat: number | "shared"): SwapChoice | null {
  const now = seat === "shared" ? sharedChoice(room.lobby) : choiceOf(room.lobby, seat);
  return "boards" in now ? now : null;
}

/** Shows the games in order, and opens the list of them. */
export function swapBoardsItem(app: App, room: Room, seat: number | "shared"): MenuItem {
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
function swapBoardsScreen(app: App, room: Room, seat: number | "shared"): Screen {
  /** Who chooses here. Someone else may move up to this place, or the host may make it their own choice. */
  const chooser = () => {
    const { selection, seats } = room.lobby.setup;
    if ((seat === "shared") !== (selection === "shared")) return null;
    if (seat === "shared") return "everyone";
    const player = seats[seat]?.player;
    if (!player) return null;
    return player.kind === "person" ? `${player.computer} ${player.localPlayer}` : "cpu";
  };
  const opened = chooser();
  const isOpen = () => opened !== null && chooser() === opened && boardsAt(room, seat) !== null;
  const boards = () => (isOpen() ? boardsAt(room, seat)! : { boards: [] });
  const change = (changed: SwapChoice) => {
    if (isOpen()) room.chooseBoard(seat, changed);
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
  const title = seat === "shared" ? "Games for everyone" : `Games of ${room.lobby.seats[seat]!.player.name}`;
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
