import type { GameMode } from "../../core/gameModes";
import { renderTrack } from "./synthMusic";

/** Renders one track beside play. */
self.onmessage = ({ data }: MessageEvent<{ gameMode: GameMode; rate: number }>) => {
  const samples = renderTrack(data.gameMode, data.rate);
  postMessage(samples, { transfer: [samples.calm.buffer, samples.danger.buffer] });
};
