// GDD 5.1, 5.2, 9.1 and 9.2: who waits for whom, targets, and what a guest may do.
import { describe, expect, test } from "vitest";
import { Button } from "../../support/drive";
import { OnlineTable, type Buttons } from "../../support/online";
import { GOOD, modern, nothing, POOR, quadAt, setupOf } from "../../support/severalGuests";
import { EMPTY_TETRA, QUAD } from "../../support/versus";

describe("who waits for whom", () => {
  const four = () => setupOf(EMPTY_TETRA, EMPTY_TETRA, EMPTY_TETRA, EMPTY_TETRA);

  test("one poor connection costs nobody a single frame", () => {
    const online = new OnlineTable(four(), 1, [GOOD, POOR, GOOD], [0, 1, 2, 3]);
    for (let i = 0; i < 900; i++) online.tick([nothing, nothing, nothing, nothing]);
    for (const round of online.rounds) expect(round.frame).toBe(900);
  });

  test("play waits for a silent guest after 5 seconds and not before, and goes on when they are back", () => {
    const online = new OnlineTable(four(), 1, GOOD, [0, 1, 2, 3]);
    for (let i = 0; i < 10; i++) online.tick([nothing, nothing, nothing, nothing]);
    for (let i = 0; i < 290; i++) online.tick([nothing, nothing, nothing, nothing], [0, 1, 3]);
    expect(online.rounds.map((round) => round.isWaiting)).toEqual([false, false, false, false]);
    for (let i = 0; i < 100; i++) online.tick([nothing, nothing, nothing, nothing], [0, 1, 3]);
    for (const computer of [0, 1, 3]) expect(online.rounds[computer]!.isWaiting, `computer ${computer}`).toBe(true);
    online.drain();
    expect(online.rounds.map((round) => round.isWaiting)).toEqual([false, false, false, false]);
  });

  test("somebody who is out holds up nothing, even when their computer falls silent", () => {
    const setup = setupOf(modern("tetra"), EMPTY_TETRA, EMPTY_TETRA);
    const online = new OnlineTable(setup, 1, GOOD, [1, 0, 2], 1);
    const mash: Buttons = (frame) => (frame % 2 === 0 ? Button.HardDrop : 0);
    for (let i = 0; i < 200; i++) online.tick([mash, nothing, nothing]);
    for (const round of online.rounds) expect(round.view(0).alive).toBe(false);
    for (let i = 0; i < 600; i++) online.tick([mash, nothing, nothing], [0, 2]);
    expect(online.rounds[0]!.frame).toBe(800);
    expect(online.rounds[2]!.frame).toBe(800);
    expect(online.rounds.map((round) => round.isWaiting)).toEqual([false, false, false, false]);
  });
});

describe("targeting", () => {
  const setup = setupOf(QUAD, EMPTY_TETRA, EMPTY_TETRA, QUAD);

  test("a choice counts from its frame, whichever computer makes it, and everyone sees the targets", () => {
    for (const attacker of [0, 3]) {
      const online = new OnlineTable(setup, 1, POOR, [0, 1, 2, 3], 1);
      const buttons = [0, 1, 2, 3].map((seat) => (seat === attacker ? quadAt(30) : nothing));
      const own = online.rounds[attacker]!;
      while (own.frame < 25) online.tick(buttons);
      own.chooseTarget(attacker, 2);
      for (let i = 0; i < 200; i++) online.tick(buttons);
      expect(online.garbage()).toMatchObject([{ seat: 2, from: attacker, units: 24 }]);
      for (const round of online.rounds) {
        expect(round.targeting!.choices[attacker]).toBe(2);
        expect(round.targeting!.targets).toEqual(online.rounds[0]!.targeting!.targets);
      }
      expect(online.rounds[1]!.targeting!.targets[attacker]).toBe(2);
    }
  });

  test("a chosen opponent who falls is replaced by a random one on every computer", () => {
    const online = new OnlineTable(setupOf(EMPTY_TETRA, modern("tetra"), EMPTY_TETRA, EMPTY_TETRA), 1, GOOD, [0, 1, 2, 3], 1);
    online.rounds[2]!.chooseTarget(2, 1);
    for (let i = 0; i < 300; i++) online.tick([nothing, (frame) => (frame % 2 === 0 ? Button.HardDrop : 0), nothing, nothing]);
    for (const round of online.rounds) {
      expect(round.targeting!.choices[2]).toBe("random");
      expect([0, 3]).toContain(round.targeting!.targets[2]);
      expect(round.targeting).toEqual(online.rounds[0]!.targeting);
    }
  });

});

describe("what the host refuses from a guest", () => {
  const start = () => new OnlineTable(setupOf(EMPTY_TETRA, EMPTY_TETRA, EMPTY_TETRA, EMPTY_TETRA), 1, GOOD, [0, 1, 1, 2]);
  const good = { type: "play", round: 1, from: 0, frames: 2, knows: 0, inputs: [[1, 0, 2], [2, 0, 2]], targeting: [], checks: [] };
  test.each<[string, object]>([
    ["another guest's seat", { inputs: [[1, 0, 2], [2, 0, 2], [3, 0, 2]] }],
    ["another guest's seat in place of an own one", { inputs: [[1, 0, 2], [3, 0, 2]] }],
    ["a seat twice", { inputs: [[1, 0, 2], [1, 0, 2]] }],
    ["one of its seats left out", { inputs: [[1, 0, 2]] }],
    ["fewer frames for one of its seats", { inputs: [[1, 0, 2], [2, 0, 1]] }],
    ["half a pair", { inputs: [[1, 0, 2], [2, 0, 1, 0]] }],
    ["zero frames", { inputs: [[1, 0, 2], [2, 0, 0]] }],
    ["knowing more than the host has played", { knows: 9 }],
    ["a target for another's seat", { targeting: [[3, 0, "random"]] }],
    ["itself as a target", { targeting: [[1, 0, 1]] }],
    ["a target that isn't there", { targeting: [[1, 0, 4]] }],
    ["an unknown strategy", { targeting: [[1, 0, "everyone"]] }],
    ["a target on another frame", { targeting: [[1, 2, "random"]] }],
    ["two targets on one frame", { targeting: [[1, 0, "random"], [1, 0, "even"]] }],
  ])("%s", (_what, changes) => {
    const online = start();
    expect(online.rounds[0]!.receive({ ...good, ...changes } as never, 1)).toBe(false);
    expect(online.rounds[0]!.framesPlayed(3)).toBe(0);
  });

  test("and it takes what is right", () => {
    expect(start().rounds[0]!.receive({ ...good, targeting: [[1, 0, "random"], [2, 1, 0]] } as never, 1)).toBe(true);
  });
});
