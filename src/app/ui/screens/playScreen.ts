import type { MatchEvent } from "../../../core/events";
import type { App } from "../../app";
import type { Press } from "../../input/device";
import { escapeMayPause, heldOn, isPausePress, type SeatControls } from "../../input/seatControls";
import { placeBoards } from "../../render/boardLayout";
import { EMPTY_SCENE } from "../../render/boardRenderer";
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
  /** What one of these people plays with. Asked again each time, because profiles can change while the round is paused. */
  controls(seat: number): SeatControls;
  /** Whose pause input counts here. That includes someone who only watches. */
  pausers(): readonly Pauser[];
  /** Shown above the boards, one per seat. */
  captions?: readonly HTMLElement[];
  /** What the pause screen says when this seat pauses. Left out, just that the game is paused. */
  pausedBy?(seat: number): string;
  /** The pause screen's way out. */
  quitLabel?: string;
  /** Called a moment after the round ends. */
  onOver(winners: readonly number[], summary: RoundSummary): void;
}

/** Someone at this computer who can press pause. */
export interface Pauser {
  /** Where the pause counts as coming from. */
  seat: number;
  controls: SeatControls;
  /** False while the host keeps pausing to themselves. */
  mayPause: boolean;
}

/** Plays one round. The boards are on the canvas below, so this screen has little content of its own. */
export function playScreen(app: App, { play, people, pausers, controls, captions, pausedBy, quitLabel, onOver }: RoundPlan): Screen {
  const notices = new Notices();
  const summary: RoundSummary = { frames: 0, lines: 0, pieces: 0, points: 0, longestChain: 0, viruses: 0, panels: 0, swaps: 0 };
  const waiting = el("p", { class: "waiting", role: "status", hidden: "" }, "Waiting for the other computer…");
  let overTimer: ReturnType<typeof setTimeout> | undefined;
  let over = false;

  const sendButtons = () => {
    for (const seat of people) play.setButtons(seat, heldOn(controls(seat)));
  };
  /** Who pauses with this press, if anyone may. */
  const pauserOf = (press: Press): Pauser | undefined => {
    const all = pausers();
    if (press.input !== "Escape") return all.find((own) => own.mayPause && isPausePress(own.controls, press));
    return escapeMayPause(all.map((own) => own.controls), (i) => all[i]!.mayPause) ? all[0] : undefined;
  };
  const isPause = (press: Press) => press.input !== "Escape" && pauserOf(press) !== undefined;

  /** The layout depends only on the window and the boards' sizes, which stay the same through a round. */
  const place = () => {
    const { views } = app.boards;
    const places = placeBoards({ width: window.innerWidth, height: window.innerHeight, boards: views, local: people, captions: captions !== undefined });
    app.boards = { ...app.boards, places };
    captions?.forEach((caption, seat) => {
      const box = places[seat]?.caption;
      caption.hidden = !box;
      if (!box) return;
      caption.classList.toggle("small", box.height < 40);
      caption.classList.toggle("narrow", box.width < 130);
      Object.assign(caption.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.width}px`, height: `${box.height}px` });
    });
  };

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
    const resume = pausers().some((own) => own.mayPause) ? () => play.resume() : null;
    app.screens.push(pauseScreen(app, { isPause, resume, title: pausedBy?.(by) ?? "Paused", ...(quitLabel ? { quitLabel } : {}) }));
  };

  const playMusic = ({ views, waiting }: SimFrame) => {
    const mood = over ? null : musicMood(views, people);
    if (!mood) return app.music.stop();
    app.music.play(mood);
    app.music.setPaused(paused || waiting === true);
  };

  /** Beyond two players only those here are heard, and whoever goes out. */
  const isHeard = (event: MatchEvent) =>
    people.length === 0 || app.boards.views.length <= 2 || event.type === "toppedOut" || ("seat" in event && people.includes(event.seat));

  const onFrame = (frame: SimFrame) => {
    const isFirst = app.boards.views.length !== frame.views.length;
    waiting.hidden = !frame.waiting;
    notices.add(frame.events, frame.frame);
    app.boards = { ...app.boards, views: frame.views, notices: notices.at(frame.frame, frame.views.length) };
    if (isFirst) place();
    playMatchSounds(app.sounds, frame.events.filter(isHeard));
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
    onOpen: () => {
      window.addEventListener("resize", place);
      play.start(onFrame, onPaused);
    },
    onNav: () => {}, // menu commands share buttons with play, such as a controller's B
    onPress: (press) => {
      if (over) return;
      const pauser = pauserOf(press);
      if (pauser) play.pause(pauser.seat);
    },
    onHeldChanged: sendButtons,
    onClose: () => {
      clearTimeout(overTimer);
      play.stop();
      app.music.stop();
      window.removeEventListener("resize", place);
      app.boards = EMPTY_SCENE;
    },
  };
  return screen;
}
