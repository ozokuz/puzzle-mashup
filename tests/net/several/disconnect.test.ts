// GDD 3.4, 5.4 and 9.2: connections that break during a match and between rounds, and computers that come back.
import { describe, expect, test } from "vitest";
import { createStream, nextInt } from "../../../src/core/random";
import { DEFAULT_SCORING } from "../../../src/core/room/series";
import { PROTOCOL_VERSION, writeMessage } from "../../../src/net/protocol";
import { createSimulatedLink, type LinkQuality } from "../../../src/net/simulatedLink";
import { OnlineRound } from "../../../src/net/onlineRound";
import { OnlineTable, type RoomTable } from "../../support/online";
import { endingFrom, GOOD, MIXED, modern, OWNERS, POOR } from "../../support/severalGuests";
import { expectSameRoom, playRound, roundCpus, run, shared, start, threeComputers } from "../../support/severalRooms";

const LINKS: [string, LinkQuality][] = [["good", GOOD], ["poor", POOR]];

/** A match of the host, a guest with two players and a guest with one, all on different games, that has gone on for a while. */
function playing(quality: LinkQuality = GOOD, rounds = 1) {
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
  play(500);
  return { ...room, play };
}
const rooms = (table: RoomTable) => [table.host, ...table.guests];
const frames = (table: RoomTable) => rooms(table).map((room) => room.frame);
function expectSameBoards(table: RoomTable): void {
  for (const [i, guest] of table.guests.entries()) {
    expect(guest.views(), `guest ${i + 1}`).toEqual(table.host.views());
    expect(guest.targeting!.targets, `guest ${i + 1}`).toEqual(table.host.targeting!.targets);
    expect(guest.targeting!.choices, `guest ${i + 1}`).toEqual(table.host.targeting!.choices);
  }
}

describe.each(LINKS)("over %s links", (_name, quality) => {
  test("a short break pauses everyone at once, nobody loses a frame, and play resumes after a second", () => {
    const { table, first, second, play } = playing(quality);
    first.cut();
    const own = [1, 2].map((seat) => first.guest.views()[seat]);
    const [host, guest] = frames(table);
    expect(first.guest.state).toMatchObject({ cutOff: true, phase: "playing" });
    expect(table.host.state).toMatchObject({ phase: "playing", absent: [1], pausedBy: null, interruption: { needsHost: false, countdown: null } });
    play(120);
    expect(first.cutOffs()).toBe(1);
    expect(second.guest.state).toMatchObject({ absent: [1], interruption: { needsHost: false, countdown: null } });
    expect([table.host.frame, first.guest.frame]).toEqual([host, guest]);

    first.back();
    const countdowns: (number | null | undefined)[] = [];
    while (table.host.state.interruption) {
      expect(table.host.frame).toBe(host);
      play(1);
      countdowns.push(table.host.state.interruption?.countdown);
      expect(countdowns.length).toBeLessThan(200);
      if (countdowns.length !== 59) continue;
      // Everyone has every board, and one's own is as it was.
      expect(first.guest.state).toMatchObject({ cutOff: false, absent: [] });
      expect([1, 2].map((seat) => first.guest.views()[seat])).toEqual(own);
    }
    expect(countdowns.filter((left) => left === 1).length).toBeGreaterThanOrEqual(59);
    expect(countdowns).not.toContain(2);
    play(300);
    for (const [i, room] of rooms(table).entries()) expect(room.frame, `computer ${i}`).toBeGreaterThan(host! + 200);
    expectSameRoom(table);
    playRound(table, [3, 1, 2]);
    run(table, 200);
    expectSameRoom(table);
    expectSameBoards(table);
    expect(table.host.state.series!.winners).toEqual([0]);
    expect([...first.ended, ...second.ended]).toEqual([]);
  });

  test("after 5 seconds the host resumes with a countdown of 5 seconds, and the round's clock stood still", () => {
    const { table, first, second, play } = playing(quality);
    second.cut();
    const at = table.host.frame;
    play(320);
    expect(table.host.state.interruption).toEqual({ needsHost: true, countdown: null });
    table.host.act({ type: "resume" });
    expect(table.host.state.interruption, "someone is still away").toEqual({ needsHost: true, countdown: null });
    second.back();
    play(200);
    expectSameRoom(table);
    expectSameBoards(table);
    expect(table.host.state).toMatchObject({ absent: [], interruption: { needsHost: true, countdown: null } });
    first.guest.act({ type: "resume" });
    first.guest.act({ type: "pause", seat: 1, paused: false });
    play(100);
    expect(table.host.state.interruption).toEqual({ needsHost: true, countdown: null });
    table.host.act({ type: "resume" });
    const seen = new Set<number | null | undefined>();
    let ticks = 0;
    for (; table.host.state.interruption; ticks++) {
      seen.add(second.guest.state!.interruption?.countdown);
      expect(table.host.frame).toBe(at);
      play(1);
    }
    expect(ticks).toBe(300);
    expect([...seen].filter(Boolean)).toEqual([5, 4, 3, 2, 1]);
    play(300);
    playRound(table, [3, 1, 2]);
    run(table, 200);
    expectSameRoom(table);
    expectSameBoards(table);
  });

  test("breaks at any time, of one guest or both, leave all computers alike to the end of the match", () => {
    for (const seed of [1, 2, 3]) {
      const { table, first, second } = playing(quality, 2);
      const random = createStream(seed);
      const guests = [first, second];
      const away = [0, 0];
      const isOver = () => rooms(table).every((room) => room.state!.phase === "matchOver" && !room.state!.cutOff) && table.host.state.absent.length === 0;
      while (!isOver()) {
        const { round } = table.host.state;
        const buttons = roundCpus(table, [3, 1, 2], 4);
        let ticks = 0;
        table.play(buttons, () => {
          guests.forEach((guest, i) => {
            if (away[i]! > 0) {
              if (--away[i]! === 0) guest.back();
            } else if (nextInt(random, 500) === 0) {
              // Sometimes the guest is back before the host has noticed.
              if (nextInt(random, 3) === 0) guest.silence(true);
              else guest.cut();
              away[i] = 1 + nextInt(random, 400);
            }
          });
          const { interruption, phase } = table.host.state;
          if (interruption?.needsHost) table.host.act({ type: "resume" });
          if (phase === "roundOver" && ++ticks > 150) table.host.act({ type: "nextRound" });
          return table.host.state.round !== round || isOver();
        });
      }
      guests.forEach((guest, i) => away[i]! > 0 && guest.back());
      run(table, 300);
      expect([...first.ended, ...second.ended], `seed ${seed}`).toEqual([]);
      expectSameRoom(table);
      expectSameBoards(table);
      expect(first.cutOffs() + second.cutOffs()).toBeGreaterThan(5);
    }
  });
});

describe("what counts as a break", () => {
  test("2 seconds of silence do, and less doesn't", () => {
    const { table, first, play } = playing();
    first.silence(true);
    play(119);
    first.silence(false);
    play(60);
    expect(table.host.state).toMatchObject({ interruption: null, absent: [] });
    first.silence(true);
    play(119);
    expect(table.host.state.interruption).toBeNull();
    play(2);
    expect(table.host.state).toMatchObject({ interruption: {}, absent: [1] });
    expect(first.guest.state!.cutOff).toBe(true);
    // What it played while nobody heard it isn't lost.
    const own = first.guest.frame;
    first.back();
    play(40);
    expect(first.guest.frame).toBe(own);
    expectSameBoards(table);
  });

  test("5 seconds count from the pause", () => {
    for (const [ticks, needsHost] of [[299, false], [301, true]] as const) {
      const { table, first, play } = playing({ delay: 0, jitter: 0 });
      first.cut();
      play(ticks);
      first.back();
      expect(table.host.state.interruption, `${ticks} ticks`).toEqual({ needsHost, countdown: needsHost ? null : 1 });
    }
  });

  test("a guest who is back before the host has noticed anything", () => {
    const { table, first, play } = playing();
    first.silence(true);
    play(30);
    first.guest["link"]!.onClose(true);
    first.back();
    play(5);
    expect(table.host.state).toMatchObject({ absent: [], interruption: { needsHost: false, countdown: 1 } });
    play(200);
    expect(table.host.state.interruption).toBeNull();
    expectSameRoom(table);
    playRound(table, [3, 1, 2]);
    run(table, 100);
    expectSameBoards(table);
  });
});

describe("several things at once", () => {
  test("play waits for everyone who is away", () => {
    const { table, first, second, play } = playing();
    first.cut();
    play(50);
    second.cut();
    play(50);
    first.back();
    play(100);
    expect(shared(first.guest)).toEqual(shared(table.host));
    expect(table.host.state).toMatchObject({ absent: [2], interruption: { countdown: null } });
    second.back();
    play(40);
    expect(table.host.state).toMatchObject({ absent: [], interruption: { needsHost: false, countdown: 1 } });
    expectSameRoom(table);
    expectSameBoards(table);
  });

  test("another break during a countdown stops it", () => {
    const { table, first, second, play } = playing();
    first.cut();
    play(20);
    first.back();
    play(30);
    expect(table.host.state.interruption).toEqual({ needsHost: false, countdown: 1 });
    second.cut();
    play(100);
    expect(table.host.state).toMatchObject({ absent: [2], interruption: { needsHost: false, countdown: null } });
    second.back();
    play(30);
    expect(table.host.state.interruption).toEqual({ needsHost: false, countdown: 1 });
    first.cut();
    play(200);
    first.back();
    play(10);
    // It is still the same pause.
    expect(table.host.state.interruption).toEqual({ needsHost: true, countdown: null });
    table.host.act({ type: "resume" });
    play(100);
    second.cut();
    play(10);
    second.back();
    play(100);
    expect(table.host.state.interruption).toEqual({ needsHost: true, countdown: null });
    expectSameRoom(table);
  });

  test("someone's own pause stays when a lost guest is back, and ends with a countdown", () => {
    const { table, first, second, play } = playing();
    first.guest.act({ type: "pause", seat: 1, paused: true });
    play(400);
    second.cut();
    play(60);
    second.back();
    play(400);
    expect(table.host.state).toMatchObject({ absent: [], pausedBy: 1, interruption: { needsHost: false, countdown: null } });
    expectSameRoom(table);
    second.guest.act({ type: "pause", seat: 3, paused: false });
    play(20);
    expect(table.host.state).toMatchObject({ pausedBy: null, interruption: { needsHost: false, countdown: 1 } });
    play(100);
    expect(table.host.state.interruption).toBeNull();
    expectSameRoom(table);
  });

  test("someone can pause during a countdown, which then starts again", () => {
    const { table, first, second, play } = playing();
    first.cut();
    play(320);
    first.back();
    play(20);
    table.host.act({ type: "resume" });
    play(100);
    second.guest.act({ type: "pause", seat: 3, paused: true });
    play(400);
    expect(table.host.state).toMatchObject({ pausedBy: 3, interruption: { needsHost: true, countdown: null } });
    table.host.act({ type: "resume" });
    expect(table.host.state).toMatchObject({ pausedBy: null, interruption: { needsHost: true, countdown: 5 } });
    play(310);
    expect(table.host.state.interruption).toBeNull();
  });
});

describe("a break between rounds", () => {
  test("the next round begins paused, and the guest gets it with their boards", () => {
    const { table, first, second, play } = playing(GOOD, 2);
    playRound(table, [3, 1, 2]);
    second.cut();
    run(table, 100);
    expect(table.host.state).toMatchObject({ phase: "roundOver", absent: [2], interruption: null });
    expect(second.guest.state).toMatchObject({ phase: "roundOver", cutOff: true });
    table.host.act({ type: "nextRound" });
    run(table, 50);
    expect(table.host.state).toMatchObject({ phase: "playing", round: 2, interruption: { needsHost: false, countdown: null } });
    expect(table.host.frame).toBeLessThan(2);
    second.back();
    play(20);
    expectSameRoom(table);
    expectSameBoards(table);
    play(100);
    expect(table.host.state.interruption).toBeNull();
    playRound(table, [1, 2, 3]);
    run(table, 100);
    expectSameRoom(table);
    expectSameBoards(table);
    expect(table.host.state).toMatchObject({ phase: "matchOver", series: { rounds: [{}, {}] } });
    expect(first.ended).toEqual([]);
  });

  test("a guest who is back while a result shows sees it too", () => {
    const { table, second } = playing(GOOD, 1);
    playRound(table, [3, 1, 2]);
    second.cut();
    run(table, 30);
    second.back();
    run(table, 100);
    expect(second.guest.state).toMatchObject({ phase: "matchOver", cutOff: false });
    expectSameRoom(table);
    expectSameBoards(table);
    second.cut();
    table.host.act({ type: "openLobby" });
    run(table, 10);
    second.back();
    table.wait(40);
    expect(second.guest.state!.phase).toBe("lobby");
    expectSameRoom(table);
  });

  test("in the lobby the seat waits too, not ready, and the host can remove it", () => {
    const { table, first, second } = threeComputers();
    first.guest.act({ type: "choose", seat: 2, board: modern("panel") });
    table.wait(40);
    table.ready();
    // What was asked for and not answered yet, or while away, comes to nothing. Nobody goes on waiting for an answer.
    const { answered } = first.guest.state!;
    first.guest.act({ type: "choose", seat: 1, board: modern("blob") });
    expect(first.guest.state!.answered).toBe(answered);
    first.cut();
    expect(first.guest.state!.answered).toBe(answered + 1);
    first.guest.act({ type: "choose", seat: 1, board: modern("blob") });
    expect(first.guest.state!.answered).toBe(answered + 2);
    table.wait(40);
    expect(table.host.state).toMatchObject({ absent: [1], notice: null });
    expect(table.host.state.lobby.seats.map((seat) => seat.ready)).toEqual([true, false, false, true]);
    expect(shared(second.guest)).toEqual(shared(table.host));
    first.back();
    table.wait(40);
    expectSameRoom(table);
    expect(first.guest.state!.lobby.setup.seats[2]!.choices.versus).toEqual(modern("panel"));
    first.guest.act({ type: "ready", seat: 1, ready: true });
    table.wait(40);
    expect(table.host.state.lobby.seats[1]!.ready).toBe(true);

    first.cut();
    table.host.act({ type: "removeSeat", seat: 1 });
    expect(table.host.state.absent).toEqual([1]);
    table.host.act({ type: "removeSeat", seat: 1 });
    expect(table.host.state.absent).toEqual([]);
    first.back();
    table.wait(40);
    expect(first.ended).toEqual(["token"]);
    expect(shared(second.guest)).toEqual(shared(table.host));
  });
});

test.each([0, 1, 4, 9])("a target chosen %i ticks before the break still counts", (ticks) => {
  const { table, first, play } = playing(POOR);
  const before = table.host.targeting!.choices[1];
  expect(before).not.toBe(3);
  first.guest.chooseTarget(1, 3);
  play(ticks);
  first.cut();
  if (ticks < 2) expect(table.host.targeting!.choices[1], "the host can't know yet").toBe(before);
  play(60);
  first.back();
  play(400);
  for (const room of rooms(table)) expect(room.targeting!.choices[1]).toBe(3);
  playRound(table, [3, 1, 2]);
  run(table, 200);
  expectSameRoom(table);
  expectSameBoards(table);
});

describe("the boards alone are enough", () => {
  test("for a returning computer that has forgotten everything but its token", () => {
    const { table, first, play } = playing(POOR);
    first.cut();
    play(60);
    Object.assign(first.guest, { state: null, play: null });
    first.back();
    play(60);
    expectSameRoom(table);
    expectSameBoards(table);
    play(300);
    expect(table.host.state.interruption).toBeNull();
    playRound(table, [3, 1, 2]);
    run(table, 200);
    expectSameRoom(table);
    expectSameBoards(table);
    expect(first.ended).toEqual([]);
  });

  test("for a computer that begins to watch while play goes on", () => {
    for (const quality of [GOOD, POOR]) {
      const online = new OnlineTable(MIXED, 8, quality, OWNERS, 1);
      const cpus = endingFrom(900, online.cpus(3, 3, 3, 3, 3));
      for (let i = 0; i < 500; i++) online.tick(cpus, [0, 1, 2, 3]);
      // It has heard nothing so far that counts.
      const late = new OnlineRound({ setup: MIXED, seed: 8, round: 1, owners: OWNERS, computer: 4, send: () => {} });
      late.awaitBoards();
      online.rounds[0]!.setAway(4);
      online.rounds[4] = late;
      const receive = late.receive.bind(late);
      late.receive = (message, from) => (late.isArriving && message.type === "play" && !late["arriving"]!.size ? true : receive(message, from));
      online.rounds[0]!.bringIn(4);
      online.finish(cpus);
      expect(online.boards()[4]).toEqual(online.boards()[0]);
      expect(late.result).toEqual(online.rounds[0]!.result);
      expect(online.repaired().length, "one board each, and no repairs").toBe(MIXED.seats.length);
    }
  });
});

describe("the token", () => {
  test("only the right one gets the seats back, and only with the right code", () => {
    const { table, first, play } = playing();
    first.cut();
    const right = first.guest["token"]!;
    for (const [code, token, reason] of [
      ["ABCD", "", "token"], ["ABCD", "secret", "token"], ["ABCD", `${right} `, "token"], ["ABCD", right.toUpperCase(), "token"], ["ABCE", right, "code"],
    ] as const) {
      const heard: string[] = [];
      const link = createSimulatedLink({ delay: 0, jitter: 0 });
      link.ends[1].onMessage = (text) => heard.push(text);
      table.host.accept(link.ends[0]);
      link.ends[1].send(writeMessage({ type: "hello", version: PROTOCOL_VERSION, code, token, watches: false }));
      expect(heard, token).toEqual([JSON.stringify({ type: "refused", reason })]);
    }
    expect(table.host.state).toMatchObject({ phase: "playing", absent: [1] });
    first.back();
    play(20);
    expect(table.host.state.absent).toEqual([]);
  });

  test("nobody but its own computer ever gets to know it", () => {
    const { table, first, second, play } = playing();
    first.cut();
    play(20);
    first.back();
    play(100);
    const tokens = [first, second].map(({ guest }) => guest["token"]!);
    expect(new Set(tokens).size).toBe(2);
    const everything = [...table.hostStates, first.guest.state, second.guest.state].map((state) => JSON.stringify(state)).join();
    for (const token of tokens) expect(everything).not.toContain(token);
  });
});
