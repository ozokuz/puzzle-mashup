import { TRACKS, type TrackName } from "../shared/songLists";
import type { MusicSource } from "./assets";
import type { TrackSamples } from "./synthMusic";

/** An original track, made in a worker so that play goes on meanwhile. */
function synthTrack(name: TrackName): MusicSource {
  return async (context) => {
    const worker = new Worker("musicWorker.js", { type: "module" });
    try {
      const samples = await new Promise<TrackSamples>((done, fail) => {
        worker.onmessage = ({ data }: MessageEvent<TrackSamples>) => done(data);
        worker.onerror = (event) => fail(new Error(event.message));
        worker.postMessage({ name, rate: context.sampleRate });
      });
      const buffer = (layer: Float32Array<ArrayBuffer>) => {
        const made = context.createBuffer(1, layer.length, context.sampleRate);
        made.copyToChannel(layer, 0);
        return made;
      };
      return { base: buffer(samples.base), danger: buffer(samples.danger) };
    } finally {
      worker.terminate();
    }
  };
}

export const SYNTH_MUSIC = Object.fromEntries(TRACKS.map((name) => [name, synthTrack(name)])) as Record<TrackName, MusicSource>;

/**
 * A track from an audio file, to use in place of one above. Import the file to get its address:
 * `import march from "./files/march.ogg"`. A second file of the same length may hold what is added
 * in danger. Without it, the one file gets louder.
 */
export function fileTrack(base: string, danger?: string): MusicSource {
  return async (context) => {
    const load = async (address: string) => {
      const response = await fetch(address);
      if (!response.ok) throw new Error(`No audio file at ${address}`);
      return context.decodeAudioData(await response.arrayBuffer());
    };
    if (danger === undefined) return { base: await load(base) };
    const [baseBuffer, dangerBuffer] = await Promise.all([load(base), load(danger)]);
    return { base: baseBuffer, danger: dangerBuffer };
  };
}
