import type { MouseInput } from "../input/bindings";
import type { NavCommand, Press } from "../input/device";

/** One screen or overlay. Only the top one receives input. */
export interface Screen {
  /** Has the class "screen", and "modal" if nothing below may be clicked meanwhile although it can be seen. */
  readonly element: HTMLElement;
  /** It takes the whole window. Everything else stands beside the menu of the title, or in a side panel over what is below. */
  readonly fillsWindow?: true;
  /** Its menu stays on the left while what it opens stands to the right of it. */
  readonly menuStays?: true;
  /** A round is played here, so nothing may take the players' input unasked. */
  readonly isPlay?: true;
  onNav(command: NavCommand): void;
  /** A raw press, for screens that need more than menu commands. Comes before its onNav, which is skipped if this returns true. */
  onPress?(press: Press, nav?: NavCommand): boolean | void;
  /** A mouse button went down. Menus use clicks instead. */
  onMouse?(input: MouseInput): void;
  /** What is held on some device changed. */
  onHeldChanged?(): void;
  /** Something in the settings changed, through this screen or one above it. */
  onSettingsChanged?(): void;
  /** The lobby changed, on another computer or through a screen above this one. Screens below the top one hear it too. */
  onRoomChanged?(): void;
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
  /** Messages that came during a match. */
  private readonly later: Screen[] = [];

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
    if (!screen.isPlay) for (const message of this.later.splice(0)) this.push(message);
  }

  /** Opens a message now, or after the match if one is going on. */
  pushOutsidePlay(message: Screen): void {
    if (this.stack[0]?.isPlay) this.later.push(message);
    else this.push(message);
  }

  /** Opens a screen over the current one, which stays visible. */
  push(screen: Screen): void {
    // What these open in turn stands in the same place. The style sheet does the rest.
    const under = this.stack.findLast(({ fillsWindow }) => fillsWindow);
    if (!screen.fillsWindow) screen.element.classList.add(under?.menuStays ? "beside" : "side-panel");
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

  /** Closes this screen, wherever in the stack it is. */
  close(screen: Screen): void {
    if (this.top === screen) return this.pop();
    const at = this.stack.indexOf(screen);
    if (at < 0) return;
    this.stack.splice(at, 1);
    screen.element.remove();
    screen.onClose?.();
  }

  /** Closes everything above a screen that is open. */
  returnTo(screen: Screen): void {
    if (!this.stack.includes(screen)) return;
    while (this.top !== screen) this.pop();
  }

  roomChanged(): void {
    for (const screen of this.stack) screen.onRoomChanged?.();
  }

  /** The top screen changed the lobby. What stays in view behind it has to show that. */
  changedOnTop(): void {
    for (const screen of this.stack.slice(0, -1)) screen.onRoomChanged?.();
  }

  /** The top screen changed the settings, such as how someone plays. */
  settingsChangedOnTop(): void {
    for (const screen of this.stack.slice(0, -1)) screen.onSettingsChanged?.();
  }

  private removeTop(): void {
    const screen = this.stack.pop();
    screen?.element.remove();
    screen?.onClose?.();
  }
}
