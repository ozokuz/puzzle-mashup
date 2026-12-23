import type { AssetSet, SoundName } from "../assets/assets";

/** How loud everything is together, so that sounds that overlap don't distort. */
const MASTER_GAIN = 0.49;

/** Plays the asset set's sounds. */
export class SoundPlayer {
  private readonly context = new AudioContext({ latencyHint: "interactive" });
  private readonly master = this.context.createGain();

  constructor(private readonly sounds: AssetSet["sounds"]) {
    this.master.gain.value = MASTER_GAIN;
    this.master.connect(this.context.destination);
  }

  /** `level` counts up through a streak, so a sound can rise with it. */
  play(name: SoundName, level = 0): void {
    this.sounds[name](this.context, this.master, level);
  }
}
