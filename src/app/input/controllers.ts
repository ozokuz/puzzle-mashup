import type { DeviceHandlers, InputDevice, NavCommand } from "./device";
import { HeldInputs } from "./heldInputs";

/** The standard gamepad layout, in the browser's button order. */
const BUTTONS = [
  "A", "B", "X", "Y", "LB", "RB", "LT", "RT", "Back", "Start", "LeftStick", "RightStick",
  "DpadUp", "DpadDown", "DpadLeft", "DpadRight",
] as const;
const STICK = ["StickUp", "StickDown", "StickLeft", "StickRight"] as const;
/** Not to be confused with RightStick, which is pressing it. */
const RIGHT_STICK = ["RightStickUp", "RightStickDown", "RightStickLeft", "RightStickRight"] as const;

export const CONTROLLER_INPUTS = [...BUTTONS, ...STICK, ...RIGHT_STICK] as const;
export type ControllerInput = (typeof CONTROLLER_INPUTS)[number];

const NAV: Partial<Record<ControllerInput, NavCommand>> = {
  DpadUp: "up", DpadDown: "down", DpadLeft: "left", DpadRight: "right",
  StickUp: "up", StickDown: "down", StickLeft: "left", StickRight: "right",
  A: "confirm",
  B: "back",
};

/** The stick counts as pushed past the first value, and as released under the second. */
const STICK_ON = 0.5;
const STICK_OFF = 0.4;
/** Holding a direction scrolls through a menu. */
const REPEAT_DELAY_MS = 400;
const REPEAT_INTERVAL_MS = 110;

/** The browser reports at most this many. */
export const MAX_CONTROLLERS = 4;

/** Every controller. The browser has no button events, so `poll` runs each drawn frame. */
export class Controllers {
  readonly all: readonly Controller[];

  constructor(handlers: DeviceHandlers) {
    this.all = Array.from({ length: MAX_CONTROLLERS }, (_, pad) => new Controller(pad, handlers));
  }

  poll(now: number): void {
    const pads = navigator.getGamepads();
    for (const controller of this.all) controller.poll(pads[controller.pad] ?? null, now);
  }
}

export class Controller implements InputDevice {
  readonly kind = "controller";
  private readonly held = new HeldInputs();
  readonly isDown = this.held.has;
  private before = new Set<ControllerInput>();
  private repeat: { nav: NavCommand; input: ControllerInput; at: number } | null = null;

  constructor(
    readonly pad: number,
    private readonly handlers: DeviceHandlers,
  ) {}

  poll(gamepad: Gamepad | null, now: number): void {
    const current = new Set<ControllerInput>();
    if (gamepad?.connected) this.read(gamepad, current);

    let changed = false;
    for (const input of this.before) if (!current.has(input)) changed = this.held.release(input) || changed;
    const pressed = [...current].filter((input) => !this.before.has(input));
    for (const input of pressed) changed = this.held.press(input) || changed;
    this.before = current;
    if (changed) this.handlers.onChange();

    for (const input of pressed) {
      const nav = NAV[input];
      if (nav && nav !== "confirm" && nav !== "back") this.repeat = { nav, input, at: now + REPEAT_DELAY_MS };
      this.handlers.onInput({ device: "controller", input, pad: this.pad }, nav);
    }
    if (this.repeat && !current.has(this.repeat.input)) this.repeat = null;
    if (this.repeat && now >= this.repeat.at) {
      this.repeat.at = now + REPEAT_INTERVAL_MS;
      this.handlers.onInput(null, this.repeat.nav);
    }
  }

  releaseAll(): void {
    this.held.releaseAll();
    this.repeat = null;
  }

  private read(gamepad: Gamepad, into: Set<ControllerInput>): void {
    BUTTONS.forEach((name, i) => {
      if (gamepad.buttons[i]?.pressed) into.add(name);
    });
    const [x = 0, y = 0, rightX = 0, rightY = 0] = gamepad.axes;
    this.readStick(STICK, x, y, into);
    this.readStick(RIGHT_STICK, rightX, rightY, into);
  }

  /** Only the stronger axis counts, so steering sideways can't also press up or down. */
  private readStick(names: typeof STICK | typeof RIGHT_STICK, x: number, y: number, into: Set<ControllerInput>): void {
    const sideways = Math.abs(x) >= Math.abs(y);
    const push = sideways ? x : y;
    const name = names[(sideways ? 2 : 0) + (push > 0 ? 1 : 0)]!;
    if (Math.abs(push) > (this.before.has(name) ? STICK_OFF : STICK_ON)) into.add(name);
  }
}
