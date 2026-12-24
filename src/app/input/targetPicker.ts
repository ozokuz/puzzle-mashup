import { isTargetingChoice, TARGETING_STRATEGIES, type TargetingChoice } from "../../core/targeting";
import { seatAt, seatBeside, type BoardPlace, type Direction } from "../render/boardLayout";
import { isBoundTo, TARGETING_ACTIONS, type MouseInput, type TargetingAction } from "./bindings";
import type { Press } from "./device";
import { isPressOf, type SeatControls } from "./seatControls";

export interface Point {
  x: number;
  y: number;
}

/** What a choice depends on. The lists have one entry per seat. */
export interface TargetingSituation {
  targets: readonly number[];
  choices: readonly TargetingChoice[];
  alive: readonly boolean[];
  places: readonly BoardPlace[];
}

const STRATEGY_ACTIONS: Partial<Record<TargetingAction, TargetingChoice>> = {
  TargetEven: "even", TargetEliminations: "eliminations", TargetRandom: "random", TargetPayback: "payback",
};
const DIRECTIONS: Partial<Record<TargetingAction, Direction>> = { PickUp: "up", PickLeft: "left", PickDown: "down", PickRight: "right" };

/** The targeting actions of a press on one of these devices. */
export function targetingActions({ bindings, devices }: SeatControls, press: Press): TargetingAction[] {
  return isPressOf(devices, press) ? TARGETING_ACTIONS.filter((action) => isBoundTo(bindings, action, press)) : [];
}

/** The same for a mouse button, whatever else its owner plays with. */
export function mouseActions({ bindings }: SeatControls, input: MouseInput): TargetingAction[] {
  return TARGETING_ACTIONS.filter((action) => bindings.keyboard[action]?.includes(input));
}

/** What a player chooses with this action, or null if nothing changes. `pointer` is null for someone without the mouse. */
export function choiceFor(action: TargetingAction, seat: number, { targets, choices, alive, places }: TargetingSituation, pointer: Point | null): TargetingChoice | null {
  if (!alive[seat]) return null;
  const strategy = STRATEGY_ACTIONS[action];
  if (strategy !== undefined) return strategy;
  if (action === "NextStrategy") {
    // From a specific opponent this starts over with Even.
    const at = TARGETING_STRATEGIES.findIndex((own) => own === choices[seat]);
    return TARGETING_STRATEGIES[(at + 1) % TARGETING_STRATEGIES.length]!;
  }
  const opponents = alive.flatMap((isAlive, other) => (isAlive && other !== seat ? [other] : []));
  const direction = DIRECTIONS[action];
  const from = targets[seat] ?? -1;
  const picked = direction ? (from < 0 ? -1 : seatBeside(places, from, direction, opponents)) : pointer ? seatAt(places, pointer.x, pointer.y) : -1;
  return opponents.includes(picked) && isTargetingChoice(picked, seat, alive.length) ? picked : null;
}
