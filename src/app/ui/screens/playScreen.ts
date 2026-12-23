import type { CpuLevel } from "../../../core/cpu/levels";
import type { MatchSetup } from "../../../core/match";
import type { App } from "../../app";
import type { Press } from "../../input/device";
import { escapeMayPause, heldOn, isPausePress, type SeatControls } from "../../input/seatControls";
import type { SimFrame } from "../../sim/simProtocol";
import { playMatchSounds } from "../../sound/matchSounds";
import { el } from "../dom";
import { Notices } from "../notices";
import type { Screen } from "../screen";
import { pauseScreen } from "./pauseScreen";

/** How long the finished board stays in view before anything covers it. */
const RESULTS_DELAY_MS = 900;

/** Counted over every seat. */
export interface RoundSummary {
  frames: number;
  lines: number;
  pieces: number;
  /** Blob only. */
  points: number;
  longestChain: number;
}

export interface RoundPlan {
  setup: MatchSetup;
  seed: number;
  /** One per seat: a CPU's level, or null for a person. */
  cpus: readonly (CpuLevel | null)[];
  /** One per seat, though a CPU's seat ignores them. Asked again each time, because profiles can change while the round is paused. */
  controls(): readonly SeatControls[];
  /** Shown in a strip above the boards, one per seat. */
  captions?: readonly HTMLElement[];
  mayPause(seat: number): boolean;
  /** Called a moment after the round ends. */
  onOver(winners: readonly number[], summary: RoundSummary): void;
}

/** Plays one round. The boards are on the canvas below, so this screen has little content of its own. */
export function playScreen(app: App, { setup, seed, cpus, controls, captions, mayPause, onOver }: RoundPlan): Screen {
  const notices = new Notices();
  const summary: RoundSummary = { frames: 0, lines: 0, pieces: 0, points: 0, longestChain: 0 };
  let overTimer: ReturnType<typeof setTimeout> | undefined;
  let over = false;

  const people = cpus.flatMap((level, seat) => (level === null ? [seat] : []));
  // Whoever watches two CPUs can pause with either player's inputs.
  const pausers = people.length > 0 ? people : cpus.map((_, seat) => seat);
  const pauseControls = () => {
    const all = controls();
    return pausers.map((seat) => all[seat]!);
  };
  const pauserMay = (index: number) => people.length === 0 || mayPause(pausers[index]!);

  const sendButtons = () => {
    const all = controls();
    for (const seat of people) app.sim.setButtons(seat, heldOn(all[seat]!));
  };
  const isPause = (press: Press) => pauseControls().some((own, i) => pauserMay(i) && isPausePress(own, press));

  const pause = () => {
    if (over) return;
    app.sim.pause();
    app.screens.push(
      pauseScreen(app, isPause, () => {
        app.screens.pop();
        sendButtons();
        app.sim.resume();
      }),
    );
  };

  const onFrame = (frame: SimFrame) => {
    app.views = frame.views;
    notices.add(frame.events, frame.frame);
    app.notices = notices.at(frame.frame, frame.views.length);
    playMatchSounds(app.sounds, frame.events);
    summary.frames = frame.frame;
    for (const event of frame.events) {
      if (event.type === "pieceLocked") summary.pieces++;
      if (event.type === "linesCleared") summary.lines += event.lines;
      if (event.type === "blobsPopped") {
        summary.points += event.points;
        summary.longestChain = Math.max(summary.longestChain, event.chain);
      }
      if (event.type === "roundOver") {
        over = true;
        overTimer = setTimeout(() => onOver(event.winners, summary), RESULTS_DELAY_MS);
      }
    }
  };

  return {
    element: el(
      "section",
      { class: "screen play", "data-screen": "play" },
      ...(captions ? [el("div", { class: "captions" }, ...captions)] : []),
    ),
    onOpen: () => app.sim.start(setup, seed, cpus, onFrame),
    onNav: () => {}, // menu commands share buttons with play, such as a controller's B
    onPress: (press) => {
      if (press.input === "Escape" ? escapeMayPause(pauseControls(), pauserMay) : isPause(press)) pause();
    },
    onHeldChanged: sendButtons,
    onClose: () => {
      clearTimeout(overTimer);
      app.sim.stop();
      app.views = [];
      app.notices = [];
    },
  };
}
