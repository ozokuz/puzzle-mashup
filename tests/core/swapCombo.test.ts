import { describe, expect, test } from "vitest";
import { Button } from "../../src/core/buttons";
import { SWAP_COMBO_FRAMES } from "../../src/core/swap";
import { DEFAULT_TUNING, setMatchup, type MatchTuning } from "../../src/core/tuning";
import { GAME_MODES } from "../../src/core/gameModes";
import { FOUR_LINES } from "../support/capsule";
import { CALM } from "../support/panel";
import { game, SwapDriver } from "../support/swap";

/** Everything counts in full, so that only the combo changes a number. */
const PLAIN = GAME_MODES.reduce<MatchTuning>(
  (tuning, sender) => GAME_MODES.reduce((t, gameMode) => setMatchup(t, sender, { gameMode, rulePreset: "modern" }, 100), tuning), DEFAULT_TUNING);

const TETRA = game("tetra", [], "OOOOOOOO");
/** Turn, then drop, for a quad of 24 units. */
const QUAD = game("tetra", [...Array<string>(4).fill("#####.####"), "....##...."], "IOOO");
/** Every drop of an O clears two lines, six times. */
const DOUBLES = game("tetra", [...Array<string>(12).fill("####..####"), "....##...."], "OOOOOOOOOO");
/** Drop for one pop of four, which is too little to send anything. */
const POP = game("blob", ["RR....", "RGB..."], "RGYGYGYG");
/** Drop for a two-link chain, which sends 5 units with its second link. */
const CHAIN = game("blob", ["B.....", "RR....", "BBB..Y"], "RRYGYGYG");
const OPPONENT = [TETRA, game("blob", [], "RGRGRGRG")];

/** Plays on for as long as this is so. */
function wait(d: SwapDriver, isSo: () => boolean, buttons = 0): void {
  for (let i = 0; isSo(); i++) {
    if (i === 600) throw new Error("It never happened");
    d.frames(1, buttons);
  }
}
const combo = (d: SwapDriver) => d.view().swap!.combo;
const bonus = (d: SwapDriver) => combo(d)?.bonusPercent ?? 0;
const sent = (d: SwapDriver) => d.of("garbageSent").map(({ units }) => units);
/** Tetra takes 20 frames to clear, and only then can the next piece drop. */
const afterClear = (d: SwapDriver) => d.frames(20);
const drop = (d: SwapDriver) => d.frames(1, Button.HardDrop).frames(1);

/** Pops blobs on the first board. Then the swap comes, and the next frame is this long after the pop. */
function popThen(gap: number, second = DOUBLES, tuning: Partial<MatchTuning> = {}): SwapDriver {
  const d = new SwapDriver([[POP, second], OPPONENT], undefined, { ...PLAIN, ...tuning }).retime(3000, 0, 2900).frames(1, Button.HardDrop);
  wait(d, () => d.of("blobsPopped").length === 0);
  const popped = d.match.roundFrame - 1;
  wait(d, () => d.view().falling.length === 0);
  return d.retime(3000, 1, popped + gap - 3000);
}

describe("the swap combo (GDD 4.2)", () => {
  test("GDD's example: a quad that lands after the swap is extended with a Blob pop", () => {
    const d = new SwapDriver([[QUAD, CHAIN], OPPONENT], undefined, PLAIN).frames(1, Button.RotateCw).frames(1);
    wait(d, () => Math.min(...d.view().falling.map(({ y }) => y)) > 1, Button.SoftDrop);
    d.swapNow(1).frames(1);
    expect(d.of("linesCleared")).toEqual([]);
    wait(d, () => d.of("linesCleared", 0).length === 0);
    expect(sent(d)).toEqual([24]);
    expect(combo(d)).toBeNull();
    d.frames(1, Button.HardDrop);
    wait(d, () => d.of("blobsPopped", 1).length === 0);
    expect(combo(d)).toEqual({ bonusPercent: 25, framesLeft: SWAP_COMBO_FRAMES });
    wait(d, () => d.of("blobsPopped", 1).length === 1);
    // Each link is a clear. The second one is 5 units, now with 50% more.
    expect(combo(d)).toEqual({ bonusPercent: 50, framesLeft: SWAP_COMBO_FRAMES });
    expect(sent(d)).toEqual([24, 7]);
  });

  test("every further clear within 5 seconds adds 25%, on any board, up to double", () => {
    const d = popThen(200);
    const bonuses = Array.from({ length: 6 }, () => bonus(drop(afterClear(d))));
    expect(bonuses).toEqual([25, 50, 75, 100, 100, 100]);
    // Fractions carry over: together it is as much as without rounding.
    const exact = d.of("attack").map(({ units }, i) => (units * (100 + bonuses[i]!)) / 100);
    expect(exact).toHaveLength(6);
    expect(exact[0]).toBe(7.5);
    expect(sent(d)[0]).toBe(7);
    expect(sent(d).reduce((sum, units) => sum + units)).toBe(Math.floor(exact.reduce((sum, units) => sum + units)));
  });

  test("a clear exactly 5 seconds after the last one still counts, and one frame later it doesn't", () => {
    expect(bonus(popThen(SWAP_COMBO_FRAMES).frames(1, Button.HardDrop))).toBe(25);
    expect(bonus(popThen(SWAP_COMBO_FRAMES + 1).frames(1, Button.HardDrop))).toBe(0);
  });

  test("clears on one board alone never make a combo", () => {
    const d = new SwapDriver([[DOUBLES, POP], OPPONENT], undefined, PLAIN);
    for (let i = 0; i < 5; i++) expect(bonus(drop(afterClear(d)))).toBe(0);
    expect(d.of("linesCleared")).toHaveLength(5);
    expect(sent(d)).toEqual(d.of("attack").map(({ units }) => units));
  });

  test("the time left counts down and the combo ends with it. Then a clear on the same board starts nothing", () => {
    const d = drop(popThen(200));
    expect(combo(d)).toEqual({ bonusPercent: 25, framesLeft: SWAP_COMBO_FRAMES - 1 });
    d.retime(3000, 1, (d.match.roundFrame % 3000) + SWAP_COMBO_FRAMES - 2);
    expect(combo(d)).toEqual({ bonusPercent: 25, framesLeft: 1 });
    d.frames(1);
    expect(combo(d)).toBeNull();
    expect(bonus(drop(d))).toBe(0);
  });

  test("the bonus applies before cancelling", () => {
    const d = popThen(200, DOUBLES, { openerPlacements: 0 }).give(0, 100);
    d.frames(1, Button.HardDrop);
    // 6 units with 25% more. The half that is left goes to the next attack.
    expect(d.of("garbageCancelled")).toMatchObject([{ units: 7 }]);
    expect(sent(d)).toEqual([]);
  });

  describe("Capsule, which attacks once nothing clears any more", () => {
    const FOUR = game("capsule", FOUR_LINES, "RBYRBYRR");
    const lines = (d: SwapDriver) => d.of("capsulesCleared").reduce((sum, clear) => sum + clear.lines, 0);
    const attacked = (d: SwapDriver, board: number) => {
      wait(d, () => d.of("attack", board).length === 0);
      return d.of("attack", board)[0]!.units;
    };

    test("sends by the bonus of its last link", () => {
      const d = popThen(150, FOUR).frames(1, Button.RotateCcw).frames(1, Button.HardDrop);
      expect(attacked(d, 1)).toBe(12);
      const links = d.of("capsulesCleared").length;
      expect(links).toBeGreaterThan(1);
      expect(sent(d)).toEqual([12 + 3 * links]);
    });

    test("gets nothing for a clear on another board in between", () => {
      const d = new SwapDriver([[FOUR, DOUBLES], OPPONENT], undefined, PLAIN).retime(3000, 0, 2850).frames(1, Button.RotateCcw).frames(1, Button.HardDrop);
      wait(d, () => lines(d) < 4);
      d.retime(3000, 1).frames(1, Button.HardDrop);
      expect(bonus(d)).toBe(25);
      expect(d.of("attack", 0)).toEqual([]);
      attacked(d, 0);
      // 7 of 7.5 units for the double, and 12.5 for the capsules.
      expect(sent(d)).toEqual([7, 12]);
    });
  });
});

describe("opener protection across boards (GDD 3.3)", () => {
  const cancelled = (openerPlacements: number, first: ReturnType<typeof game>, play: (d: SwapDriver) => void) => {
    const d = new SwapDriver([[first, DOUBLES], OPPONENT], undefined, { ...PLAIN, openerPlacements });
    play(d);
    d.swapNow(1).settle().give(0, 100).frames(1, Button.HardDrop);
    return d.of("garbageCancelled")[0]!.units;
  };

  test("placements on every board count together", () => {
    const place = (times: number) => (d: SwapDriver) => {
      for (let i = 0; i < times; i++) {
        d.frames(1, Button.HardDrop);
        wait(d, () => d.view().falling.length === 0);
      }
    };
    const blob = game("blob", [], "RGBYRGBYRGBY");
    expect([0, 1, 2].map((times) => cancelled(2, blob, place(times)))).toEqual([12, 12, 6]);
  });

  test("a swap in Panel uses up a smaller share than a placement", () => {
    const panel = game("panel", ["RGBYRG", "GBYRGB", "BYRGBY", "YRGBYR", "RGBYRG"], CALM);
    const swap = (times: number) => (d: SwapDriver) => {
      for (let i = 0; i < times; i++) d.tap(Button.Swap).frames(8);
      expect(d.of("panelsSwapped")).toHaveLength(times);
      expect(d.of("panelsCleared")).toEqual([]);
    };
    // 14 placements or 23 swaps. The drop is a 14th of the protection, which leaves room for 21 swaps.
    expect([20, 21, 22].map((times) => cancelled(14, panel, swap(times)))).toEqual([12, 12, 6]);
  });

  test("turned off, it protects nobody", () => {
    const d = new SwapDriver([[DOUBLES, POP], OPPONENT], undefined, { ...PLAIN, openerPlacements: 0 }).give(0, 100).frames(1, Button.HardDrop);
    expect(d.of("garbageCancelled")).toMatchObject([{ units: 6 }]);
  });
});
