// Runs the match and its CPU players at 60 frames per second away from the UI thread.
import type { Cpu } from "../../core/cpu/cpuPlayer";
import { CpuThreads, createCpus } from "../../core/cpu/cpuThreads";
import type { BoardView } from "../../core/boardView";
import type { MatchEvent } from "../../core/events";
import { createMatch, type Match } from "../../core/match";
import { finishingGroups } from "../../core/referee";
import { RoundRecorder } from "../../core/replay/recording";
import { activeBoard, boardsOf } from "../../core/swap";
import { startCpuThreads, warmedUp } from "./cpuThreads";
import type { TargetingChoice, TargetingInput } from "../../core/targeting";
import { FrameClock } from "./frameClock";
import { SeatButtons } from "./heldButtons";
import { frameOf, viewsOf } from "./matchFrame";
import type { SimCommand, SimMessage } from "./simProtocol";

let match: Match | null = null;
/** The boards after the last frame, which is what the CPUs see too. */
let views: BoardView[] = [];
let paused = false;
/** One per seat. People's seats have none. */
let cpus: (Cpu | null)[] = [];
/** Whose other boards are on the screen. Null until the screen has said so. */
let othersShown: ReadonlySet<number> | null = null;
/** Started once there are CPUs, and kept. */
let threads: CpuThreads | undefined;
let held: SeatButtons[] = [];
let recorder: RoundRecorder;
/** What people chose since the last frame, by seat. The newest counts. */
let chosen = new Map<number, TargetingChoice>();

function send(message: SimMessage): void {
  postMessage(message);
}

function sendFrame(current: Match, events: MatchEvent[]): void {
  send(frameOf(current, views, events, (seat) => !cpus[seat]));
}

/** The board that a seat plays on the coming frame. */
function activeOf({ setup, roundFrame }: Match, seat: number): number {
  return activeBoard(setup.swapFrames, boardsOf(setup.seats[seat]!).length, roundFrame);
}

const clock = new FrameClock((due) => {
  if (!match) return;
  const current = match;
  const events: MatchEvent[] = [];
  try {
    for (let i = 0; i < due && current.phase === "playing"; i++) {
      const buttons = held.map((own, seat) => cpus[seat]?.buttons(views[seat]!) ?? own.next(activeOf(current, seat)));
      const targeting = [...chosen].map(([seat, choice]): TargetingInput => ({ seat, frame: current.roundFrame, choice }));
      chosen.clear();
      buttons.forEach((mask, seat) => recorder.play(seat, mask));
      targeting.forEach((input) => recorder.target(input));
      events.push(...current.step(buttons, [], targeting));
      views = viewsOf(current, othersShown);
    }
    if (current.phase !== "playing") send({ type: "recorded", recording: recorder.finish(current.roundFrame), finish: finishingGroups(current.winners, current.eliminations) });
    sendFrame(current, events);
  } catch (error) {
    match = null;
    clock.stop();
    send({ type: "crash", message: String(error), recording: recorder.finish(current.roundFrame + 1) });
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
      cpus = createCpus(data.setup, data.cpus, data.seed, { match: data.match, ...(hasCpus && { threads: cpuThreads() }) });
      othersShown = null;
      views = viewsOf(match, othersShown);
      paused = false;
      held = data.setup.seats.map((seat) => new SeatButtons(boardsOf(seat).length));
      recorder = new RoundRecorder(data.setup, data.seed);
      chosen = new Map();
      sendFrame(match, []);
      if (!hasCpus) clock.start();
      else void warmedUp(cpuThreads()).then(() => begin(started));
      break;
    }
    case "buttons":
      held[data.seat]?.set(data.held);
      break;
    case "showOthers":
      othersShown = new Set(data.seats);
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
