import type { MatchSetup } from "../../../core/match";
import type { App } from "../../app";
import { DEFAULT_BINDINGS, heldButtons, isBoundTo } from "../../input/bindings";
import type { SimFrame } from "../../sim/simProtocol";
import { playMatchSounds } from "../../sound/matchSounds";
import { el } from "../dom";
import { Notices } from "../notices";
import type { Screen } from "../screen";
import { pauseScreen } from "./pauseScreen";
import { resultsScreen, type RoundSummary } from "./resultsScreen";

/** How long the finished board stays in view before the results cover it. */
const RESULTS_DELAY_MS = 900;

/** Plays one match. The boards are on the canvas below, so this screen has no content of its own. */
export function playScreen(app: App, setup: MatchSetup): Screen {
  const bindings = setup.seats.map((seat) => DEFAULT_BINDINGS[seat.board.gameMode]!);
  const notices = new Notices();
  const summary: RoundSummary = { frames: 0, lines: 0, pieces: 0, points: 0, longestChain: 0 };
  let resultsTimer: ReturnType<typeof setTimeout> | undefined;
  let over = false;

  const sendButtons = () =>
    bindings.forEach((own, seat) => app.sim.setButtons(seat, heldButtons(own, app.devices)));

  const pause = () => {
    if (over) return;
    app.sim.pause();
    app.screens.push(
      pauseScreen(app, bindings, () => {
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
    }
    if (frame.phase === "finished" && !over) {
      over = true;
      resultsTimer = setTimeout(() => app.screens.push(resultsScreen(app, setup, summary)), RESULTS_DELAY_MS);
    }
  };

  return {
    element: el("section", { class: "screen play", "data-screen": "play" }),
    onOpen: () => app.sim.start(setup, crypto.getRandomValues(new Uint32Array(1))[0]!, onFrame),
    onNav: () => {}, // menu commands share buttons with play, such as a controller's B
    onPress: (press) => {
      if (press.input === "Escape" || bindings.some((own) => isBoundTo(own, "Pause", press))) pause();
    },
    onHeldChanged: sendButtons,
    onClose: () => {
      clearTimeout(resultsTimer);
      app.sim.stop();
      app.views = [];
      app.notices = [];
    },
  };
}
