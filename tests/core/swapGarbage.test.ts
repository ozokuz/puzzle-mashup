import { describe, expect, test } from "vitest";
import { Button } from "../../src/core/buttons";
import type { GarbageDelivery, SentAttack } from "../../src/core/garbage";
import { restoreMatch } from "../../src/core/match";
import { createStream, nextInt } from "../../src/core/random";
import { CALM } from "../support/panel";
import { game, SwapDriver } from "../support/swap";

const TETRA = game("tetra", [], "OOOOOOOO");
const BLOB = game("blob", [], "RGBYRGBYRGBY");
const CAPSULE = game("capsule", [], "RYBYRYBYRYBY");
const PANEL = game("panel", ["RGBYRG"], CALM);
/** Turn, then drop, for a quad of 24 units. */
const QUAD = game("tetra", [...Array<string>(4).fill("#####.####"), "....##...."], "IOOO");
/** Drop for a double of 6 units. */
const DOUBLE = game("tetra", ["####..####", "####..####", "....##...."], "OOOO");
/** Far enough away that nothing lands meanwhile. */
const LONG = 100_000;

/** The boards of the seats in `give`. The sender's other board is there to send from, too. */
const RECEIVER = [TETRA, BLOB, CAPSULE, PANEL];
const SENDER = [TETRA, BLOB, CAPSULE, PANEL];

interface Sent extends Partial<SentAttack> { fromBoard?: number; forBoard?: number; travel?: number; units: number; arrives: number }

/** Garbage for seat 0 from an attack of `units` by one of seat 1's boards, as `arrives` units for one of seat 0's boards. */
function give(d: SwapDriver, { units, sameGame, growth = 1000, fromBoard = 0, forBoard = 0, arrives, travel = LONG }: Sent): SwapDriver {
  const frame = d.match.roundFrame;
  const delivery: GarbageDelivery = {
    seat: 0, from: 1, fromBoard, forBoard, units: arrives, frame, readyFrame: frame + travel, attack: { units, ...(sameGame && { sameGame }), growth },
  };
  d.events.push(...d.match.step([], [delivery]));
  return d;
}

const waiting = (d: SwapDriver) => d.view().waitingGarbage;
/** What waits on each of the first turns. */
const onTurns = (d: SwapDriver, turns: number[]) => turns.map((turn) => waiting(d.swapNow(turn).frames(1)));

describe("waiting garbage at a swap (GDD 4.2)", () => {
  test("it is recalculated from its original strength, for the new game's percentage", () => {
    // A quad: 24 units at 100% to Tetra, 35% to Blob, 75% to Capsule and 25% to Panel.
    const d = new SwapDriver([RECEIVER, [QUAD, BLOB]], undefined, { travelFrames: LONG });
    d.frames(1, 0, Button.RotateCw).frames(1, 0, Button.HardDrop).frames(1);
    expect(waiting(d)).toBe(24);
    const saved = d.match.save();
    expect(onTurns(d, [1, 2, 3, 4, 6, 5, 7, 8])).toEqual([8, 18, 6, 24, 18, 8, 6, 24]);
    expect(saved.state.round.seats[0]!.waiting).toMatchObject([{ units: 24, from: 1, fromBoard: 0, forBoard: 0, attack: { units: 24, growth: 1000 } }]);
  });

  test("the sender's board at the time of the attack decides, wherever both are now", () => {
    // 100 units from Blob: 45%, 10%, 33% and 10%.
    const d = give(new SwapDriver([RECEIVER, SENDER]), { units: 100, fromBoard: 1, arrives: 45 });
    expect(onTurns(d, [1, 2, 3, 4])).toEqual([10, 33, 10, 45]);
  });

  test("the rule preset of the receiver's new board counts", () => {
    const matchups = structuredClone(new SwapDriver([RECEIVER]).match.setup.tuning!.matchups);
    matchups.classic.tetra.blob = 50;
    const classic = game("blob", [], "RGBYRGBYRGBY", "classic");
    for (const [blob, units] of [[classic, 12], [BLOB, 8]] as const) {
      const d = give(new SwapDriver([[TETRA, blob], SENDER], undefined, { matchups }), { units: 24, arrives: 24 });
      expect(onTurns(d, [1])).toEqual([units]);
    }
  });

  test.each([
    // The swap is on frame 30. The quad lands on frame 1 of its own board's play.
    ["it is on its way during the swap", 20],
    ["it was sent on the last frame before the swap", 29],
  ])("garbage counts for the new game when %s", (_, at) => {
    const d = new SwapDriver([[TETRA, BLOB], [QUAD, CAPSULE]], 30);
    d.frames(1, 0, Button.RotateCw).frames(at - 1).frames(1, 0, Button.HardDrop);
    expect(d.of("garbageSent", undefined, 1)).toMatchObject([{ to: 0, units: 24 }]);
    while (d.match.roundFrame <= 30) d.frames(1);
    expect(waiting(d)).toBe(8);
    expect(d.view().incoming.map(({ onTheWay }) => onTheWay)).toEqual([true]);
    d.toSwap().frames(1);
    expect(waiting(d)).toBe(24);
  });

  test("it lands in the new game's shape and by its landing limit", () => {
    // 24 units become 18 for Capsule, which takes 4 at a time and rows of 8.
    const d = give(new SwapDriver([[TETRA, CAPSULE], SENDER]), { units: 24, arrives: 24, travel: 0 }).swapNow(1).frames(1);
    expect(d.view().incoming.map(({ units }) => units)).toEqual([4, 8, 4, 2]);
    d.frames(1, Button.HardDrop).frames(60);
    expect(d.of("garbageLanded", 1)).toMatchObject([{ units: 4 }]);
    expect(waiting(d)).toBe(14);
  });

  test("what landed stays gone", () => {
    const d = give(new SwapDriver([[TETRA, CAPSULE], SENDER]), { units: 24, arrives: 24, travel: 0 }).swapNow(1).frames(1);
    d.frames(1, Button.HardDrop).frames(60).swapNow(2).frames(1);
    // 14 of 18 are left of 24: 18 2/3. The fraction isn't shown, but isn't lost either.
    expect(waiting(d)).toBe(18);
    expect(onTurns(d, [3, 4])).toEqual([14, 18]);
  });

  test("attacks too small for a unit add up, and come back in full", () => {
    // Each is 1 unit for Tetra and a quarter for Panel.
    const d = new SwapDriver([[TETRA, PANEL], SENDER]);
    for (let i = 0; i < 9; i++) give(d, { units: 1, arrives: 1 });
    expect(onTurns(d, [1, 2, 3, 4])).toEqual([2, 9, 2, 9]);
  });

  test("a fraction of a unit neither lands, shows nor counts as waiting, but a later attack completes it", () => {
    const d = give(new SwapDriver([[TETRA, BLOB], SENDER]), { units: 2, arrives: 2, travel: 0 }).swapNow(1).frames(1);
    // 0.7 units.
    expect(d.view()).toMatchObject({ waitingGarbage: 0, incoming: [] });
    d.frames(1, Button.HardDrop).frames(60);
    expect(d.of("garbageLanded")).toEqual([]);
    give(d, { units: 20, arrives: 7, forBoard: 1 });
    expect(waiting(d)).toBe(7);
    give(d, { units: 1, arrives: 1, forBoard: 0 });
    expect(waiting(d)).toBe(8);
  });
});

describe("same-game and translated garbage", () => {
  test("a Capsule attack counts by pieces for Capsule, and by units for the others", () => {
    // 2 pieces at 275%, or 4 units at 200%, 60% and 40%.
    const d = give(new SwapDriver([RECEIVER, SENDER]), { units: 40, sameGame: [20], fromBoard: 2, arrives: 80 });
    expect(onTurns(d, [1, 2, 3, 4])).toEqual([24, 55, 16, 80]);
  });

  test("a Panel combo is several blocks for Panel, and one attack for the others", () => {
    const matchups = structuredClone(new SwapDriver([RECEIVER]).match.setup.tuning!.matchups);
    matchups.modern.panel = { tetra: 100, blob: 100, capsule: 100, panel: 100 };
    const d = new SwapDriver([[PANEL, TETRA], SENDER], undefined, { matchups });
    const pieces = () => d.view().incoming.map(({ units }) => units);
    give(d, { units: 12, sameGame: [5, 4, 3], fromBoard: 3, arrives: 12 });
    expect(pieces()).toEqual([5, 4, 3]);
    d.swapNow(1).frames(1);
    expect(pieces()).toEqual([12]);
    d.swapNow(2).frames(1);
    expect(pieces()).toEqual([5, 4, 3]);
  });

  test("garbage from Panel lands without a limit on Panel only while Panel is active", () => {
    const attack = { units: 60, sameGame: [60], fromBoard: 3, travel: 0 };
    const d = give(new SwapDriver([[TETRA, PANEL], SENDER]), { ...attack, arrives: 60 }).swapNow(1).frames(1);
    // 60 units at 50%, which is more than the 24 that others can land at once.
    expect(d.of("garbageLanded", 1)).toMatchObject([]);
    d.frames(100);
    expect(d.of("garbageLanded", 1)).toMatchObject([{ units: 30 }]);
    const other = give(new SwapDriver([[TETRA, PANEL], SENDER]), { ...attack, fromBoard: 0, units: 120, arrives: 120 }).swapNow(1).frames(100);
    expect(other.of("garbageLanded", 1)[0]).toMatchObject({ units: 24 });
  });
});

describe("cancelling around a swap", () => {
  const start = () => give(new SwapDriver([[DOUBLE, BLOB], [TETRA, BLOB]], undefined, { openerPlacements: 0 }), { units: 24, arrives: 24 });

  test("what was cancelled before a swap stays gone", () => {
    const d = start().frames(1, Button.HardDrop);
    expect(d.of("garbageCancelled")).toMatchObject([{ units: 6, board: 0 }]);
    // 18 of 24, at 35%.
    expect(waiting(d)).toBe(18);
    expect(onTurns(d, [1, 2, 3])).toEqual([6, 18, 6]);
  });

  test("an attack after the swap cancels as many units of the new game as it would send", () => {
    const d = give(new SwapDriver([[BLOB, DOUBLE], [TETRA, BLOB]], undefined, { openerPlacements: 0 }), { units: 24, arrives: 8, forBoard: 0 });
    d.swapNow(1).frames(1);
    // 8 units for Blob are 22 6/7 for Tetra.
    expect(waiting(d)).toBe(22);
    d.frames(1, Button.HardDrop);
    expect(d.of("garbageCancelled")).toMatchObject([{ units: 6, board: 1 }]);
    expect(waiting(d)).toBe(16);
    // 16 6/7 at 35% are 5.9.
    expect(onTurns(d, [2, 3])).toEqual([5, 16]);
  });

  test("a clear on the board that was left cancels what waits for the active one", () => {
    const d = start().frames(1, Button.Left).frames(1, Button.Right).swapNow(1).frames(1);
    expect(waiting(d)).toBe(8);
    d.settle();
    expect(d.of("garbageCancelled")).toMatchObject([{ units: 6, board: 0 }]);
    expect(waiting(d)).toBe(2);
    // 2.4 of 8.4 are left.
    expect(onTurns(d, [2])).toEqual([6]);
  });
});

/** Pieces that clear all the time, so that there is much to cancel with. */
const BUSY = [game("tetra", [], "I".repeat(200)), game("blob", [], "R".repeat(400)), game("capsule", ["R......."], "R".repeat(400)), PANEL];
/** GDD 3.2, from Tetra to each of them. */
const PERCENT = [100n, 35n, 75n, 25n];

test("however often players swap, nothing is lost or gained", () => {
  const totals = { swaps: 0, landed: 0, cancelled: 0, checks: 0 };
  for (let seed = 1; seed <= 40; seed++) {
    const random = createStream(seed);
    // Panel only reports garbage that has come all the way in. So in rounds with Panel it never gets to land.
    const boards = seed % 2 === 0 ? BUSY : BUSY.slice(0, 3);
    const d = new SwapDriver([boards, SENDER], 1 + nextInt(random, 25), { openerPlacements: nextInt(random, 2) * 14 });
    // What should be left, in Tetra units. As a fraction, so that it is exact.
    const denominator = 100n * 35n * 75n * 25n;
    let left = 0n;
    const worth = (units: number, board: number) => (BigInt(units) * denominator * 100n) / PERCENT[board]!;
    for (let i = 0; i < 1500 && d.view().alive; i++) {
      const frame = d.match.roundFrame;
      const active = Math.floor(frame / d.interval) % boards.length;
      const deliveries: GarbageDelivery[] = [];
      if (nextInt(random, 40) === 0) {
        // Some arrive as units for a board that isn't active any more.
        const [units, forBoard] = [1 + nextInt(random, 12), nextInt(random, boards.length)];
        const ready = frame + (boards === BUSY ? LONG : nextInt(random, 3) * 30);
        deliveries.push({ seat: 0, from: 1, fromBoard: 0, forBoard, units, frame, readyFrame: ready, attack: { units: 1 + nextInt(random, 90), growth: 1000 } });
        left += worth(units, forBoard);
      }
      const buttons = [0, Button.HardDrop, Button.Left, Button.Right, Button.RotateCw, Button.Swap][nextInt(random, 6)]!;
      const events = d.match.step([buttons], deliveries);
      for (const event of events) {
        if (!("seat" in event) || event.seat !== 0) continue;
        if (event.type === "swapped") totals.swaps++;
        if (event.type === "garbageLanded" || event.type === "garbageCancelled") {
          left -= worth(event.units, active);
          totals[event.type === "garbageLanded" ? "landed" : "cancelled"] += event.units;
        }
      }
      if (!d.view().alive) break;
      // Rounding up may add a hundred-millionth of a unit here and there, but never takes any away.
      const expected = left * PERCENT[active]! / 100n;
      const least = Number(expected / denominator);
      const most = Number((expected + denominator / 100_000n) / denominator);
      const units = d.view().waitingGarbage;
      if (units < least || units > most) throw new Error(`Seed ${seed}, frame ${frame}: ${units} units wait, not ${least}`);
      totals.checks++;
    }
  }
  expect(totals.swaps).toBeGreaterThan(1000);
  expect(totals.landed).toBeGreaterThan(300);
  expect(totals.cancelled).toBeGreaterThan(100);
  expect(totals.checks).toBeGreaterThan(5000);
});

test("with attacks from every game at once, each unit is accounted for, and swapping there and back changes nothing", () => {
  const totals = { trips: 0, landed: 0, cancelled: 0, sent: 0 };
  for (let seed = 1; seed <= 45; seed++) {
    const random = createStream(seed);
    const boards = BUSY.slice(0, 3);
    const d = new SwapDriver([boards, SENDER], 1 + nextInt(random, 30), { openerPlacements: 0 });
    for (let i = 0; i < 1000 && d.view().alive; i++) {
      const frame = d.match.roundFrame;
      const turn = Math.floor(frame / d.interval);
      const deliveries: GarbageDelivery[] = [];
      if (nextInt(random, 30) === 0) {
        const [fromBoard, units] = [nextInt(random, 4), 1 + nextInt(random, 6)];
        const attack = { units: 2 * units, ...(fromBoard >= 2 && { sameGame: fromBoard === 2 ? [units] : [units, units] }), growth: 1000 + nextInt(random, 5) * 250 };
        deliveries.push({ seat: 0, from: 1, fromBoard, forBoard: turn % 3, units, frame, readyFrame: frame + 20 * nextInt(random, 3), attack });
        totals.sent += units;
      }
      const isSwap = frame > 0 && frame % d.interval === 0;
      let expected = d.view().waitingGarbage + deliveries.reduce((sum, { units }) => sum + units, 0);
      const events = d.match.step([[0, Button.HardDrop, Button.Left, Button.Right][nextInt(random, 4)]!], deliveries);
      for (const event of events) {
        if (!("seat" in event) || event.seat !== 0 || (event.type !== "garbageLanded" && event.type !== "garbageCancelled")) continue;
        expected -= event.units;
        totals[event.type === "garbageLanded" ? "landed" : "cancelled"] += event.units;
      }
      if (!d.view().alive) break;
      const { waitingGarbage, incoming } = d.view();
      if (!isSwap && waitingGarbage !== expected) throw new Error(`Seed ${seed}, frame ${frame}: ${waitingGarbage} units wait, not ${expected}`);
      if (incoming.some(({ units }) => units <= 0)) throw new Error(`Seed ${seed}, frame ${frame}: an empty piece`);

      // On a copy: once around, one frame on each board.
      if (nextInt(random, 10) > 0) continue;
      const saved = d.match.save();
      saved.setup.swapFrames = 1;
      saved.state.round.frame = 3000 + (turn % 3) + 1;
      for (const waiting of saved.state.round.seats[0]!.waiting) waiting.readyFrame = LONG;
      const copy = restoreMatch(saved);
      const around = [0, 1, 2].flatMap(() => copy.step([]));
      if (around.some((event) => event.type === "garbageCancelled" || event.type === "roundOver")) continue;
      if (copy.view(0).waitingGarbage !== waitingGarbage) throw new Error(`Seed ${seed}, frame ${frame}: the way around made ${waitingGarbage} into ${copy.view(0).waitingGarbage}`);
      totals.trips++;
    }
  }
  expect(totals.sent).toBeGreaterThan(1000);
  expect(totals.landed).toBeGreaterThan(300);
  expect(totals.cancelled).toBeGreaterThan(100);
  expect(totals.trips).toBeGreaterThan(500);
});

describe("targeting (GDD 5.2)", () => {
  test("garbage that comes to nothing on the active board has no attacker, until a board where it counts", () => {
    const d = give(new SwapDriver([RECEIVER, SENDER]), { units: 1, arrives: 1 });
    expect(d.match.attackers(0)).toEqual([1]);
    // A unit at 25% is less than one on a Panel board.
    d.swapNow(3).frames(1);
    expect([waiting(d), d.match.attackers(0)]).toEqual([0, []]);
    d.swapNow(4).frames(1);
    expect([waiting(d), d.match.attackers(0)]).toEqual([1, [1]]);
  });

  test("Eliminations goes by the board that is active, whatever the others look like", () => {
    const tetra = (rows: number) => game("tetra", Array<string>(rows).fill("####.#####"), "OOOO");
    const blob = (rows: number) => game("blob", Array.from({ length: rows }, (_, i) => (i % 2 === 0 ? "R....." : "G.....")), "RGBYRGBYRGBY");
    const d = new SwapDriver([[TETRA, BLOB], [tetra(1), blob(8)], [tetra(6), blob(1)]]);
    d.match.step([], [], [{ seat: 0, frame: 0, choice: "eliminations" }]);
    d.frames(1);
    expect(d.match.targets[0]).toBe(2);
    d.swapNow(1).frames(2);
    expect(d.match.targets[0]).toBe(1);
  });
});
