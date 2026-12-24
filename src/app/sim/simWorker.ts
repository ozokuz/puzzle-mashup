// Runs the match and its CPU players at 60 frames per second away from the UI thread.
import type { CpuPlayer } from "../../core/cpu/cpuPlayer";
import { CpuThreads, createCpus } from "../../core/cpu/cpuThreads";
import type { BoardView } from "../../core/boardView";
import type { MatchEvent } from "../../core/events";
import { createMatch, type Match } from "../../core/match";
import { startCpuThreads } from "./cpuThreads";
import type { TargetingChoice, TargetingInput } from "../../core/targeting";
import { FrameClock } from "./frameClock";
import { HeldButtons } from "./heldButtons";
import type { SimCommand, SimCrash, SimFrame, SimMessage } from "./simProtocol";

/** The longest that a round waits for the threads of its CPUs to warm up. Later it starts without them. */
const WARM_UP_MS = 1500;

let match: Match | null = null;
/** The boards after the last frame, which is what the CPUs see too. */
let views: BoardView[] = [];
let paused = false;
/** One per seat. People's seats have none. */
let cpus: (CpuPlayer | null)[] = [];
/** Started once there are CPUs, and kept. */
let threads: CpuThreads | undefined;
let held: HeldButtons[] = [];
let recorded: number[][] = [];
/** What people chose since the last frame, by seat. The newest counts. */
let chosen = new Map<number, TargetingChoice>();
let recordedChoices: TargetingInput[] = [];

function send(message: SimMessage): void {
  postMessage(message);
}

function sendFrame(current: Match, events: MatchEvent[]): void {
  send({ type: "frame", frame: current.roundFrame, phase: current.phase, views, events, ...targetingOf(current) });
}

/** Alone and between two players there is nothing to choose. */
function targetingOf(current: Match): Pick<SimFrame, "targeting"> {
  if (current.setup.seats.length <= 2) return {};
  const { targets, choices } = current;
  return { targeting: { targets, choices, attackers: cpus.map((cpu, seat) => (cpu ? [] : current.attackers(seat))) } };
}

const clock = new FrameClock((due) => {
  if (!match) return;
  const current = match;
  const events: MatchEvent[] = [];
  try {
    for (let i = 0; i < due && current.phase === "playing"; i++) {
      const buttons = held.map((own, seat) => cpus[seat]?.buttons(views[seat]!) ?? own.next());
      const targeting = [...chosen].map(([seat, choice]): TargetingInput => ({ seat, frame: current.roundFrame, choice }));
      chosen.clear();
      recorded.push(buttons);
      recordedChoices.push(...targeting);
      events.push(...current.step(buttons, [], targeting));
      views = current.views();
    }
    sendFrame(current, events);
  } catch (error) {
    const recording: SimCrash["recording"] = { setup: current.setup, seed: current.seed, buttons: recorded, garbage: [], targeting: recordedChoices };
    match = null;
    clock.stop();
    send({ type: "crash", message: String(error), recording });
    return;
  }
  if (current.phase !== "playing") clock.stop();
});

function cpuThreads(): CpuThreads {
  return (threads ??= new CpuThreads(startCpuThreads()));
}

/** Starts the clock, unless something else has happened by then. */
function begin(started: Match): void {
  if (match === started && !paused) clock.start();
}

onmessage = ({ data }: MessageEvent<SimCommand>) => {
  switch (data.type) {
    case "prepareCpus":
      cpuThreads();
      break;
    case "start": {
      clock.stop();
      match = createMatch(data.setup, data.seed);
      const started = match;
      const hasCpus = data.cpus.some((level) => level !== null);
      cpus = createCpus(data.setup, data.cpus, data.seed, hasCpus ? cpuThreads() : undefined);
      views = match.views();
      paused = false;
      held = data.setup.seats.map(() => new HeldButtons());
      recorded = [];
      chosen = new Map();
      recordedChoices = [];
      sendFrame(match, []);
      if (!hasCpus) clock.start();
      else void Promise.race([cpuThreads().ready, new Promise((late) => setTimeout(late, WARM_UP_MS))]).then(() => begin(started));
      break;
    }
    case "buttons":
      held[data.seat]?.set(data.held);
      break;
    case "target":
      if (match) chosen.set(data.seat, data.choice);
      break;
    case "pause":
      paused = true;
      clock.stop();
      break;
    case "resume":
      paused = false;
      if (match?.phase === "playing") clock.start();
      break;
    case "stop":
      match = null;
      clock.stop();
      break;
  }
};
