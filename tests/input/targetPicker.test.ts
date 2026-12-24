// GDD 6.3: choosing whom to attack, by keyboard, mouse and controller.
import { expect, test } from "vitest";
import { DEFAULT_BINDINGS, type TargetingAction } from "../../src/app/input/bindings";
import type { InputDevice } from "../../src/app/input/device";
import { isPlayPress, sharedAmong, type SeatControls } from "../../src/app/input/seatControls";
import { choiceFor, mouseActions, targetingActions, type Point, type TargetingSituation } from "../../src/app/input/targetPicker";
import { placeBoards } from "../../src/app/render/boardLayout";
import { bindingsOf, DEFAULT_PROFILES } from "../../src/app/shared/profiles";
import { readSettings } from "../../src/app/shared/settings";
import { boardMarks, targetText } from "../../src/app/ui/targetDisplay";
import type { TargetingChoice } from "../../src/core/targeting";

const device = (kind: "keyboard" | "controller", pad?: number): InputDevice => ({ kind, ...(pad === undefined ? {} : { pad }), isDown: () => false, releaseAll: () => {} });
const keyboard = device("keyboard");
const targeting = (own: InputDevice, profile = 0): SeatControls => ({ bindings: bindingsOf(DEFAULT_PROFILES[profile]!, "targeting"), devices: [own] });

/** Seat 0 is here, against eight others in a grid of 3 × 3 with a short last row or so. Seat 4 is out. */
const places = placeBoards({ width: 1280, height: 800, boards: Array(9).fill({ width: 10, height: 22 }), local: [0], captions: true });
const situation = (target: number, choice: TargetingChoice = "even"): TargetingSituation => ({
  targets: [target, ...Array<number>(8).fill(0)], choices: [choice, ...Array<TargetingChoice>(8).fill("even")], alive: places.map((_, seat) => seat !== 4), places,
});
const pick = (action: TargetingAction, at: TargetingSituation, pointer: Point | null = null) => choiceFor(action, 0, at, pointer);
const middle = (seat: number): Point => ({ x: places[seat]!.slot.x + places[seat]!.slot.width / 2, y: places[seat]!.slot.y + places[seat]!.slot.height / 2 });

test("1 to 4 choose the strategies, and the right trigger goes through them in the GDD's order", () => {
  const press = (input: string) => targetingActions(targeting(keyboard), { device: "keyboard", input }).map((action) => pick(action, situation(1)));
  expect(["Digit1", "Digit2", "Digit3", "Digit4"].map(press)).toEqual([["even"], ["eliminations"], ["random"], ["payback"]]);
  expect(press("Digit5")).toEqual([]);
  const pad = targeting(device("controller", 1));
  expect(targetingActions(pad, { device: "controller", input: "RT", pad: 1 })).toEqual(["NextStrategy"]);
  expect(targetingActions(pad, { device: "controller", input: "RT", pad: 0 })).toEqual([]);
  const cycle: TargetingChoice[] = ["even"];
  for (let i = 0; i < 4; i++) cycle.push(pick("NextStrategy", situation(1, cycle.at(-1)!))!);
  expect(cycle).toEqual(["even", "eliminations", "random", "payback", "even"]);
  expect(pick("NextStrategy", situation(3, 3))).toBe("even");
});

test("moving goes from the current target to the opponent beside it, and past those who are out", () => {
  const rows = [...new Set(places.slice(1).map(({ slot }) => slot.y))].map((y) => places.flatMap(({ slot }, seat) => (seat > 0 && slot.y === y ? [seat] : [])));
  const [top] = rows as [number[]];
  for (const [i, seat] of top.entries()) {
    const right = top.slice(i + 1).find((other) => other !== 4);
    if (seat !== 4 && right) expect(pick("PickRight", situation(seat))).toBe(right);
  }
  expect(pick("PickUp", situation(top[0]!))).toBeNull();
  const reached = new Set([1]);
  for (const seat of reached) for (const action of ["PickUp", "PickDown", "PickLeft", "PickRight"] as const) {
    const next = pick(action, situation(seat));
    if (next !== null) reached.add(next as number);
  }
  expect([...reached].sort()).toEqual([1, 2, 3, 5, 6, 7, 8]);
});

test("a click picks the board under the mouse, but not the own one or one that is out", () => {
  expect(mouseActions(targeting(device("controller", 0)), "MouseLeft")).toEqual(["PickAtPointer"]);
  expect(mouseActions(targeting(keyboard), "MouseRight")).toEqual([]);
  for (const seat of [1, 5, 8]) expect(pick("PickAtPointer", situation(1), middle(seat))).toBe(seat);
  for (const seat of [0, 4]) expect(pick("PickAtPointer", situation(1), middle(seat))).toBeNull();
  expect(pick("PickAtPointer", situation(1), { x: -1, y: -1 })).toBeNull();
  // Someone without the mouse has no pointer.
  expect(pick("PickAtPointer", situation(1), null)).toBeNull();
});

test("someone who is out chooses nothing", () => {
  const out = { ...situation(1), alive: places.map((_, seat) => seat !== 0) };
  for (const action of ["TargetEven", "NextStrategy", "PickRight"] as const) expect(pick(action, out)).toBeNull();
});

test("the mouse belongs to the first local player until that is changed", () => {
  expect(readSettings(null).mousePlayer).toBe(0);
  expect(readSettings({ mousePlayer: 2 }).mousePlayer).toBe(2);
  for (const mousePlayer of [-1, 8, 1.5, "1", null]) expect(readSettings({ mousePlayer }).mousePlayer).toBe(0);
});

test("the two default profiles share no input, because what one plays with doesn't choose targets for the other", () => {
  const inputs = (name: string, profile: number) => ({ name, controls: [{ bindings: bindingsOf(DEFAULT_PROFILES[profile]!, "tetra"), devices: [keyboard] }], targeting: targeting(keyboard, profile) });
  expect(sharedAmong([inputs("A", 0), inputs("B", 1)])).toEqual([]);
  // The GDD's own defaults for moving around the grid are what "Shared keyboard" plays with.
  const second = inputs("B", 1).controls[0]!;
  for (const input of ["KeyI", "KeyJ", "KeyK", "KeyL"]) expect(isPlayPress(second, { device: "keyboard", input })).toBe(true);
  for (const input of ["Digit1", "Digit2", "Digit3", "Digit4"]) expect(isPlayPress(second, { device: "keyboard", input })).toBe(false);
  expect(isPlayPress(second, { device: "controller", pad: 0, input: "KeyI" })).toBe(false);
});

test("players who choose targets with the same keys share them, but not the mouse", () => {
  const same = (name: string, profile: number) => ({ name, controls: [{ bindings: { keyboard: {}, controller: {} }, devices: [keyboard] }], targeting: targeting(keyboard, profile) });
  const [shared] = sharedAmong([same("A", 0), same("B", 0)]);
  expect(shared!.names).toEqual(["A", "B"]);
  expect([...shared!.inputs].sort()).toEqual(["Digit1", "Digit2", "Digit3", "Digit4", "KeyI", "KeyJ", "KeyK", "KeyL"]);
  expect(DEFAULT_BINDINGS.targeting!.keyboard.PickAtPointer).toEqual(["MouseLeft"]);
});

test("boards are marked by who aims at them and whose garbage waits, and the player's choice is put in words", () => {
  const frame = { targets: [2, 2, 0, -1], choices: ["even", 2, "payback", "random"] as TargetingChoice[], attackers: [[2], [0], [], []] };
  expect(boardMarks(frame, [0, 1])).toEqual([
    { aimedAtBy: [], isAttacker: true }, { aimedAtBy: [], isAttacker: false }, { aimedAtBy: [0, 1], isAttacker: true }, { aimedAtBy: [], isAttacker: false },
  ]);
  const names = ["Player 1", "Player 2", "CPU 3", "CPU 4"];
  expect([0, 1, 2, 3].map((seat) => targetText(frame, seat, names))).toEqual(["Even: CPU 3", "CPU 3", "Payback: Player 1", ""]);
});
