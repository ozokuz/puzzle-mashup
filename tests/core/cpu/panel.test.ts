import { describe, expect, test } from "vitest";
import type { BoardSetup } from "../../../src/core/board";
import { Button } from "../../../src/core/buttons";
import { createCpu, type CpuDecision } from "../../../src/core/cpu/cpuPlayer";
import { CPU_LEVELS, type CpuLevel } from "../../../src/core/cpu/levels";
import type { RulePreset } from "../../../src/core/gameModes";
import { createMatch } from "../../../src/core/match";
import { CpuAlone, testCpu } from "../../support/cpu";
import { panelSetup, printPanels } from "../../support/panel";

testCpu("panel");

const cpuAt = (level: CpuLevel, rulePreset: RulePreset, rows: string[], pieces?: string) => new CpuAlone(panelSetup(rows, pieces, rulePreset), level);

describe.each(["classic", "modern"] as const)("under garbage in %s", (preset) => {
  test.each(CPU_LEVELS)("level %i raises when only garbage makes the stack high", (level) => {
    const { presses } = cpuAt(level, preset, ["######", "######", "######", "######", "RGBYRG"]).playFrames(120);
    expect(presses.some(({ buttons }) => buttons & Button.Raise)).toBe(true);
  });

  test.each(CPU_LEVELS)("level %i holds the button until the row is in, and no longer", (level) => {
    const alone = cpuAt(level, preset, ["######", "######", "######", "######", "RGBYRG"]);
    const risen = () => printPanels(alone.view).length * 16 + alone.view.rising!.sixteenths;
    alone.playUntil(() => alone.presses.some(({ buttons }) => buttons & Button.Raise));
    const missing = 6 * 16 - risen();
    alone.playFrames(missing);
    expect(risen()).toBe(6 * 16);
    alone.playFrames(1);
    expect(alone.presses.filter(({ buttons }) => buttons & Button.Raise)).toHaveLength(missing + 1);
  });

  // The others think until the row is in.
  test("level 6 plays on while it holds the button", () => {
    const { presses } = cpuAt(6, preset, ["R.....", "RGBYRG"]).playFrames(300);
    expect(presses.some(({ buttons }) => buttons & Button.Raise && buttons !== Button.Raise)).toBe(true);
  });

  // A board of seed 6100010, on which the CPU waited for over 10 seconds.
  test.each([3, 4, 5, 6] as const)("level %i works its way to a clear when no single plan makes one", (level) => {
    const played = cpuAt(level, preset, ["######", "######", "######", "######", "Y.....", "R....B", "R..R.G", "G..R.Y"], "RGBYRGBYRGBYGBYRGB").playFrames(400);
    expect(played.presses[0]!.frame).toBeLessThan(60);
    expect(played.of("panelsCleared")).not.toEqual([]);
  });

  test.each([3, 4, 5, 6] as const)("level %i slides a panel along the floor to its color", (level) => {
    const played = cpuAt(level, preset, [...Array<string>(10).fill("######"), "BB...B"]).playFrames(120);
    expect(played.of("panelsCleared")).not.toEqual([]);
  });

  test.each([3, 4, 5, 6] as const)("level %i doesn't raise right after the swap that makes a clear", (level) => {
    const played = cpuAt(level, preset, [...Array<string>(9).fill("######"), "BB.B.."]).playFrames(level === 3 ? 90 : 60);
    expect(played.of("panelsCleared")).not.toEqual([]);
    expect(played.presses.filter(({ buttons }) => buttons & Button.Raise)).toEqual([]);
  });

  // From seed 6100034. The top panel of the highest column can't move, but others can.
  test("level 6 moves other panels when the highest is locked in", () => {
    const { presses } = cpuAt(6, preset, ["######", "######", "######", "######", "..###.", "######", "....G.", ".####G", "#####P", ".P...P", ".BP..B", "GBR.YR"]).playFrames(30);
    expect(presses.length).toBeGreaterThan(0);
  });

  test.each([3, 4, 5, 6] as const)("level %i moves panels although garbage lies on the highest", (level) => {
    // Two colors only twice, so nothing can clear.
    const played = cpuAt(level, preset, ["######", "######", "######", "######", "######", "######", "R.....", "G.....", "B.....", "Y....."]).playFrames(90);
    expect(played.of("panelsSwapped")).not.toEqual([]);
  });

  // Like seed 6831300, on which the CPU swapped the two left panels of the upper row to and fro until it lost.
  // Moving the red panel of the row second from below one to the left makes a clear.
  test.each([3, 4, 5, 6] as const)("level %i makes a clear instead of trading panels that lie between garbage", (level) => {
    const played = cpuAt(level, preset, ["######", "######", "######", "######", "GRYRYG", "######", "######", "R....Y", "G..B.R", "B.RR.G"]).playFrames(200);
    expect(played.of("panelsCleared")).not.toEqual([]);
  });

  // Level 3 doesn't plan enough swaps at once to bring them all the way.
  test.each([4, 5, 6] as const)("level %i brings panels of a color together while nothing can clear and it can't raise", (level) => {
    const alone = cpuAt(level, preset, [...Array<string>(10).fill("######"), "RGYB.R"]);
    const isTogether = () => /RR/.test(printPanels(alone.view).at(-1)!);
    alone.playUntil(() => isTogether() || alone.match.roundFrame >= 1200);
    expect(isTogether()).toBe(true);
  });

  // Seed 6834012, on which the CPU waited for 3.5 seconds.
  test.each([5, 6] as const)("level %i finds a clear that takes several drops", (level) => {
    const played = cpuAt(level, preset, ["..####", "#####.", ".####.", "######", "######", ".#####", "###...", "Y.RGY.", "######", ".G...G", "YR..RG"]).playFrames(240);
    expect(played.of("panelsCleared")).not.toEqual([]);
  });

  // From seed 6834010 against Tetra. The blue panel at the right moves one further, then the middle one, and the upper one drops between.
  test.each([3, 4, 5, 6] as const)("level %i makes room for a panel to drop into a line", (level) => {
    const played = cpuAt(level, preset, [...Array<string>(9).fill("######"), ".B###.", "RBB..."]).playFrames(150);
    expect(played.of("panelsCleared")).not.toEqual([]);
  });

  // From seed 6100035 on Modern. Nothing can clear, and no two different panels lie side by side.
  test("level 6 keeps moving when no two panels can trade places", () => {
    const { presses } = cpuAt(6, preset, [...Array<string>(11).fill("######"), "R...YY"]).playFrames(60);
    expect(presses.some(({ buttons }) => buttons & Button.Swap)).toBe(true);
  });

  test.each(CPU_LEVELS)("level %i doesn't raise when that would bring garbage to the top", (level) => {
    const { presses } = cpuAt(level, preset, [...Array<string>(9).fill("######"), "RGBYRG", "GBYRGB"]).playFrames(200);
    expect(presses.filter(({ buttons }) => buttons & Button.Raise)).toEqual([]);
  });
});

describe.each(["classic", "modern"] as const)("two CPUs of level 6 in %s", (rulePreset) => {
  test.each([6100010, 6100035, 6100038])("never go 2 seconds without a press while the board is calm, seed %i", (seed) => {
    const board: BoardSetup = { gameMode: "panel", rulePreset };
    const match = createMatch({ matchType: "versus", seats: [{ board }, { board }] }, seed);
    const cpus = [0, 1].map((seat) => createCpu(board, 6, seed, seat));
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

// Level 6 thinks for at least 6 frames. A longer search holds up its first press, and the board changes meanwhile.
test.each([
  { rulePreset: "classic", seed: 6840001 }, { rulePreset: "classic", seed: 6840002 },
  { rulePreset: "modern", seed: 1 }, { rulePreset: "modern", seed: 6840001 },
] as const)("two CPUs of level 6 in $rulePreset make every decision within 6 frames, seed $seed", ({ rulePreset, seed }) => {
  const board: BoardSetup = { gameMode: "panel", rulePreset };
  const match = createMatch({ matchType: "versus", seats: [{ board }, { board }] }, seed);
  const open: ({ decision: CpuDecision; since: number } | null)[] = [null, null];
  const cpus = [0, 1].map((seat) => createCpu(board, 6, seed, seat, (decision) => (open[seat] = { decision, since: match.roundFrame })));
  let decisions = 0;
  let longest = 0;
  while (match.phase === "playing") {
    const views = match.views();
    const buttons = cpus.map((cpu, seat) => cpu.buttons(views[seat]!));
    open.forEach((current, seat) => {
      if (!current) return;
      longest = Math.max(longest, match.roundFrame - current.since);
      if (current.decision.chosen === null) return;
      decisions++;
      open[seat] = null;
    });
    match.step(buttons);
  }
  expect(decisions).toBeGreaterThan(100);
  expect(longest).toBeLessThanOrEqual(6);
}, 30_000);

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
