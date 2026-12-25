// Plays a recorded round again, away from the UI thread.
import type { MatchEvent } from "../../core/events";
import { finishingGroups } from "../../core/referee";
import { ReplayRound } from "../../core/replay/replayRound";
import { FrameClock } from "./frameClock";
import type { ReplayCommand, ReplayMessage } from "./replayProtocol";

/** A long way to another frame is made in parts, so that a newer wish or a pause is heard in between. */
const SEEK_MS = 12;
const SEEK_FRAMES = 5;
/** The states ahead are saved in parts that leave time to play. */
const EXPLORE_MS = 4;

let round: ReplayRound;
let people: readonly number[] = [];
let othersShown: ReadonlySet<number> | null = null;
let isPlaying = false;
let speed = 1;
/** Frames that are due, but not a whole one yet. */
let due = 0;
let seeking: { frame: number; id: number } | null = null;

function send(message: ReplayMessage): void {
  postMessage(message);
}

function guarded(run: () => void): void {
  try {
    run();
  } catch (error) {
    clock.stop();
    send({ type: "crash", message: error instanceof Error ? (error.stack ?? error.message) : String(error) });
  }
}

function sendFrame(events: MatchEvent[], jumped: boolean): void {
  const { match } = round;
  const { targets, choices } = match;
  const seats = match.setup.seats.map((_, seat) => seat);
  send({
    type: "frame", frame: round.frame, phase: match.phase, events, jumped,
    views: match.views((seat) => othersShown?.has(seat) ?? true),
    stats: seats.map((seat) => (people.includes(seat) ? match.stats(seat) : null)),
    ...(seats.length > 2 && { targeting: { targets, choices, attackers: seats.map((seat) => (people.includes(seat) ? match.attackers(seat) : [])) } }),
  });
  if (round.isOver) send({ type: "ended", finish: round.isComplete ? finishingGroups(match.winners, match.eliminations) : null });
}

const clock = new FrameClock((ticks) =>
  guarded(() => {
    due += ticks * speed;
    const events: MatchEvent[] = [];
    if (due < 1) return;
    for (; due >= 1 && !round.isOver; due--) events.push(...round.step());
    if (round.isOver) clock.stop();
    sendFrame(events, false);
  }),
);

/** Plays on, if that is what it was doing and there is something left. */
function goOn(): void {
  due = 0;
  if (isPlaying && !seeking && !round.isOver) clock.start();
  else clock.stop();
}

function seek(): void {
  if (!seeking) return;
  const until = performance.now() + SEEK_MS;
  let isThere = false;
  while (!isThere && performance.now() < until) isThere = round.seek(seeking.frame, SEEK_FRAMES);
  if (!isThere) return void setTimeout(() => guarded(seek));
  const { id } = seeking;
  seeking = null;
  sendFrame([], true);
  send({ type: "arrived", id });
  goOn();
}

function explore(): void {
  const until = performance.now() + EXPLORE_MS;
  let isMore = true;
  while (isMore && performance.now() < until) isMore = round.explore(SEEK_FRAMES);
  if (isMore) setTimeout(() => guarded(explore), EXPLORE_MS);
}

onmessage = ({ data }: MessageEvent<ReplayCommand>) =>
  guarded(() => {
    switch (data.type) {
      case "open":
        round = new ReplayRound(data.recording);
        people = data.people;
        sendFrame([], true);
        explore();
        break;
      case "play":
      case "pause":
        isPlaying = data.type === "play";
        goOn();
        break;
      case "speed":
        speed = data.speed;
        break;
      case "seek": {
        const isNew = seeking === null;
        seeking = data;
        clock.stop();
        if (isNew) seek();
        break;
      }
      case "showOthers":
        othersShown = new Set(data.seats);
        // A paused round sends nothing by itself.
        if (!isPlaying) sendFrame([], true);
        break;
    }
  });
