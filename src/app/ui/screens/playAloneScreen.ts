import { builtBoards } from "../../../core/board";
import type { App } from "../../app";
import { el } from "../dom";
import { gamePreview } from "../gamePreview";
import { Menu, type MenuItem } from "../menu";
import { GAME_NAMES, PRESET_NAMES } from "../names";
import type { Screen } from "../screen";

/** A card per game with a small board and its rule presets. Left and right cross them all, and left of them is the title's menu. */
export function playAloneScreen(app: App): Screen {
  const close = () => app.screens.pop();
  const boards = builtBoards();
  const cards = [...new Set(boards.map(({ gameMode }) => gameMode))].map((game) => ({ game, element: el("ul", { class: "card game", role: "group" }, el("li", { role: "presentation" }, gamePreview(game))) }));
  const items = boards.map((board, i): MenuItem => ({
    label: PRESET_NAMES[board.rulePreset],
    into: cards.find(({ game }) => game === board.gameMode)!.element,
    ...(boards[i - 1]?.gameMode === board.gameMode ? {} : { heading: GAME_NAMES[board.gameMode] }),
    run: () => app.playAlone(board),
  }));
  const menu = new Menu(app.sounds, items, close);
  return {
    element: el("section", { class: "screen play-alone", "data-screen": "play-alone" }, ...cards.map(({ element }) => element)),
    onNav: (command) => {
      if (command === "left" && menu.focusedIndex === 0) close();
      else if (command === "left") menu.onNav("up");
      else if (command === "right") menu.onNav("down");
      else if (command === "confirm" || command === "back") menu.onNav(command);
    },
  };
}
