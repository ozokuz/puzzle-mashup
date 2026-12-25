import { CPU_LEVEL_NAMES, type CpuLevel } from "../../core/cpu/levels";
import type { BoardGame, GameMode, RulePreset } from "../../core/gameModes";
import type { MatchType } from "../../core/match";
import type { BoardChoice, PlayerChoice } from "../../core/room/lobby";
import type { TargetingStrategy } from "../../core/targeting";
import type { Action, BindingSet } from "../input/bindings";
import type { DeviceKind } from "../input/device";
import type { DeviceChoice } from "../shared/localPlayers";

const GAME_MODE_NAMES: Record<GameMode, string> = {
  tetra: "Tetra",
  blob: "Blob",
  capsule: "Capsule",
  panel: "Panel",
};

export const GAME_NAMES: Record<BoardGame, string> = { ...GAME_MODE_NAMES, fusion: "Fusion" };

export const MATCH_TYPE_NAMES: Record<MatchType, string> = { versus: "Versus", swap: "Swap", fusion: "Fusion" };

export const PRESET_NAMES: Record<RulePreset, string> = { classic: "Classic", modern: "Modern" };

/** For choosing a level. Elsewhere the name alone is enough. */
export const levelText = (level: CpuLevel) => `${level} · ${CPU_LEVEL_NAMES[level]}`;

export function boardName(board: BoardChoice): string {
  if (board.gameMode === "fusion") return board.games.map((game) => GAME_NAMES[game]).join(" + ");
  return `${GAME_NAMES[board.gameMode]} ${PRESET_NAMES[board.rulePreset]}`;
}

/** Each game once, in order, for icons. */
export function gamesOf(choice: PlayerChoice): BoardGame[] {
  const boards = "boards" in choice ? choice.boards : [choice];
  return [...new Set(boards.flatMap((board) => (board.gameMode === "fusion" ? board.games : [board.gameMode])))];
}

/** For a seat: one board, or in Swap all of them in order. */
export function choiceName(choice: PlayerChoice): string {
  return "boards" in choice ? choice.boards.map(boardName).join(" → ") : boardName(choice);
}

/** The same where there is little room. Four presets don't fit there. */
export function shortChoiceName(choice: PlayerChoice): string {
  return "boards" in choice ? choice.boards.map((board) => GAME_NAMES[board.gameMode]).join(" → ") : boardName(choice);
}

/** A player's name without what stands in brackets, such as a CPU's level, for where there is little room. */
export function shortName(name: string): string {
  return name.split(" (")[0]!;
}

/** A player's name and, apart from it, a CPU's level in brackets. Empty for people. */
export function nameAndLevel({ name, level }: { name: string; level?: CpuLevel }): [name: string, level: string] {
  const end = level === undefined ? "" : ` (${CPU_LEVEL_NAMES[level]})`;
  return [name.slice(0, name.length - end.length), end];
}

/** "A, B and C". From `most` names on, the rest are counted. */
export function joinNames(names: readonly string[], most = Infinity): string {
  const shown = names.length > most ? [...names.slice(0, most), `${names.length - most} more`] : names;
  return shown.length < 2 ? shown.join("") : `${shown.slice(0, -1).join(", ")} and ${shown.at(-1)}`;
}

/** How many names of lost players a message has room for. */
const LOST_NAMES = 3;

/** Who has lost their connection. Empty if nobody has. */
export function lostText(names: readonly string[]): string {
  return names.length === 0 ? "" : `${joinNames(names, LOST_NAMES)} lost the connection`;
}

export const DEVICE_NAMES: Record<DeviceChoice, string> = {
  keyboard: "Keyboard",
  controller1: "Controller 1",
  controller2: "Controller 2",
  controller3: "Controller 3",
  controller4: "Controller 4",
};

export const DEVICE_KIND_NAMES: Record<DeviceKind, string> = { keyboard: "Keyboard", controller: "Controller" };

export const BINDING_SET_NAMES: Record<BindingSet, string> = { ...GAME_NAMES, targeting: "Targeting" };

export const STRATEGY_NAMES: Record<TargetingStrategy, string> = { even: "Even", eliminations: "Eliminations", random: "Random", payback: "Payback" };

const ACTION_NAMES: Record<Action, string> = {
  Left: "Move left",
  Right: "Move right",
  Up: "Move up",
  SoftDrop: "Soft drop",
  RotateCw: "Rotate clockwise",
  RotateCcw: "Rotate counterclockwise",
  Rotate180: "Rotate 180°",
  HardDrop: "Hard drop",
  Hold: "Hold",
  Swap: "Swap panels",
  Raise: "Raise",
  ChangeShifter: "Change shifter",
  FreezePiece: "Swap panels (hold)",
  Pause: "Pause",
  TargetEven: "Target: Even",
  TargetEliminations: "Target: Eliminations",
  TargetRandom: "Target: Random",
  TargetPayback: "Target: Payback",
  NextStrategy: "Next strategy",
  PickAtPointer: "Pick the player under the mouse",
  PickUp: "Pick the player above",
  PickLeft: "Pick the player on the left",
  PickDown: "Pick the player below",
  PickRight: "Pick the player on the right",
};

/** Panel moves a cursor, so the soft drop button is its way down. */
export function actionName(set: BindingSet, action: Action): string {
  return set === "panel" && action === "SoftDrop" ? "Move down" : ACTION_NAMES[action];
}

/** Keys and buttons whose names can't be worked out from their codes. Keys are named as on a US keyboard. */
const INPUT_NAMES: Record<string, string> = {
  ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓",
  Comma: ",", Period: ".", Slash: "/", Semicolon: ";", Quote: "'", BracketLeft: "[", BracketRight: "]",
  Backslash: "\\", Backquote: "`", Minus: "-", Equal: "=", IntlBackslash: "<",
  ShiftLeft: "Left Shift", ShiftRight: "Right Shift", CapsLock: "Caps Lock",
  DpadLeft: "D-pad ←", DpadRight: "D-pad →", DpadUp: "D-pad ↑", DpadDown: "D-pad ↓",
  StickLeft: "Stick ←", StickRight: "Stick →", StickUp: "Stick ↑", StickDown: "Stick ↓",
  RightStickLeft: "Right stick ←", RightStickRight: "Right stick →", RightStickUp: "Right stick ↑", RightStickDown: "Right stick ↓",
  MouseLeft: "Left click", MouseMiddle: "Middle click", MouseRight: "Right click",
  LeftStick: "Left stick press", RightStick: "Right stick press",
};

export function inputName(input: string): string {
  return INPUT_NAMES[input] ?? input.replace(/^(Key|Digit)(?=.$)/, "").replace(/^Numpad/, "Numpad ").replace(/([a-z])([A-Z])/g, "$1 $2");
}

export function inputNames(inputs: readonly string[]): string {
  return inputs.map(inputName).join(" · ");
}
