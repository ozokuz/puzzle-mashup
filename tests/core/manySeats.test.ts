// GDD 3.1, 3.3 and 5.2 with three or more players. Units everywhere; 6 are one Tetra row.
import { describe, expect, test } from "vitest";
import type { BoardSetup } from "../../src/core/board";
import { createMatch, MAX_SEATS, restoreMatch, type MatchSetup } from "../../src/core/match";
import { CrowdDriver } from "../support/crowd";
import { Button } from "../support/drive";
import { panelSetup } from "../support/panel";
import { percentages } from "../support/percentages";
import { DOUBLE, EMPTY_BLOB, EMPTY_TETRA, QUAD, start } from "../support/versus";

/** Round percentages, and no opener protection. */
const PLAIN = {
  ...percentages({ tetra: { tetra: 100, blob: 50, capsule: 100, panel: 50 }, capsule: { tetra: 100, blob: 50, capsule: 100, panel: 100 } }),
  openerPlacements: 0,
};
const EMPTY_CAPSULE = start("capsule", ["R......B"], "RBYRBYRR");
const EMPTY_PANEL = panelSetup(["RGBYRG"]);
/** One line with 2 viruses: 4 units, or 6 pieces for another Capsule player. */
const CAPSULE_CLEAR = start("capsule", ["RRr....B"], "RBYRBYRR");
const DOOMED = start("tetra", Array.from({ length: 20 }, () => "....ZZ...."), "OO");

/** Seat 0 clears a quad, worth 24 units at full strength. */
const quad = (d: CrowdDriver) => d.press({ 0: Button.RotateCw }).press({ 0: Button.HardDrop });
/** Seat 0 clears four lines at once: 4 pieces to Capsule, 12 units to the others. */
const clearCapsule = (d: CrowdDriver) =>
  d.press({ 0: Button.RotateCcw }).press().press({ 0: Button.HardDrop }).until(() => d.of("attack").length > 0);

describe("what a target gets", () => {
  test.each([[1, 12], [2, 24], [3, 12]])("an attack goes whole to one opponent, at the percentage for their game: seat %i gets %i", (to, units) => {
    const d = quad(new CrowdDriver([QUAD, EMPTY_BLOB, EMPTY_TETRA, EMPTY_PANEL], PLAIN).aim([to, 0, 0, 0]));
    expect(d.sent).toEqual([`0 > ${to}: ${units}`]);
  });

  test("a player of the same game gets the game's own garbage, though others play something else", () => {
    const at = (to: number) => clearCapsule(new CrowdDriver([CAPSULE_CLEAR, EMPTY_CAPSULE, EMPTY_TETRA], PLAIN).aim([to, 0, 0])).sent;
    expect(at(1)).toEqual(["0 > 1: 6"]);
    expect(at(2)).toEqual(["0 > 2: 4"]);
  });

  test("the receiver's rule preset decides the percentage for each opponent apart", () => {
    const { matchups } = PLAIN;
    const tuning = { ...PLAIN, matchups: { ...matchups, classic: { ...matchups.classic, tetra: { ...matchups.classic.tetra, tetra: 200 } } } };
    const classic = { ...EMPTY_TETRA, rulePreset: "classic" } as BoardSetup;
    const at = (to: number) => quad(new CrowdDriver([QUAD, EMPTY_TETRA, classic], tuning).aim([to, 0, 0])).sent;
    expect(at(1)).toEqual(["0 > 1: 24"]);
    expect(at(2)).toEqual(["0 > 2: 48"]);
  });
});

describe("cancelling goes by the game that the waiting garbage came from", () => {
  test.each([
    // The quad is worth 12 against Blob's garbage. 6 of that use up half of it.
    [[[1, 6]], 2, 12], [[[1, 6]], 1, 6],
    // It is worth 24 against Tetra's. 6 use up a quarter.
    [[[2, 6]], 2, 18], [[[2, 6]], 1, 9],
    // Half for the first, a third of the whole for the second. A sixth is left.
    [[[1, 6], [2, 8]], 2, 4], [[[2, 8], [1, 6]], 2, 4], [[[1, 6], [2, 8]], 1, 2],
    [[[1, 6], [2, 12]], 2, 0], [[[1, 12]], 2, 0],
  ] as [number[][], number, number][])("with %j waiting, by sender, seat %i gets %i", (waiting, to, units) => {
    const d = new CrowdDriver([QUAD, EMPTY_BLOB, EMPTY_TETRA], PLAIN);
    for (const [from, amount] of waiting) d.give(0, amount!, from!);
    quad(d.aim([to, 0, 0]));
    expect(d.waiting(0)).toEqual([]);
    expect(d.of("garbageCancelled")).toMatchObject([{ seat: 0, units: waiting.reduce((sum, [, amount]) => sum + amount!, 0) }]);
    expect(d.sent).toEqual(units > 0 ? [`0 > ${to}: ${units}`] : []);
  });

  test("the oldest goes first, and what is out of reach keeps its sender", () => {
    const d = quad(new CrowdDriver([QUAD, EMPTY_BLOB, EMPTY_TETRA], PLAIN).give(0, 6, 1).give(0, 20, 2));
    expect(d.waiting(0)).toEqual([{ from: 2, units: 8 }]);
    expect(d.sent).toEqual([]);
  });

  test("Capsule cancels by pieces against Capsule's garbage and by units against other garbage", () => {
    const after = (from: number, units: number, to: number) =>
      clearCapsule(new CrowdDriver([CAPSULE_CLEAR, EMPTY_CAPSULE, EMPTY_TETRA], PLAIN).give(0, units, from).aim([to, 0, 0])).sent;
    expect(after(1, 3, 2)).toEqual(["0 > 2: 2"]); // 3 of 6 pieces, so half of 4 units is left
    expect(after(1, 3, 1)).toEqual(["0 > 1: 3"]);
    expect(after(2, 2, 1)).toEqual(["0 > 1: 3"]); // half
    expect(after(2, 2, 2)).toEqual(["0 > 2: 2"]);
  });

  test("opener protection looks at everything that waits, and cancels as much once more", () => {
    const tuning = { ...PLAIN, openerPlacements: 14 };
    // A double is worth 3 against Blob's and 6 against Tetra's. First it cancels 3 of Blob's 4. Again, it
    // cancels the last of them with a third, and 4 of Tetra's with the rest.
    const d = new CrowdDriver([DOUBLE, EMPTY_BLOB, EMPTY_TETRA], tuning).give(0, 4, 1).give(0, 10, 2).press({ 0: Button.HardDrop });
    expect(d.of("garbageCancelled")).toMatchObject([{ units: 8 }]);
    expect(d.waiting(0)).toEqual([{ from: 2, units: 6 }]);
    expect(d.sent).toEqual([]);
  });
});

describe("fractions", () => {
  const rows = Array<string>(4).fill("####..####");
  /** Two doubles, 6 units each: 1.5 to Tetra and 0.75 to Blob at a quarter of the strength. */
  const TWICE: BoardSetup = start("tetra", [...rows, "....##...."], "OOO");
  const quarter = { ...PLAIN, multiplierPercent: 25 };

  test.each([
    [1, 1, ["0 > 1: 1"]], // 0.75, then 1.5
    [2, 1, ["0 > 2: 1", "0 > 1: 1"]], // 1.5, then 0.75 and the half left
    [1, 2, ["0 > 2: 2"]], // 0.75, then 1.5 and that: 2.25
    [2, 2, ["0 > 2: 1", "0 > 2: 2"]],
  ] as const)("carry over to the next attack, whoever gets it: seat %i, then seat %i", (first, second, sent) => {
    const d = new CrowdDriver([TWICE, EMPTY_BLOB, EMPTY_TETRA], quarter).aim([first, 0, 0]).press({ 0: Button.HardDrop });
    d.frames(20).aim([second, 0, 0]).press({ 0: Button.HardDrop });
    expect(d.of("attack")).toMatchObject([{ units: 6 }, { units: 6 }]);
    expect(d.sent).toEqual(sent);
  });

  test("what cancelling leaves over is not lost", () => {
    // Against 2 from Tetra, 1.5 cancel 1 and leave 0.5. The next 1.5 and that cancel 1 more, and 1 is left.
    const d = new CrowdDriver([TWICE, EMPTY_BLOB, EMPTY_TETRA], quarter).give(0, 2, 2);
    d.press({ 0: Button.HardDrop }).frames(20).aim([2, 0, 0]).press({ 0: Button.HardDrop });
    expect(d.of("garbageCancelled")).toMatchObject([{ units: 1 }, { units: 1 }]);
    expect(d.sent).toEqual(["0 > 2: 1"]);
  });
});

describe("landing", () => {
  test("in Panel, only garbage from other Panel players has no limit", () => {
    const landed = (...garbage: [units: number, from?: number][]) => {
      const d = new CrowdDriver([EMPTY_PANEL, EMPTY_PANEL, EMPTY_TETRA], PLAIN);
      d.match.step([], garbage.map(([units, from]) => ({ seat: 0, units, frame: 0, ...(from === undefined ? {} : { from }) })));
      d.until(() => d.of("garbageLanded").length > 0).frames(3);
      return [d.of("garbageLanded").reduce((sum, e) => sum + e.units, 0), d.waiting(0)];
    };
    expect(landed([40, 1])).toEqual([40, []]);
    expect(landed([40, 2])).toEqual([24, [{ from: 2, units: 16 }]]);
    expect(landed([40])).toEqual([24, [{ units: 16 }]]);
    expect(landed([40, 2], [36, 1])).toEqual([60, [{ from: 2, units: 16 }]]);
    expect(landed([36, 1], [40, 2], [6, 1])).toEqual([66, [{ from: 2, units: 16 }]]);
  });

  test("small rests from several players land together, and what stays keeps its sender", () => {
    const d = new CrowdDriver([EMPTY_TETRA, EMPTY_BLOB, EMPTY_CAPSULE], PLAIN).give(0, 4, 1).give(0, 1, 2);
    d.press({ 0: Button.HardDrop });
    expect(d.of("garbageLanded")).toEqual([]);
    expect(d.waiting(0)).toEqual([{ from: 1, units: 4 }, { from: 2, units: 1 }]);
    d.give(0, 3, 2).press({ 0: Button.HardDrop });
    expect(d.of("garbageLanded")).toMatchObject([{ units: 6 }]);
    expect(d.waiting(0)).toEqual([{ from: 2, units: 2 }]);
  });
});

describe("attacks on the same frame", () => {
  const together = (targets: number[], boards = [QUAD, QUAD, DOUBLE]) => {
    const all = (button: number, only = boards.map(() => true)) => Object.fromEntries(boards.map((_, i) => [i, only[i] ? button : 0]));
    return new CrowdDriver(boards, PLAIN).aim(targets).press(all(Button.RotateCw, boards.map((board) => board === QUAD))).press(all(Button.HardDrop));
  };

  test("cancel out only between two players who target each other", () => {
    expect(together([2, 0, 0]).sent).toEqual(["0 > 2: 18", "1 > 0: 24"]);
    expect(together([1, 2, 0]).sent).toEqual(["0 > 1: 24", "1 > 2: 24", "2 > 0: 6"]);
  });

  test("all go by the targets from before the frame", () => {
    // Seat 0's garbage doesn't change whom seat 1 hits.
    expect(together([2, 2, 1]).sent).toEqual(["0 > 2: 24", "1 > 2: 18"]);
  });

  test("the order of the seats makes no difference", () => {
    const boards = [QUAD, EMPTY_BLOB, DOUBLE, QUAD];
    const targets = [2, 0, 0, 1];
    const outcome = (order: number[]) => {
      const seatOf = (player: number) => order.indexOf(player);
      const d = together(order.map((player) => seatOf(targets[player]!)), order.map((player) => boards[player]!)).frames(30);
      return { sent: d.of("garbageSent").map(({ seat, to, units }) => `${order[seat]} > ${order[to]}: ${units}`).sort(), waiting: boards.map((_, player) => d.waiting(seatOf(player)).map(({ units }) => units)) };
    };
    const normal = outcome([0, 1, 2, 3]);
    expect(normal.sent).toEqual(["0 > 2: 18", "3 > 1: 12"]);
    for (const order of [[3, 2, 1, 0], [1, 0, 3, 2], [2, 3, 0, 1]]) expect(outcome(order)).toEqual(normal);
  });
});

test("a seat plays the same whoever its target is", () => {
  const seat = (target: number) => quad(new CrowdDriver([QUAD, EMPTY_BLOB, EMPTY_TETRA], PLAIN).give(0, 5, 1).aim([target, 0, 0])).frames(5).match.checksum(0);
  expect(seat(1)).toBe(seat(2));
});

describe("Even (GDD 5.2)", () => {
  const four = (seed = 1) => new CrowdDriver([QUAD, EMPTY_TETRA, EMPTY_TETRA, EMPTY_TETRA], PLAIN, seed);

  test("everyone aims at the opponent who has received the least", () => {
    const d = quad(four().aim([2, 0, 0, 0]));
    // Seat 2 has received 24. Seat 0 now aims at 1 or 3, and the others' target is still tied.
    expect(d.sent).toEqual(["0 > 2: 24"]);
    expect([1, 3]).toContain(d.match.targets[0]);
    expect(d.match.targets.slice(1)).toEqual([0, 0, 0]);
  });

  test("someone who has received the least alone aims at the next ones", () => {
    const d = new CrowdDriver([QUAD, QUAD, EMPTY_TETRA], PLAIN).aim([2, 0, 1]);
    d.press({ 0: Button.RotateCw, 1: Button.RotateCw }).press({ 0: Button.HardDrop });
    d.aim([1, 0, 1]).press({ 1: Button.HardDrop });
    expect(d.sent).toEqual(["0 > 2: 24", "1 > 0: 24"]);
    // 24, 0 and 24 received.
    expect(d.match.targets[0]).toBe(1);
    expect(d.match.targets[2]).toBe(1);
    expect([0, 2]).toContain(d.match.targets[1]);
  });

  test("received garbage counts though it is cancelled later", () => {
    const d = new CrowdDriver([DOUBLE, QUAD, EMPTY_TETRA], PLAIN).aim([1, 0, 1]).press({ 0: Button.HardDrop });
    d.press({ 1: Button.RotateCw }).aim([1, 2, 1]).press({ 1: Button.HardDrop });
    expect(d.of("garbageCancelled")).toMatchObject([{ seat: 1, units: 6 }]);
    expect(d.sent).toEqual(["0 > 1: 6", "1 > 2: 18"]);
    expect(d.match.targets).toEqual([1, 0, 0]);
  });

  test("ties are broken at random, from a stream of its own", () => {
    const first = Array.from({ length: 60 }, (_, seed) => four(seed).match.targets[0]);
    for (const seat of [1, 2, 3]) expect(first.filter((target) => target === seat).length, `seat ${seat}`).toBeGreaterThan(8);
    // Two rounds that differ only in that stream have the same boards.
    const [a, b] = [four(), four()];
    const saved = b.match.save();
    saved.state.round.referee.tieStream = [1, 2, 3, 4];
    b.match = restoreMatch(saved);
    a.frames(200);
    b.frames(200);
    for (const seat of [0, 1, 2, 3]) expect(a.match.checksum(seat)).toBe(b.match.checksum(seat));
  });
});

describe("eliminations", () => {
  /** The frame on which a doomed board falls by itself. */
  const FALLS = (() => {
    const d = new CrowdDriver([DOOMED, EMPTY_TETRA, EMPTY_TETRA]);
    return d.until(() => d.of("toppedOut").length > 0).match.roundFrame - 1;
  })();
  /** Seat 0's quad lands its drop on this frame. */
  const quadAt = (d: CrowdDriver, frame: number) => d.frames(frame - 1 - d.match.roundFrame).press({ 0: Button.RotateCw }).press({ 0: Button.HardDrop });

  test("garbage for a player who falls on that frame disappears, and the next attack goes to someone else", () => {
    const d = quadAt(new CrowdDriver([QUAD, DOOMED, EMPTY_TETRA, EMPTY_TETRA], PLAIN).aim([1, 0, 1, 1]), FALLS);
    expect(d.of("attack")).toHaveLength(1);
    expect(d.of("toppedOut")).toMatchObject([{ seat: 1 }]);
    expect(d.sent).toEqual([]);
    expect(d.match.targets[1]).toBe(-1);
    for (const seat of [0, 2, 3]) expect(d.match.targets[seat]).not.toBe(1);
    expect(d.match.phase).toBe("playing");
  });

  test("garbage from a player who falls stays in play and still lands", () => {
    // The top-out comes with the garbage that seat 0's own drop lets in, after its attack is on the way.
    const d = quad(new CrowdDriver([QUAD, EMPTY_TETRA, EMPTY_TETRA], PLAIN).aim([1, 0, 0]));
    d.give(0, 200, 2);
    d.until(() => {
      d.press({ 0: Button.HardDrop });
      return d.of("toppedOut").length > 0;
    });
    expect(d.of("toppedOut")).toMatchObject([{ seat: 0 }]);
    d.frames(20).press({ 1: Button.HardDrop });
    expect(d.of("garbageLanded").filter((e) => e.seat === 1)).toMatchObject([{ units: 24 }]);
    expect(d.match.view(0).waitingGarbage).toBe(0);
  });

  test("players who fall on the same frame are reported together, and the last one standing wins", () => {
    const late = start("tetra", Array.from({ length: 18 }, () => "....ZZ...."), "OOO");
    const d = new CrowdDriver([DOOMED, EMPTY_TETRA, late, DOOMED]);
    d.until(() => d.match.phase === "finished");
    expect(d.match.eliminations).toHaveLength(2);
    expect(d.match.eliminations[0]).toEqual({ frame: FALLS, seats: [0, 3] });
    expect(d.match.eliminations[1]!.seats).toEqual([2]);
    expect(d.match.winners).toEqual([1]);
  });

  test("if the last ones fall together, they share the win", () => {
    const d = new CrowdDriver([DOOMED, DOOMED, DOOMED]);
    d.until(() => d.match.phase === "finished");
    expect(d.match.eliminations).toEqual([{ frame: FALLS, seats: [0, 1, 2] }]);
    expect(d.match.winners).toEqual([0, 1, 2]);
  });
});

test(`a match has 1 to ${MAX_SEATS} seats`, () => {
  const setup = (seats: number): MatchSetup => ({ matchType: "versus", seats: Array.from({ length: seats }, () => ({ board: EMPTY_TETRA })) });
  expect(MAX_SEATS).toBe(99);
  expect(createMatch(setup(99), 1).targets).toHaveLength(99);
  expect(() => createMatch(setup(100), 1)).toThrow(/at most 99/);
});
