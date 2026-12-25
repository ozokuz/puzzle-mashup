// GDD 5.1, 5.4 and 9.1: joining a room, its lobby, pausing, and a whole match on two computers.
import type { GameChoice } from "../../src/core/room/lobby";
import { DEFAULT_SCORING } from "../../src/core/room/series";
import { describe, expect, test } from "vitest";
import { createCpu } from "../../src/core/cpu/cpuPlayer";
import { DEFAULT_TUNING } from "../../src/core/tuning";
import type { GuestRoom } from "../../src/net/guestRoom";
import { PROTOCOL_VERSION } from "../../src/net/protocol";
import { hostAlone, RoomTable } from "../support/online";
import { Button } from "../support/drive";

const blob = { gameMode: "blob", rulePreset: "modern" } as const;
const nothing = () => 0;
const mashing = () => {
  let frame = 0;
  return () => (frame++ % 2 === 0 ? Button.HardDrop : 0);
};

/** What both must see alike. */
function shared({ state }: { state: GuestRoom["state"] }) {
  const { phase, lobby, series, round, pausedBy } = state!;
  return { phase, setup: lobby.setup, ready: lobby.seats.map((seat) => seat.ready), series, round, pausedBy };
}

describe("joining", () => {
  test("the right code lets a guest in, however it is typed, and both see the same lobby", () => {
    const table = new RoomTable({ ...hostAlone(blob), hostOnlyPause: true, tuning: { ...DEFAULT_TUNING, travelFrames: 40 } });
    expect(table.host.state.lobby.seats.map((seat) => seat.player.kind)).toEqual(["local"]);
    const { guest } = table.join(" abcd ");
    expect(shared(guest)).toEqual(shared(table.host));
    expect(guest.state!.lobby.setup.tuning.travelFrames).toBe(40);
    expect(table.host.state.lobby.seats[1]!.player).toEqual({ kind: "remote", name: "Player 2" });
    expect(guest.state!.lobby.seats.map((seat) => seat.player.kind)).toEqual(["remote", "local"]);
  });

  test("a wrong code, another version and a full room are refused with the reason", () => {
    const table = new RoomTable();
    expect(table.join("WXYZ").ended).toEqual(["code"]);
    expect(table.join("ABCD", PROTOCOL_VERSION + 1).ended).toEqual(["version"]);
    for (let i = 0; i < 97; i++) table.host.act({ type: "addSeat", level: 1 });
    const last = table.join();
    expect(last.guest.state!.lobby.seats).toHaveLength(99);
    expect(table.join().ended).toEqual(["full"]);
    expect(last.ended).toEqual([]);
    expect(shared(last.guest)).toEqual(shared(table.host));
  });

  test("a guest who leaves frees the seat, and a host who leaves closes the room", () => {
    const table = new RoomTable();
    table.join().guest.leave();
    expect(table.host.state).toMatchObject({ notice: { what: "left", players: ["Player 2"] }, phase: "lobby" });
    expect(table.host.state.lobby.seats).toHaveLength(1);
    const { ended } = table.join();
    expect(table.host.state.notice).toBeNull();
    table.host.leave();
    expect(ended).toEqual(["hostLeft"]);
  });

  test("whoever breaks the protocol is put out, and the room stays open", () => {
    const table = new RoomTable();
    for (const bad of ["", "{", "null", '{"type":"ready"}', '{"type":"toString"}', '{"type":"play","round":1}', "x".repeat(100_000)]) {
      table.join().raw.send(bad);
      expect(table.host.state, bad.slice(0, 20)).toMatchObject({ notice: { what: "broke" }, phase: "lobby" });
    }
    expect(table.join().guest.state).not.toBeNull();
  });
});

describe("the lobby", () => {
  test("Fusion works online too: the guest's choice arrives, and both end with the same boards", () => {
    const table = new RoomTable({ matchType: "fusion", scoring: { ...DEFAULT_SCORING, wins: 1 } }, { delay: 3, jitter: 2 });
    const { guest, ended, raw } = table.join();
    table.wait(20);
    guest.act({ type: "choose", seat: 1, board: { gameMode: "fusion", games: ["tetra", "blob"] } });
    table.wait(20);
    expect(table.host.state.lobby.setup.seats[1]!.choices.fusion).toEqual({ gameMode: "fusion", games: ["tetra", "blob"] });
    table.ready();
    table.host.act({ type: "startMatch" });
    table.play([mashing(), nothing], () => guest.state!.phase === "matchOver");
    expect(shared(guest)).toEqual(shared(table.host));
    expect(guest.state!.series!.winners).toEqual([1]);
    expect(ended).toEqual([]);
    raw.send(JSON.stringify({ type: "chooseFusion", player: 0, games: ["blob", "tetra"] }));
    table.wait(20);
    expect(table.host.state.notice, "not a combination").toMatchObject({ what: "broke" });
  });

  test("a guest picks their games for Swap, and choices that can't be played are refused", () => {
    const table = new RoomTable({ matchType: "swap" }, { delay: 3, jitter: 2 });
    const { guest, raw } = table.join();
    table.wait(20);
    const boards = [{ gameMode: "panel", rulePreset: "classic" }, { gameMode: "tetra", rulePreset: "modern" }, blob] as GameChoice[];
    guest.act({ type: "choose", seat: 1, board: { boards } });
    // What it sees may be about to change, so a game of another match type is only ignored.
    guest.act({ type: "choose", seat: 1, board: blob });
    table.host.act({ type: "changeSetup", changes: { swapSeconds: 45 } });
    table.wait(20);
    expect(table.host.state.lobby.setup).toMatchObject({ swapSeconds: 45, seats: [{}, { choices: { swap: { boards } } }] });
    expect(shared(guest)).toEqual(shared(table.host));
    raw.send(JSON.stringify({ type: "chooseSwap", player: 0, boards: [["blob", "modern"], ["blob", "classic"]] }));
    table.wait(20);
    expect(table.host.state.notice, "the same game twice").toMatchObject({ what: "broke" });
  });

  test("the guest chooses a game and readiness, and any change clears the guest's readiness but not the host's", () => {
    const table = new RoomTable();
    const { guest } = table.join();
    guest.act({ type: "choose", seat: 1, board: blob });
    expect(table.host.state.lobby.setup.seats[1]!.choices.versus).toEqual(blob);
    table.ready();
    expect(shared(guest).ready).toEqual([true, true]);
    table.host.act({ type: "changeSetup", changes: { hostOnlyPause: true } });
    expect(shared(guest)).toMatchObject({ ready: [true, false], setup: { hostOnlyPause: true } });
    expect(shared(guest)).toEqual(shared(table.host));
    table.host.act({ type: "startMatch" });
    expect(table.host.state.phase).toBe("lobby");
  });

  test("readiness for a setup that has just changed doesn't count", () => {
    const table = new RoomTable({}, { delay: 5, jitter: 0 });
    const { guest } = table.join();
    table.wait(20);
    guest.act({ type: "ready", seat: 1, ready: true });
    table.host.act({ type: "changeSetup", changes: { hostOnlyPause: true } });
    table.wait(20);
    expect(shared(table.host).ready).toEqual([false, false]);
    expect(shared(guest)).toEqual(shared(table.host));
  });

  test("under shared selection the guest can't choose, and can't touch what is the host's", () => {
    const table = new RoomTable({ selection: "shared" });
    const { guest } = table.join();
    const before = table.host.state.lobby;
    guest.act({ type: "choose", seat: 1, board: blob });
    guest.act({ type: "changeSetup", changes: { hostOnlyPause: true } });
    guest.act({ type: "startMatch" });
    expect(table.host.state.lobby).toBe(before);
  });
});

describe("pausing", () => {
  const start = (hostOnlyPause: boolean) => {
    const table = new RoomTable({ hostOnlyPause }, { delay: 6, jitter: 3 });
    const { guest } = table.join();
    table.wait(20);
    table.ready();
    table.host.act({ type: "startMatch" });
    let ticks = 0;
    const run = (count: number) => {
      ticks = 0;
      table.play([nothing, nothing], () => ticks++ >= count);
    };
    run(100);
    return { table, guest, run };
  };

  test("either player can pause and resume for both", () => {
    const { table, guest, run } = start(false);
    for (const [who, seat] of [[guest, 1], [table.host, 0]] as const) {
      who.act({ type: "pause", seat, paused: true });
      const own = who.frame;
      run(40);
      expect([table.host.state.pausedBy, guest.state!.pausedBy]).toEqual([seat, seat]);
      expect(who.frame).toBe(own);
      const frames = [table.host.frame, guest.frame];
      run(100);
      expect([table.host.frame, guest.frame]).toEqual(frames);
      const other = who === guest ? table.host : guest;
      other.act({ type: "pause", seat: 1 - seat, paused: false });
      run(40);
      expect([table.host.state.pausedBy, guest.state!.pausedBy]).toEqual([null, null]);
      expect(guest.frame).toBeGreaterThan(frames[1]!);
    }
  });

  test("only the host pauses when they said so", () => {
    const { table, guest, run } = start(true);
    guest.act({ type: "pause", seat: 1, paused: true });
    run(40);
    expect(table.host.state.pausedBy).toBeNull();
    expect(guest.state!.pausedBy).toBeNull();
    table.host.act({ type: "pause", seat: 0, paused: true });
    run(40);
    expect(guest.state!.pausedBy).toBe(0);
    guest.act({ type: "pause", seat: 1, paused: false });
    run(40);
    expect(table.host.state.pausedBy).toBe(0);
  });

  test("both pausing at once is one pause", () => {
    const { table, guest, run } = start(false);
    table.host.act({ type: "pause", seat: 0, paused: true });
    guest.act({ type: "pause", seat: 1, paused: true });
    run(40);
    expect(shared(guest)).toEqual(shared(table.host));
    table.host.act({ type: "pause", seat: 0, paused: false });
    run(40);
    expect([table.host.state.pausedBy, guest.state!.pausedBy]).toEqual([null, null]);
  });
});

describe("a match", () => {
  const wins = (count: number) => ({ scoring: { ...DEFAULT_SCORING, wins: count } });

  test("goes from lobby through rounds to results, a rematch and back", () => {
    const table = new RoomTable(wins(2), { delay: 4, jitter: 4 });
    const { guest } = table.join();
    table.wait(20);
    table.ready();
    table.host.act({ type: "startMatch" });
    const both = (phase: string) => () => table.host.state.phase === phase && guest.state!.phase === phase;
    for (const phase of ["roundOver", "matchOver"]) {
      table.play([nothing, mashing()], both(phase));
      expect(shared(guest)).toEqual(shared(table.host));
      table.host.act({ type: "nextRound" });
    }
    expect(guest.state!.series!.winners).toEqual([0]);
    table.host.act({ type: "startMatch" });
    // Inputs of the round before are still on their way.
    table.play([mashing(), nothing], both("roundOver"));
    expect(guest.state!.series!.roundWins).toEqual([0, 1]);
    table.host.act({ type: "nextRound" });
    table.play([mashing(), nothing], both("matchOver"));
    table.host.act({ type: "openLobby" });
    table.wait(20);
    expect(shared(guest)).toMatchObject({ phase: "lobby", ready: [false, false] });
    expect(shared(guest)).toEqual(shared(table.host));
  });

  test("a CPU in the host's seat plays on the host's computer", () => {
    const table = new RoomTable({ ...wins(1), seats: [{ ...hostAlone(blob).seats[0]!, player: { kind: "cpu", level: 4 } }] }, { delay: 3, jitter: 2 });
    const { guest } = table.join();
    table.wait(20);
    expect(guest.state!.lobby.seats[0]).toMatchObject({ player: { kind: "cpu", level: 4 }, ready: true });
    table.ready();
    table.host.act({ type: "startMatch" });
    const cpu = createCpu({ gameMode: "tetra", rulePreset: "modern" }, 1, 5, 1);
    table.play([nothing, () => cpu.buttons(guest.views()[1]!)], () => guest.state!.phase === "matchOver");
    expect(shared(guest)).toEqual(shared(table.host));
    expect(guest.views()[0]).toEqual(table.host.views()[0]);
  });

  test("a CPU of level 0 is one for everyone, and plays", () => {
    const table = new RoomTable(wins(1), { delay: 3, jitter: 2 });
    const { guest } = table.join();
    table.wait(20);
    table.host.act({ type: "addSeat", level: 0 });
    table.wait(20);
    expect(guest.state!.lobby.seats[2]).toMatchObject({ player: { kind: "cpu", level: 0, name: "CPU 3 (Starter)" }, ready: true });
    table.ready();
    table.host.act({ type: "startMatch" });
    const placed = () => guest.views()[2]?.cells.some((tile) => tile !== 0) ?? false;
    table.play([nothing, nothing], placed);
    expect(placed()).toBe(true);
  });

  test("a guest who leaves loses it, and has no seat in the next one", () => {
    const table = new RoomTable();
    const { guest } = table.join();
    table.ready();
    table.host.act({ type: "startMatch" });
    guest.leave();
    expect(table.host.state).toMatchObject({ outOfMatch: [1], interruption: null, notice: { what: "left" } });
    table.play([() => 0], () => table.host.state.phase !== "playing", 10);
    expect(table.host.state).toMatchObject({ phase: "matchOver", series: { winners: [0] } });
    // Nobody is left for a rematch.
    table.host.act({ type: "startMatch" });
    expect(table.host.state.phase).toBe("lobby");
    expect(table.host.state.lobby.seats).toHaveLength(1);
  });
});
