import type { GameMode } from "../../core/gameModes";
import type { MusicSource } from "./assets";
import type { TrackSamples } from "./synthMusic";

/** The original track of a game, made in a worker so that play goes on meanwhile. */
function synthTrack(gameMode: GameMode): MusicSource {
  return async (context) => {
    const worker = new Worker("musicWorker.js", { type: "module" });
    try {
      const samples = await new Promise<TrackSamples>((done, fail) => {
        worker.onmessage = ({ data }: MessageEvent<TrackSamples>) => done(data);
        worker.onerror = (event) => fail(new Error(event.message));
        worker.postMessage({ gameMode, rate: context.sampleRate });
      });
      const buffer = (layer: Float32Array<ArrayBuffer>) => {
        const made = context.createBuffer(1, layer.length, context.sampleRate);
        made.copyToChannel(layer, 0);
        return made;
      };
      return { calm: buffer(samples.calm), danger: buffer(samples.danger) };
    } finally {
      worker.terminate();
    }
  };
}

export const SYNTH_MUSIC: Record<GameMode, MusicSource> = {
  tetra: synthTrack("tetra"),
  blob: synthTrack("blob"),
  capsule: synthTrack("capsule"),
  panel: synthTrack("panel"),
};

/**
 * A track from an audio file, to use in place of one above. Import the file to get its address:
 * `import tetra from "./files/tetra.ogg"`. A second file of the same length may hold what is added
 * in danger. Without it, the one file gets louder.
 */
export function fileTrack(calm: string, danger?: string): MusicSource {
  return async (context) => {
    const load = async (address: string) => {
      const response = await fetch(address);
      if (!response.ok) throw new Error(`No audio file at ${address}`);
      return context.decodeAudioData(await response.arrayBuffer());
    };
    if (danger === undefined) return { calm: await load(calm) };
    const [calmBuffer, dangerBuffer] = await Promise.all([load(calm), load(danger)]);
    return { calm: calmBuffer, danger: dangerBuffer };
  };
}
