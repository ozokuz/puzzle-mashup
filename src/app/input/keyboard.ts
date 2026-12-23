/** What a menu understands. Every input device turns its presses into these. */
export type NavCommand = "up" | "down" | "left" | "right" | "confirm" | "back";

const NAV_KEYS: Record<string, NavCommand> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  Enter: "confirm",
  NumpadEnter: "confirm",
  Space: "confirm",
  Escape: "back",
};

export interface KeyboardHandlers {
  onNav(command: NavCommand): void;
  /** A key went down for the first time. */
  onPress(code: string): void;
  /** Any change to which keys are down. */
  onChange(): void;
}

export class Keyboard {
  private readonly down = new Set<string>();
  /** Keys still held from the previous screen. They count again once released. */
  private readonly stale = new Set<string>();

  constructor(target: Window, handlers: KeyboardHandlers) {
    target.addEventListener("keydown", (event) => {
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      event.preventDefault();
      const nav = NAV_KEYS[event.code];
      const moves = nav !== undefined && nav !== "confirm" && nav !== "back";
      // A held key may scroll through a menu, but must not confirm twice.
      const first = !event.repeat;
      if (first) this.stale.delete(event.code);
      if (!this.stale.has(event.code) && !this.down.has(event.code)) {
        this.down.add(event.code);
        handlers.onChange();
      }
      if (first) handlers.onPress(event.code);
      if (nav && (first || moves)) handlers.onNav(nav);
    });
    target.addEventListener("keyup", (event) => {
      this.stale.delete(event.code);
      if (this.down.delete(event.code)) handlers.onChange();
    });
    // Key releases aren't reported while another window has focus.
    target.addEventListener("blur", () => {
      this.down.clear();
      handlers.onChange();
    });
  }

  isDown = (code: string): boolean => this.down.has(code);

  /** Stops keys held now from acting on the next screen. */
  releaseAll(): void {
    for (const code of this.down) this.stale.add(code);
    this.down.clear();
  }
}
