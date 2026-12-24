import type { DeviceChoice } from "../shared/localPlayers";
import { type Bindings, heldButtons, isBoundTo } from "./bindings";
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
  return devices.some((d) => d.kind === press.device && d.pad === press.pad) && isBoundTo(bindings, "Pause", press);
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

/** Two players of this computer whose inputs overlap. */
export interface SharedInputs {
  names: [string, string];
  inputs: string[];
}

/** Every pair among these players for whom one press would act twice. */
export function sharedAmong(players: readonly { name: string; controls: SeatControls }[]): SharedInputs[] {
  return players.flatMap((a, i) =>
    players.slice(i + 1).flatMap((b): SharedInputs[] => {
      const inputs = sharedInputs(a.controls, b.controls);
      return inputs.length > 0 ? [{ names: [a.name, b.name], inputs }] : [];
    }),
  );
}

/** Inputs that act for both seats at once. */
export function sharedInputs(a: SeatControls, b: SeatControls): string[] {
  const shared = new Set<string>();
  for (const { kind } of a.devices.filter((device) => b.devices.includes(device))) {
    const others = new Set<string>(Object.values(b.bindings[kind]).flat());
    for (const input of Object.values(a.bindings[kind]).flat()) if (others.has(input)) shared.add(input);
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
