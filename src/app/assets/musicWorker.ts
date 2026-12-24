import type { TrackName } from "../shared/songLists";
import { renderTrack } from "./synthMusic";

/** Renders one track beside play. */
self.onmessage = ({ data }: MessageEvent<{ name: TrackName; rate: number }>) => {
  const samples = renderTrack(data.name, data.rate);
  postMessage(samples, { transfer: [samples.calm.buffer, samples.danger.buffer] });
};
