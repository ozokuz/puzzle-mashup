/** Which keys or buttons of one device are down. */
export class HeldInputs {
  private readonly down = new Set<string>();
  /** Still held from the previous screen. They count again once released. */
  private readonly stale = new Set<string>();

  has = (input: string): boolean => this.down.has(input);

  /** False if it was already down, or is held over from the previous screen. */
  press(input: string): boolean {
    if (this.stale.has(input) || this.down.has(input)) return false;
    this.down.add(input);
    return true;
  }

  release(input: string): boolean {
    this.stale.delete(input);
    return this.down.delete(input);
  }

  /** A fresh press of an input whose release went unseen. */
  forget(input: string): void {
    this.stale.delete(input);
  }

  clear(): void {
    this.down.clear();
  }

  /** Stops everything held now from acting on the next screen. */
  releaseAll(): void {
    for (const input of this.down) this.stale.add(input);
    this.down.clear();
  }
}
