// Draws the benchmark with the game's own renderer: one large local board and every other board in a grid.
import type { BoardView } from "../../src/core/boardView";
import { drawnAssets } from "../../src/app/assets/drawnAssets";
import { BoardRenderer } from "../../src/app/render/boardRenderer";
import { timing, type ScreenResult } from "./results";
import type { ScreenJob, ScreenMessage } from "./screenWorker";

/** Share of the width for the local board. */
const LOCAL_SHARE = 0.36;
const GAP = 6;
const LATE_MS = 25;

const canvas = document.querySelector("canvas")!;
const renderer = new BoardRenderer(canvas, drawnAssets);
let views: BoardView[] = [];

function drawAll(): void {
  renderer.drawFrame((width, height) => {
    const [local, ...others] = views;
    if (!local) return;
    renderer.drawLocalBoards([local], [], width * LOCAL_SHARE, height);
    drawGrid(others, width * LOCAL_SHARE, 0, width * (1 - LOCAL_SHARE), height);
  });
}

/** Tries every number of columns and takes the one with the largest cells. */
function drawGrid(boards: readonly BoardView[], left: number, top: number, width: number, height: number): void {
  if (boards.length === 0) return;
  const boardWidth = Math.max(...boards.map((b) => b.width));
  const boardHeight = Math.max(...boards.map((b) => b.height));
  let best = { cell: 0, columns: 1 };
  for (let columns = 1; columns <= boards.length; columns++) {
    const rows = Math.ceil(boards.length / columns);
    const cell = Math.floor(Math.min((width / columns - GAP) / boardWidth, (height / rows - GAP) / boardHeight));
    if (cell > best.cell) best = { cell, columns };
  }
  const { cell, columns } = best;
  const slotWidth = width / columns;
  const slotHeight = height / Math.ceil(boards.length / columns);
  boards.forEach((view, i) => {
    const x = left + (i % columns) * slotWidth + (slotWidth - view.width * cell) / 2;
    const y = top + Math.floor(i / columns) * slotHeight + (slotHeight - view.height * cell) / 2;
    renderer.drawBoard(view, Math.round(x), Math.round(y), cell);
  });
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
      } else if (data.type === "views") views = data.views;
      else resolve(data.result);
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
