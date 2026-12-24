// GDD 5.4: "eliminate disconnected players instead of pausing", and leaving on purpose.
import { describe, expect, test } from "vitest";
import { createStream, nextInt } from "../../../src/core/random";
import { DEFAULT_SCORING } from "../../../src/core/room/series";
import { expectAlike, fellOn, lastFinish, midMatch } from "../../support/midMatch";
import type { RoomTable } from "../../support/online";
import { GOOD, POOR } from "../../support/severalGuests";
import { roundCpus, run } from "../../support/severalRooms";

const LINKS = [["good", GOOD], ["poor", POOR]] as const;
const endRound = (table: RoomTable, order: number[]) => {
  table.play(roundCpus(table, order), () => table.host.state.phase !== "playing");
  run(table, 100);
};

test.each(LINKS)("over %s links, a lost computer's players fall together, nothing pauses, and they are in the next round", (_name, quality) => {
  const { table, first, second, play } = midMatch({ eliminateAbsent: true }, { quality });
  const before = table.host.frame;
  first.cut();
  play(100);
  expect(table.host.state).toMatchObject({ interruption: null, pausedBy: null, absent: [1], outOfMatch: [] });
  expect(second.guest.state).toMatchObject({ interruption: null, absent: [1] });
  expect(table.host.frame).toBeGreaterThanOrEqual(before + 100);
  const frames = [...fellOn(table, 1), ...fellOn(table, 2)];
  expect(frames[0]).toBeGreaterThan(0);
  expect(new Set(frames).size).toBe(1);

  first.back();
  play(60);
  expect(first.guest.state).toMatchObject({ phase: "playing", interruption: null, cutOff: false });
  expect(first.guest.views().map(({ alive }) => alive)).toEqual([true, false, false, true]);
  endRound(table, [3]);
  expectAlike(table);
  expect(lastFinish(table)).toEqual([[0], [3], [1, 2]]);
  expect(table.host.state.series!.points).toEqual([4, 1, 1, 2]);

  table.host.act({ type: "nextRound" });
  run(table, 60);
  expect(first.guest.views().every(({ alive }) => alive)).toBe(true);
  endRound(table, [0, 3, 1]);
  expectAlike(table);
  expect(lastFinish(table)).toEqual([[2], [1], [3], [0]]);
  expect([...first.ended, ...second.ended]).toEqual([]);
});

test("whoever is still away when the next round begins falls at once, together with everyone else who is", () => {
  const { table, first, second, play } = midMatch({ eliminateAbsent: true });
  first.cut();
  play(20);
  second.cut();
  run(table, 20);
  // The host is the last one.
  expect(table.host.state).toMatchObject({ phase: "roundOver" });
  second.back();
  run(table, 30);
  expectAlike(table);
  table.host.act({ type: "nextRound" });
  run(table, 60);
  expect(fellOn(table, 1)).toEqual([0, 0]);
  expect(fellOn(table, 2)).toEqual([0, 0]);
  expect(table.host.state).toMatchObject({ phase: "playing", interruption: null });
  first.back();
  run(table, 20);
  expectAlike(table);
  endRound(table, [0]);
  expect(lastFinish(table)).toEqual([[3], [0], [1, 2]]);
  expectAlike(table);
  expect(table.host.state.phase).toBe("matchOver");
});

test("a round in which nobody is there ends at once, and the match goes on when they are back", () => {
  const { table, first, second } = midMatch({ eliminateAbsent: true, scoring: { ...DEFAULT_SCORING, mode: "firstTo", wins: 3 } });
  endRound(table, [0, 1, 2]);
  table.host.act({ type: "nextRound" });
  run(table, 30);
  // The host's player is out, so the last ones are lost together.
  table.play(roundCpus(table, [0]), () => !table.host.views()[0]!.alive);
  run(table, 60);
  second.cut();
  run(table, 5);
  first.cut();
  run(table, 5);
  expect(table.host.state).toMatchObject({ phase: "roundOver", series: { roundWins: [0, 1, 1, 1] } });
  first.back();
  second.back();
  run(table, 60);
  expectAlike(table);
});

test("the host can kick someone for good there as well", () => {
  const { table, first, play } = midMatch({ eliminateAbsent: true });
  first.cut();
  play(20);
  table.host.act({ type: "kick", seat: 1 });
  play(20);
  expect(table.host.state).toMatchObject({ phase: "playing", interruption: null, outOfMatch: [1] });
  first.back();
  endRound(table, [3]);
  table.host.act({ type: "nextRound" });
  run(table, 60);
  expect(first.guest.views()).toHaveLength(3);
  expectAlike(table);
});

describe.each([true, false])("leaving on purpose, with the option %s", (eliminateAbsent) => {
  test("never pauses, and those who leave together share a position and play no more rounds", () => {
    const { table, first, second, play } = midMatch({ eliminateAbsent });
    const before = table.host.frame;
    first.guest.leave();
    play(100);
    expect(table.host.frame).toBeGreaterThanOrEqual(before + 100);
    expect(table.hostStates.every(({ interruption }) => interruption === null)).toBe(true);
    expect(table.host.state).toMatchObject({ outOfMatch: [1, 2], absent: [], notice: { what: "left", players: ["Player 2", "Player 3"] } });
    endRound(table, [3]);
    expectAlike(table);
    expect(lastFinish(table)).toEqual([[0], [3], [1, 2]]);
    table.host.act({ type: "nextRound" });
    run(table, 60);
    expect(second.guest.views()).toHaveLength(2);
    // The last of the others goes, too.
    second.guest.leave();
    run(table, 20);
    expect(table.host.state).toMatchObject({ phase: "matchOver", series: { winners: [0], points: [6, 1, 1, 2] } });
  });

  test("ends a pause of theirs, also between rounds, and a rematch is with those who are still here", () => {
    const { table, first, second, play } = midMatch({ eliminateAbsent });
    first.guest.act({ type: "pause", seat: 1, paused: true });
    play(20);
    expect(table.host.state.pausedBy).toBe(1);
    second.guest.leave();
    play(20);
    expect(table.host.state.pausedBy).toBe(1);
    first.guest.act({ type: "pause", seat: 1, paused: false });
    endRound(table, [2, 1]);
    table.host.act({ type: "nextRound" });
    endRound(table, [2, 1]);
    expect(table.host.state.phase).toBe("matchOver");
    expectAlike(table);
    table.host.act({ type: "startMatch" });
    run(table, 60);
    expectAlike(table);
    expect(first.guest.views()).toHaveLength(3);
    first.guest.act({ type: "pause", seat: 1, paused: true });
    play(20);
    first.guest.leave();
    run(table, 20);
    expect(table.host.state).toMatchObject({ phase: "matchOver", pausedBy: null, series: { winners: [0] } });
    expect(first.ended).toEqual([]);
  });
});

test("a newcomer never gets the number of someone who left in the middle of a match", () => {
  const { table, first } = midMatch();
  first.guest.leave();
  run(table, 20);
  // Until spectators exist nobody gets in, so this looks at what the lobby has after the match.
  expect(table.host.state.lobby.setup.seats.map(({ player }) => player.kind === "person" && player.computer)).toEqual([0, 1, 1, 2]);
  endRound(table, [3]);
  table.host.act({ type: "nextRound" });
  endRound(table, [3]);
  table.host.act({ type: "openLobby" });
  run(table, 30);
  expect(table.host.state.lobby.setup.seats.map(({ player }) => player.kind === "person" && player.computer)).toEqual([0, 2]);
  expectAlike(table);
});

const SEEDS = Array.from({ length: Number(process.env.ABSENT_SEEDS ?? 6) }, (_, i) => i + 1);
test.each(SEEDS)("losses, returns, kicks and people who leave, at random: everyone agrees to the end (%i)", (seed) => {
  const random = createStream(seed);
  const chance = (one: number) => nextInt(random, one) === 0;
  const { table, first, second } = midMatch({ eliminateAbsent: seed % 2 === 0, scoring: { ...DEFAULT_SCORING, rounds: 3 } }, { quality: seed % 3 === 0 ? POOR : GOOD, ticks: 100 });
  const guests = [first, second];
  const away = [0, 0];
  let kicks = 0;
  for (let round = 0; table.host.state.phase !== "matchOver" && round < 8; round++) {
    const current = table.host.state.round;
    let rest = 0;
    table.play(roundCpus(table, [3, 1, 2], 2), () => {
      guests.forEach(({ cut, back, guest }, i) => {
        if (guest["ended"]) return;
        if (away[i]! > 0) {
          if (--away[i]! === 0) back();
        } else if (chance(400)) {
          cut();
          away[i] = 1 + nextInt(random, 500);
        } else if (chance(6000)) guest.leave();
      });
      const { phase, interruption } = table.host.state;
      if (chance(300)) {
        const before = table.host.state.outOfMatch.length;
        table.host.act({ type: "kick", seat: 1 + nextInt(random, 3) });
        kicks += table.host.state.outOfMatch.length - before;
      }
      if (interruption?.needsHost) table.host.act({ type: "resume" });
      if (phase === "roundOver" && ++rest > 100) table.host.act({ type: "nextRound" });
      return phase === "matchOver" || table.host.state.round !== current;
    });
  }
  guests.forEach(({ back }, i) => away[i]! > 0 && back());
  run(table, 200);
  expect(table.host.state.phase).toBe("matchOver");
  expect([...first.ended, ...second.ended]).toEqual([]);
  expectAlike(table);
  for (const guest of table.guests) expect(guest["play"]?.desyncs ?? []).toEqual([]);
  // Something did happen.
  expect(first.cutOffs() + second.cutOffs() + kicks).toBeGreaterThan(0);
});

// #37: the playtest found a match that went on for a thousand rounds.
test("a tiebreak between players who are all away ends in a shared win", () => {
  const { table, first } = midMatch({ eliminateAbsent: true, scoring: { ...DEFAULT_SCORING, rounds: 1 } });
  table.play(roundCpus(table, [0, 3]), () => table.host.views().filter(({ alive }) => alive).length === 2);
  first.cut();
  run(table, 20);
  expect(lastFinish(table)![0]).toEqual([1, 2]);
  expect(table.host.state).toMatchObject({ phase: "roundOver", series: { tied: [1, 2] } });
  for (let tiebreak = 1; tiebreak <= 3; tiebreak++) {
    expect(table.host.state.phase).toBe("roundOver");
    table.host.act({ type: "nextRound" });
    run(table, 20);
  }
  expect(table.host.state).toMatchObject({ phase: "matchOver", series: { winners: [1, 2] } });
  first.back();
  run(table, 20);
  expectAlike(table);
});
