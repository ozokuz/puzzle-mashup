import type { AssetSet, MusicTrack } from "../assets/assets";
import { MAX_MUSIC_VOLUME } from "../shared/settings";
import type { TrackName } from "../shared/songLists";

/** At full volume. Leaves room for the sounds. */
const LOUDEST = 0.7;
/** Seconds until a change is about two thirds done. */
const DANGER_CHANGE = 0.6;
const SILENCE_CHANGE = 0.03;
/** By then nothing is heard any more, and the context can rest. */
const SILENT_AFTER_MS = 200;
/** How loud a track without a danger layer is without danger. */
const SAFE_FILE = 0.6;

/** The track that is heard. */
interface Channel {
  sources: AudioBufferSourceNode[];
  output: GainNode;
  /** Follows the danger. */
  intensity: AudioParam;
  leastIntensity: number;
}

/**
 * Plays the asset set's music. It has an audio context of its own, because stopping that one's time
 * pauses the music and leaves the sounds alone. A track that can't be loaded is only missing.
 */
export class MusicPlayer {
  private readonly context = new AudioContext({ latencyHint: "playback" });
  private readonly output = this.context.createGain();
  private readonly tracks = new Map<TrackName, Promise<MusicTrack | null>>();
  private current: Channel | null = null;
  /** What this round plays, from its start to its end. */
  private round: { track: TrackName; danger: number } | null = null;
  private paused = false;
  private resting: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly music: AssetSet["music"],
    private volume: number,
  ) {
    this.output.gain.value = 0;
    this.output.connect(this.context.destination);
    void this.context.suspend();
  }

  /**
   * What to play from now on, with this much danger from 0 to 1. Call it as often as you like: nothing starts over.
   * The first track after `stop` goes on until the next one, so another track counts only then.
   */
  play(track: TrackName, danger: number): void {
    if (!this.round) {
      this.round = { track, danger };
      this.startTrack();
      this.update();
      return;
    }
    if (danger === this.round.danger) return;
    this.round.danger = danger;
    if (this.current) this.setIntensity(this.current);
  }

  /** Holds the music where it is. */
  setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    this.update();
  }

  /** Ends the music. The next round starts its track from the beginning. */
  stop(): void {
    if (!this.round) return;
    const heard = this.isAudible();
    this.round = null;
    this.paused = false;
    this.update();
    if (!this.current) return;
    const { sources, output } = this.current;
    // While time stands still, a fade would only be heard when the next round starts.
    if (!heard) output.disconnect();
    this.fade(output.gain, 0, SILENCE_CHANGE);
    for (const source of sources) source.stop(this.context.currentTime + SILENT_AFTER_MS / 1000);
    this.current = null;
  }

  /** From 0, off, to MAX_MUSIC_VOLUME. */
  setVolume(volume: number): void {
    this.volume = volume;
    this.startTrack();
    this.update();
  }

  private isAudible(): boolean {
    return this.round !== null && !this.paused && this.volume > 0;
  }

  /** Fades to the right volume, and stops the context's time while nothing should be heard. */
  private update(): void {
    clearTimeout(this.resting);
    const audible = this.isAudible();
    // Hearing isn't linear, so the steps are squared.
    const gain = audible ? LOUDEST * (this.volume / MAX_MUSIC_VOLUME) ** 2 : 0;
    this.fade(this.output.gain, gain, SILENCE_CHANGE);
    if (audible) void this.context.resume();
    else this.resting = setTimeout(() => void this.context.suspend(), SILENT_AFTER_MS);
  }

  /** Starts the round's track, unless it already plays. While the music is off, the track isn't even made. */
  private startTrack(): void {
    if (this.round && !this.current && this.volume > 0) void this.loadAndStart(this.round.track);
  }

  private load(name: TrackName): Promise<MusicTrack | null> {
    let loading = this.tracks.get(name);
    if (!loading) {
      loading = this.music[name](this.context).catch((error: unknown) => {
        console.error(`The music track ${name} can't be played:`, error);
        return null;
      });
      this.tracks.set(name, loading);
    }
    return loading;
  }

  private async loadAndStart(name: TrackName): Promise<void> {
    const track = await this.load(name);
    // Another round may play by now, or none.
    if (!track || this.round?.track !== name || this.current) return;
    const { context } = this;
    const output = context.createGain();
    output.connect(this.output);
    const intensity = context.createGain();
    intensity.connect(output);
    const sources = [track.base, ...(track.danger ? [track.danger] : [])].map((buffer, i) => {
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      // Only the danger layer follows the danger, or the whole track if there is none.
      source.connect(i === 0 && track.danger ? output : intensity);
      return source;
    });
    const channel: Channel = { sources, output, intensity: intensity.gain, leastIntensity: track.danger ? 0 : SAFE_FILE };
    channel.intensity.value = this.intensityOf(channel);
    // Both layers start at the same moment, so that they stay together.
    const start = context.currentTime + 0.05;
    for (const source of sources) source.start(start);
    sources[0]!.onended = () => output.disconnect();
    this.current = channel;
  }

  private intensityOf({ leastIntensity }: Channel): number {
    return leastIntensity + (1 - leastIntensity) * (this.round?.danger ?? 0);
  }

  private setIntensity(channel: Channel): void {
    this.fade(channel.intensity, this.intensityOf(channel), DANGER_CHANGE);
  }

  /** From wherever it is now, a fade under way included. */
  private fade(param: AudioParam, value: number, time: number): void {
    const now = this.context.currentTime;
    param.cancelAndHoldAtTime(now);
    param.setTargetAtTime(value, now, time);
  }
}
