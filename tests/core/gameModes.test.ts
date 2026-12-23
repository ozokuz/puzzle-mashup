import { expect, test } from "vitest";
import { GAME_MODES } from "../../src/core/gameModes";

test("the mashup has four distinct game modes", () => {
  expect(new Set(GAME_MODES).size).toBe(4);
});
