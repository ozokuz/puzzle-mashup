import { CPU_LEVEL_NAMES, CPU_LEVELS } from "../../../core/cpu/levels";
import { FRAMES_PER_SECOND } from "../../../core/match";
import { playersIn, seriesBefore, type Replay, type ReplayInfo } from "../../../core/replay/replay";
import type { App } from "../../app";
import type { NavCommand } from "../../input/device";
import { ReplayClient } from "../../sim/replayClient";
import { SPEEDS, type Speed } from "../../sim/replayProtocol";
import { el } from "../dom";
import { choice, cycle, Menu, type MenuItem } from "../menu";
import { shortName } from "../names";
import { clock } from "../roundNumbers";
import { ALONE_RESULT, scoreCaptions, winnersText, type NamedSeats } from "../score";
import type { Screen } from "../screen";
import { menuCard } from "./menuCard";
import { playScreen, RESULTS_DELAY_MS } from "./playScreen";

/** What left and right skip. */
const SKIP_FRAMES = 5 * FRAMES_PER_SECOND;
/** Of the bar under the boards at a scale of 1. The style sheet has the same, as 5.25rem. */
const BAR_HEIGHT = 84;

/** Keys besides those of menus. */
const COMMANDS: Record<string, "toggle" | "restart" | "previous" | "next" | undefined> = {
  KeyP: "toggle", KeyR: "restart", Home: "restart", PageUp: "previous", PageDown: "next",
  Start: "toggle", X: "restart", LB: "previous", RB: "next",
};

/** A replay's file has no more of a player than the name, so a CPU's level is read from there. */
function seatsOf({ players }: ReplayInfo): NamedSeats {
  return {
    seats: players.map(({ name }) => {
      const level = CPU_LEVELS.find((own) => name.startsWith("CPU ") && name.endsWith(` (${CPU_LEVEL_NAMES[own]})`));
      return { player: { name, ...(level !== undefined && { level }) } };
    }),
  };
}

/** How a round of a match ended, in words. */
function roundText(info: ReplayInfo, round: number): string {
  const { series } = info;
  if (!series) return ALONE_RESULT;
  const { finish, isTiebreak } = series.rounds[round]!;
  return winnersText(seatsOf(info), finish[0]!, isTiebreak ? "tiebreak round" : "round");
}

/** Plays a replay from a round on, over the screen that asked for it. Going to another round takes another screen like this one. */
export function watchReplay(app: App, replay: Replay): void {
  let shown: Screen | undefined;
  const open = (round: number, isPlaying: boolean, speed: Speed) => {
    if (shown) {
      // With a menu that is open over it.
      app.screens.returnTo(shown);
      app.screens.close(shown);
    }
    shown = replayScreen(app, replay, { round, isPlaying, speed, open });
    app.screens.push(shown);
  };
  open(0, true, 1);
}

interface ReplayPlan {
  round: number;
  isPlaying: boolean;
  speed: Speed;
  open(round: number, isPlaying: boolean, speed: Speed): void;
}

function replayScreen(app: App, { info, rounds }: Replay, { round, isPlaying: startsPlaying, speed: firstSpeed, open }: ReplayPlan): Screen {
  const recording = rounds[round]!;
  const players = playersIn(info, round);
  const names = players.map((seat) => info.players[seat]!.name);
  const own = info.players.flatMap(({ isOwn }, seat) => (isOwn ? [seat] : []));
  const people = players.flatMap((seat, i) => (own.includes(seat) ? [i] : []));
  const { series } = info;
  const last = recording.frames;

  let isPlaying = startsPlaying;
  let speed = firstSpeed;
  /** The frame on the screen, or the one that play is on its way to. */
  let frame = 0;
  let isSeeking = false;
  /** The latest one that has come. */
  let latest = 0;
  /** Nothing comes after it. */
  let isOver = false;
  /** Instead of the state of play. Empty if there is nothing to say. */
  let message = "";
  let isBroken = false;
  /** The mouse holds the timeline. */
  let isDragging = false;
  /** The last one that was opened. The bar can change what it shows. */
  let menu: Menu | undefined;
  let endTimer: ReturnType<typeof setTimeout> | undefined;

  /** Goes on a moment after the end, whether play or a jump got there. */
  const goOnAfterEnd = () => {
    clearTimeout(endTimer);
    endTimer = setTimeout(() => {
      // A menu over it stays until it is closed.
      if (!isPlaying || !isOver || isSeeking || isDragging || app.screens.top !== screen) return;
      if (round + 1 < rounds.length) open(round + 1, true, speed);
      else setPlaying(false);
    }, RESULTS_DELAY_MS);
  };

  const client = new ReplayClient(recording, people, {
    onFrame: (now) => {
      latest = now.frame;
      if (!isSeeking) frame = latest;
      isOver = false;
      // What was said of the end doesn't count any more.
      message = "";
      update();
    },
    onArrived: () => {
      isSeeking = false;
      frame = latest;
      update();
    },
    onEnded: (finish) => {
      isOver = true;
      const recorded = series?.rounds[round]!.finish;
      const seats = finish?.map((group) => group.map((seat) => players[seat]!).sort((a, b) => a - b));
      const isSame = finish !== null && (!recorded || JSON.stringify(seats) === JSON.stringify(recorded));
      message = isSame ? roundText(info, round) : "This isn't how the round went when it was played, because the game has changed since";
      if (!isSame) stop();
      update();
      goOnAfterEnd();
    },
    onCrash: () => {
      isBroken = true;
      message = "This round can't be played";
      stop();
      update();
    },
  });

  const setPlaying = (plays: boolean) => {
    isPlaying = plays;
    client.setPlaying(plays);
    update();
  };
  const stop = () => {
    if (isPlaying) setPlaying(false);
  };
  const seek = (to: number) => {
    frame = Math.max(0, Math.min(to, last));
    isSeeking = true;
    isOver = false;
    message = "";
    client.seek(frame);
    update();
  };
  const toggle = () => {
    if (isBroken) return;
    if (isPlaying && !isOver) return setPlaying(false);
    if (isOver) seek(0);
    setPlaying(true);
  };
  const goTo = (to: number) => {
    if (to >= 0 && to < rounds.length) open(to, isPlaying, speed);
  };
  const setSpeed = (to: Speed) => {
    speed = to;
    client.setSpeed(to);
    update();
    menu?.refresh();
  };
  const faster = (steps: number) => setSpeed(SPEEDS[Math.max(0, Math.min(SPEEDS.indexOf(speed) + steps, SPEEDS.length - 1))]!);
  const commands = { toggle, restart: () => seek(0), previous: () => goTo(round - 1), next: () => goTo(round + 1) };

  const button = (label: string, name: string, run: () => void) => {
    const element = el("button", { type: "button", tabindex: "-1", "aria-label": name, title: name }, label);
    element.addEventListener("click", run);
    return element;
  };
  const playButton = button("", "Play or pause", toggle);
  playButton.classList.add("wide");
  const speedButton = button("", "Speed", () => setSpeed(cycle(SPEEDS, SPEEDS.indexOf(speed), 1)));
  const previous = button("⏮", "Previous round", commands.previous);
  const next = button("⏭", "Next round", commands.next);
  previous.disabled = round === 0;
  next.disabled = round === rounds.length - 1;
  const time = el("span", { class: "time" });
  const status = el("span", { class: "status", role: "status" });
  const fill = el("i");
  const track = el("div", { class: "track", role: "slider", "aria-label": "Place in the round", "aria-valuemin": "0", "aria-valuemax": String(last) }, el("div", {}, fill));
  const seekTo = ({ clientX }: PointerEvent) => {
    const { left, width } = track.getBoundingClientRect();
    seek(Math.round((Math.max(0, Math.min(1, (clientX - left) / width))) * last));
  };
  track.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || isBroken) return;
    track.setPointerCapture(event.pointerId);
    isDragging = true;
    seekTo(event);
  });
  track.addEventListener("lostpointercapture", () => {
    isDragging = false;
    goOnAfterEnd();
  });
  track.addEventListener("pointermove", (event) => {
    if (track.hasPointerCapture(event.pointerId)) seekTo(event);
  });
  const roundName = rounds.length > 1 ? `Round ${round + 1} of ${rounds.length}` : "";
  const keys = `Space play · ← → 5 s · ↑ ↓ speed${rounds.length > 1 ? " · Page ↑ ↓ round" : ""}`;
  const bar = el(
    "div",
    { class: "replay-bar" },
    track,
    el(
      "div",
      { class: "row" },
      el("span", { class: "buttons" }, button("↺", "Start of the round", commands.restart), ...(rounds.length > 1 ? [previous] : []), playButton, ...(rounds.length > 1 ? [next] : []), speedButton),
      time,
      status,
      el("span", { class: "keys-hint" }, `${keys} · Escape menu`),
    ),
  );

  const update = () => {
    const isRunning = isPlaying && !isOver;
    fill.style.width = `${(frame / last) * 100}%`;
    track.setAttribute("aria-valuenow", String(frame));
    playButton.textContent = isRunning ? "⏸ Pause" : "▶ Play";
    speedButton.textContent = `${speed}×`;
    time.textContent = `${clock(frame)} / ${clock(last)}`;
    status.textContent = message || [roundName, isRunning ? "" : "Paused"].filter(Boolean).join(" · ");
    bar.dataset.frame = String(frame);
    bar.dataset.state = isRunning ? "playing" : "paused";
    app.music.setPaused(!isRunning);
  };

  const openMenu = () => {
    const wasPlaying = isPlaying && !isOver;
    if (wasPlaying) setPlaying(false);
    const back = () => {
      app.screens.pop();
      if (wasPlaying) setPlaying(true);
    };
    const items: MenuItem[] = [
      { label: "Continue", run: back },
      { label: "Start of the round", run: () => (back(), seek(0)) },
      choice("Speed", () => `${speed}×`, (direction) => setSpeed(cycle(SPEEDS, SPEEDS.indexOf(speed), direction))),
      { label: "Options", run: () => app.openOptions() },
      { label: "Back to the replays", run: () => (app.screens.pop(), app.screens.pop()) },
      ...(rounds.length > 1
        ? rounds.map(({ frames }, i): MenuItem => ({
            label: `Round ${i + 1}`,
            detail: `${roundText(info, i)} · ${clock(frames)}`,
            ...(i === 0 && { heading: "Go to" }),
            run: () => open(i, true, speed),
          }))
        : []),
    ];
    const opened = new Menu(app.sounds, items, back);
    menu = opened;
    app.screens.push({ ...menuCard("replay-menu", roundName || "Replay", opened, keys), onReturn: () => opened.refresh() });
  };

  const { isPlay: _, element, onOpen, onClose } = playScreen(app, {
    play: client.play,
    people,
    controls: () => [],
    pausers: () => [],
    ...(players.length > 2 && { targeting: { controls: () => app.localTargeting(0), mouseSeat: () => people[0] ?? 0, names: names.map(shortName) } }),
    ...(series && { captions: scoreCaptions(seatsOf(info), seriesBefore(series, round), own.length === 1 ? own : [], players) }),
    footer: BAR_HEIGHT,
    // A jump to the end brings no events, so `goOnAfterEnd` does it.
    onOver: () => {},
  });
  element.dataset.screen = "replay";
  element.append(bar);

  const onNav = (command: NavCommand) => {
    if (command === "back") return openMenu();
    if (isBroken) return;
    if (command === "confirm") toggle();
    else if (command === "left") seek(frame - SKIP_FRAMES);
    else if (command === "right") seek(frame + SKIP_FRAMES);
    else faster(command === "up" ? 1 : -1);
  };

  const screen: Screen = {
    fillsWindow: true,
    element,
    onReturn: goOnAfterEnd,
    onOpen: () => {
      onOpen?.();
      client.setSpeed(speed);
      client.setPlaying(isPlaying);
      update();
    },
    onClose: () => {
      // Closing also takes the timeline from the mouse, which must not go on to another round.
      isPlaying = false;
      clearTimeout(endTimer);
      onClose?.();
      app.music.setPaused(false);
    },
    onNav,
    onPress: ({ input }) => {
      const command = COMMANDS[input];
      if (!command || (isBroken && (command === "toggle" || command === "restart"))) return;
      commands[command]();
      return true;
    },
  };
  return screen;
}
