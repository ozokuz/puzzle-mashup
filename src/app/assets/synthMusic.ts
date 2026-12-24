import type { TrackName } from "../shared/songLists";

/**
 * The original tracks, written as notes and turned into samples here. It uses no browser parts,
 * so a worker can do it beside play. Notes that ring past the end go on at the start, which makes
 * the loop seamless.
 */
export interface TrackSamples {
  calm: Float32Array<ArrayBuffer>;
  /** Plays on top in danger. As long as `calm`. */
  danger: Float32Array<ArrayBuffer>;
}

interface Score {
  beatsPerMinute: number;
  /** How late every second eighth comes, in eighths. */
  swing: number;
  /** One per bar. Eight eighths make a bar. */
  chords: string;
  /** Eighths: a note, "-" to hold the last one or "." for silence. */
  melody: string[];
  /** Eighths: the chord's root, its fifth or the octave, by R, 5 and O. */
  bass: string;
  dangerBass: string;
  /** Sixteenths: kick, snare and hat, by k, s and h. */
  drums: string;
  dangerDrums: string;
  /** Sixteenths: which notes of the chord run through in danger, lowest first. */
  run: string;
  lead: Voice;
}

interface Voice {
  /** The strength of each harmonic, the fundamental first. */
  harmonics: readonly number[];
  /** Seconds until a note has faded to a third. */
  decay: number;
  volume: number;
}

const HOLLOW = [1, 0, 0.33, 0, 0.2, 0, 0.12];
const ROUND = [1, 0.12, 0, 0.18];
const REEDY = [1, 0.5, 0.45, 0.2, 0.22, 0.1];
const BELL = [1, 0, 0.1, 0.35, 0, 0.12];
const SAW = [1, 0.5, 0.33, 0.25, 0.2, 0.16, 0.14];
const BRASS = [0.8, 1, 0.6, 0.45, 0.25, 0.12];
const PAD: Voice = { harmonics: [1, 0.35, 0.15, 0.06], decay: 3, volume: 0.13 };
const BASS: Voice = { harmonics: [1, 0.55, 0.3, 0.15, 0.08], decay: 0.35, volume: 0.6 };
const RUN: Voice = { harmonics: [1, 0.5, 0.33, 0.25, 0.2], decay: 0.12, volume: 0.24 };

const SCORES: Record<TrackName, Score> = {
  // Steady and determined.
  march: {
    beatsPerMinute: 132,
    swing: 0,
    chords: "Dm Dm F G Dm C G A Bb C Dm Dm G Bb C A",
    melody: [
      "D5 . A4 D5 - E5 F5 -", "E5 - D5 . A4 - . .", "F5 . C5 F5 - G5 A5 -", "G5 - F5 D5 - . B4 .",
      "D5 . A4 D5 - E5 F5 -", "G5 - E5 . C5 - E5 -", "D5 - B4 D5 G5 - F5 -", "E5 - - - C#5 - . .",
      "D5 F5 Bb5 - A5 - F5 -", "E5 G5 C6 - Bb5 - G5 -", "A5 - F5 D5 - F5 A5 -", "A5 - - - . . . .",
      "B5 - G5 D5 - G5 B5 -", "Bb5 - F5 D5 - F5 Bb5 -", "C6 - Bb5 G5 - E5 - -", "A5 - G5 - E5 - C#5 -",
    ],
    bass: "R.R.5.R.",
    dangerBass: "RROORROO",
    drums: "k...h...k...h...",
    dangerDrums: "k.h.s.hhk.k.s.hs",
    run: "0123212301232123",
    lead: { harmonics: HOLLOW, decay: 0.5, volume: 0.3 },
  },
  // Bouncy and good-humored.
  bounce: {
    beatsPerMinute: 112,
    swing: 0.28,
    chords: "F Dm Bb C F Am Bb C Bb C Am Dm Gm C F C",
    melody: [
      "A4 . C5 . F5 - . C5", "D5 . . A4 D5 - . .", "Bb4 . D5 . F5 - . D5", "E5 . C5 . G4 - . .",
      "A4 . C5 . F5 - . A5", "G5 . E5 . C5 - . .", "D5 . F5 D5 Bb4 - . D5", "E5 - D5 - C5 - . .",
      "F5 . F5 D5 . Bb4 D5 .", "G5 . G5 E5 . C5 E5 .", "A5 - G5 . E5 - C5 .", "D5 - - . F5 - - .",
      "D5 . Bb4 . G4 . Bb4 D5", "E5 . G5 . Bb5 . G5 E5", "F5 - . C5 A4 - . .", "G4 . C5 . E5 . G5 .",
    ],
    bass: "R..R5.O.",
    dangerBass: "ROR5ROR5",
    drums: "k.....h.k.....h.",
    dangerDrums: "k.h.s.h.k.k.s.h.",
    run: "3.2.1.2.3.2.0.1.",
    lead: { harmonics: ROUND, decay: 0.28, volume: 0.42 },
  },
  // Sneaky, with half steps.
  sneak: {
    beatsPerMinute: 120,
    swing: 0,
    chords: "Cm Cm Ab G Cm Fm G G Fm Cm Db G Ab Bb G G",
    melody: [
      "C5 . Eb5 . G5 F#5 G5 .", ". . Eb5 - C5 - . .", "C5 . Eb5 . Ab5 G5 Ab5 .", ". . F5 - D5 - B4 -",
      "C5 . Eb5 . G5 F#5 G5 .", "Ab5 - F5 . C5 - . .", "D5 . F5 . B5 Bb5 B5 .", ". . G5 - D5 - . .",
      "Ab5 - - F5 C5 - F5 -", "G5 - - Eb5 C5 - Eb5 -", "F5 - - Db5 Ab4 - Db5 -", "D5 - B4 - G4 - . .",
      "Eb5 . C5 . Ab4 . C5 Eb5", "F5 . D5 . Bb4 . D5 F5", "G5 F#5 G5 . D5 - B4 -", "G4 - - . B4 - D5 -",
    ],
    bass: "R...5.R.",
    dangerBass: "RRRRRR5R",
    drums: "k.....k.....h...",
    dangerDrums: "k.hhs.h.k.hhs.ss",
    run: "0.13.10.0.13.21.",
    lead: { harmonics: REEDY, decay: 0.3, volume: 0.26 },
  },
  // Quick and bright.
  sprint: {
    beatsPerMinute: 144,
    swing: 0,
    chords: "A E F#m D A C#m D E D E C#m F#m Bm D E E",
    melody: [
      "E5 A5 C#6 - B5 A5 E5 -", "G#5 - B4 E5 G#5 - F#5 -", "A5 - C#5 F#5 A5 - G#5 -", "F#5 - - - D5 - . .",
      "E5 A5 C#6 - D6 C#6 A5 -", "G#5 - E5 - C#5 - E5 -", "F#5 A5 D6 - C#6 - A5 -", "B5 - - - G#5 - . .",
      "A5 - F#5 D5 - F#5 A5 -", "B5 - G#5 E5 - G#5 B5 -", "C#6 - G#5 - E5 - G#5 -", "A5 - - - F#5 - . .",
      "D5 F#5 B5 - A5 - F#5 -", "F#5 A5 D6 - C#6 - A5 -", "B5 - A5 - G#5 - E5 -", "B4 E5 G#5 B5 - - . .",
    ],
    bass: "R.OR.R5.",
    dangerBass: "ROROROR5",
    drums: "k...h.h.k...h.h.",
    dangerDrums: "k.k.s.h.kkh.s.hh",
    run: "3210321032103210",
    lead: { harmonics: BELL, decay: 0.45, volume: 0.34 },
  },
  // Battle: heavy and stubborn.
  clash: {
    beatsPerMinute: 152,
    swing: 0,
    chords: "Em Em C D Em G Am B C D Em G Am Am B B",
    melody: [
      "E5 . E5 G5 . F#5 E5 .", "B4 - E5 . G5 - A5 -", "G5 . E5 C5 . E5 G5 .", "F#5 - D5 . A4 - D5 F#5",
      "E5 . E5 G5 . F#5 E5 .", "B5 - A5 G5 - D5 G5 -", "A5 . C6 A5 . E5 A5 .", "B5 - - F#5 D#5 - . .",
      "C6 - G5 E5 - G5 C6 .", "D6 - A5 F#5 - A5 D6 .", "B5 - G5 . E5 . G5 B5", "D6 - B5 . G5 - B5 -",
      "C6 . A5 E5 . A5 C6 .", "E6 - D6 C6 - A5 C6 -", "B5 . F#5 D#5 . F#5 B5 .", "D#6 - B5 - F#5 - D#5 -",
    ],
    bass: "RRORRRO5",
    dangerBass: "RORORO5O",
    drums: "k.kks.h.k.kks.hk",
    dangerDrums: "k.khs.hkkkkhs.ss",
    run: "0120123201201232",
    lead: { harmonics: BRASS, decay: 0.22, volume: 0.26 },
  },
  // Battle: gallops ahead.
  surge: {
    beatsPerMinute: 160,
    swing: 0,
    chords: "Gm Gm Eb F Gm Bb Cm D Eb F Gm Bb Eb Cm D D",
    melody: [
      "G4 Bb4 D5 G5 . F5 D5 .", "G5 . A5 Bb5 - A5 G5 -", "G5 . Eb5 Bb4 . Eb5 G5 -", "A5 . F5 C5 . F5 A5 -",
      "G4 Bb4 D5 G5 . F5 D5 .", "F5 . G5 Bb5 - F5 D5 -", "Eb5 G5 C6 - Bb5 G5 Eb5 .", "D5 - F#5 - A5 - . .",
      "Bb5 - G5 Eb5 - G5 Bb5 .", "C6 - A5 F5 - A5 C6 .", "D6 - Bb5 G5 - Bb5 D6 .", "D6 C6 Bb5 - F5 - Bb5 -",
      "G5 . G5 Bb5 . G5 Eb5 .", "C6 . G5 Eb5 . G5 C6 .", "D6 - C6 A5 - F#5 A5 -", "A5 - F#5 - D5 - - .",
    ],
    bass: "RORRORRO",
    dangerBass: "RRORRORO",
    drums: "k.kks.k.k.kks.kh",
    dangerDrums: "k.hks.hkk.hksshh",
    run: "0231023102310231",
    lead: { harmonics: SAW, decay: 0.3, volume: 0.24 },
  },
  // Battle: breathless, with half steps.
  chase: {
    beatsPerMinute: 168,
    swing: 0,
    chords: "F#m F#m G F#m F#m D E C# D E F#m A Bm D C# C#",
    melody: [
      "F#5 . C#5 F#5 . A5 F#5 .", "G#5 F#5 C#5 - A4 - C#5 -", "G5 . D5 G5 . B5 G5 .", "F#5 - - C#5 A4 - . .",
      "F#5 . C#5 F#5 . A5 F#5 .", "A5 . F#5 D5 . F#5 A5 -", "B5 . G#5 E5 . G#5 B5 -", "C#6 - B5 G#5 - F5 C#5 -",
      "A5 D5 F#5 A5 - F#5 D5 .", "B5 E5 G#5 B5 - G#5 E5 .", "C#6 F#5 A5 C#6 - A5 F#5 .", "C#6 - E6 - C#6 - A5 -",
      "D6 . B5 F#5 . B5 D6 .", "A5 . F#5 D5 . F#5 A5 .", "G#5 - F5 C#5 - F5 G#5 -", "B5 - G#5 - F5 - C#5 -",
    ],
    bass: "RRRRRR5O",
    dangerBass: "ROR5ROR5",
    drums: "k.kks.k.k.kks.k.",
    dangerDrums: "kkh.s.hkkkh.s.hs",
    run: "0123012301230123",
    lead: { harmonics: REEDY, decay: 0.2, volume: 0.28 },
  },
  // Battle: fast and fierce.
  storm: {
    beatsPerMinute: 176,
    swing: 0,
    chords: "Am F C G Am F Dm E F G Am C F Dm E E",
    melody: [
      "A5 - E5 A5 B5 C6 B5 A5", "A5 - F5 - C5 - F5 -", "G5 - E5 G5 C6 - B5 G5", "B5 - G5 - D5 - . .",
      "A5 - E5 A5 B5 C6 B5 A5", "C6 - A5 - F5 - A5 -", "D6 - A5 F5 - A5 D6 -", "B5 - G#5 - E5 - . .",
      "C6 . A5 F5 . A5 C6 .", "D6 . B5 G5 . B5 D6 .", "E6 - C6 A5 - C6 E6 -", "G5 . C6 E6 . D6 C6 .",
      "A5 C6 F5 - A5 C6 F5 -", "A5 D6 F5 - A5 D6 F5 -", "G#5 B5 E5 - G#5 B5 E5 -", "E6 - D6 - B5 - G#5 -",
    ],
    bass: "ROROROR5",
    dangerBass: "RRORRRO5",
    drums: "k.k.s.k.k.k.s.kh",
    dangerDrums: "k.hhs.hhkkhhs.ss",
    run: "3213213032132130",
    lead: { harmonics: HOLLOW, decay: 0.3, volume: 0.3 },
  },
};

const PITCHES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** Half steps above C. `name` may go on with an octave or the kind of chord. */
function pitchClass(name: string): number {
  const natural = PITCHES[name[0]!]!;
  return natural + (name[1] === "#" ? 1 : name[1] === "b" ? -1 : 0);
}

/** Hertz of a note, in half steps above C of octave 0. */
const hertz = (halfSteps: number) => 440 * 2 ** ((halfSteps - 57) / 12);

const EIGHTHS = 8;
const ATTACK = 0.006;
const RELEASE = 0.05;
/** How loud each layer is on average. The bounds add up to less than 1, so both together never distort. */
const CALM = { rms: 0.14, bound: 0.52 };
const DANGER = { rms: 0.13, bound: 0.45 };

const TABLE = 2048;

/** One wave. Harmonics too high for the sample rate are left out. */
function waveTable(harmonics: readonly number[], frequency: number, rate: number): Float32Array {
  const table = new Float32Array(TABLE);
  harmonics.forEach((strength, i) => {
    if (strength === 0 || frequency * (i + 1) > rate * 0.45) return;
    for (let at = 0; at < TABLE; at++) table[at]! += strength * Math.sin((2 * Math.PI * (i + 1) * at) / TABLE);
  });
  return table;
}

/** Adds sounds to one layer. Whatever goes past the end goes on at the start. */
class Layer {
  readonly samples: Float32Array<ArrayBuffer>;
  private readonly tables = new Map<string, Float32Array>();

  constructor(
    length: number,
    private readonly rate: number,
  ) {
    this.samples = new Float32Array(length);
  }

  /** `at` and `length` are in seconds. */
  note({ harmonics, decay, volume }: Voice, halfSteps: number, at: number, length: number): void {
    const { rate } = this;
    const frequency = hertz(halfSteps);
    const key = `${harmonics.join()} ${halfSteps}`;
    let table = this.tables.get(key);
    if (!table) this.tables.set(key, (table = waveTable(harmonics, frequency, rate)));
    const step = (frequency * TABLE) / rate;
    const fade = Math.exp(-1.1 / (decay * rate));
    const count = Math.round((length + RELEASE) * rate);
    let strength = volume;
    let phase = 0;
    this.add(at, count, (i) => {
      const whole = phase | 0;
      const low = table[whole]!;
      const value = low + (table[(whole + 1) % TABLE]! - low) * (phase - whole);
      phase = (phase + step) % TABLE;
      strength *= fade;
      return value * strength * Math.min(1, i / (ATTACK * rate), (count - i) / (RELEASE * rate));
    });
  }

  kick(at: number): void {
    let phase = 0;
    this.add(at, 0.22 * this.rate, (i) => {
      const seconds = i / this.rate;
      phase += (45 + 110 * Math.exp(-seconds * 35)) / this.rate;
      return 0.75 * Math.sin(2 * Math.PI * phase) * Math.exp(-seconds * 14) * (1 - seconds / 0.22);
    });
  }

  snare(at: number): void {
    const noise = noiseFrom(at * 1000);
    this.add(at, 0.16 * this.rate, (i) => {
      const seconds = i / this.rate;
      const body = Math.sin(2 * Math.PI * 190 * seconds) * 0.25 * Math.exp(-seconds * 30);
      return (body + noise() * 0.3 * Math.exp(-seconds * 22)) * Math.min(1, seconds / 0.001) * (1 - seconds / 0.16);
    });
  }

  hat(at: number): void {
    const noise = noiseFrom(at * 1000 + 1);
    let last = 0;
    this.add(at, 0.05 * this.rate, (i) => {
      const seconds = i / this.rate;
      const now = noise();
      // Only the high part of the noise.
      const high = now - last;
      last = now;
      return high * 0.09 * Math.exp(-seconds * 80) * Math.min(1, seconds / 0.001) * (1 - seconds / 0.05);
    });
  }

  /** Sets the average loudness and bends peaks, so that none goes past the bound. */
  finish({ rms, bound }: { rms: number; bound: number }): Float32Array<ArrayBuffer> {
    const { samples } = this;
    let power = 0;
    for (const value of samples) power += value * value;
    const scale = rms / Math.sqrt(power / samples.length);
    for (let i = 0; i < samples.length; i++) samples[i] = bound * Math.tanh((samples[i]! * scale) / bound);
    return samples;
  }

  private add(at: number, count: number, value: (i: number) => number): void {
    const { samples } = this;
    let place = Math.round(at * this.rate) % samples.length;
    for (let i = 0; i < count; i++) {
      samples[place]! += value(i);
      if (++place === samples.length) place = 0;
    }
  }
}

/** The same noise for the same start, from -1 to 1. */
function noiseFrom(start: number): () => number {
  let state = Math.round(start) | 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) | 0;
    return state / 2 ** 31;
  };
}

/** Takes a second or two, so not for the thread that draws. */
export function renderTrack(name: TrackName, rate: number): TrackSamples {
  const score = SCORES[name];
  const chords = score.chords.split(" ");
  const eighth = 30 / score.beatsPerMinute;
  const length = Math.round(chords.length * EIGHTHS * eighth * rate);
  const calm = new Layer(length, rate);
  const danger = new Layer(length, rate);
  /** Seconds at which a sixteenth starts, with every second eighth late. */
  const time = (sixteenth: number) => {
    const inPair = (sixteenth % 4) / 2;
    const late = inPair < 1 ? inPair * score.swing : (2 - inPair) * score.swing;
    return (sixteenth / 2 + late) * eighth;
  };

  chords.forEach((chordName, bar) => {
    const start = bar * EIGHTHS * 2;
    const root = pitchClass(chordName);
    const chord = [0, chordName.endsWith("m") ? 3 : 4, 7];
    for (const step of chord) calm.note(PAD, 48 + ((root + step) % 12), time(start), EIGHTHS * eighth);

    const bass = (layer: Layer, pattern: string) => {
      [...pattern].forEach((sign, i) => {
        const step = { R: 0, "5": 7, O: 12 }[sign];
        if (step !== undefined) layer.note(BASS, 24 + root + step, time(start + i * 2), eighth * 0.9);
      });
    };
    bass(calm, score.bass);
    bass(danger, score.dangerBass);

    const drums = (layer: Layer, pattern: string) => {
      [...pattern].forEach((sign, i) => {
        if (sign === "k") layer.kick(time(start + i));
        if (sign === "s") layer.snare(time(start + i));
        if (sign === "h") layer.hat(time(start + i));
      });
    };
    drums(calm, score.drums);
    drums(danger, score.dangerDrums);

    [...score.run].forEach((sign, i) => {
      if (sign === ".") return;
      const step = [...chord, 12][Number(sign)]!;
      danger.note(RUN, 60 + root + step, time(start + i), eighth * 0.45);
    });
  });

  const melody = score.melody.flatMap((bar) => bar.split(" "));
  if (melody.length !== chords.length * EIGHTHS) throw new Error(`The ${name} melody has ${melody.length} eighths`);
  melody.forEach((sign, i) => {
    if (sign === "." || sign === "-") return;
    let end = i + 1;
    while (melody[end] === "-") end++;
    const halfSteps = pitchClass(sign) + 12 * Number(sign.at(-1));
    const seconds = time(end * 2) - time(i * 2);
    calm.note(score.lead, halfSteps, time(i * 2), seconds * 0.95);
    // An echo, a beat and a half later.
    calm.note({ ...score.lead, volume: score.lead.volume * 0.25 }, halfSteps, time(i * 2 + 6), seconds * 0.95);
  });
  return { calm: calm.finish(CALM), danger: danger.finish(DANGER) };
}
