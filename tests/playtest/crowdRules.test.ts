// #37: the playtest's own idea of the rules between players. It must accept real rounds and notice broken ones.
import { expect, test } from "vitest";
import { builtBoards, fusionBoards, type BoardSetup } from "../../src/core/board";
import { createMatch, type Match } from "../../src/core/match";
import { createStream, nextInt } from "../../src/core/random";
import { TARGETING_STRATEGIES, type TargetingChoice, type TargetingInput } from "../../src/core/targeting";
import { CrowdRules, type CrowdFrame, type ShownTargets } from "../../tools/playtest/crowdRules";
import { createPlayer } from "../../tools/playtest/players";
import { swapCrowd, swapMatch } from "../../tools/playtest/swapSets";
import { seatsOf } from "../support/lastStanding";
import { RECORDED_TUNING } from "../support/oldDefaults";

const shownBy = (match: Match): ShownTargets => ({ targets: match.targets, choices: match.choices });

/** A round in which everybody keeps choosing. `spoil` changes what the rules are told. Returns what they complain about, or null. */
function complaint(seats: number, spoil: (frame: CrowdFrame) => CrowdFrame = (frame) => frame, { boards = builtBoards() as BoardSetup[], seed = 1, limit = 40_000, setup = seatsOf(seats, boards) } = {}): string | null {
  const match = createMatch(setup, seed);
  const random = createStream(seed);
  const players = setup.seats.map((own, seat) => createPlayer(own.board.gameMode === "fusion" ? { kind: "cpu", level: 2 } : { kind: "scripted", mistakes: 60, thinkFrames: 4 }, own, seed, seat));
  const rules = new CrowdRules(shownBy(match));
  let views = match.views();
  while (match.phase === "playing" && match.roundFrame < limit) {
    const frame = match.roundFrame;
    const chosen: TargetingInput[] = [];
    for (let seat = 0; seat < seats; seat++) {
      if (nextInt(random, 200) > 0) continue;
      const pick = nextInt(random, TARGETING_STRATEGIES.length + 1);
      const choice: TargetingChoice = TARGETING_STRATEGIES[pick] ?? (seat + 1 + nextInt(random, seats - 1)) % seats;
      chosen.push({ seat, frame, choice });
    }
    const buttons = players.map((player, seat) => (views[seat]!.alive ? player.buttons(views[seat]!, []) : 0));
    const events = match.step(buttons, [], chosen);
    views = match.views();
    try {
      rules.after(spoil({ frame, chosen, pressure: [], events, views, shown: shownBy(match) }));
    } catch (error) {
      return (error as Error).message;
    }
  }
  return null;
}

test.each([2, 3, 5, 8])("real rounds of %i with every choice keep the rules", (seats) => {
  for (const seed of [1, 2]) expect(complaint(seats, undefined, { seed, limit: 12_000 }), `seed ${seed}`).toBeNull();
});

test("so does a round of 99, and one of different Fusion combinations", () => {
  expect(complaint(99, undefined, { limit: 2400 })).toBeNull();
  expect(complaint(6, undefined, { boards: fusionBoards(), limit: 4000 })).toBeNull();
});

test("a wrong target, garbage for the wrong player, lost garbage and a wrong finish are noticed", () => {
  const late = 1500;
  // With percentages that let the round last longer than that.
  const spoiled = (spoil: (frame: CrowdFrame) => CrowdFrame) => complaint(5, spoil, { setup: { ...seatsOf(5, builtBoards()), tuning: RECORDED_TUNING } });
  const aimAt = (target: (seat: number, now: number) => number) => spoiled((frame) => (frame.frame < late ? frame : { ...frame, shown: { ...frame.shown, targets: frame.shown.targets.map((now, seat) => target(seat, now)) } }));
  expect(aimAt((seat) => seat)).toMatch(/not a living opponent|nobody to aim at/);
  expect(aimAt((seat, now) => (now < 0 ? now : (now + 1) % 5 === seat ? (now + 2) % 5 : (now + 1) % 5))).toMatch(/aims at/);
  expect(spoiled((frame) => ({ ...frame, events: frame.events.map((event) => (event.type === "garbageSent" ? { ...event, to: (event.to + 1) % 5 } : event)) }))).toMatch(/but hit/);
  expect(spoiled((frame) => ({ ...frame, events: frame.events.map((event) => (event.type === "garbageSent" ? { ...event, units: event.units + 1 } : event)) }))).toMatch(/garbage waits|received less/);
  expect(spoiled((frame) => ({ ...frame, events: frame.events.map((event) => (event.type === "roundOver" ? { ...event, finish: [...event.finish].reverse() } : event)) }))).toMatch(/Finished as/);
});

test("in Swap the rules hold too, and garbage that comes from nowhere or gets lost is noticed", () => {
  const setup = swapMatch(swapCrowd(5), 10);
  for (const seed of [1, 2]) expect(complaint(5, undefined, { setup, seed, limit: 12_000 }), `seed ${seed}`).toBeNull();
  const change = (units: number) => complaint(5, (frame) => (frame.frame !== 700 ? frame : { ...frame, views: frame.views.map((view) => ({ ...view, waitingGarbage: view.waitingGarbage + units })) }), { setup });
  expect(change(2)).toMatch(/garbage waits/);
  expect(change(-2)).toMatch(/garbage waits/);
});
