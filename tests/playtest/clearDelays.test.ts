// #105: the playtest's own idea of Tetra's clear delay. It must accept a real clear and notice broken frames.
import { expect, test } from "vitest";
import type { BoardView } from "../../src/core/boardView";
import { checkFrame } from "../../tools/playtest/invariants";
import { Button, SoloDriver } from "../support/drive";

/** The view before and after the next frame, and its events. */
function next(d: SoloDriver, buttons = 0) {
  const [before, seen] = [d.view, d.events.length];
  d.frames(1, buttons);
  return { before, after: d.view, events: d.events.slice(seen) };
}
const clearing = () => new SoloDriver({ rows: ["JJ........", "LLL....LLL"], pieces: "IOT" }, 1, "modern");
type Frame = ReturnType<typeof next>;
const check = ({ before, after, events }: Frame, change: Partial<BoardView> = {}) => () => checkFrame(before, { ...after, ...change }, events);

test("a clear is accepted on each of its frames", () => {
  const d = clearing();
  expect(check(next(d, Button.HardDrop))).not.toThrow();
  for (let i = 0; i < 25; i++) expect(check(next(d)), `${i} frames after the lock`).not.toThrow();
});

test("broken frames of a clear are noticed", () => {
  const d = clearing();
  const falling = d.view.falling;
  const lock = next(d, Button.HardDrop);
  expect(check(lock, { clearing: [] }), "a full row that isn't shown as clearing").toThrow("are shown as clearing");
  expect(check(lock, { clearing: lock.after.clearing.slice(1) })).toThrow("are shown as clearing");
  const { events } = lock;
  const twoLines = events.map((event) => (event.type === "linesCleared" ? { ...event, lines: 2 } : event));
  expect(check({ ...lock, events: twoLines })).toThrow("2 lines cleared");
  expect(check(next(d), { falling }), "a piece that comes too early").toThrow("while rows were clearing");
  d.frames(18);
  const gone = next(d);
  expect(gone.after.clearing).toEqual([]);
  expect(check(gone)).not.toThrow();
  const cells = gone.after.cells.slice();
  cells[0] = 0;
  expect(check(gone, { cells }), "more than the full rows went").toThrow("tiles");
});
