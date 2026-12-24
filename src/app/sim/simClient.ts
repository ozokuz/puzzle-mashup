import type { CpuLevel } from "../../core/cpu/levels";
import type { MatchSetup } from "../../core/match";
import type { RoundPause, RoundPlay, SimCommand, SimFrame, SimMessage } from "./simProtocol";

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

  /** Call it when a CPU gets a seat, so that its round starts at once. */
  prepareCpus(): void {
    this.send({ type: "prepareCpus" });
  }

  /** A round with everyone at this computer. `cpus` has a CPU's level or null per seat. */
  round(setup: MatchSetup, seed: number, cpus: readonly (CpuLevel | null)[]): RoundPlay {
    let onPaused = (_pause: RoundPause | null) => {};
    return {
      start: (onFrame, paused) => {
        this.listener = onFrame;
        onPaused = paused;
        this.send({ type: "start", setup, seed, cpus });
      },
      setButtons: (seat, held) => this.send({ type: "buttons", seat, held }),
      showOthers: (seats) => this.send({ type: "showOthers", seats }),
      chooseTarget: (seat, choice) => this.send({ type: "target", seat, choice }),
      pause: () => {
        this.send({ type: "pause" });
        onPaused({ title: "Paused", note: "", canResume: true, countdown: null });
      },
      resume: () => {
        onPaused(null);
        this.send({ type: "resume" });
      },
      stop: () => {
        this.listener = null;
        this.send({ type: "stop" });
      },
    };
  }

  private send(command: SimCommand): void {
    this.worker.postMessage(command);
  }
}
