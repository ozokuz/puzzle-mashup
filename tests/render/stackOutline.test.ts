import { expect, test } from "vitest";
import { columnTops } from "../../src/app/render/stackOutline";

test("a stack's outline runs over the highest block of each column, holes or not", () => {
  // Bottom row first.
  const cells = Uint8Array.from([1, 1, 0, 1, 0, 1, 0, 0, 0, 2, 0, 0]);
  expect(columnTops({ width: 4, cells })).toEqual([1, 3, 0, 1]);
  expect(columnTops({ width: 3, cells: new Uint8Array(6) })).toEqual([0, 0, 0]);
});
