import type { BoardView } from "../../../core/boardView";
import type { MatchEvent } from "../../../core/events";
import type { TargetingFrame } from "../../../core/targeting";
import type { App } from "../../app";
import { cssColor } from "../../assets/assets";
import { drawnAssets } from "../../assets/drawnAssets";
import type { TargetingAction } from "../../input/bindings";
import type { Press } from "../../input/device";
import { asksForMenu, heldOn, isPlayPress, pauserOf, type Pauser, type SeatControls } from "../../input/seatControls";
import { choiceFor, mouseActions, targetingActions, type Point } from "../../input/targetPicker";
import { EffectTimeline } from "../../render/boardEffects";
import { LARGE_CAPTION, placeBoards, swapClock, type Box, type BoardSize, type SeatBoards } from "../../render/boardLayout";
import { EMPTY_SCENE, type BoardMark, type BoardScene, type SwapClock } from "../../render/boardRenderer";
import { pickTrack } from "../../shared/songLists";
import type { RoundPause, RoundPlay, SimFrame } from "../../sim/simProtocol";
import { playMatchSounds, playSwapSounds } from "../../sound/matchSounds";
import { musicDanger } from "../../sound/musicDanger";
import { el } from "../dom";
import { RoundNumbers } from "../roundNumbers";
import { Notices } from "../notices";
import { interfaceScale } from "../scale";
import { boardMarks, targetText } from "../targetDisplay";
import type { Screen } from "../screen";
import { pauseScreen, type PauseScreen } from "./pauseScreen";
import { watchScreen, type WatchText } from "./watchScreen";

/** How long the finished board stays in view before anything covers it. */
export const RESULTS_DELAY_MS = 900;
/** Boards change size at most this often, unless a player here chooses. Even can change its target many times a second. */
const RESIZE_FRAMES = 30;

/** Counted over every seat. */
export interface RoundSummary {
  frames: number;
  lines: number;
  pieces: number;
  /** Of the first player here. */
  score: number;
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
  /** What one of these people plays each of their boards with. Asked again each time, because profiles can change while the round is paused. */
  controls(seat: number): readonly SeatControls[];
  /** Whose pause input counts here on a frame of the round. That includes those who only watch. If none of them may pause, it opens a menu instead. */
  pausers(frame: number): readonly Pauser[];
  /** Nobody here is in the match, so a hint says how to open the menu. Asked again each time, because players can be kicked during the round. */
  isWatching?(): boolean;
  /** What that menu says. Needed where there may be nobody who can pause. */
  menuText?(): WatchText;
  /** How people here choose whom to attack. Left out where they can't. */
  targeting?: TargetingControls;
  /** Shown above the boards, one per seat. */
  captions?: readonly HTMLElement[];
  /** The pause screen's way out. */
  quitLabel?: string;
  /** Pixels at the bottom that the boards leave free, at a scale of 1. */
  footer?: number;
  /** Called a moment after the round ends, with everyone who played, best first and in groups that share a position. */
  onOver(finish: readonly (readonly number[])[], summary: RoundSummary): void;
}

export interface TargetingControls {
  /** Asked again each time, like the controls for the board. */
  controls(seat: number): SeatControls;
  /** Which of the people here has the mouse. */
  mouseSeat(): number;
  /** One per seat. */
  names: readonly string[];
}

/** The sizes of every seat's boards in the order they take turns, from views that include all of them. */
function turnSizes(views: readonly BoardView[]): BoardSize[][] {
  return views.map((view) => {
    const { active, others } = view.swap ?? { active: 0, others: [] };
    const fromActive = [view, ...others].map(({ width, height, visibleHeight }) => ({ width, height, visibleHeight }));
    return fromActive.map((_, i) => fromActive[(i - active + fromActive.length) % fromActive.length]!);
  });
}

/** Plays one round. The boards are on the canvas below, so this screen has little content of its own. */
export function playScreen(app: App, { play, people, pausers, controls, isWatching = () => false, menuText, targeting, captions, quitLabel, footer = 0, onOver }: RoundPlan): Screen {
  let notices = new Notices();
  let effects = new EffectTimeline();
  const summary: RoundSummary = { frames: 0, lines: 0, pieces: 0, score: 0, longestChain: 0, viruses: 0, panels: 0, swaps: 0 };
  const waiting = el("p", { class: "waiting", role: "status", hidden: "" }, "Waiting for another computer…");
  const secondsLeft = el("strong");
  const countdown = el("div", { class: "countdown", role: "timer", hidden: "" }, "Play goes on in", secondsLeft);
  const watching = el("p", { class: "watching" }, "You are watching · Escape opens a menu");
  watching.hidden = !isWatching();
  let overTimer: ReturnType<typeof setTimeout> | undefined;
  let over = false;

  const sendButtons = () => {
    for (const seat of people) play.setButtons(seat, controls(seat).map(heldOn));
  };
  /** What a seat plays with at the moment. */
  const activeControls = (seat: number) => controls(seat)[app.boards.views[seat]?.swap?.active ?? 0]!;
  const isPause = (press: Press) => press.input !== "Escape" && pauserOf(pausers(summary.frames), press) !== undefined;

  const targetLabels = people.map((_, i) => {
    const label = el("span", { class: "target" });
    // Not as an attribute, which the page's security policy refuses.
    label.style.color = cssColor(drawnAssets.colors.targets[i]!);
    return label;
  });
  if (targeting) people.forEach((seat, i) => captions?.[seat]?.append(targetLabels[i]!));
  const numbers = people.map(() => new RoundNumbers());
  let aims: TargetingFrame | undefined;
  let marks: readonly BoardMark[] = [];
  let enlarged: ReadonlySet<number> = new Set();
  let enlargedAt = 0;

  let sizes: BoardSize[][] = [];
  let clockBox: Box | null = null;
  /** Which seats the simulation was last told to include the other boards of. Nothing yet. */
  let shown: string | null = null;
  /** Everyone's clock is the same, but it stands still for whoever is out, and an opponent's may be late online. */
  const clockNow = (views: readonly BoardView[]): SwapClock | null => {
    const seat = [...people, ...views.keys()].find((one) => views[one]!.alive) ?? 0;
    const swap = views[seat]?.swap;
    return clockBox && swap ? { box: clockBox, framesLeft: swap.framesLeft, interval: swap.interval } : null;
  };
  /** The layout depends on the window, on the boards' sizes, which change only at a swap, and on who is enlarged. */
  const place = () => {
    const boards = app.boards.views.map(({ swap }, seat): SeatBoards => {
      const own = sizes[seat]!;
      if (!swap) return own[0]!;
      return { ...own[swap.active]!, others: own.slice(1).map((_, i) => own[(swap.active + 1 + i) % own.length]!) };
    });
    const scale = interfaceScale();
    const places = placeBoards({
      width: window.innerWidth, height: window.innerHeight - footer * scale, boards, local: people, captions: captions !== undefined, stats: true, scale, enlarged,
    });
    clockBox = swapClock({ width: window.innerWidth, boards, scale });
    app.boards = { ...app.boards, places, clock: clockNow(app.boards.views) };
    const withOthers = places.flatMap(({ others }, seat) => (others.length > 0 ? [seat] : []));
    if (boards.some(({ others }) => others) && shown !== withOthers.join()) {
      shown = withOthers.join();
      play.showOthers(withOthers);
    }
    people.forEach((seat, i) => numbers[i]!.place(places[seat]?.stats ?? null));
    captions?.forEach((caption, seat) => {
      const box = places[seat]?.caption;
      caption.hidden = !box;
      if (!box) return;
      caption.classList.toggle("small", box.height < Math.round(LARGE_CAPTION * scale));
      caption.classList.toggle("quiet", places.length > 2 && people.length > 0 && !people.includes(seat));
      caption.classList.toggle("narrow", box.width < 130 * scale);
      Object.assign(caption.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.width}px`, height: `${box.height}px` });
    });
  };

  const showAims = (frame: number, isChosen: boolean) => {
    if (!aims || !targeting) return;
    marks = boardMarks(aims, people);
    app.boards = { ...app.boards, marks };
    captions?.forEach((caption, seat) => caption.classList.toggle("attacker", marks[seat]?.isAttacker ?? false));
    people.forEach((seat, i) => {
      const text = targetText(aims!, seat, targeting.names);
      if (targetLabels[i]!.textContent !== text) targetLabels[i]!.textContent = text;
    });
    const wanted = new Set(marks.flatMap(({ aimedAtBy, isAttacker }, seat) => (aimedAtBy.length > 0 || isAttacker ? [seat] : [])));
    const isSame = wanted.size === enlarged.size && [...wanted].every((seat) => enlarged.has(seat));
    if (isSame || (!isChosen && frame < enlargedAt + RESIZE_FRAMES)) return;
    enlarged = wanted;
    enlargedAt = frame;
    place();
  };

  /** `pointer` is where the mouse is, for whoever has it. */
  const chooseTarget = (seat: number, actions: readonly TargetingAction[], pointer: Point | null) => {
    if (!aims) return;
    const situation = { ...aims, alive: app.boards.views.map((view) => view.alive), places: app.boards.places };
    for (const action of actions) {
      const choice = choiceFor(action, seat, situation, pointer);
      if (choice !== null) play.chooseTarget(seat, choice);
    }
  };

  let paused = false;
  let pauseShown: PauseScreen | null = null;
  /** Also when someone at another computer pauses or resumes, loses the connection or is kicked. */
  const onPaused = (pause: RoundPause | null) => {
    watching.hidden = !isWatching();
    // It goes on after a countdown.
    paused = pause !== null;
    app.music.setPaused(paused);
    countdown.hidden = !pause?.countdown;
    secondsLeft.textContent = String(pause?.countdown ?? "");
    if (pause && !pause.countdown) {
      if (pauseShown) return pauseShown.update(pause);
      pauseShown = pauseScreen(app, { pause, isPause, resume: () => play.resume(), ...(quitLabel ? { quitLabel } : {}) });
      return app.screens.push(pauseShown);
    }
    if (!pauseShown) return;
    pauseShown = null;
    app.screens.returnTo(screen);
  };

  /** One for the whole round, whatever is played and whatever Options says meanwhile. */
  const track = pickTrack(app.settings.songList);
  const playMusic = ({ views, waiting }: SimFrame) => {
    const danger = over ? null : musicDanger(views, people);
    if (danger === null) return app.music.stop();
    app.music.play(track, danger);
    app.music.setPaused(paused || waiting === true);
  };

  /** Beyond two players only those here are heard, and whoever goes out. */
  const isHeard = (event: MatchEvent) =>
    people.length === 0 || app.boards.views.length <= 2 || event.type === "toppedOut" || ("seat" in event && people.includes(event.seat));

  /** Drawn anew from the same frame while play is paused, so a change in Options shows at once. */
  const effectsAt = (frame: number): NonNullable<BoardScene["effects"]> => (seat, board, view, options) => effects.at(frame, seat, board, view, { ...options, isHere: people.includes(seat) });

  const onFrame = (frame: SimFrame) => {
    const isFirst = app.boards.views.length !== frame.views.length;
    const hasSwapped = !isFirst && frame.views.some((view, seat) => view.swap?.active !== app.boards.views[seat]!.swap?.active);
    waiting.hidden = !frame.waiting;
    if (frame.jumped) {
      clearTimeout(overTimer);
      over = false;
      notices = new Notices();
      effects = new EffectTimeline();
    }
    notices.add(frame.events, frame.frame, frame.views);
    effects.add(frame.events, frame.frame);
    if (!frame.jumped) playSwapSounds(app.sounds, frame.events, app.boards.views, frame.views, people);
    const seats = frame.views.length;
    app.boards = { ...app.boards, views: frame.views, notices: notices.at(frame.frame, seats), effects: effectsAt(frame.frame), swapProgress: (seat) => effects.swapProgress(frame.frame, seat), clock: clockNow(frame.views) };
    if (isFirst) sizes = turnSizes(frame.views);
    people.forEach((seat, i) => {
      const stats = frame.stats[seat];
      if (stats) numbers[i]!.show(stats, seats === 1);
    });
    if (isFirst || hasSwapped) place();
    const before = aims;
    aims = frame.targeting;
    showAims(frame.frame, isFirst || frame.jumped === true || people.some((seat) => before?.choices[seat] !== aims?.choices[seat]));
    playMatchSounds(app.sounds, frame.events.filter(isHeard));
    summary.frames = frame.frame;
    summary.score = frame.stats[people[0] ?? 0]?.score ?? 0;
    for (const event of frame.events) {
      if (event.type === "pieceLocked") summary.pieces++;
      if (event.type === "linesCleared") summary.lines += event.lines;
      if (event.type === "blobsPopped") {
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
        overTimer = setTimeout(() => onOver(event.finish, summary), RESULTS_DELAY_MS);
      }
    }
    playMusic(frame);
  };

  const screen: Screen = {
    fillsWindow: true,
    isPlay: true,
    element: el(
      "section",
      { class: "screen play", "data-screen": "play" },
      ...(captions ? [el("div", { class: "captions" }, ...captions)] : []),
      ...numbers.map(({ element }) => element),
      waiting,
      countdown,
      watching,
    ),
    onOpen: () => {
      window.addEventListener("resize", place);
      play.start(onFrame, onPaused);
    },
    onNav: () => {}, // menu commands share buttons with play, such as a controller's B
    onPress: (press) => {
      if (over) return;
      const all = pausers(summary.frames);
      const pauser = pauserOf(all, press);
      if (pauser) return play.pause(pauser.seat);
      if (menuText && asksForMenu(all, press)) {
        app.screens.push(watchScreen(app, menuText(), quitLabel ?? "Quit to title"));
        // Whoever still plays has let go of everything, because the menu gets their input now.
        return sendButtons();
      }
      if (!targeting) return;
      for (const seat of people) {
        // What someone else here plays with doesn't choose for this player too.
        if (people.some((other) => other !== seat && isPlayPress(activeControls(other), press))) continue;
        const actions = targetingActions(targeting.controls(seat), press);
        chooseTarget(seat, actions, seat === targeting.mouseSeat() ? app.pointer : null);
      }
    },
    onMouse: (input) => {
      if (over || !targeting || people.length === 0) return;
      const seat = targeting.mouseSeat();
      chooseTarget(seat, mouseActions(targeting.controls(seat), input), app.pointer);
    },
    onHeldChanged: sendButtons,
    // A button let go under another screen isn't held any more.
    onReturn: sendButtons,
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
