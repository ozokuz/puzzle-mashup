import type { SoundName, SoundSource } from "./assets";

interface Tone {
  wave?: OscillatorType;
  from: number;
  to?: number;
  /** Seconds after the sound starts. */
  at?: number;
  length: number;
  volume: number;
}

function tone(context: BaseAudioContext, output: AudioNode, t: Tone, pitch: number): void {
  const start = context.currentTime + (t.at ?? 0);
  const end = start + t.length;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = t.wave ?? "triangle";
  oscillator.frequency.setValueAtTime(t.from * pitch, start);
  oscillator.frequency.exponentialRampToValueAtTime((t.to ?? t.from) * pitch, end);
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(t.volume, start + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);
  oscillator.connect(gain).connect(output);
  oscillator.start(start);
  oscillator.stop(end);
}

const SEMITONE = 2 ** (1 / 12);
const HIGHEST_STEP = 12;

/** Tones played together. The pitch rises a semitone per level. */
function tones(...list: Tone[]): SoundSource {
  return (context, output, level) => {
    const pitch = SEMITONE ** Math.min(level, HIGHEST_STEP);
    for (const t of list) tone(context, output, t, pitch);
  };
}

/** Notes one after another. */
function run(notes: number[], gap: number, length: number, volume: number, wave: OscillatorType = "triangle"): SoundSource {
  return tones(...notes.map((from, i) => ({ from, at: i * gap, length, volume, wave })));
}

export const SYNTH_SOUNDS: Record<SoundName, SoundSource> = {
  move: tones({ from: 420, length: 0.035, volume: 0.12 }),
  rotate: tones({ from: 520, to: 700, length: 0.05, volume: 0.16 }),
  hold: tones({ from: 660, to: 330, length: 0.11, volume: 0.22 }),
  hardDrop: tones(
    { wave: "square", from: 170, to: 50, length: 0.09, volume: 0.2 },
    { from: 90, to: 40, length: 0.14, volume: 0.5 },
  ),
  lock: tones({ from: 210, to: 110, length: 0.07, volume: 0.3 }),
  swap: tones({ wave: "square", from: 300, to: 480, length: 0.045, volume: 0.1 }),
  gameSwap: tones(
    { from: 294, to: 1175, length: 0.2, volume: 0.24 },
    { from: 1175, at: 0.14, length: 0.22, volume: 0.2 },
  ),
  swapWarning: tones({ from: 880, length: 0.09, volume: 0.24 }),
  clear: run([523, 659, 784], 0.045, 0.16, 0.25),
  bigClear: run([523, 659, 784, 1047, 1319], 0.05, 0.26, 0.28, "sawtooth"),
  perfectClear: run([523, 659, 784, 1047, 1319, 1568, 2093], 0.07, 0.4, 0.28),
  garbage: tones({ wave: "sawtooth", from: 120, to: 55, length: 0.22, volume: 0.25 }),
  raise: tones({ from: 130, to: 260, length: 0.12, volume: 0.25 }),
  topOut: run([392, 330, 262, 196], 0.13, 0.3, 0.3),
  menuMove: tones({ from: 600, length: 0.035, volume: 0.12 }),
  menuConfirm: run([600, 900], 0.05, 0.09, 0.18),
};
