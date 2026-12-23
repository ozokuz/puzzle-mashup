export type DeviceKind = "keyboard" | "controller";

/** What a menu understands. Every input device turns its presses into these. */
export type NavCommand = "up" | "down" | "left" | "right" | "confirm" | "back";

/** One key or button going down. `input` is a KeyboardEvent.code or a ControllerInput. */
export interface Press {
  device: DeviceKind;
  input: string;
  /** The character a key types, if any. */
  text?: string;
  /** Which controller, counted from 0. */
  pad?: number;
}

export interface DeviceHandlers {
  /** `press` is missing when a held direction repeats. */
  onInput(press: Press | null, nav: NavCommand | undefined): void;
  /** Any change to what is held. */
  onChange(): void;
}

/** What a device offers the rest of the app. */
export interface InputDevice {
  readonly kind: DeviceKind;
  /** Which controller, counted from 0. */
  readonly pad?: number;
  isDown(input: string): boolean;
  /** Stops everything held now from acting on the next screen. */
  releaseAll(): void;
}
