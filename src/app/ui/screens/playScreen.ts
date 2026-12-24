import type { App } from "../../app";
import type { Press } from "../../input/device";
import { escapeMayPause, heldOn, isPausePress, type SeatControls } from "../../input/seatControls";
import type { RoundPlay, SimFrame } from "../../sim/simProtocol";
import { playMatchSounds } from "../../sound/matchSounds";
import { musicMood } from "../../sound/musicMood";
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
  /** Blob and Panel. */
  longestChain: number;
  /** Capsule only. */
  viruses: number;
  /** Panel only. */
  panels: number;
  swaps: number;
}

export interface RoundPlan {
  play: RoundPlay;
  /** The seats that people at this computer play. */
  people: readonly number[];
  /** The seats whose pause input counts here. It works even if a CPU plays there. */
  pausers: readonly number[];
  /** One per seat, though only people's and pausers' matter. Asked again each time, because profiles can change while the round is paused. */
  controls(): readonly SeatControls[];
  /** Shown in a strip above the boards, one per seat. */
  captions?: readonly HTMLElement[];
  mayPause(seat: number): boolean;
  /** What the pause screen says when this seat pauses. Left out, just that the game is paused. */
  pausedBy?(seat: number): string;
  /** The pause screen's way out. */
  quitLabel?: string;
  /** Called a moment after the round ends. */
  onOver(winners: readonly number[], summary: RoundSummary): void;
}

/** Plays one round. The boards are on the canvas below, so this screen has little content of its own. */
export function playScreen(app: App, { play, people, pausers, controls, captions, mayPause, pausedBy, quitLabel, onOver }: RoundPlan): Screen {
  const notices = new Notices();
  const summary: RoundSummary = { frames: 0, lines: 0, pieces: 0, points: 0, longestChain: 0, viruses: 0, panels: 0, swaps: 0 };
  const waiting = el("p", { class: "waiting", role: "status", hidden: "" }, "Waiting for the other computer…");
  let overTimer: ReturnType<typeof setTimeout> | undefined;
  let over = false;

  const pauseControls = () => {
    const all = controls();
    return pausers.map((seat) => all[seat]!);
  };
  const pauserMay = (index: number) => mayPause(pausers[index]!);

  const sendButtons = () => {
    const all = controls();
    for (const seat of people) play.setButtons(seat, heldOn(all[seat]!));
  };
  const isPause = (press: Press) => pauseControls().some((own, i) => pauserMay(i) && isPausePress(own, press));

  let paused = false;
  /** Also when someone at another computer pauses or resumes. */
  const onPaused = (by: number | null) => {
    if (paused === (by !== null)) return;
    paused = by !== null;
    app.music.setPaused(paused);
    if (by === null) {
      app.screens.returnTo(screen);
      sendButtons();
      return;
    }
    const resume = pausers.some(mayPause) ? () => play.resume() : null;
    app.screens.push(pauseScreen(app, { isPause, resume, title: pausedBy?.(by) ?? "Paused", ...(quitLabel ? { quitLabel } : {}) }));
  };

  const playMusic = ({ views, waiting }: SimFrame) => {
    const mood = over ? null : musicMood(views, people);
    if (!mood) return app.music.stop();
    app.music.play(mood);
    app.music.setPaused(paused || waiting === true);
  };

  const onFrame = (frame: SimFrame) => {
    app.views = frame.views;
    waiting.hidden = !frame.waiting;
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
      if (event.type === "capsulesCleared") {
        summary.lines += event.lines;
        summary.viruses += event.viruses;
      }
      if (event.type === "panelsSwapped") summary.swaps++;
      if (event.type === "panelsCleared") {
        summary.panels += event.panels;
        summary.longestChain = Math.max(summary.longestChain, event.chain);
      }
      if (event.type === "roundOver") {
        over = true;
        overTimer = setTimeout(() => onOver(event.winners, summary), RESULTS_DELAY_MS);
      }
    }
    playMusic(frame);
  };

  const screen: Screen = {
    element: el(
      "section",
      { class: "screen play", "data-screen": "play" },
      ...(captions ? [el("div", { class: "captions" }, ...captions)] : []),
      waiting,
    ),
    onOpen: () => play.start(onFrame, onPaused),
    onNav: () => {}, // menu commands share buttons with play, such as a controller's B
    onPress: (press) => {
      if (over) return;
      if (press.input === "Escape" ? escapeMayPause(pauseControls(), pauserMay) : isPause(press)) play.pause(pausers[0]!);
    },
    onHeldChanged: sendButtons,
    onClose: () => {
      clearTimeout(overTimer);
      play.stop();
      app.music.stop();
      app.views = [];
      app.notices = [];
    },
  };
  return screen;
}
