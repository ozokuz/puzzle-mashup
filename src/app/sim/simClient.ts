import type { RoundOfMatch } from "../../core/cpu/cpuThreads";
import type { CpuLevel } from "../../core/cpu/levels";
import type { MatchSetup } from "../../core/match";
import type { RoundRecording } from "../../core/replay/recording";
import type { RoundPause, RoundPlay, SimCommand, SimFrame, SimMessage } from "./simProtocol";

/** The UI's handle on the simulation worker. */
export class SimClient {
  private readonly worker = new Worker("simWorker.js", { type: "module" });
  private listener: ((frame: SimFrame) => void) | null = null;

  private onRecorded: (recording: RoundRecording, finish: number[][]) => void = () => {};

  constructor() {
    this.worker.onmessage = ({ data }: MessageEvent<SimMessage>) => {
      if (data.type === "crash") console.error(`Simulation crashed: ${data.message}`, JSON.stringify(data.recording));
      else if (data.type === "recorded") this.onRecorded(data.recording, data.finish);
      else this.listener?.(data);
    };
    this.worker.onerror = (event) => console.error(`Simulation worker failed: ${event.message}`);
  }

  /** Call it when a CPU gets a seat, so that its round starts at once. */
  prepareCpus(): void {
    this.send({ type: "prepareCpus" });
  }

  /**
   * A round of `match` with everyone at this computer. `cpus` has a CPU's level or null per seat. `onRecorded` is called as soon as the
   * round is decided, even if its screen closes at that moment.
   */
  round(setup: MatchSetup, seed: number, match: RoundOfMatch, cpus: readonly (CpuLevel | null)[], onRecorded: (recording: RoundRecording, finish: number[][]) => void): RoundPlay {
    let onPaused = (_pause: RoundPause | null) => {};
    return {
      start: (onFrame, paused) => {
        this.listener = onFrame;
        onPaused = paused;
        this.onRecorded = onRecorded;
        this.send({ type: "start", setup, seed, match, cpus });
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
