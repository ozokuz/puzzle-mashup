import { expect, test } from "vitest";
import type { InputDevice } from "../../src/app/input/device";
import { asksForMenu, controlsFor, escapeMayPause, heldOn, isPausePress, pauserOf, sharedAmong, sharedInputs, type Pauser } from "../../src/app/input/seatControls";
import { withLocalPlayer } from "../../src/app/shared/localPlayers";
import { overlapText } from "../../src/app/ui/overlaps";
import { boundSets, bindingsOf, DEFAULT_PROFILES } from "../../src/app/shared/profiles";
import { readSettings } from "../../src/app/shared/settings";
import { GAME_MODES } from "../../src/core/gameModes";
import { Button } from "../../src/core/buttons";

/** Every key in GDD 6.1, all games together, and the keys the app itself uses. */
const TAKEN = [
  "KeyA", "KeyD", "KeyS", "KeyW", "KeyE", "KeyQ", "KeyX", "KeyC", "KeyZ", "KeyP", "Comma", "Space", "Enter",
  "ShiftLeft", "ShiftRight", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Escape", "F11",
];
const [standard, second] = DEFAULT_PROFILES as [(typeof DEFAULT_PROFILES)[0], (typeof DEFAULT_PROFILES)[0]];

function rig() {
  const down = new Set<string>();
  const keyboard: InputDevice = { kind: "keyboard", isDown: (i) => down.has(i), releaseAll: () => {} };
  const pads = [0, 1].map((pad): InputDevice => ({ kind: "controller", pad, isDown: (i) => down.has(`${pad}:${i}`), releaseAll: () => {} }));
  const devices = [keyboard, ...pads];
  const on = (device: Parameters<typeof controlsFor>[0], profile = standard) => controlsFor(device, bindingsOf(profile, "tetra"), devices);
  return { down, devices, on };
}

test("the ready-made second profile shares no key with any game's defaults", () => {
  for (const mode of GAME_MODES) {
    const keys = Object.values(second.changes[mode]!.keyboard!).flat();
    expect(keys.filter((key) => TAKEN.includes(key))).toEqual([]);
  }
  for (const set of boundSets()) {
    const keys = Object.values(bindingsOf(second, set).keyboard).flat();
    expect(keys.filter((key) => TAKEN.includes(key)), `${set} has every action rebound`).toEqual([]);
  }
});

test("with profiles that don't overlap, two players on one keyboard steer only their own board", () => {
  const { down, on } = rig();
  const [first, other] = [on("keyboard"), on("keyboard", second)];
  expect(sharedInputs(first, other)).toEqual([]);
  down.add("KeyA").add("KeyL").add("Semicolon");
  expect(heldOn(first)).toBe(Button.Left);
  expect(heldOn(other)).toBe(Button.Right | Button.HardDrop);
});

test("each controller steers only its own player's board", () => {
  const { down, on } = rig();
  down.add("1:DpadLeft").add("KeyD");
  expect(heldOn(on("controller1"))).toBe(0);
  expect(heldOn(on("controller2"))).toBe(Button.Left);
});

test("inputs overlap only on the same device", () => {
  const { on } = rig();
  expect(sharedInputs(on("keyboard"), on("keyboard"))).toContain("KeyA");
  expect(sharedInputs(on("controller1"), on("controller1"))).toContain("DpadLeft");
  expect(sharedInputs(on("controller1"), on("controller2"))).toEqual([]);
  expect(sharedInputs(on("keyboard"), on("controller1"))).toEqual([]);
});

test("a pause press belongs to the player who made it", () => {
  const { on } = rig();
  const controls = [on("keyboard"), on("keyboard", second), on("controller1"), on("controller2")];
  const who = (press: Parameters<typeof isPausePress>[1]) => controls.map((c) => isPausePress(c, press));
  expect(who({ device: "keyboard", input: "KeyP" })).toEqual([true, false, false, false]);
  expect(who({ device: "keyboard", input: "Backspace" })).toEqual([false, true, false, false]);
  expect(who({ device: "controller", input: "Start", pad: 1 })).toEqual([false, false, false, true]);
});

test("Escape pauses only when nobody who could have pressed it is barred from pausing", () => {
  const { on } = rig();
  const anyone = () => true;
  const hostOnly = (seat: number) => seat === 0;
  expect(escapeMayPause([on("keyboard"), on("keyboard", second)], anyone)).toBe(true);
  expect(escapeMayPause([on("keyboard"), on("controller1")], hostOnly)).toBe(true);
  expect(escapeMayPause([on("keyboard"), on("keyboard", second)], hostOnly)).toBe(false);
  expect(escapeMayPause([on("controller1"), on("keyboard")], hostOnly)).toBe(false);
  expect(escapeMayPause([on("controller1"), on("controller2")], hostOnly)).toBe(false);
});

test("whoever can't pause gets a menu, unless somebody else here can pause", () => {
  const { on } = rig();
  const [p, start, escape] = [{ device: "keyboard", input: "KeyP" }, { device: "controller", input: "Start", pad: 0 }, { device: "keyboard", input: "Escape" }] as const;
  const guest = (mayPause: boolean, controls = on("keyboard")): Pauser => ({ seat: 1, controls, mayPause });
  const answer = (all: Pauser[], press: Parameters<typeof pauserOf>[1]) => (pauserOf(all, press) ? "pause" : asksForMenu(all, press) ? "menu" : "nothing");
  expect([p, escape, start].map((press) => answer([guest(true)], press))).toEqual(["pause", "pause", "nothing"]);
  expect([p, escape, start].map((press) => answer([guest(false)], press))).toEqual(["menu", "menu", "nothing"]);
  // Even with a controller, there is a keyboard with Escape.
  expect([p, escape, start].map((press) => answer([guest(false, on("controller1"))], press))).toEqual(["nothing", "menu", "menu"]);
  // The pause screen of the one who may has the way out too, and a menu would take their input.
  expect([p, escape, start].map((press) => answer([guest(false), guest(true, on("controller1"))], press))).toEqual(["nothing", "nothing", "pause"]);
});

test("settings from before profiles existed still load", () => {
  expect(readSettings({ fullscreen: true, soundVolume: 3, localInputs: ["keyboard", "keyboard2"] })).toMatchObject({
    fullscreen: true, lobbySetup: { matchType: "versus" }, profiles: DEFAULT_PROFILES,
    localPlayers: [{ device: "keyboard", profileId: standard.id }, { device: "keyboard", profileId: second.id }],
  });
});

test("settings from when Options had a sound volume still load, without it", () => {
  const settings = readSettings({ fullscreen: true, soundVolume: 3 });
  expect(settings.fullscreen).toBe(true);
  expect(settings).not.toHaveProperty("soundVolume");
});

test("the lobby warns about shared inputs among any of the players here", () => {
  const { on } = rig();
  const warn = (...controls: ReturnType<typeof on>[]) => overlapText(sharedAmong(controls.map((own, i) => ({ name: `Player ${i + 1}`, controls: [own] }))));
  expect(warn(on("keyboard"), on("keyboard", second), on("controller1"), on("controller2"))).toBe("");
  expect(warn(on("controller1"), on("keyboard", second), on("controller1"))).toMatch(/^⚠ Player 1 and Player 3 share /);
  const three = warn(on("keyboard"), on("keyboard"), on("keyboard"), on("controller1"));
  expect(three).toContain("Player 1 with Player 2, Player 1 with Player 3 and Player 2 with Player 3");
  // Eight at one keyboard are 28 pairs.
  expect(warn(...Array.from({ length: 8 }, () => on("keyboard")))).toContain("25 more");
});

test("up to 8 local players are remembered, each with a device and a profile", () => {
  const localPlayers = Array.from({ length: 10 }, (_, i) => ({ device: i === 2 ? "controller3" : "keyboard", profileId: i % 2 ? second.id : standard.id }));
  const loaded = readSettings(JSON.parse(JSON.stringify({ localPlayers })));
  expect(loaded.localPlayers).toEqual(localPlayers.slice(0, 8));
});

test("a new local player gets a controller that nobody holds, or else the keyboard", () => {
  const two = readSettings(null).localPlayers;
  const plugged = (...devices: string[]) => (device: string) => devices.includes(device);
  const added = withLocalPlayer([two[0]!, { ...two[1]!, device: "controller1" }], 3, DEFAULT_PROFILES, plugged("controller1", "controller2"));
  expect(added.map((player) => player.device)).toEqual(["keyboard", "controller1", "controller2", "keyboard"]);
  expect(withLocalPlayer(two, 1, DEFAULT_PROFILES, plugged())).toEqual(two);
});

test("in Swap the lobby looks at every game the two will play, not only the first ones", () => {
  const { devices } = rig();
  const pair = (gameMode: "tetra" | "capsule") => {
    const own = bindingsOf(standard, gameMode);
    // Only this game has the extra key.
    return controlsFor("keyboard", gameMode === "capsule" ? { ...own, keyboard: { ...own.keyboard, Hold: ["F9"] } } : own, devices);
  };
  const other = controlsFor("keyboard", { ...bindingsOf(second, "tetra"), keyboard: { ...bindingsOf(second, "tetra").keyboard, Hold: ["F9"] } }, devices);
  const shared = (...games: ("tetra" | "capsule")[]) => sharedAmong([{ name: "A", controls: games.map(pair) }, { name: "B", controls: [other] }]);
  expect(shared("tetra")).toEqual([]);
  expect(shared("tetra", "capsule")).toEqual([{ names: ["A", "B"], inputs: ["F9"] }]);
});
