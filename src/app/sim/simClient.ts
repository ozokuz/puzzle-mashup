import type { CpuLevel } from "../../core/cpu/levels";
import type { MatchSetup } from "../../core/match";
import type { SimCommand, SimFrame, SimMessage } from "./simProtocol";

/** The UI's handle on the simulation worker. */
export class SimClient {
  private readonly worker = new Worker("simWorker.js", { type: "module" });
  private listener: ((frame: SimFrame) => void) | null = null;

  constructor() {
    this.worker.onmessage = ({ data }: MessageEvent<SimMessage>) => {
      if (data.type === "crash") console.error(`Simulation crashed: ${data.message}`, JSON.stringify(data.recording));
      else this.listener?.(data);
    };
    this.worker.onerror = (event) => console.error(`Simulation worker failed: ${event.message}`);
  }

  start(setup: MatchSetup, seed: number, cpus: readonly (CpuLevel | null)[], listener: (frame: SimFrame) => void): void {
    this.listener = listener;
    this.send({ type: "start", setup, seed, cpus });
  }

  setButtons(seat: number, held: number): void {
    this.send({ type: "buttons", seat, held });
  }

  pause(): void {
    this.send({ type: "pause" });
  }

  resume(): void {
    this.send({ type: "resume" });
  }

  stop(): void {
    this.listener = null;
    this.send({ type: "stop" });
  }

  private send(command: SimCommand): void {
    this.worker.postMessage(command);
  }
}
