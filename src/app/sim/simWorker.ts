// Runs the match at 60 frames per second away from the UI thread.
import type { MatchEvent } from "../../core/events";
import { createMatch, FRAMES_PER_SECOND, type Match } from "../../core/match";
import type { SimCommand, SimCrash, SimMessage } from "./simProtocol";

const FRAME_MS = 1000 / FRAMES_PER_SECOND;
/** After a stall longer than this, play continues from now instead of racing to catch up. */
const MAX_CATCH_UP_FRAMES = 6;

let match: Match | null = null;
let held: number[] = [];
/** Buttons pressed since the last frame, so a tap shorter than a frame still counts. */
let tapped: number[] = [];
let recorded: number[][] = [];
let paused = false;
let nextFrameAt = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

function send(message: SimMessage): void {
  postMessage(message);
}

function sendFrame(current: Match, events: MatchEvent[]): void {
  send({ type: "frame", frame: current.roundFrame, phase: current.phase, views: current.views(), events });
}

function run(): void {
  clearTimeout(timer);
  if (!match || paused) return;
  const now = performance.now();
  if (now - nextFrameAt > MAX_CATCH_UP_FRAMES * FRAME_MS) nextFrameAt = now;
  const events: MatchEvent[] = [];
  let stepped = false;
  try {
    while (nextFrameAt <= now && match.phase === "playing") {
      const buttons = held.map((mask, seat) => mask | tapped[seat]!);
      tapped.fill(0);
      recorded.push(buttons);
      events.push(...match.step(buttons));
      nextFrameAt += FRAME_MS;
      stepped = true;
    }
    if (stepped) sendFrame(match, events);
  } catch (error) {
    const recording: SimCrash["recording"] = { setup: match.setup, seed: match.seed, buttons: recorded, garbage: [] };
    match = null;
    send({ type: "crash", message: String(error), recording });
    return;
  }
  if (match.phase === "playing") timer = setTimeout(run, nextFrameAt - performance.now());
}

onmessage = ({ data }: MessageEvent<SimCommand>) => {
  switch (data.type) {
    case "start":
      match = createMatch(data.setup, data.seed);
      held = data.setup.seats.map(() => 0);
      tapped = [...held];
      recorded = [];
      paused = false;
      nextFrameAt = performance.now();
      sendFrame(match, []);
      run();
      break;
    case "buttons":
      tapped[data.seat] = (tapped[data.seat] ?? 0) | (data.held & ~(held[data.seat] ?? 0));
      held[data.seat] = data.held;
      break;
    case "pause":
      paused = true;
      clearTimeout(timer);
      break;
    case "resume":
      paused = false;
      nextFrameAt = performance.now();
      run();
      break;
    case "stop":
      match = null;
      clearTimeout(timer);
      break;
  }
};
