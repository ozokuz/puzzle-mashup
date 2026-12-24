// GDD 5.1 and 5.5: people who watch a room without a seat, and people who join while a match is on.
import { describe, expect, test } from "vitest";
import { DEFAULT_SCORING } from "../../../src/core/room/series";
import { MAX_GUESTS } from "../../../src/net/protocol";
import type { LinkQuality } from "../../../src/net/simulatedLink";
import { RoomTable, type Joined } from "../../support/online";
import { GOOD, modern, POOR } from "../../support/severalGuests";
import { expectSameRoom, kinds, playRound, roundCpus, run, shared, start, threeComputers } from "../../support/severalRooms";

/** Gets through what a round of a few boards needs, but with a long delay. */
const DISTANT: LinkQuality = { delay: 45, jitter: 20, hiccups: { percent: 2, ticks: 60 } };
const LINKS: [string, LinkQuality][] = [["good", GOOD], ["poor", POOR], ["very bad", DISTANT]];

type Playing = ReturnType<typeof playing>;

/** Four players at three computers, on four games, some way into a match. */
function playing(rounds = 1, quality: LinkQuality = GOOD) {
  const room = threeComputers({ scoring: { ...DEFAULT_SCORING, rounds, tie: "shared" } }, quality);
  const { table, first, second } = room;
  first.guest.act({ type: "choose", seat: 1, board: modern("blob") });
  first.guest.act({ type: "choose", seat: 2, board: modern("panel") });
  second.guest.act({ type: "choose", seat: 3, board: modern("capsule") });
  table.wait(60);
  start(table);
  const buttons = roundCpus(table, []);
  const play = (ticks: number) => {
    let i = 0;
    table.play(buttons, () => i++ >= ticks);
  };
  play(400);
  return { ...room, play };
}

/** Everything a spectator sees is what the host sees. */
function expectFollows(table: RoomTable, { guest, ended }: Joined): void {
  expect(ended).toEqual([]);
  expect(shared(guest)).toEqual(shared(table.host));
  expect(guest.views()).toEqual(table.host.views());
  expect(guest.targeting!.targets).toEqual(table.host.targeting!.targets);
}

/** They follow live now: a few frames behind the host at most, plus the way. */
function expectLive(table: RoomTable, { guest }: Joined, quality: LinkQuality): void {
  const way = quality.delay + quality.jitter + (quality.hiccups?.ticks ?? 0);
  expect(guest.frame).toBeGreaterThan(table.host.frame - way - 5);
  expect(guest.frame).toBeLessThanOrEqual(table.host.frame);
}

describe("the lobby", () => {
  test("a guest can join as a spectator, take a seat, and give it up again", () => {
    const table = new RoomTable({}, GOOD);
    const { guest, ended } = table.join({ watches: true });
    table.wait(40);
    expect(guest.state).toMatchObject({ phase: "lobby", computer: 1 });
    expect(kinds(table.host)).toEqual(["local"]);
    expect(table.host.state.watching).toBe(1);
    guest.act({ type: "addSeat", level: null });
    table.wait(40);
    expect(kinds(guest)).toEqual(["remote", "local"]);
    expect(table.host.state.watching).toBe(0);
    guest.act({ type: "removeSeat", seat: 1 });
    table.wait(40);
    expect(kinds(guest)).toEqual(["remote"]);
    expect(table.host.state.watching).toBe(1);
    expectSameRoom(table);
    expect(ended).toEqual([]);
  });

  test("spectators take no place, needn't be ready, and stay when the host changes the seats", () => {
    const table = new RoomTable();
    for (let i = 0; i < 98; i++) table.host.act({ type: "addSeat", level: 1 });
    const watcher = table.join({ watches: true });
    expect(table.join().ended, "a player finds no seat").toEqual(["full"]);
    table.guests.pop();
    watcher.guest.act({ type: "addSeat", level: null });
    expect(table.host.state.lobby.seats).toHaveLength(99);
    for (let i = 0; i < 97; i++) table.host.act({ type: "removeSeat", seat: 1 });
    expect(watcher.ended).toEqual([]);
    table.host.act({ type: "ready", seat: 0, ready: true });
    table.host.act({ type: "startMatch" });
    expect(table.host.state.phase).toBe("playing");
    expect(shared(watcher.guest)).toEqual(shared(table.host));
    expect(watcher.guest.views()).toHaveLength(2);
  });

  test("a spectator who leaves, breaks the protocol or is lost is no news for the others", () => {
    const { table, first } = threeComputers();
    table.ready();
    const before = shared(first.guest);
    const [leaves, breaks, lost] = [0, 1, 2].map(() => table.join({ watches: true })) as [Joined, Joined, Joined];
    table.wait(40);
    expect(table.host.state.watching).toBe(3);
    leaves.guest.leave();
    breaks.raw.send("{");
    lost.cut();
    table.wait(40);
    expect(table.host.state).toMatchObject({ watching: 0, absent: [], notice: null });
    expect(shared(first.guest)).toEqual(before);
    lost.back();
    table.wait(40);
    expect(lost.guest.state).toMatchObject({ cutOff: false, computer: 5 });
    expect(table.host.state.watching).toBe(1);
  });

  test("spectators who were lost make room for newcomers", () => {
    const table = new RoomTable();
    const all = Array.from({ length: MAX_GUESTS }, () => table.join({ watches: true }));
    expect(table.join().ended).toEqual(["full"]);
    all[4]!.cut();
    const next = table.join();
    expect(next.guest.state!.computer).toBe(5);
    expect(table.join({ watches: true }).ended).toEqual(["full"]);
    all[4]!.back();
    expect(all[4]!.ended).toEqual(["token"]);
  });

  test("the room code is checked for spectators too, also during a match", () => {
    const { table } = playing();
    expect(table.join({ code: "ABCE", watches: true, quality: { delay: 0, jitter: 0 } }).ended).toEqual(["code"]);
    expect(table.join({ code: "ABCE", quality: { delay: 0, jitter: 0 } }).ended).toEqual(["code"]);
  });
});

describe.each(LINKS)("joining during a match over a %s link", (_name, quality) => {
  /** The same match without the newcomer. The players' boards must not differ in a single frame. */
  function expectUndisturbed(joined: Playing, ...steps: ((room: Playing) => void)[]): void {
    const alone = playing();
    for (const step of steps) step(alone);
    expect(joined.table.host.frame).toBe(alone.table.host.frame);
    expect(joined.table.host.views()).toEqual(alone.table.host.views());
    for (const i of [0, 1]) expect(joined.table.guests[i]!.views()).toEqual(alone.table.guests[i]!.views());
  }

  test("in a round: every board at once, then live to the end", () => {
    const room = playing();
    const { table, play } = room;
    const late = table.join({ quality });
    play(500);
    expect(late.guest.state).toMatchObject({ phase: "playing", waitingForSeat: 1 });
    expect(late.guest.state!.lobby.seats).toHaveLength(4);
    expectLive(table, late, quality);
    expect(table.host.state).toMatchObject({ pausedBy: null, interruption: null, absent: [], waitingForSeat: 1 });
    expectUndisturbed(room, (alone) => alone.play(500));
    playRound(table, [3, 1, 2]);
    run(table, 400);
    expectFollows(table, late);
    expect(table.host.state).toMatchObject({ phase: "matchOver", series: { winners: [0] } });
    expect(table.host.state.series!.points).toHaveLength(4);
  });

  test("in a pause, which goes on until a player ends it", () => {
    const room = playing();
    const { table, first, play } = room;
    first.guest.act({ type: "pause", seat: 1, paused: true });
    play(30);
    const late = table.join({ quality });
    play(300);
    expect(late.guest.state).toMatchObject({ phase: "playing", pausedBy: 1 });
    expectFollows(table, late);
    first.guest.act({ type: "pause", seat: 1, paused: false });
    play(300);
    expect(late.guest.state!.pausedBy).toBeNull();
    expectLive(table, late, quality);
    playRound(table, [3, 1, 2]);
    run(table, 400);
    expectFollows(table, late);
  });

  test("while a player is away, and in the countdown after it", () => {
    const { table, second, play } = playing();
    second.cut();
    play(20);
    const during = table.join({ quality });
    play(500);
    expect(during.guest.state).toMatchObject({ absent: [2], interruption: { needsHost: true, countdown: null } });
    second.back();
    play(20);
    table.host.act({ type: "resume" });
    play(20);
    const inCountdown = table.join({ quality, watches: true });
    // Nobody waits for the newcomer: 300 ticks as ever.
    play(279);
    expect(table.host.state.interruption).toMatchObject({ countdown: 1 });
    play(1);
    expect(table.host.state.interruption).toBeNull();
    play(400);
    for (const late of [during, inCountdown]) {
      expect(late.guest.state).toMatchObject({ absent: [], interruption: null });
      expectLive(table, late, quality);
    }
    playRound(table, [3, 1, 2]);
    run(table, 400);
    for (const late of [during, inCountdown]) expectFollows(table, late);
  });

  test("between rounds, and then the next round from its start", () => {
    const { table } = playing(2);
    playRound(table, [3, 1, 2]);
    const late = table.join({ quality });
    run(table, 400);
    expect(late.guest.state).toMatchObject({ phase: "roundOver", round: 1 });
    expectFollows(table, late);
    // The next one begins while somebody else is still on their way in.
    const last = table.join({ quality, watches: true });
    table.host.act({ type: "nextRound" });
    expect(table.host.state).toMatchObject({ phase: "playing", round: 2, interruption: null });
    run(table, 400);
    for (const { guest } of [late, last]) expect(guest.state!.round).toBe(2);
    playRound(table, [1, 2, 3]);
    run(table, 400);
    for (const one of [late, last]) expectFollows(table, one);
    expect(table.host.state).toMatchObject({ phase: "matchOver", series: { rounds: [{}, {}] } });
  });

  test("on the results screen, and then a seat in the lobby", () => {
    const { table } = playing();
    playRound(table, [3, 1, 2]);
    const [plays, watches] = [table.join({ quality }), table.join({ quality, watches: true })];
    run(table, 400);
    for (const late of [plays, watches]) expectFollows(table, late);
    expect([plays, watches].map(({ guest }) => guest.state!.waitingForSeat)).toEqual([1, 0]);
    table.host.act({ type: "openLobby" });
    table.wait(300);
    expect(kinds(plays.guest)).toEqual(["remote", "remote", "remote", "remote", "local"]);
    expect(kinds(watches.guest)).toHaveLength(5);
    expect(kinds(watches.guest)).not.toContain("local");
    expect(table.host.state).toMatchObject({ watching: 1, waitingForSeat: 0 });
    expectSameRoom(table);
  });
});

describe("taking a seat after the match", () => {
  test("not before it is over, and a rematch waits in the lobby until the newcomer is ready", () => {
    const { table, play } = playing();
    const late = table.join();
    play(60);
    late.guest.act({ type: "addSeat", level: null });
    late.raw.send(JSON.stringify({ type: "addPlayer" }));
    playRound(table, [3, 1, 2]);
    run(table, 100);
    expect(table.host.state.lobby.seats).toHaveLength(4);
    table.host.act({ type: "startMatch" });
    table.wait(40);
    expect(table.host.state).toMatchObject({ phase: "lobby" });
    expect(kinds(late.guest).at(-1)).toBe("local");
    start(table);
    run(table, 60);
    expect(table.host.state.phase).toBe("playing");
    expect(late.guest.views()).toHaveLength(5);
    expectSameRoom(table);
  });

  test("a rematch starts at once if nobody waits for a seat, and spectators follow it", () => {
    const { table, play } = playing();
    const watcher = table.join({ watches: true });
    play(60);
    playRound(table, [3, 1, 2]);
    run(table, 100);
    table.host.act({ type: "startMatch" });
    run(table, 60);
    expect(table.host.state).toMatchObject({ phase: "playing", round: 2 });
    expectSameRoom(table);
    expect(watcher.guest.state!.lobby.seats).toHaveLength(4);
  });

  test("a newcomer never gets the number of a player who left the match, and takes over nothing of theirs", () => {
    const { table, second, play } = playing();
    second.guest.leave();
    table.guests.pop();
    table.wait(10);
    const late = table.join();
    play(100);
    expect(late.guest.state).toMatchObject({ computer: 3, outOfMatch: [3], waitingForSeat: 1 });
    playRoundWithout(table);
    run(table, 100);
    expectFollows(table, late);
    table.host.act({ type: "startMatch" });
    table.wait(40);
    expect(table.host.state).toMatchObject({ phase: "lobby", outOfMatch: [], watching: 0 });
    expect(kinds(late.guest)).toEqual(["remote", "remote", "remote", "local"]);
    expectSameRoom(table);
  });

  test("one who has gone by then gets none, and one who is only cut off gets it when they are back", () => {
    const { table, play } = playing();
    const [leaves, lost] = [table.join(), table.join()];
    play(60);
    leaves.guest.leave();
    lost.cut();
    play(60);
    expect(table.host.state).toMatchObject({ phase: "playing", interruption: null, waitingForSeat: 0 });
    playRoundWithout(table, leaves, lost);
    table.host.act({ type: "openLobby" });
    expect(table.host.state.lobby.seats).toHaveLength(4);
    lost.back();
    table.wait(40);
    expect(kinds(lost.guest).at(-1)).toBe("local");
    expect(table.host.state.lobby.seats).toHaveLength(5);
  });
});

/** `playRound`, for a room that some have left. */
function playRoundWithout(table: RoomTable, ...gone: Joined[]): void {
  const there = table.guests.filter((guest) => !gone.some((other) => other.guest === guest));
  table.play(roundCpus(table, [3, 1, 2]), () => [table.host, ...there].every((room) => room.state!.phase !== "playing"));
}

describe("what the host refuses from a spectator", () => {
  test("pausing, readiness, choices and players that they don't have change nothing", () => {
    const { table, first, play } = playing();
    const late = table.join();
    play(60);
    for (const seat of [0, 1, 2, 3, -1]) {
      late.guest.act({ type: "pause", seat, paused: true });
      late.guest.act({ type: "ready", seat, ready: true });
      late.guest.chooseTarget(seat, 0);
    }
    late.guest.act({ type: "resume" });
    // And a game that asks all the same.
    late.raw.send(JSON.stringify({ type: "pause", player: 0, paused: true }));
    late.raw.send(JSON.stringify({ type: "ready", player: 0, ready: true, setup: 0 }));
    late.raw.send(JSON.stringify({ type: "choose", player: 0, ...modern("blob") }));
    late.raw.send(JSON.stringify({ type: "removePlayer", player: 0 }));
    play(60);
    expect(table.host.state).toMatchObject({ pausedBy: null, interruption: null, phase: "playing" });
    first.guest.act({ type: "pause", seat: 1, paused: true });
    play(20);
    late.raw.send(JSON.stringify({ type: "pause", player: 0, paused: false }));
    play(20);
    expect(table.host.state.pausedBy).toBe(1);
    expect(late.ended).toEqual([]);
    expectFollows(table, late);
  });

  test.each([
    ["inputs for a player's seat", { inputs: [[0, 1, 1]] }],
    ["inputs for a seat that is a guest's", { inputs: [[1, 1, 1]] }],
    ["a target", { inputs: [[1, 1, 1]], targeting: [[1, 0, "random"]] }],
    ["no inputs at all", { inputs: [] }],
  ])("%s put them out, and nothing else happens", (_name, message) => {
    const { table, play } = playing();
    const late = table.join();
    play(60);
    const choices = [...table.host.targeting!.choices];
    late.raw.send(JSON.stringify({ type: "play", round: 1, from: 0, frames: 1, knows: 0, ...message }));
    play(100);
    expect(late.ended).toEqual(["hostLeft"]);
    expect(table.host.state).toMatchObject({ phase: "playing", interruption: null, pausedBy: null, watching: 0, notice: null });
    expect(table.host.targeting!.choices).toEqual(choices);
  });
});

describe("a spectator's bad connection holds nobody up", () => {
  /** Whether the host played one frame in every tick, as it does alone. */
  function playSteadily({ table, play }: Pick<Playing, "table" | "play">, ticks: number): void {
    const from = table.host.frame;
    play(ticks);
    expect(table.host.frame).toBeGreaterThanOrEqual(from + ticks);
    expect(table.host.state).toMatchObject({ phase: "playing", pausedBy: null, interruption: null, absent: [] });
    expect(table.host.isWaiting).toBe(false);
  }

  test("a loss, a pulled cable and a frozen computer", () => {
    const room = playing();
    const { table, play } = room;
    const late = table.join();
    play(60);
    late.cut();
    playSteadily(room, 400);
    expect(late.guest.state!.cutOff).toBe(true);
    late.back();
    playSteadily(room, 60);
    expect(late.guest.state!.cutOff).toBe(false);
    late.silence(true);
    playSteadily(room, 200);
    expect(late.cutOffs()).toBe(2);
    late.back();
    playSteadily(room, 60);
    // Messages pile up at a computer that stands still, and are read at once later.
    late.silence(true);
    playSteadily(room, 100);
    late.silence(false);
    playSteadily(room, 60);
    playRound(table, [3, 1, 2]);
    run(table, 100);
    expectFollows(table, late);
  });

  test("lost in a pause, a countdown, between rounds and on the results screen", () => {
    const { table, first, second, play } = playing(2);
    const late = table.join({ watches: true });
    play(60);
    first.guest.act({ type: "pause", seat: 1, paused: true });
    play(30);
    late.cut();
    play(400);
    first.guest.act({ type: "pause", seat: 1, paused: false });
    play(30);
    expect(table.host.state, "no countdown for a spectator").toMatchObject({ pausedBy: null, interruption: null });
    late.back();
    play(30);
    second.cut();
    play(30);
    second.back();
    play(20);
    expect(table.host.state.interruption).toMatchObject({ countdown: 1 });
    late.cut();
    play(50);
    expect(table.host.state.interruption).toBeNull();
    late.back();
    playRound(table, [3, 1, 2]);
    late.cut();
    table.host.act({ type: "nextRound" });
    run(table, 60);
    expect(table.host.state).toMatchObject({ phase: "playing", round: 2, interruption: null });
    late.back();
    run(table, 60);
    expect(late.guest.state).toMatchObject({ round: 2, cutOff: false });
    playRound(table, [3, 1, 2]);
    late.cut();
    run(table, 30);
    late.back();
    run(table, 60);
    expectFollows(table, late);
  });

  test("a link too slow for the round: what waits for it stays limited, and it is told to come back", () => {
    const room = playing();
    const { table, play } = room;
    // The real limit would take minutes to reach.
    const maxBacklog = 100_000;
    const late = table.join({ quality: { ...GOOD, rate: 10, maxBacklog } });
    let most = 0;
    for (let i = 0; i < 100 && late.cutOffs() === 0; i++) {
      playSteadily(room, 20);
      most = Math.max(most, late.backlog());
    }
    expect(late.cutOffs()).toBe(1);
    expect(most).toBeGreaterThan(maxBacklog * 0.9);
    expect(most).toBeLessThan(maxBacklog * 1.1);
    expect(late.backlog()).toBe(0);
    play(100);
    expect(late.backlog(), "nothing more is sent to it").toBe(0);
    late.back();
    playSteadily(room, 300);
  });
});
