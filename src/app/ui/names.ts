import type { GameMode, RulePreset } from "../../core/gameModes";
import type { InputChoice } from "../shared/inputChoices";

export const GAME_NAMES: Record<GameMode, string> = {
  tetra: "Tetra",
  blob: "Blob",
  capsule: "Capsule",
  panel: "Panel",
};

export const PRESET_NAMES: Record<RulePreset, string> = { classic: "Classic", modern: "Modern" };

export function boardName({ gameMode, rulePreset }: { gameMode: GameMode; rulePreset: RulePreset }): string {
  return `${GAME_NAMES[gameMode]} ${PRESET_NAMES[rulePreset]}`;
}

export const INPUT_NAMES: Record<InputChoice, string> = {
  keyboard: "Keyboard",
  keyboard2: "Keyboard, second set",
  controller1: "Controller 1",
  controller2: "Controller 2",
  controller3: "Controller 3",
  controller4: "Controller 4",
};
