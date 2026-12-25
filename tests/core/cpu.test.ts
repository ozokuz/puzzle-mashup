// GDD 5.6. What each game's CPU must do is in tests/support/cpu.ts, run by the files in tests/core/cpu/.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { builtBoards } from "../../src/core/board";
import { CPU_LEVEL_NAMES, CPU_LEVELS, DEFAULT_CPU_LEVEL } from "../../src/core/cpu/levels";

test("there are seven named levels, and the middle one is the default", () => {
  expect(CPU_LEVELS.map((level) => `${level} ${CPU_LEVEL_NAMES[level]}`)).toEqual(["0 Starter", "1 Very Easy", "2 Easy", "3 Medium", "4 Hard", "5 Very Hard", "6 Insane"]);
  expect(DEFAULT_CPU_LEVEL).toBe(3);
});

test("every built game has its files with CPU, pairing and online tests", () => {
  for (const { gameMode } of builtBoards()) {
    for (const folder of ["cpu", "pairings", "../net/pairs"]) {
      expect(existsSync(join(import.meta.dirname, folder, `${gameMode}.test.ts`)), `${folder}, ${gameMode}`).toBe(true);
    }
  }
});
