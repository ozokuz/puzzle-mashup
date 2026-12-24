import type { GameMode } from "../../core/gameModes";
import type { AssetSet, MusicTrack } from "../assets/assets";
import { MAX_MUSIC_VOLUME } from "../shared/settings";
import type { MusicMood } from "./musicMood";

/** At full volume. Leaves room for the sounds. */
const LOUDEST = 0.7;
/** Seconds until a change is about two thirds done. */
const DANGER_CHANGE = 0.6;
const TRACK_CHANGE = 0.25;
const SILENCE_CHANGE = 0.03;
/** By then nothing is heard any more, and the context can rest. */
const SILENT_AFTER_MS = 200;
/** How loud a track without a danger layer is while calm. */
const CALM_FILE = 0.6;

/** After this many times TRACK_CHANGE a track that fades out can't be heard any more. */
const FADED_OUT = 5;

/** One track that is heard, or still fades out. */
interface Channel {
  name: GameMode;
  sources: AudioBufferSourceNode[];
  /** When it would have been at its beginning, on the context's clock. */
  origin: number;
  /** In seconds. */
  length: number;
  output: GainNode;
  /** Follows the danger. */
  intensity: AudioParam;
  calmLevel: number;
}

/**
 * Plays the asset set's music. It has an audio context of its own, because stopping that one's time
 * pauses the music and leaves the sounds alone. A track that can't be loaded is only missing.
 */
export class MusicPlayer {
  private readonly context = new AudioContext({ latencyHint: "playback" });
  private readonly output = this.context.createGain();
  private readonly tracks = new Map<GameMode, Promise<MusicTrack | null>>();
  private readonly channels = new Set<Channel>();
  private current: Channel | null = null;
  /** Where the tracks of this round were when the music changed to another one, in seconds. */
  private readonly places = new Map<GameMode, number>();
  /** What this round may need. */
  private ahead: readonly GameMode[] = [];
  private mood: MusicMood | null = null;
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

  /** Makes the tracks that a round may need, one after another, so that no change has to wait for one. */
  prepare(tracks: readonly GameMode[]): void {
    this.ahead = tracks;
    void this.makeAhead();
  }

  private async makeAhead(): Promise<void> {
    const { ahead } = this;
    for (const track of ahead) {
      // While the music is off, tracks aren't even made.
      if (this.ahead !== ahead || this.volume === 0) return;
      await this.load(track);
    }
  }

  /** What to play from now on. Call it as often as you like: nothing starts over, and a track that comes back goes on where it was left. */
  play(mood: MusicMood): void {
    const before = this.mood;
    this.mood = mood;
    if (mood.track !== before?.track) this.changeTrack();
    if (mood.danger !== before?.danger && this.current) this.setIntensity(this.current);
    if (!before) this.update();
  }

  /** Holds the music where it is. */
  setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    this.update();
  }

  /** Ends the music. The next round starts its track from the beginning. */
  stop(): void {
    this.ahead = [];
    if (!this.mood) return;
    const heard = this.isAudible();
    this.mood = null;
    this.paused = false;
    this.update();
    const end = this.context.currentTime + SILENT_AFTER_MS / 1000;
    for (const { sources, output } of this.channels) {
      // While time stands still, a fade would only be heard when the next round starts.
      if (!heard) output.disconnect();
      this.fade(output.gain, 0, SILENCE_CHANGE);
      for (const source of sources) source.stop(end);
    }
    this.channels.clear();
    this.places.clear();
    this.current = null;
  }

  /** From 0, off, to MAX_MUSIC_VOLUME. */
  setVolume(volume: number): void {
    this.volume = volume;
    this.changeTrack();
    this.update();
    void this.makeAhead();
  }

  private isAudible(): boolean {
    return this.mood !== null && !this.paused && this.volume > 0;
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

  private changeTrack(): void {
    const wanted = this.mood?.track;
    if (!wanted || this.volume === 0 || this.current?.name === wanted) return;
    if (this.current) this.leave(this.current);
    void this.startTrack(wanted);
  }

  /** Fades a track out and remembers where it was. */
  private leave(channel: Channel): void {
    const now = this.context.currentTime;
    this.places.set(channel.name, Math.max(0, now - channel.origin) % channel.length);
    this.fade(channel.output.gain, 0, TRACK_CHANGE);
    for (const source of channel.sources) source.stop(now + TRACK_CHANGE * FADED_OUT);
    this.current = null;
  }

  private load(name: GameMode): Promise<MusicTrack | null> {
    let loading = this.tracks.get(name);
    if (!loading) {
      loading = this.music[name](this.context).catch((error: unknown) => {
        console.error(`The music for ${name} can't be played:`, error);
        return null;
      });
      this.tracks.set(name, loading);
    }
    return loading;
  }

  private async startTrack(name: GameMode): Promise<void> {
    const track = await this.load(name);
    // The round may have ended or gone on to another game meanwhile.
    if (!track || this.mood?.track !== name || this.current) return;
    const { context } = this;
    const output = context.createGain();
    output.connect(this.output);
    if (this.channels.size > 0) {
      output.gain.value = 0;
      this.fade(output.gain, 1, TRACK_CHANGE);
    }
    const intensity = context.createGain();
    intensity.connect(output);
    const sources = [track.calm, ...(track.danger ? [track.danger] : [])].map((buffer, i) => {
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      // Only the danger layer follows the danger, or the whole track if there is none.
      source.connect(i === 0 && track.danger ? output : intensity);
      return source;
    });
    const place = this.places.get(name) ?? 0;
    const start = context.currentTime + 0.05;
    const channel: Channel = { name, origin: start - place, length: track.calm.duration, sources, output, intensity: intensity.gain, calmLevel: track.danger ? 0 : CALM_FILE };
    channel.intensity.value = this.intensityOf(channel);
    for (const source of sources) source.start(start, place);
    sources[0]!.onended = () => {
      output.disconnect();
      this.channels.delete(channel);
    };
    this.channels.add(channel);
    this.current = channel;
  }

  private intensityOf({ calmLevel }: Channel): number {
    return calmLevel + (1 - calmLevel) * (this.mood?.danger ?? 0);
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
