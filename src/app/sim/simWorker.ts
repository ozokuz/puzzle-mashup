// Runs the match and its CPU players at 60 frames per second away from the UI thread.
import { createSeatCpu, type Cpu } from "../../core/cpu/cpuPlayer";
import type { MatchEvent } from "../../core/events";
import { createMatch, type Match } from "../../core/match";
import { activeBoard, boardsOf } from "../../core/swap";
import type { TargetingChoice, TargetingInput } from "../../core/targeting";
import { FrameClock } from "./frameClock";
import { SeatButtons } from "./heldButtons";
import type { SimCommand, SimCrash, SimFrame, SimMessage } from "./simProtocol";

let match: Match | null = null;
/** One per seat. People's seats have none. */
let cpus: (Cpu | null)[] = [];
let held: SeatButtons[] = [];
/** Whose other boards are on the screen. Null until the screen has said so. */
let othersShown: ReadonlySet<number> | null = null;
let recorded: number[][] = [];
/** What people chose since the last frame, by seat. The newest counts. */
let chosen = new Map<number, TargetingChoice>();
let recordedChoices: TargetingInput[] = [];

function send(message: SimMessage): void {
  postMessage(message);
}

function sendFrame(current: Match, events: MatchEvent[]): void {
  send({ type: "frame", frame: current.roundFrame, phase: current.phase, views: current.views((seat) => othersShown?.has(seat) ?? true), events, ...targetingOf(current) });
}

/** Alone and between two players there is nothing to choose. */
function targetingOf(current: Match): Pick<SimFrame, "targeting"> {
  if (current.setup.seats.length <= 2) return {};
  const { targets, choices } = current;
  return { targeting: { targets, choices, attackers: cpus.map((cpu, seat) => (cpu ? [] : current.attackers(seat))) } };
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
      const buttons = held.map((own, seat) => cpus[seat]?.buttons(current.view(seat)) ?? own.next(activeOf(current, seat)));
      const targeting = [...chosen].map(([seat, choice]): TargetingInput => ({ seat, frame: current.roundFrame, choice }));
      chosen.clear();
      recorded.push(buttons);
      recordedChoices.push(...targeting);
      events.push(...current.step(buttons, [], targeting));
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

onmessage = ({ data }: MessageEvent<SimCommand>) => {
  switch (data.type) {
    case "start":
      match = createMatch(data.setup, data.seed);
      cpus = data.setup.seats.map((setup, seat) => {
        const level = data.cpus[seat] ?? null;
        return level === null ? null : createSeatCpu(setup, level, data.seed, seat);
      });
      held = data.setup.seats.map((seat) => new SeatButtons(boardsOf(seat).length));
      othersShown = null;
      recorded = [];
      chosen = new Map();
      recordedChoices = [];
      sendFrame(match, []);
      clock.start();
      break;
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
