// Runs inside the app's window: plays prepared rounds of every game to exact frames of their animations (#106), for `scenes.ts` to draw.
import type { BoardSetup } from "../../src/core/board";
import { Button } from "../../src/core/buttons";
import type { GameMode } from "../../src/core/gameModes";
import { ALL_GAMES, Animated } from "./animated";
import { offerScenes, type Drawn } from "./scenes";

const board = (gameMode: GameMode, rows: string[], pieces: string): BoardSetup => ({ gameMode, rulePreset: "modern", start: { rows, pieces } });
const fusion = (rows: string[], pieces: string): BoardSetup => ({ gameMode: "fusion", games: ALL_GAMES, start: { rows, pieces } });

/** The same round at several frames, side by side. Only the first is played here, so only that one shakes. */
const moments = (play: () => Animated, ...frames: number[]) => (): Drawn[] => frames.map((count) => {
  const d = play().frames(count);
  return { view: d.view, effects: (seat, _, __, options) => d.effects({ ...options, isHere: seat === 0 }), checksum: () => d.match.checksum() };
});

const STACK = ["J.........", "JJJ.....TT", "LLL....LLL"];
const tetraClear = () => new Animated(board("tetra", STACK, "IOTS")).frames(1, Button.HardDrop);
const blobFall = () => new Animated(board("blob", ["..G...", "..B...", "Y.R...", "YBR.R."], "BGRGYB")).tap(Button.RotateCw).frames(1, Button.HardDrop);
const blobPop = () => new Animated(board("blob", ["G.B...", "RRR..Y", "GBBY.Y"], "RGBYRB")).tap(Button.Right).frames(1, Button.HardDrop);
const capsuleClear = () => new Animated(board("capsule", ["bbb.....", "RRR....."], "RYRYBR")).frames(1).tap(Button.HardDrop);
const capsuleGarbage = () => new Animated(board("capsule", ["R..B..Y."], "RYRYBR")).frames(1, 0, 4).frames(1, Button.HardDrop).until("garbageLanded");
const panelAtBottom = (rows: string[]) => {
  const d = new Animated(board("panel", rows, "RGBYRG".repeat(8))).tap(Button.Left, Button.Left);
  for (let i = 0; i < 8 && d.view.cursor!.y !== 0; i++) d.tap(Button.SoftDrop);
  return d;
};
const panelSwap = () => panelAtBottom(["R.....", "R..G..", "GRB.YB"]).frames(1, Button.Swap);
const panelFall = () => panelAtBottom(["G.....", "R.....", "B.....", "R.Y.YB"]).frames(1, Button.Swap).until("panelsLanded");
const fusionSwap = () => {
  const swap = Button.FreezePiece;
  const d = new Animated(fusion(["1.......", "I......."], "O O O O O")).frames(1);
  for (let i = 0; i < 20 && (d.view.cursor?.x ?? 9) !== 0; i++) d.frames(1, swap | Button.Left).frames(1, swap);
  return d.frames(1, swap | Button.Swap);
};
const fusionDrop = () => new Animated(fusion(["..12#...", "..uvrg..", "..byxw..", "..3#gr..", "..Rgb1.."], "T rg uv 123 +12 O")).frames(1, Button.HardDrop);
const fusionClear = () => new Animated(fusion(["r.......", "III..III", "TTT..LLL", "rg.OO.yy", "rrbOO.#b"], "O rg T by I J")).frames(1, Button.HardDrop);

offerScenes("animationScenes", {
  "tetra-clear": moments(tetraClear, 0, 3, 10, 17, 19, 20),
  "tetra-drop": moments(() => new Animated(board("tetra", ["JJJ.....TT", "LLL...LLLL"], "TOIS")).frames(1, Button.HardDrop), 0, 2, 5, 9),
  "blob-fall": moments(blobFall, 0, 2, 4, 6, 8, 12),
  "blob-pop": moments(blobPop, 0, 5, 9, 20, 43, 46),
  "capsule-clear": moments(capsuleClear, 0, 10, 14, 24),
  "capsule-hover": moments(() => capsuleClear().until("capsulesCleared"), 0, 4, 9, 11),
  "capsule-garbage": moments(capsuleGarbage, 0, 4, 10, 16),
  "panel-swap": moments(panelSwap, 0, 1, 2, 3),
  "panel-clear": moments(() => panelSwap().until("panelsCleared"), 0, 6, 15, 23, 31, 39),
  "panel-land": moments(panelFall, 0, 2, 5, 9),
  "fusion-swap": moments(fusionSwap, 0, 1, 2, 4),
  "fusion-drop": moments(fusionDrop, 0, 3, 8, 12),
  "fusion-clear": moments(fusionClear, 0, 4, 9, 14),
  "fusion-cleared": moments(() => fusionClear().until("fusionCleared"), 0, 3, 10, 20),
});
