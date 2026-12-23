import type { NavCommand, Press } from "../input/device";

/** One screen or overlay. Only the top one receives input. */
export interface Screen {
  readonly element: HTMLElement;
  onNav(command: NavCommand): void;
  /** A raw press, for screens that need more than menu commands. Comes before its onNav, which is skipped if this returns true. */
  onPress?(press: Press, nav?: NavCommand): boolean | void;
  /** What is held on some device changed. */
  onHeldChanged?(): void;
  onSettingsChanged?(): void;
  /** Called when the screen appears, after any screen it replaces has closed. Start things here, not while building. */
  onOpen?(): void;
  /** Called when a screen opened over this one has closed. */
  onReturn?(): void;
  /** Called when the screen is removed. */
  onClose?(): void;
}

/** The screens on show, bottom to top. */
export class ScreenStack {
  private readonly stack: Screen[] = [];

  constructor(
    private readonly root: HTMLElement,
    /** Runs whenever another screen starts receiving input. */
    private readonly onSwitch: () => void,
  ) {}

  get top(): Screen | undefined {
    return this.stack.at(-1);
  }

  /** Closes everything and shows this screen. */
  show(screen: Screen): void {
    while (this.stack.length > 0) this.removeTop();
    this.push(screen);
  }

  /** Opens a screen over the current one, which stays visible. */
  push(screen: Screen): void {
    this.stack.push(screen);
    this.root.append(screen.element);
    this.onSwitch();
    screen.onOpen?.();
  }

  /** Closes the top screen and returns to the one below. */
  pop(): void {
    this.removeTop();
    this.onSwitch();
    this.top?.onReturn?.();
  }

  private removeTop(): void {
    const screen = this.stack.pop();
    screen?.element.remove();
    screen?.onClose?.();
  }
}
