// GDD 5.2: whom each player's attacks go to.
import { describe, expect, test } from "vitest";
import { UNIT } from "../../src/core/attack";
import type { BoardSetup } from "../../src/core/board";
import { createMatch, restoreMatch, type Match, type MatchSetup } from "../../src/core/match";
import { createStream, nextInt } from "../../src/core/random";
import { createReferee, judgeFrame, type RefereeState } from "../../src/core/referee";
import { isTargetingChoice, TARGETING_STRATEGIES, type StackHeight, type TargetingChoice, type TargetingInput } from "../../src/core/targeting";
import { createPlayer } from "../../tools/playtest/players";
import { replay, type Recording } from "../../tools/playtest/recording";
import { Button } from "../support/drive";
import { panelSetup } from "../support/panel";
import { EMPTY_TETRA, QUAD, start } from "../support/versus";

interface Frame {
  /** Units, by who sends them. */
  attacks?: Record<number, number>;
  out?: number[];
  choices?: Record<number, TargetingChoice>;
  stacks?: Record<number, StackHeight>;
}

/** The referee alone, with reports made up for Modern Tetra players. */
class Table {
  readonly state: RefereeState;
  private readonly setup: MatchSetup;
  private frame = 0;
  /** "sender > receiver" for every delivery. */
  sent: string[] = [];

  constructor(seats: number, seed = 1) {
    this.setup = { matchType: "versus", seats: Array.from({ length: seats }, () => ({ board: EMPTY_TETRA })) };
    this.state = createReferee(this.setup, seed);
  }

  judge({ attacks = {}, out = [], choices = {}, stacks = {} }: Frame = {}): this {
    const reports = this.setup.seats.map((_, seat) => ({
      attacks: attacks[seat] ? [{ board: 0, amounts: { "tetra modern": [attacks[seat] * UNIT] }, attack: { units: attacks[seat], growth: 1000 } }] : [],
      toppedOut: out.includes(seat),
      stack: stacks[seat] ?? { rows: 0, of: 20 },
    }));
    const chosen = new Map(Object.entries(choices).map(([seat, choice]) => [Number(seat), choice]));
    const { sent } = judgeFrame(this.state, this.setup, this.frame++, reports, undefined, chosen);
    this.sent.push(...sent.map(({ seat, to }) => `${seat} > ${to}`));
    return this;
  }

  target(seat: number): number {
    return this.state.targets[seat]!;
  }
}

test("everyone starts with Even", () => {
  expect(createMatch({ matchType: "versus", seats: Array.from({ length: 4 }, () => ({ board: EMPTY_TETRA })) }, 1).choices).toEqual(["even", "even", "even", "even"]);
});

describe("Eliminations", () => {
  test("aims at the tallest stack, relative to the board's height", () => {
    const t = new Table(4).judge({ choices: { 0: "eliminations" }, stacks: { 1: { rows: 11, of: 20 }, 2: { rows: 7, of: 12 }, 3: { rows: 9, of: 16 } } });
    expect(t.target(0)).toBe(2);
  });

  test("follows the stacks on every frame, and never counts the player's own", () => {
    const t = new Table(3).judge({ choices: { 0: "eliminations" }, stacks: { 0: { rows: 20, of: 20 }, 1: { rows: 3, of: 20 }, 2: { rows: 2, of: 20 } } });
    expect(t.target(0)).toBe(1);
    t.judge({ stacks: { 0: { rows: 20, of: 20 }, 1: { rows: 3, of: 20 }, 2: { rows: 4, of: 20 } } });
    expect(t.target(0)).toBe(2);
  });

  test("keeps a target that is still tied, on boards of any height", () => {
    const tied = { 1: { rows: 5, of: 20 }, 2: { rows: 3, of: 12 }, 3: { rows: 4, of: 16 } };
    const first = Array.from({ length: 60 }, (_, seed) => {
      const t = new Table(4, seed).judge({ choices: { 0: "eliminations" }, stacks: tied });
      const target = t.target(0);
      for (let i = 0; i < 10; i++) expect(t.judge({ stacks: tied }).target(0)).toBe(target);
      return target;
    });
    // They start with Even's target, which is random too.
    expect(new Set(first)).toEqual(new Set([1, 2, 3]));
  });
});

describe("Random", () => {
  test("shows its next target ahead, hits it, and then picks again", () => {
    const t = new Table(5).judge({ choices: { 0: "random" } });
    const hits: number[] = [];
    for (let i = 0; i < 400; i++) {
      const shown = t.target(0);
      expect(t.judge().target(0)).toBe(shown);
      t.sent = [];
      t.judge({ attacks: { 0: 1 } });
      expect(t.sent).toEqual([`0 > ${shown}`]);
      hits.push(shown);
    }
    // 100 each, give or take four standard deviations.
    for (const seat of [1, 2, 3, 4]) {
      const count = hits.filter((hit) => hit === seat).length;
      expect(count).toBeGreaterThan(65);
      expect(count).toBeLessThan(135);
    }
  });

  test("other players' attacks don't change it, and its target's fall does", () => {
    const t = new Table(5).judge({ choices: { 0: "random" } });
    const shown = t.target(0);
    const other = [1, 2, 3, 4].find((seat) => seat !== shown)!;
    expect(t.judge({ attacks: { [other]: 3 } }).target(0)).toBe(shown);
    expect(t.judge({ out: [other] }).target(0)).toBe(shown);
    const next = t.judge({ out: [shown] }).target(0);
    expect([1, 2, 3, 4].filter((seat) => seat !== shown && seat !== other)).toContain(next);
  });

  test("choosing it again doesn't draw another target", () => {
    const t = new Table(6).judge({ choices: { 0: "random" } });
    const shown = t.target(0);
    for (let i = 0; i < 10; i++) expect(t.judge({ choices: { 0: "random" } }).target(0)).toBe(shown);
  });
});

describe("Payback", () => {
  test("aims at whoever's garbage came last", () => {
    const t = new Table(4).judge({ choices: { 0: "payback", 1: 0, 2: 0 } }).judge({ attacks: { 1: 6 } });
    expect(t.target(0)).toBe(1);
    expect(t.judge({ attacks: { 0: 6 } }).target(0)).toBe(1);
    expect(t.judge({ attacks: { 2: 1 } }).target(0)).toBe(2);
  });

  test("remembers an attack from before it was chosen", () => {
    const t = new Table(4).judge({ choices: { 3: 0 } }).judge({ attacks: { 3: 2 } }).judge({ choices: { 0: "payback" } });
    expect(t.target(0)).toBe(3);
  });

  test("an attack that was cancelled on the same frame didn't arrive", () => {
    const t = new Table(4).judge({ choices: { 0: 1, 1: 0 } }).judge({ attacks: { 0: 6, 1: 6 } });
    expect(t.sent).toEqual([]);
    expect(t.state.lastAttackers).toEqual([-1, -1, -1, -1]);
  });

  test("is random with nobody to pay back, before any attack and after the attacker's fall", () => {
    const targetsOf = (play: (t: Table) => Table) => new Set(Array.from({ length: 60 }, (_, seed) => play(new Table(4, seed)).target(0)));
    expect(targetsOf((t) => t.judge({ choices: { 0: "payback" } }))).toEqual(new Set([1, 2, 3]));
    const afterFall = targetsOf((t) => t.judge({ choices: { 0: "payback", 1: 0 } }).judge({ attacks: { 1: 6 } }).judge({ out: [1] }));
    expect(afterFall).toEqual(new Set([2, 3]));
  });

  test("of several attackers on one frame, any can be the last, but not by the order of the seats", () => {
    const last = Array.from({ length: 60 }, (_, seed) =>
      new Table(4, seed).judge({ choices: { 0: "payback", 1: 0, 2: 0, 3: 0 } }).judge({ attacks: { 1: 1, 2: 1, 3: 1 } }).target(0));
    expect(new Set(last)).toEqual(new Set([1, 2, 3]));
  });
});

describe("a specific opponent", () => {
  test("stays the target until the player chooses a strategy", () => {
    const t = new Table(4).judge({ choices: { 0: 2 } });
    for (let i = 0; i < 5; i++) t.judge({ attacks: { 0: 6, 1: 2, 3: 4 } });
    expect(t.sent.filter((sent) => sent.startsWith("0"))).toEqual(Array(5).fill("0 > 2"));
    t.judge({ choices: { 0: "even" } });
    expect(t.target(0)).not.toBe(2);
  });

  test("gives way to Random when they fall", () => {
    const next = Array.from({ length: 60 }, (_, seed) => {
      const t = new Table(4, seed).judge({ choices: { 0: 2 } }).judge({ out: [2] });
      expect(t.state.choices[0]).toBe("random");
      return t.target(0);
    });
    expect(new Set(next)).toEqual(new Set([1, 3]));
  });

  test("who is out already, which a guest may not know yet, means Random too", () => {
    const t = new Table(4).judge({ out: [2] }).judge({ choices: { 0: 2 } });
    expect(t.state.choices[0]).toBe("random");
    expect([1, 3]).toContain(t.target(0));
  });
});

test("a choice counts from the next attack on, so the target that was shown is the one that is hit", () => {
  const t = new Table(4).judge({ choices: { 0: 1 } }).judge({ attacks: { 0: 6 }, choices: { 0: 3 } }).judge({ attacks: { 0: 6 } });
  expect(t.sent).toEqual(["0 > 1", "0 > 3"]);
});

test("choices of players who are out are ignored", () => {
  const t = new Table(4).judge({ out: [0] }).judge({ choices: { 0: "random" } });
  expect(t.state.choices[0]).toBe("even");
  expect(t.target(0)).toBe(-1);
});

test("one player's Random doesn't change how others' ties are broken", () => {
  const others = (choice: TargetingChoice) => {
    const t = new Table(8).judge({ choices: { 0: choice } });
    const seen: number[][] = [];
    for (let i = 0; i < 50; i++) {
      // Everyone has received the same again, whoever was hit.
      t.state.received.fill(0);
      t.judge({ attacks: { 0: 1 } });
      seen.push(t.state.targets.slice(1));
      t.state.targets.fill(-1, 1);
    }
    return t.state.tieStream;
  };
  expect(others("random")).toEqual(others(3));
});

test("a choice that can't be made is recognized", () => {
  for (const choice of ["even", "eliminations", "random", "payback", 0, 3]) expect(isTargetingChoice(choice, 1, 4), String(choice)).toBe(true);
  for (const choice of [1, 4, -1, 0.5, NaN, "Even", "", "toString", null, undefined, true, [0], { seat: 0 }]) expect(isTargetingChoice(choice, 1, 4), String(choice)).toBe(false);
});

describe("in a match", () => {
  const setupOf = (...boards: BoardSetup[]): MatchSetup => ({ matchType: "versus", seats: boards.map((board) => ({ board })) });
  const stack = (gameMode: "tetra" | "blob" | "capsule", rows: number) =>
    start(gameMode, Array<string>(rows).fill({ tetra: "I.........", blob: "R.....", capsule: "R......." }[gameMode]), { tetra: "OOOO", blob: "RGRGRGRG", capsule: "RBYRBYRR" }[gameMode]);
  const choose = (match: Match, seat: number, choice: TargetingChoice) => match.step([], [], [{ seat, frame: match.roundFrame, choice }]);

  test("Eliminations measures the real boards, each by its own height", () => {
    // 11 of 20, 7 of 12, 9 of 16, 6 of 12. The third is highest.
    const boards = [stack("tetra", 11), stack("blob", 7), stack("capsule", 9), panelSetup(Array.from({ length: 6 }, (_, i) => (i % 2 ? "RGBYRG" : "GBYRGB")))];
    const match = createMatch(setupOf(EMPTY_TETRA, ...boards), 1);
    choose(match, 0, "eliminations");
    expect(match.targets[0]).toBe(2);
    const without = createMatch(setupOf(EMPTY_TETRA, boards[0]!, boards[2]!, boards[3]!), 1);
    choose(without, 0, "eliminations");
    expect(without.targets[0]).toBe(2); // 9 of 16
  });

  test("an attack hits the target shown before it", () => {
    const match = createMatch(setupOf(QUAD, EMPTY_TETRA, EMPTY_TETRA, EMPTY_TETRA), 1);
    choose(match, 0, 3);
    expect(match.targets[0]).toBe(3);
    match.step([Button.RotateCw]);
    const sent = match.step([Button.HardDrop]).filter((event) => event.type === "garbageSent");
    expect(sent).toMatchObject([{ seat: 0, to: 3 }]);
    expect([0, 1, 2, 3].map((seat) => match.attackers(seat))).toEqual([[], [], [], [0]]);
  });

  test("the choice isn't part of any board", () => {
    const [a, b] = [1, 2].map(() => createMatch(setupOf(QUAD, EMPTY_TETRA, EMPTY_TETRA), 1));
    choose(a!, 0, "random");
    b!.step([]);
    for (const seat of [0, 1, 2]) expect(a!.checksum(seat)).toBe(b!.checksum(seat));
  });

  test("a choice must be for the frame at hand, possible, and the seat's only one", () => {
    const match = () => createMatch(setupOf(EMPTY_TETRA, EMPTY_TETRA, EMPTY_TETRA), 1);
    const step = (...targeting: TargetingInput[]) => () => match().step([], [], targeting);
    expect(step({ seat: 0, frame: 1, choice: "random" })).toThrow(/frame 1/);
    expect(step({ seat: 0, frame: 0, choice: 0 })).toThrow(/can't target 0/);
    expect(step({ seat: 0, frame: 0, choice: 3 })).toThrow(/can't target 3/);
    expect(step({ seat: 3, frame: 0, choice: 1 })).toThrow(/No seat 3/);
    expect(step({ seat: 0, frame: 0, choice: 1 }, { seat: 0, frame: 0, choice: 2 })).toThrow(/two/);
  });

  test("a recording holds the choices, so a replay hits the same players", () => {
    const setup = setupOf(QUAD, QUAD, EMPTY_TETRA, EMPTY_TETRA, EMPTY_TETRA);
    const recording: Recording = {
      setup, seed: 3, garbage: [],
      buttons: [[], [], [Button.RotateCw, Button.RotateCw], [Button.HardDrop, 0], [0, Button.HardDrop], [], []].map((own) => setup.seats.map((_, seat) => own[seat] ?? 0)),
      targeting: [{ seat: 0, frame: 1, choice: 4 }, { seat: 1, frame: 1, choice: "random" }, { seat: 2, frame: 5, choice: "payback" }],
    };
    const sent: string[] = [];
    const end = replay(JSON.parse(JSON.stringify(recording)), (match, events) => {
      for (const event of events) if (event.type === "garbageSent") sent.push(`${event.seat} > ${event.to}`);
      return restoreMatch(JSON.parse(JSON.stringify(match.save())));
    });
    expect(sent[0]).toBe("0 > 4");
    expect(sent).toHaveLength(2);
    expect(end.choices).toEqual([4, "random", "payback", "even", "even"]);
    expect(end.checksum()).toBe(replay(recording).checksum());
    expect(replay({ ...recording, targeting: [] }).checksum()).not.toBe(end.checksum());
  });

  test.each([1, 2])("CPUs whose players keep choosing at random hit whoever was shown, and a replay is the same (seed %i)", (seed) => {
    const setup = setupOf(...(["tetra", "blob", "capsule", "panel", "tetra", "blob"] as const).map((gameMode): BoardSetup => ({ gameMode, rulePreset: "modern" })));
    const random = createStream(seed);
    const players = setup.seats.map((own, seat) => createPlayer({ kind: "cpu", level: 3 }, own, seed, seat));
    const match = createMatch(setup, seed);
    const recording: Recording = { setup, seed, buttons: [], garbage: [], targeting: [] };
    const hits = new Set<string>();
    let own = setup.seats.map((): ReturnType<Match["step"]> => []);
    while (match.phase === "playing" && match.roundFrame < 5400) {
      const { roundFrame: frame } = match;
      const targeting = setup.seats.flatMap((_, seat): TargetingInput[] => {
        if (nextInt(random, 120) > 0) return [];
        const at = nextInt(random, 4 + setup.seats.length);
        const choice = TARGETING_STRATEGIES[at] ?? at - 4;
        return choice === seat ? [] : [{ seat, frame, choice }];
      });
      const buttons = players.map((player, seat) => player.buttons(match.view(seat), own[seat]!));
      recording.buttons.push(buttons);
      recording.targeting!.push(...targeting);
      const [shown, choices] = [[...match.targets], [...match.choices]];
      const events = match.step(buttons, [], targeting);
      own = setup.seats.map((_, seat) => events.filter((event) => "seat" in event && event.seat === seat));
      for (const event of events) {
        if (event.type !== "garbageSent") continue;
        expect(event.to, `frame ${frame}`).toBe(shown[event.seat]);
        hits.add(typeof choices[event.seat] === "number" ? "opponent" : String(choices[event.seat]));
      }
    }
    expect(hits).toEqual(new Set([...TARGETING_STRATEGIES, "opponent"]));
    expect(replay(JSON.parse(JSON.stringify(recording))).checksum()).toBe(match.checksum());
  });
});
