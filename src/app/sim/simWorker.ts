// Runs the match and its CPU players at 60 frames per second away from the UI thread.
import type { CpuPlayer } from "../../core/cpu/cpuPlayer";
import { CpuThreads, createCpus } from "../../core/cpu/cpuThreads";
import type { MatchEvent } from "../../core/events";
import { createMatch, type Match } from "../../core/match";
import { startCpuThreads } from "./cpuThreads";
import { FrameClock } from "./frameClock";
import { HeldButtons } from "./heldButtons";
import type { SimCommand, SimCrash, SimMessage } from "./simProtocol";

let match: Match | null = null;
/** One per seat. People's seats have none. */
let cpus: (CpuPlayer | null)[] = [];
/** Started for the first round with a CPU, and kept. */
let threads: CpuThreads | undefined;
let held: HeldButtons[] = [];
let recorded: number[][] = [];

function send(message: SimMessage): void {
  postMessage(message);
}

function sendFrame(current: Match, events: MatchEvent[]): void {
  send({ type: "frame", frame: current.roundFrame, phase: current.phase, views: current.views(), events });
}

const clock = new FrameClock((due) => {
  if (!match) return;
  const current = match;
  const events: MatchEvent[] = [];
  try {
    for (let i = 0; i < due && current.phase === "playing"; i++) {
      const buttons = held.map((own, seat) => cpus[seat]?.buttons(current.view(seat)) ?? own.next());
      recorded.push(buttons);
      events.push(...current.step(buttons));
    }
    sendFrame(current, events);
  } catch (error) {
    const recording: SimCrash["recording"] = { setup: current.setup, seed: current.seed, buttons: recorded, garbage: [] };
    match = null;
    clock.stop();
    send({ type: "crash", message: String(error), recording });
    return;
  }
  if (current.phase !== "playing") clock.stop();
});

onmessage = ({ data }: MessageEvent<SimCommand>) => {
  switch (data.type) {
    case "start":
      match = createMatch(data.setup, data.seed);
      if (data.cpus.some((level) => level !== null)) threads ??= new CpuThreads(startCpuThreads());
      cpus = createCpus(data.setup, data.cpus, data.seed, threads);
      held = data.setup.seats.map(() => new HeldButtons());
      recorded = [];
      sendFrame(match, []);
      clock.start();
      break;
    case "buttons":
      held[data.seat]?.set(data.held);
      break;
    case "pause":
      clock.stop();
      break;
    case "resume":
      if (match?.phase === "playing") clock.start();
      break;
    case "stop":
      match = null;
      clock.stop();
      break;
  }
};
