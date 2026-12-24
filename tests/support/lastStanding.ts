import { expect, test } from "vitest";
import { describeBoard, type BoardSetup } from "../../src/core/board";
import type { MatchEvent } from "../../src/core/events";
import { createMatch, restoreMatch, type Match, type MatchSetup } from "../../src/core/match";
import { checkFrame } from "../../tools/playtest/invariants";
import { createPlayer, type PlayerSpec } from "../../tools/playtest/players";
import { playRandomly, replay } from "./randomPlay";

/** 99 boards take a while on a busy machine. */
const CROWD_TIMEOUT = 300_000;

export const crowdOf = (boards: readonly BoardSetup[]): MatchSetup => ({
  matchType: boards[0]!.gameMode === "fusion" ? "fusion" : "versus",
  seats: boards.map((board) => ({ board })),
});

/** This many seats, taking turns with the boards. */
export const seatsOf = (count: number, boards: readonly BoardSetup[]): MatchSetup =>
  crowdOf(Array.from({ length: count }, (_, i) => boards[i % boards.length]!));

/** Follows a round by its events, and checks the targets after every frame. */
class TargetCheck {
  private readonly alive: boolean[];
  private readonly received: number[];
  private before: readonly number[] = [];

  constructor(seats: number) {
    this.alive = Array.from({ length: seats }, () => true);
    this.received = this.alive.map(() => 0);
  }

  /** Every living player aims at a living opponent who has received the least, and keeps one who is still tied. */
  after(match: Match, events: readonly MatchEvent[]): void {
    const { alive, received, before } = this;
    const { targets } = match;
    for (const event of events) if (event.type === "toppedOut") alive[event.seat] = false;
    for (const event of events) {
      if (event.type !== "garbageSent") continue;
      if (!alive[event.to]) throw new Error(`Seat ${event.to} is out, but got garbage`);
      if (before.length > 0 && before[event.seat] !== event.to) throw new Error(`Seat ${event.seat} aimed at ${before[event.seat]}, but hit ${event.to}`);
      received[event.to]! += event.units;
    }
    this.before = [...targets];
    if (match.phase !== "playing") return;
    targets.forEach((target, seat) => {
      if (!alive[seat]) {
        if (target !== -1) throw new Error(`Seat ${seat} is out, but aims at ${target}`);
        return;
      }
      let least = Infinity;
      for (let other = 0; other < alive.length; other++) if (alive[other] && other !== seat) least = Math.min(least, received[other]!);
      if (target === seat || !alive[target] || received[target] !== least) throw new Error(`Seat ${seat} aims at ${target}`);
      const old = before[seat] ?? target;
      if (old !== target && alive[old] && received[old] === least) throw new Error(`Seat ${seat} left ${old}, who is still tied`);
    });
  }
}

/** Everyone falls once and in order, and only the winners are left out. */
function checkEnd(match: Match): void {
  const seats = match.setup.seats.map((_, seat) => seat);
  expect(match.phase).toBe("finished");
  const fallen = match.eliminations.flatMap((group) => group.seats);
  const together = match.winners.length > 1;
  expect([...fallen, ...(together ? [] : match.winners)].sort((a, b) => a - b)).toEqual(seats);
  if (together) expect(match.eliminations.at(-1)!.seats).toEqual(match.winners);
  const frames = match.eliminations.map((group) => group.frame);
  expect(frames).toEqual([...new Set(frames)].sort((a, b) => a - b));
}

/** Random buttons until one player is left. Checks every board, the targets and who gets garbage on every frame. */
export function testLastStanding(setups: [string, MatchSetup][], seeds: readonly number[] = [1]): void {
  test.each(setups)("%s: random play ends with a last player standing, and replays the same", (_, setup) => {
    for (const seed of seeds) {
      const targets = new TargetCheck(setup.seats.length);
      const { match, recording } = playRandomly(setup, seed, 40_000, (m, events) => targets.after(m, events));
      checkEnd(match);
      expect(replay(recording).checksum(), `seed ${seed}`).toBe(match.checksum());
    }
  }, CROWD_TIMEOUT);
}

export const nameOf = ({ seats }: MatchSetup): string => seats.map(({ board }) => describeBoard(board)).join(", ");

/**
 * Players who really attack each other, until one is left. It starts late in the round, when garbage is strong and
 * boards are fast, so that it ends soon.
 */
export function testRealAttacks(name: string, setup: MatchSetup, player: PlayerSpec, startFrame: number): void {
  test(`${name}, who attack each other, play until one is left`, () => {
    const begin = () => {
      const saved = createMatch(setup, 1).save();
      saved.state.round.frame = startFrame;
      return restoreMatch(saved);
    };
    const match = begin();
    const targets = new TargetCheck(setup.seats.length);
    const players = setup.seats.map(({ board }, seat) => createPlayer(player, board, 1, seat));
    const inputs: number[][] = [];
    const units = { garbageSent: 0, garbageCancelled: 0, garbageLanded: 0 };
    let own: MatchEvent[][] = setup.seats.map(() => []);
    let views = match.views();
    while (match.phase === "playing" && inputs.length < 40_000) {
      const buttons = players.map((each, seat) => (views[seat]!.alive ? each.buttons(views[seat]!, own[seat]!) : 0));
      inputs.push(buttons);
      const events = match.step(buttons);
      own = setup.seats.map(() => []);
      for (const event of events) {
        if ("seat" in event) own[event.seat]!.push(event);
        if (event.type === "garbageSent" || event.type === "garbageCancelled" || event.type === "garbageLanded") units[event.type] += event.units;
      }
      targets.after(match, events);
      // A board that is out stays as it was.
      views = views.map((before, seat) => {
        if (!before.alive) return before;
        const after = match.view(seat);
        checkFrame(before, after, own[seat]!);
        return after;
      });
    }
    checkEnd(match);
    for (const [what, sum] of Object.entries(units)) expect(sum, what).toBeGreaterThan(setup.seats.length);
    // Saved and restored partway through, the rest is the same.
    let again = begin();
    for (const [i, buttons] of inputs.entries()) {
      if (i % 500 === 250) again = restoreMatch(JSON.parse(JSON.stringify(again.save())));
      again.step(buttons);
    }
    expect(again.checksum()).toBe(match.checksum());
  }, CROWD_TIMEOUT);
}
