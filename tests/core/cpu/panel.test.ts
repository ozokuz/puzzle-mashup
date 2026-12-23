import { describe, expect, test } from "vitest";
import type { BoardSetup } from "../../../src/core/board";
import { Button } from "../../../src/core/buttons";
import { createCpu } from "../../../src/core/cpu/cpuPlayer";
import { CPU_LEVELS, type CpuLevel } from "../../../src/core/cpu/levels";
import type { RulePreset } from "../../../src/core/gameModes";
import { createMatch } from "../../../src/core/match";
import { testCpu } from "../../support/cpu";
import { panelSetup } from "../../support/panel";

testCpu("panel");

const cpuAt = (level: CpuLevel, rulePreset: RulePreset, rows: string[], pieces?: string) => {
  const setup = panelSetup(rows, pieces, rulePreset);
  const match = createMatch({ matchType: "versus", seats: [{ board: setup }] }, 1);
  const cpu = createCpu(setup, level, 1, 0);
  const presses: { frame: number; buttons: number }[] = [];
  const events: string[] = [];
  return {
    match, presses, events,
    play(frames: number) {
      for (let i = 0; i < frames && match.phase === "playing"; i++) {
        const buttons = cpu.buttons(match.view(0));
        if (buttons) presses.push({ frame: match.roundFrame, buttons });
        events.push(...match.step([buttons]).map(({ type }) => type));
      }
      return this;
    },
  };
};

describe.each(["classic", "modern"] as const)("under garbage in %s", (preset) => {
  test.each(CPU_LEVELS)("level %i raises when only garbage makes the stack high", (level) => {
    const { presses } = cpuAt(level, preset, ["######", "######", "######", "######", "RGBYRG"]).play(120);
    expect(presses.some(({ buttons }) => buttons & Button.Raise)).toBe(true);
  });

  // A board of seed 6100010, on which the CPU waited for over 10 seconds.
  test.each([3, 4, 5] as const)("level %i works its way to a clear when no single plan makes one", (level) => {
    const played = cpuAt(level, preset, ["######", "######", "######", "######", "Y.....", "R....B", "R..R.G", "G..R.Y"], "RGBYRGBYRGBYGBYRGB").play(400);
    expect(played.presses[0]!.frame).toBeLessThan(60);
    expect(played.events).toContain("panelsCleared");
  });

  test.each([3, 4, 5] as const)("level %i slides a panel along the floor to its color", (level) => {
    const { events } = cpuAt(level, preset, [...Array<string>(10).fill("######"), "BB...B"]).play(120);
    expect(events).toContain("panelsCleared");
  });

  test.each([3, 4, 5] as const)("level %i doesn't raise right after the swap that makes a clear", (level) => {
    const { presses, events } = cpuAt(level, preset, [...Array<string>(9).fill("######"), "BB.B.."]).play(60);
    expect(events).toContain("panelsCleared");
    expect(presses.filter(({ buttons }) => buttons & Button.Raise)).toEqual([]);
  });

  // From seed 6100034. The top panel of the highest column can't move, but others can.
  test("level 5 moves other panels when the highest is locked in", () => {
    const { presses } = cpuAt(5, preset, ["######", "######", "######", "######", "..###.", "######", "....G.", ".####G", "#####P", ".P...P", ".BP..B", "GBR.YR"]).play(30);
    expect(presses.length).toBeGreaterThan(0);
  });

  test.each([3, 4, 5] as const)("level %i moves panels although garbage lies on the highest", (level) => {
    // Two colors only twice, so nothing can clear.
    const { events } = cpuAt(level, preset, ["######", "######", "######", "######", "######", "######", "R.....", "G.....", "B.....", "Y....."]).play(90);
    expect(events).toContain("panelsSwapped");
  });

  test.each(CPU_LEVELS)("level %i doesn't raise when that would bring garbage to the top", (level) => {
    const { presses } = cpuAt(level, preset, [...Array<string>(9).fill("######"), "RGBYRG", "GBYRGB"]).play(200);
    expect(presses.filter(({ buttons }) => buttons & Button.Raise)).toEqual([]);
  });
});

describe.each(["classic", "modern"] as const)("two CPUs of level 5 in %s", (rulePreset) => {
  test.each([6100010, 6100035, 6100038])("never go 2 seconds without a press while the board is calm, seed %i", (seed) => {
    const board: BoardSetup = { gameMode: "panel", rulePreset };
    const match = createMatch({ matchType: "versus", seats: [{ board }, { board }] }, seed);
    const cpus = [0, 1].map((seat) => createCpu(board, 5, seed, seat));
    const idle = [0, 0];
    let longest = 0;
    while (match.phase === "playing") {
      const views = match.views();
      const buttons = cpus.map((cpu, seat) => cpu.buttons(views[seat]!));
      buttons.forEach((mask, seat) => {
        idle[seat] = mask || views[seat]!.clearing.length > 0 ? 0 : idle[seat]! + 1;
        longest = Math.max(longest, idle[seat]!);
      });
      match.step(buttons);
    }
    expect(longest).toBeLessThanOrEqual(120);
  });
});

// Between deciding on a raise and pressing it, the stack can rise or garbage can arrive. Both happen on these seeds.
test.each([{ rulePreset: "classic", seed: 6155007 }, { rulePreset: "modern", seed: 6155003 }] as const)("two CPUs of level 3 in $rulePreset never raise into the top row", ({ rulePreset, seed }) => {
  const board: BoardSetup = { gameMode: "panel", rulePreset };
  const match = createMatch({ matchType: "versus", seats: [{ board }, { board }] }, seed);
  const cpus = [0, 1].map((seat) => createCpu(board, 3, seed, seat));
  let raises = 0;
  while (match.phase === "playing") {
    const views = match.views();
    const buttons = cpus.map((cpu, seat) => cpu.buttons(views[seat]!));
    buttons.forEach((mask, seat) => {
      if (!(mask & Button.Raise)) return;
      raises++;
      const { cells, waitingGarbage } = views[seat]!;
      const rows = Math.floor(cells.findLastIndex((tile) => tile !== 0) / 6) + 1;
      expect(rows + Math.ceil(waitingGarbage / 6), `frame ${match.roundFrame}`).toBeLessThan(11);
    });
    match.step(buttons);
  }
  expect(raises).toBeGreaterThan(10);
});
