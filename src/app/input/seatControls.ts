import type { DeviceChoice } from "../shared/localPlayers";
import { type Bindings, heldButtons, isBoundTo, MOUSE_INPUTS } from "./bindings";
import type { InputDevice, Press } from "./device";

/** What one seat is played with. */
export interface SeatControls {
  bindings: Bindings;
  devices: readonly InputDevice[];
}

export function controlsFor(choice: DeviceChoice, bindings: Bindings, devices: readonly InputDevice[]): SeatControls {
  const pad = controllerIndex(choice);
  return { bindings, devices: devices.filter((device) => (pad < 0 ? device.kind === "keyboard" : device.pad === pad)) };
}

export function heldOn({ bindings, devices }: SeatControls): number {
  return heldButtons(bindings, devices);
}

export function isPausePress({ bindings, devices }: SeatControls, press: Press): boolean {
  return isPressOf(devices, press) && isBoundTo(bindings, "Pause", press);
}

export function isPressOf(devices: readonly InputDevice[], press: Press): boolean {
  return devices.some((device) => device.kind === press.device && device.pad === press.pad);
}

/** Whether the game itself is played with this input. */
export function isPlayPress({ bindings, devices }: SeatControls, press: Press): boolean {
  return isPressOf(devices, press) && Object.values(bindings[press.device]).some((inputs) => inputs.includes(press.input));
}

/**
 * Escape belongs to no profile, so it counts as pressed by everyone at the keyboard, or by anyone at all if
 * nobody plays there. It pauses only if all of them may.
 */
export function escapeMayPause(controls: readonly SeatControls[], mayPause: (seat: number) => boolean): boolean {
  const seats = controls.map((_, seat) => seat);
  const atKeyboard = seats.filter((seat) => controls[seat]!.devices.some((device) => device.kind === "keyboard"));
  return (atKeyboard.length > 0 ? atKeyboard : seats).every(mayPause);
}

/** Someone at this computer who can press pause. */
export interface Pauser {
  /** Where the pause counts as coming from. */
  seat: number;
  controls: SeatControls;
  /** False while the host keeps pausing to themselves, and for those who only watch online. */
  mayPause: boolean;
}

/** Who pauses with this press, if anyone may. */
export function pauserOf(all: readonly Pauser[], press: Press): Pauser | undefined {
  if (press.input !== "Escape") return all.find((own) => own.mayPause && isPausePress(own.controls, press));
  return escapeMayPause(all.map((own) => own.controls), (i) => all[i]!.mayPause) ? all.find((own) => own.mayPause) : undefined;
}

/**
 * Whether this press opens a menu while play goes on. It does where nobody may pause, because they need a way out too.
 * Otherwise the pause screen has it.
 */
export function asksForMenu(all: readonly Pauser[], press: Press): boolean {
  return !all.some((own) => own.mayPause) && (press.input === "Escape" || all.some((own) => isPausePress(own.controls, press)));
}

/** Two players of this computer whose inputs overlap. */
export interface SharedInputs {
  names: [string, string];
  inputs: string[];
}

/** What a player of this computer uses, for every game they play in the match. `targeting` is missing where there are no targets to choose. */
export interface LocalInputs {
  name: string;
  controls: SeatControls[];
  targeting?: SeatControls;
}

/**
 * Every pair among these players for whom one press would act twice. A key that one plays with and the other chooses
 * targets with isn't among them, because it only plays.
 */
export function sharedAmong(players: readonly LocalInputs[]): SharedInputs[] {
  return players.flatMap((a, i) =>
    players.slice(i + 1).flatMap((b): SharedInputs[] => {
      const inputs = [...new Set([
        ...a.controls.flatMap((own) => b.controls.flatMap((other) => sharedInputs(own, other))),
        ...(a.targeting && b.targeting ? sharedInputs(a.targeting, b.targeting) : []),
      ])];
      return inputs.length > 0 ? [{ names: [a.name, b.name], inputs }] : [];
    }),
  );
}

/** Inputs that act for both seats at once. The mouse never does, because one player has it. */
export function sharedInputs(a: SeatControls, b: SeatControls): string[] {
  const shared = new Set<string>();
  for (const { kind } of a.devices.filter((device) => b.devices.includes(device))) {
    const others = new Set<string>(Object.values(b.bindings[kind]).flat());
    for (const input of Object.values(a.bindings[kind]).flat()) if (others.has(input) && !(MOUSE_INPUTS as readonly string[]).includes(input)) shared.add(input);
  }
  return [...shared];
}

export function isConnected(choice: DeviceChoice): boolean {
  const pad = controllerIndex(choice);
  return pad < 0 || (navigator.getGamepads()[pad]?.connected ?? false);
}

/** -1 for the keyboard. */
function controllerIndex(choice: DeviceChoice): number {
  return choice.startsWith("controller") ? Number(choice.slice(-1)) - 1 : -1;
}
