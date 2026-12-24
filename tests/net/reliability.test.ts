// GDD 5.4, 9.1 and 9.2: poor connections, boards that fall out of step, bad data and people who leave.
import { describe, expect, test } from "vitest";
import { createCpu } from "../../src/core/cpu/cpuPlayer";
import { createMatch, type MatchSetup } from "../../src/core/match";
import { createStream, nextInt } from "../../src/core/random";
import { DEFAULT_TUNING } from "../../src/core/tuning";
import { OnlineRound } from "../../src/net/onlineRound";
import { readHostMessage } from "../../src/net/protocol";
import type { LinkQuality } from "../../src/net/simulatedLink";
import { hostAlone, OnlinePair, RoomTable, type Buttons } from "../support/online";
import { Button } from "../support/drive";
import { percentages } from "../support/percentages";
import { EMPTY_TETRA, QUAD } from "../support/versus";

const tetra = { gameMode: "tetra", rulePreset: "modern" } as const;
const blob = { gameMode: "blob", rulePreset: "modern" } as const;
const setupOf = (...boards: MatchSetup["seats"][number]["board"][]): MatchSetup => ({
  matchType: "versus", seats: boards.map((board) => ({ board })),
});
const LINKS: [string, LinkQuality][] = [
  ["good", { delay: 1, jitter: 1 }],
  ["average", { delay: 3, jitter: 3 }],
  ["poor", { delay: 9, jitter: 12, hiccups: { percent: 1, ticks: 30 } }],
];
const PLACES = [["the host", 0], ["the guest", 1]] as const;

describe.each(LINKS)("over a %s link", (_name, quality) => {
  test("CPUs agree on boards, garbage and the winner to the end", () => {
    for (const seed of [21, 22, 23]) {
      const online = new OnlinePair(setupOf(tetra, blob), seed, quality);
      online.finish(online.cpus(4, 4));
      const [host, guest] = online.rounds as [OnlineRound, OnlineRound];
      expect(host.winners).toEqual(guest.winners);
      expect(online.boards()[0], `seed ${seed}`).toEqual(online.boards()[1]);
      expect([...host.desyncs, ...guest.desyncs]).toEqual([]);
      expect(online.count(0, "garbageLanded")).toBe(online.count(1, "garbageLanded"));
    }
  });

  describe.each(PLACES)("a corrupted board on %s's computer", (_where, side) => {
    test.each(PLACES)("is found and repaired when it is %s's, and play goes on", (_whose, seat) => {
      const setup = setupOf(blob, tetra);
      const online = new OnlinePair(setup, 5, quality);
      const script = (own: 0 | 1): Buttons => (frame) => (frame % 90 === 40 + own ? Button.HardDrop : frame % 37 < 3 ? Button.Left : 0);
      const buttons = [script(0), script(1)] as const;
      const run = (ticks: number) => {
        for (let i = 0; i < ticks; i++) online.tick(buttons);
      };
      run(130);
      online.corrupt(side, seat);
      run(280);
      for (const round of online.rounds) round.paused = true;
      run(120);
      expect(online.rounds.flatMap((round) => round.desyncs).length).toBeGreaterThan(0);
      expect(online.repaired()).toContain(seat);
      // Nobody attacks, so an offline match tells what each board should be.
      expect(online.count(0, "garbageSent")).toBe(0);
      const should = [0, 1].map((own) => {
        const match = createMatch(setup, 5);
        while (match.roundFrame < online.rounds[0]!.framesPlayed(own)) match.step(buttons.map((held) => held(match.roundFrame)));
        return match.checksum(own);
      });
      expect(online.boards()).toEqual([should, should]);
      for (const round of online.rounds) round.paused = false;
      const found = online.rounds.flatMap((round) => round.desyncs).length;
      online.finish(online.cpus(3, 3));
      expect(online.boards()[0]).toEqual(online.boards()[1]);
      expect(online.rounds[0]!.winners).toEqual(online.rounds[1]!.winners);
      expect(online.rounds.flatMap((round) => round.desyncs)).toHaveLength(found);
    });
  });
});

test.each(PLACES)("a repair on %s's computer keeps the fraction of the last attack", (_where, side) => {
  const rows = Array<string>(4).fill("####..####");
  const twice = { ...EMPTY_TETRA, start: { rows: [...rows, "....##...."], pieces: "OOO" } };
  const half = { ...DEFAULT_TUNING, ...percentages({ tetra: { blob: 25 } }) };
  const online = new OnlinePair({ ...setupOf(twice, blob), tuning: half }, 1, LINKS[2]![1]);
  // Two doubles of 6 units, 1.5 each to Blob: 1 now and 2 later.
  const buttons = [(frame: number) => (frame === 10 || frame === 300 ? Button.HardDrop : 0), () => 0] as const;
  for (let i = 0; i < 100; i++) online.tick(buttons);
  online.corrupt(side, 0);
  for (let i = 0; i < 500; i++) online.tick(buttons);
  for (const round of online.rounds) round.paused = true;
  online.drain(buttons);
  expect(online.repaired()).toContain(0);
  expect(online.garbage().map(({ seat, units }) => ({ seat, units }))).toEqual([{ seat: 1, units: 1 }, { seat: 1, units: 2 }]);
  expect(online.boards()[0]).toEqual(online.boards()[1]);
});

test("boards travel whole only when they differ", () => {
  const online = new OnlinePair(setupOf(tetra, blob), 3, LINKS[2]![1]);
  online.finish(online.cpus(3, 3));
  expect(online.repaired()).toEqual([]);
});

test("a guest can't let the garbage wait forever by keeping quiet about it", () => {
  const start = () => {
    const host = new OnlineRound({ setup: setupOf(QUAD, EMPTY_TETRA), seed: 1, round: 1, owners: [0, 1], computer: 0, guests: [1], send: () => {} });
    for (let frame = 0; frame < 10; frame++) host.tick(() => (frame === 3 ? Button.RotateCw : frame === 4 ? Button.HardDrop : 0));
    return host;
  };
  /** Plays the guest's seat without ever letting garbage in. Returns the frame at which the host has had enough. */
  const refusedAt = (host: ReturnType<typeof start>, knows: (host: number, end: number) => number) => {
    for (let from = 0; from < 1000; from++) {
      if (from > 8) host.tick(() => 0);
      const message = { type: "play", round: 1, from, frames: 1, knows: knows(host.frame, from + 1), inputs: [[1, 0, 1]], targeting: [], checks: [] };
      if (!host.receive(message as never, 1)) return from;
    }
    return Infinity;
  };
  // It says that it has heard everything, and still takes nothing.
  expect(refusedAt(start(), (host) => host)).toBeLessThan(15);
  // It says that it has heard nothing since the start. That holds for 5 seconds at most.
  expect(refusedAt(start(), () => 0)).toBeLessThanOrEqual(300);
  // It takes back what it has said.
  expect(refusedAt(start(), (_host, end) => (end === 2 ? 2 : 0))).toBe(2);
});

/** A match that has been going for a while. */
function playing(quality: LinkQuality = { delay: 2, jitter: 1 }) {
  const table = new RoomTable(hostAlone(tetra), quality);
  const joined = table.join();
  table.wait(20);
  joined.guest.act({ type: "choose", seat: 1, board: blob });
  table.wait(20);
  table.ready();
  table.host.act({ type: "startMatch" });
  run(table, 200);
  expect(joined.guest.state!.phase).toBe("playing");
  return { table, ...joined };
}
function run(table: RoomTable, ticks: number): void {
  let i = 0;
  table.play([() => 0, () => 0], () => i++ >= ticks);
}

describe("bad data during a match", () => {
  /** The next frame from the guest. */
  const NEXT = 198;
  const play = { type: "play", round: 1, from: NEXT, frames: 1, knows: NEXT, inputs: [[1, 0, 1]] };
  test("the same message without a fault is taken", () => {
    const { table, guest, raw } = playing();
    expect(guest.frame).toBe(NEXT);
    for (const good of [play, { ...play, from: NEXT + 1, targeting: [], checks: [] }]) raw.send(JSON.stringify(good));
    table.wait(10);
    expect(table.host.state).toMatchObject({ phase: "playing", notice: null });
  });

  test.each<[string, unknown]>([
    ["no JSON", "{{{"],
    ["another kind of value", "[1,2]"],
    ["an oversized message", JSON.stringify({ ...play, extra: "x".repeat(9000) })],
    ["inputs for the host's seat", { ...play, inputs: [[0, 0, 1]] }],
    ["inputs for the host's seat beside its own", { ...play, inputs: [[1, 0, 1], [0, 0, 1]] }],
    ["inputs for a seat that isn't there", { ...play, inputs: [[2, 0, 1]] }],
    ["the same seat twice", { ...play, inputs: [[1, 0, 1], [1, 0, 1]] }],
    ["nothing for its own seat", { ...play, inputs: [] }],
    ["frames from the past", { ...play, from: 3 }],
    ["frames from the future", { ...play, from: 5000 }],
    ["fewer inputs than frames", { ...play, frames: 2 }],
    ["more inputs than frames", { ...play, inputs: [[1, 0, 2]] }],
    ["unknown buttons", { ...play, inputs: [[1, 1 << 20, 1]] }],
    ["too many frames", { ...play, frames: 61, inputs: [[1, 0, 61]] }],
    ["garbage it never got", { ...play, inputs: [[1, -3, 0, 1]] }],
    ["news from the future", { ...play, knows: 90_000 }],
    ["a target for the host's seat", { ...play, targeting: [[0, NEXT, 1]] }],
    ["itself as a target", { ...play, targeting: [[1, NEXT, 1]] }],
    ["a target that isn't there", { ...play, targeting: [[1, NEXT, 7]] }],
    ["an unknown strategy", { ...play, targeting: [[1, NEXT, "nobody"]] }],
    ["a checksum of the host's board", { ...play, checks: [[0, 1]] }],
    ["what only a host says", { type: "play", round: 1, clock: NEXT, heard: NEXT, garbage: [[0, 1, 600, 1, 1]] }],
    ["its own victory", { type: "roundOver", round: 1, finish: [[1], [0]] }],
    ["a board for the host", { type: "state", round: 1, seat: 0, frame: 10, state: {} }],
    ["a repair of a frame to come", { type: "outOfStep", round: 1, seat: 0, frame: 90_000 }],
    ["a round to come", { ...play, round: 9 }],
  ])("%s ends the guest's stay and nothing else", (_what, message) => {
    const { table, guest, raw } = playing();
    const board = table.host.views()[0];
    raw.send(typeof message === "string" ? message : JSON.stringify(message));
    expect(table.host.views()[0]).toEqual(board);
    table.wait(10);
    expect(table.host.state).toMatchObject({ phase: "lobby", notice: { what: "broke", players: ["Player 2"] } });
    expect(guest.state!.phase).toBe("playing");
    const next = table.join();
    table.wait(20);
    expect(next.guest.state!.phase).toBe("lobby");
  });

  test("random damage to a guest's messages never crashes the room", () => {
    const random = createStream(77);
    const any = () => [null, -1, 0, 1, 1.5, 1e300, "", "x", true, [], [[]], {}, 4294967296][nextInt(random, 13)];
    for (let seed = 0; seed < 150; seed++) {
      const { table, raw } = playing();
      const kinds = [
        play, { ...play, targeting: [[1, NEXT, "even"]], checks: [[1, 5]] }, { type: "outOfStep", round: 1, seat: 0, frame: 60 }, { type: "addPlayer" },
        { type: "removePlayer", player: 0 }, { type: "pause", player: 0, paused: true }, { type: "ready", player: 0, ready: true, setup: 1 },
        { type: "choose", player: 0, gameMode: "tetra", rulePreset: "modern" }, { type: "hello", version: 2, code: "ABCD" },
      ];
      for (let i = 0; i < 10; i++) {
        const message: Record<string, unknown> = { ...kinds[nextInt(random, kinds.length)]! };
        const fields = Object.keys(message);
        message[fields[nextInt(random, fields.length)]!] = any();
        raw.send(JSON.stringify(message));
        table.wait(4);
        table.host.tick(() => 0);
      }
      expect(["playing", "lobby"]).toContain(table.host.state.phase);
      expect(table.host.views().every((view) => view.cells.every(Number.isInteger))).toBe(true);
    }
  });

  test("a guest who asks for repairs again and again is put out", () => {
    const { table, raw } = playing();
    for (let i = 0; i < 1000; i++) raw.send(JSON.stringify({ type: "outOfStep", round: 1, seat: 0, frame: 60 + (i % 2) }));
    table.wait(10);
    expect(table.host.state.notice).toMatchObject({ what: "broke" });
  });

  test("a guest survives a host that sends a broken board", () => {
    const { table, ended } = playing({ delay: 0, jitter: 0 });
    table.host["send"](readHostMessage(JSON.stringify({ type: "state", round: 1, seat: 0, frame: table.host.frame, state: { board: 5 } }))!);
    expect(ended).toEqual(["hostBroke"]);
  });
});

describe("leaving during a match", () => {
  test("a guest whose connection breaks ends it, and somebody else can join", () => {
    const { table, ended, cut } = playing();
    cut();
    expect(ended).toEqual(["hostLost"]);
    expect(table.host.state).toMatchObject({ phase: "lobby", notice: { what: "lost" } });
    expect(table.host.state.lobby.seats).toHaveLength(1);
    expect(table.host.views()).toEqual([]);
    const { guest } = table.join();
    table.wait(20);
    expect(guest.state!.phase).toBe("lobby");
    expect(table.host.state.notice).toBeNull();
  });

  test("a guest who leaves is reported as such", () => {
    const { table, guest } = playing();
    guest.leave();
    table.wait(10);
    expect(table.host.state).toMatchObject({ phase: "lobby", notice: { what: "left" } });
  });

  test("a host who leaves closes the room for the guest", () => {
    const { table, ended } = playing();
    table.host.leave();
    table.wait(10);
    expect(ended).toEqual(["hostLeft"]);
  });
});
