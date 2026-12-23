// Runs the match and its CPU players at 60 frames per second away from the UI thread.
import { createCpu, type CpuPlayer } from "../../core/cpu/cpuPlayer";
import type { MatchEvent } from "../../core/events";
import { createMatch, FRAMES_PER_SECOND, type Match } from "../../core/match";
import type { SimCommand, SimCrash, SimMessage } from "./simProtocol";

const FRAME_MS = 1000 / FRAMES_PER_SECOND;
/** After a stall longer than this, play continues from now instead of racing to catch up. */
const MAX_CATCH_UP_FRAMES = 6;

let match: Match | null = null;
/** One per seat. People's seats have none. */
let cpus: (CpuPlayer | null)[] = [];
let held: number[] = [];
/** Buttons pressed since the last frame, so a tap shorter than a frame still counts. */
let tapped: number[] = [];
/** Let go and pressed again since the last frame. The match sees them up for one frame, so the press counts. */
let repressed: number[] = [];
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
      const current = match;
      const buttons = held.map(
        (mask, seat) => cpus[seat]?.buttons(current.view(seat)) ?? (mask | tapped[seat]!) & ~repressed[seat]!,
      );
      tapped = repressed;
      repressed = held.map(() => 0);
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
      cpus = data.setup.seats.map(({ board }, seat) => {
        const level = data.cpus[seat] ?? null;
        return level === null ? null : createCpu(board, level, data.seed, seat);
      });
      held = data.setup.seats.map(() => 0);
      tapped = [...held];
      repressed = [...held];
      recorded = [];
      paused = false;
      nextFrameAt = performance.now();
      sendFrame(match, []);
      run();
      break;
    case "buttons": {
      const pressed = data.held & ~(held[data.seat] ?? 0);
      tapped[data.seat] = (tapped[data.seat] ?? 0) | pressed;
      repressed[data.seat] = (repressed[data.seat] ?? 0) | (pressed & (recorded.at(-1)?.[data.seat] ?? 0));
      held[data.seat] = data.held;
      break;
    }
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
