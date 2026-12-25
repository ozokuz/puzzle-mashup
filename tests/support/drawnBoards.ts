import { vi } from "vitest";
import type { BoardEffects } from "../../src/app/render/boardEffects";
import type { BoardRenderer, BoardScene } from "../../src/app/render/boardRenderer";
import type { BoardView } from "../../src/core/boardView";

/** What a board asks its `SpriteBatch` to draw, in order. The test file has to mock that with `batchThatRecords`. */
const drawn: unknown[][] = [];

export const batchThatRecords = () => ({
  SpriteBatch: class {
    begin() {}
    end() {}
    scaled(_x: number, _y: number, _scale: number, draw: () => void) {
      draw();
    }
    text(...text: unknown[]) {
      drawn.push(["text", ...text]);
    }
    rect(...rect: unknown[]) {
      drawn.push(["rect", ...rect]);
    }
    picture(key: string, _size: unknown, _paint: unknown, ...place: unknown[]) {
      // Without white is the same as with none of it.
      drawn.push([key, ...place.slice(0, 5), place[5] ?? 0]);
    }
  },
});

/** One board with 20 pixels per cell, by a renderer with the mocked batch. */
export function drawnBy(renderer: BoardRenderer, view: BoardView, effects?: BoardEffects, cell = 20): unknown[][] {
  vi.stubGlobal("window", { devicePixelRatio: 1 });
  drawn.length = 0;
  renderer.drawBoard(view, 0, 0, cell, effects);
  return [...drawn];
}

/** Whole players, with what stands beside their boards. */
export function drawnByScene(renderer: BoardRenderer, scene: BoardScene, isReduced = false): unknown[][] {
  vi.stubGlobal("window", { devicePixelRatio: 1 });
  drawn.length = 0;
  renderer.draw(scene, isReduced);
  return [...drawn];
}
