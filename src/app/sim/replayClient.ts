import type { RoundRecording } from "../../core/replay/recording";
import type { ReplayCommand, ReplayMessage, Speed } from "./replayProtocol";
import type { RoundPlay, SimFrame } from "./simProtocol";

export interface ReplayEvents {
  /** Another frame is on the screen. */
  onFrame(frame: SimFrame): void;
  /** Play has gone to where the latest `seek` wanted it. */
  onArrived(): void;
  /** `finish` is null if the round isn't decided on its last frame, although it was when it was played. */
  onEnded(finish: number[][] | null): void;
  onCrash(): void;
}

/** The UI's handle on one recorded round, which plays in a worker of its own. */
export class ReplayClient {
  private readonly worker = new Worker("replayWorker.js", { type: "module" });
  private latestSeek = 0;
  private listener: (frame: SimFrame) => void = () => {};

  constructor(
    private readonly recording: RoundRecording,
    private readonly people: readonly number[],
    { onFrame, onArrived, onEnded, onCrash }: ReplayEvents,
  ) {
    const crash = (message: string) => {
      console.error(`Replay crashed: ${message}`);
      onCrash();
    };
    this.worker.onerror = (event) => crash(event.message);
    this.worker.onmessage = ({ data }: MessageEvent<ReplayMessage>) => {
      if (data.type === "frame") {
        this.listener(data);
        onFrame(data);
      } else if (data.type === "arrived") {
        if (data.id === this.latestSeek) onArrived();
      } else if (data.type === "ended") onEnded(data.finish);
      else crash(data.message);
    };
  }

  setPlaying(isPlaying: boolean): void {
    this.send({ type: isPlaying ? "play" : "pause" });
  }

  setSpeed(speed: Speed): void {
    this.send({ type: "speed", speed });
  }

  seek(frame: number): void {
    this.send({ type: "seek", frame, id: ++this.latestSeek });
  }

  /** For the screen that shows live rounds. Nobody plays, so most of it does nothing. */
  readonly play: RoundPlay = {
    start: (onFrame) => {
      this.listener = onFrame;
      this.send({ type: "open", recording: this.recording, people: this.people });
    },
    showOthers: (seats) => this.send({ type: "showOthers", seats }),
    setButtons: () => {},
    chooseTarget: () => {},
    pause: () => {},
    resume: () => {},
    stop: () => this.worker.terminate(),
  };

  private send(command: ReplayCommand): void {
    this.worker.postMessage(command);
  }
}
