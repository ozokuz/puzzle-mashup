import type { AssetSet, SoundName } from "../assets/assets";

/** Plays the asset set's sounds at the chosen volume. */
export class SoundPlayer {
  private readonly context = new AudioContext({ latencyHint: "interactive" });
  private readonly master = this.context.createGain();

  constructor(private readonly sounds: AssetSet["sounds"]) {
    this.master.connect(this.context.destination);
  }

  /** From 0 to 1. */
  set volume(volume: number) {
    // Squared, because loudness isn't heard in proportion to amplitude.
    this.master.gain.value = volume * volume;
  }

  /** `level` counts up through a streak, so a sound can rise with it. */
  play(name: SoundName, level = 0): void {
    this.sounds[name](this.context, this.master, level);
  }
}
