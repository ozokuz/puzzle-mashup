import { expect, test } from "vitest";
import { heldButtons } from "../../src/app/input/bindings";
import type { InputDevice } from "../../src/app/input/device";
import { bindingsOf, DEFAULT_PROFILES } from "../../src/app/shared/profiles";
import { SeatButtons } from "../../src/app/sim/heldButtons";
import { Button } from "../../src/core/buttons";
import type { GameMode } from "../../src/core/gameModes";

/** A keyboard with the default keys for these games, in turn. */
function rig(...games: GameMode[]) {
  const down = new Set<string>();
  const keyboard: InputDevice = { kind: "keyboard", isDown: (input) => down.has(input), releaseAll: () => {} };
  const buttons = new SeatButtons(games.length);
  const change = (act: () => unknown) => {
    act();
    buttons.set(games.map((game) => heldButtons(bindingsOf(DEFAULT_PROFILES[0]!, game), [keyboard])));
  };
  return {
    press: (key: string) => change(() => down.add(key)),
    release: (key: string) => change(() => down.delete(key)),
    next: (board: number) => buttons.next(board),
  };
}

test("a key counts by the active game's bindings, from the frame of the swap on", () => {
  const { press, release, next } = rig("tetra", "blob");
  press("KeyX");
  expect(next(0)).toBe(Button.Rotate180);
  release("KeyX");
  expect(next(0)).toBe(0);
  press("KeyX");
  expect(next(1)).toBe(Button.RotateCw);
});

test("a tap between two frames counts for the board of the next one", () => {
  const { press, release, next } = rig("tetra", "blob");
  next(0);
  press("KeyX");
  release("KeyX");
  expect(next(1)).toBe(Button.RotateCw);
  expect(next(1)).toBe(0);
});

test("a key held through the swap does nothing until it is pressed again, whatever it means there", () => {
  const { press, release, next } = rig("tetra", "blob");
  press("KeyX");
  next(0);
  expect([next(1), next(1)]).toEqual([0, 0]);
  release("KeyX");
  press("KeyX");
  // Up for one frame, so that the board sees a new press.
  expect([next(1), next(1)]).toEqual([0, Button.RotateCw]);
});

test("a direction held through the swap goes on", () => {
  const { press, next } = rig("tetra", "blob");
  press("ArrowLeft");
  next(0);
  expect([next(1), next(1), next(0)]).toEqual([Button.Left, Button.Left, Button.Left]);
});

test("a key that is a direction in only one of the games doesn't", () => {
  // A moves left in Tetra and turns in Blob.
  const { press, next } = rig("tetra", "blob");
  press("KeyA");
  expect([next(0), next(1), next(1), next(0)]).toEqual([Button.Left, 0, 0, 0]);
});

test("a player with one board is played as before", () => {
  const { press, next } = rig("tetra");
  press("Space");
  expect([next(0), next(0)]).toEqual([Button.HardDrop, Button.HardDrop]);
});

test("another key for the button that was down before the swap counts a frame later, even as a tap", () => {
  // The match ignores a button that stays down through a swap, so it has to see this one up first.
  for (const isTap of [false, true]) {
    const { press, release, next } = rig("tetra", "blob");
    press("KeyW");
    expect(next(0)).toBe(Button.RotateCw);
    press("KeyX");
    if (isTap) release("KeyX");
    expect([next(1), next(1), next(1)]).toEqual([0, Button.RotateCw, isTap ? 0 : Button.RotateCw]);
  }
});
