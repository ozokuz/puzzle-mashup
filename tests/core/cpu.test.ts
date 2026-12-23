// GDD 5.6. What each game's CPU must do is in tests/support/cpu.ts, run by the files in tests/core/cpu/.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { builtBoards } from "../../src/core/board";
import { CPU_LEVELS, DEFAULT_CPU_LEVEL } from "../../src/core/cpu/levels";

test("there are five levels, and the middle one is the default", () => {
  expect(CPU_LEVELS).toEqual([1, 2, 3, 4, 5]);
  expect(DEFAULT_CPU_LEVEL).toBe(3);
});

test("every built game has its files with CPU, pairing and online tests", () => {
  for (const { gameMode } of builtBoards()) {
    for (const folder of ["cpu", "pairings", "../net/pairs"]) {
      expect(existsSync(join(import.meta.dirname, folder, `${gameMode}.test.ts`)), `${folder}, ${gameMode}`).toBe(true);
    }
  }
});
