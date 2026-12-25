// Draws the benchmark with the game's own layout and renderer: one local board and every other board in the grid.
import type { BoardView } from "../../src/core/boardView";
import { drawnAssets } from "../../src/app/assets/drawnAssets";
import { EffectTimeline } from "../../src/app/render/boardEffects";
import { placeBoards, type BoardPlace } from "../../src/app/render/boardLayout";
import { BoardRenderer } from "../../src/app/render/boardRenderer";
import { interfaceScale } from "../../src/app/ui/scale";
import { loadFonts } from "../../src/app/ui/theme";
import { timing, type ScreenResult } from "./results";
import type { ScreenJob, ScreenMessage } from "./screenWorker";

const LATE_MS = 25;

const canvas = document.querySelector("canvas")!;
await loadFonts();
const renderer = new BoardRenderer(canvas, drawnAssets);
let views: BoardView[] = [];
/** Animations are drawn as in a match with Options → Effects at Full. */
let effects = new EffectTimeline();
let shownFrame = 0;

/** Made when the first boards arrive, and in Swap whenever everyone swaps. The window keeps its size. */
let places: BoardPlace[] = [];
let placedFor: number | undefined;

function drawAll(): void {
  const turn = views[0]?.swap?.active;
  if (places.length !== views.length || turn !== placedFor) {
    const boards = views.map(({ width, height, visibleHeight, swap }) => ({ width, height, visibleHeight, ...(swap && { others: swap.others }) }));
    places = placeBoards({ width: canvas.clientWidth, height: canvas.clientHeight, boards, local: [0], captions: false, scale: interfaceScale() });
    placedFor = turn;
  }
  renderer.draw({ views, notices: [], effects: (seat, board, view, options) => effects.at(shownFrame, seat, board, view, { ...options, isHere: seat === 0 }), swapProgress: (seat) => effects.swapProgress(shownFrame, seat), places });
}

/** Called by the command through the automation driver. */
async function measure(job: ScreenJob): Promise<Omit<ScreenResult, "window">> {
  const worker = new Worker("benchmarkWorker.js", { type: "module" });
  const gl = canvas.getContext("webgl2")!;
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const gpu = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";

  const intervals: number[] = [];
  const draws: number[] = [];
  let last = 0;
  let finished = false;
  const draw = (now: number) => {
    if (finished) return;
    const start = performance.now();
    drawAll();
    // Skip the first second: the atlas is being painted.
    if (views.length > 0 && ++drawn > 60) {
      draws.push(performance.now() - start);
      intervals.push(now - last);
    }
    last = now;
    requestAnimationFrame(draw);
  };
  let drawn = 0;

  const simulation = await new Promise<ScreenResult["simulation"]>((resolve, reject) => {
    worker.onerror = (event) => reject(new Error(event.message));
    worker.onmessage = ({ data }: MessageEvent<ScreenMessage>) => {
      if (data.type === "ready") {
        worker.postMessage("go");
        requestAnimationFrame(draw);
      } else if (data.type === "views") {
        // Another round has begun.
        if (data.frame <= shownFrame) effects = new EffectTimeline();
        effects.add(data.events, data.frame);
        views = data.views;
        shownFrame = data.frame;
      } else resolve(data.result);
    };
    worker.postMessage(job);
  });
  finished = true;
  worker.terminate();

  const finishes: number[] = [];
  const pixel = new Uint8Array(4);
  for (let i = 0; i < 200; i++) {
    const start = performance.now();
    drawAll();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); // returns once the GPU is done
    finishes.push(performance.now() - start);
  }
  requestAnimationFrame(drawAll); // leaves a picture for the screenshot

  const elapsed = intervals.reduce((sum, ms) => sum + ms, 0);
  return {
    gpu,
    width: canvas.width,
    height: canvas.height,
    pixelRatio: devicePixelRatio,
    seconds: Math.round(elapsed / 100) / 10,
    fps: Math.round((intervals.length / elapsed) * 1e5) / 100,
    interval: timing(intervals),
    lateShare: intervals.filter((ms) => ms > LATE_MS).length / intervals.length,
    draw: timing(draws),
    drawAndFinish: timing(finishes),
    simulation,
  };
}

Object.assign(window, { measureBenchmark: measure });
