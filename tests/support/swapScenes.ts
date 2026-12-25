// Runs inside the app's window: plays Swap to exact frames of its countdown and of the boards' way to their new places, for `scenes.ts` to draw.
import type { GameBoardSetup } from "../../src/core/board";
import { Animated } from "./animated";
import { offerScenes, type Drawn } from "./scenes";

const INTERVAL = 600;
const TETRA: GameBoardSetup = { gameMode: "tetra", rulePreset: "modern", start: { rows: ["JJJ.....TT", "LLL...LLLL", "ZZZ....ZZZ", "SSSS.OOTTT"], pieces: "IOTSZJ" } };
const BLOB: GameBoardSetup = { gameMode: "blob", rulePreset: "modern", start: { rows: ["R.....", "RGG..Y", "GBBY.Y"], pieces: "RGBYRBGG" } };
const CAPSULE: GameBoardSetup = { gameMode: "capsule", rulePreset: "modern", start: { rows: ["b.......", "bbb...Y.", "RRY..R.b"], pieces: "RYRYBRBB" } };
const PANEL: GameBoardSetup = { gameMode: "panel", rulePreset: "modern", start: { rows: ["R.....", "R..G.B", "GRB.YB"], pieces: "RGBYRG".repeat(8) } };
const ALL = [TETRA, BLOB, CAPSULE, PANEL];

/** The round this many frames after a turn began. Each player begins with another game and has `count` of them. */
function at(turn: number, frame: number, count: number, players = 2): Drawn[] {
  const games = (seat: number) => Array.from({ length: count }, (_, i) => structuredClone(ALL[(seat + i) % ALL.length]!));
  const d = new Animated({ matchType: "swap", swapFrames: INTERVAL, seats: Array.from({ length: players }, (_, seat) => ({ board: games(seat)[0]!, otherBoards: games(seat).slice(1) })) });
  // The events of a swap come with the step that begins the turn.
  d.frames(turn * INTERVAL + frame);
  return Array.from({ length: players }, (_, seat) => ({
    view: d.match.view(seat),
    effects: (_, board, view, options) => d.timeline.at(d.match.roundFrame, seat, board, view, { ...options, isHere: true }),
    swapProgress: d.timeline.swapProgress(d.match.roundFrame, seat),
    checksum: () => d.match.checksum(),
  }));
}

const withNotice = (drawn: Drawn[], ...lines: string[]): Drawn[] => drawn.map((one) => ({ ...one, notice: { lines, strength: 1 } }));

offerScenes("swapScenes", {
  "two-games": () => at(0, 100, 2),
  "three-games": () => at(0, 100, 3),
  "four-games": () => at(1, 100, 4),
  "countdown-5": () => at(0, INTERVAL - 290, 4),
  "countdown-2-notice": () => withNotice(at(0, INTERVAL - 105, 4), "T-spin Double", "Back-to-back", "Combo 3"),
  ...Object.fromEntries([1, 4, 8, 13, 18].map((frame) => [`motion-${String(frame).padStart(2, "0")}`, () => at(1, frame, 4)])),
  "motion-two-games": () => at(1, 5, 2),
});
