import type { MatchSetup } from "../../../core/match";
import type { App } from "../../app";
import { DEFAULT_KEYS, heldButtons } from "../../input/bindings";
import type { SimFrame } from "../../sim/simProtocol";
import { el } from "../dom";
import type { Screen } from "../screen";
import { pauseScreen } from "./pauseScreen";
import { resultsScreen, type RoundSummary } from "./resultsScreen";

/** How long the finished board stays in view before the results cover it. */
const RESULTS_DELAY_MS = 900;

/** Plays one match. The boards are on the canvas below, so this screen has no content of its own. */
export function playScreen(app: App, setup: MatchSetup): Screen {
  const bindings = setup.seats.map((seat) => DEFAULT_KEYS[seat.board.gameMode]!);
  const pauseKeys = bindings.flatMap((keys) => keys.pause);
  const summary: RoundSummary = { frames: 0, lines: 0, pieces: 0 };
  let resultsTimer: ReturnType<typeof setTimeout> | undefined;
  let over = false;

  const sendButtons = () =>
    bindings.forEach((keys, seat) => app.sim.setButtons(seat, heldButtons(keys, app.keyboard.isDown)));

  const pause = () => {
    if (over) return;
    app.sim.pause();
    app.screens.push(
      pauseScreen(app, pauseKeys, () => {
        app.screens.pop();
        sendButtons();
        app.sim.resume();
      }),
    );
  };

  const onFrame = (frame: SimFrame) => {
    app.views = frame.views;
    summary.frames = frame.frame;
    for (const event of frame.events) {
      if (event.type === "pieceLocked") summary.pieces++;
      if (event.type === "linesCleared") summary.lines += event.lines;
    }
    if (frame.phase === "finished" && !over) {
      over = true;
      resultsTimer = setTimeout(() => app.screens.push(resultsScreen(app, setup, summary)), RESULTS_DELAY_MS);
    }
  };

  return {
    element: el("section", { class: "screen play", "data-screen": "play" }),
    onOpen: () => app.sim.start(setup, crypto.getRandomValues(new Uint32Array(1))[0]!, onFrame),
    onNav: (command) => {
      if (command === "back") pause();
    },
    onPress: (code) => {
      if (pauseKeys.includes(code)) pause();
    },
    onKeysChanged: sendButtons,
    onClose: () => {
      clearTimeout(resultsTimer);
      app.sim.stop();
      app.views = [];
    },
  };
}
