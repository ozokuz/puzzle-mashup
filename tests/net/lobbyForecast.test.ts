// GDD 5.1: every press in an online lobby counts, though the answer to it takes a while. The host's answer stays the truth.
import { describe, expect, test } from "vitest";
import { boardOf, cpuLevels, type SetupChanges } from "../../src/core/room/lobby";
import { DEFAULT_SCORING } from "../../src/core/room/series";
import { LobbyForecast } from "../../src/net/lobbyForecast";
import type { OnlineRoom, RoomAction, RoomState } from "../../src/net/room";
import { RoomTable } from "../support/online";
import { modern } from "../support/severalGuests";

const ORDER = [modern("tetra"), modern("blob"), modern("capsule"), modern("panel")];

/** What a screen has of a room that runs in a worker: whatever passes between the two arrives later. */
class Desk {
  private readonly forecast = new LobbyForecast();
  private readonly toRoom: RoomAction[] = [];
  private seen: RoomState;

  constructor(private readonly room: OnlineRoom) {
    this.seen = structuredClone(room.state!);
  }
  get lobby() {
    return this.forecast.lobby(this.seen);
  }
  act(action: RoomAction): void {
    this.toRoom.push(structuredClone(this.forecast.act(action, this.seen)));
  }
  /** The worker gets its turn, and then the screen. */
  pass(): void {
    for (const action of this.toRoom.splice(0)) this.room.act(action);
    this.seen = structuredClone(this.room.state!);
  }
  /** As the lobby's rows do it. */
  nextGame(seat: number): void {
    const now = boardOf(this.lobby, seat);
    this.act({ type: "choose", seat, board: ORDER[(ORDER.findIndex(({ gameMode }) => gameMode === now.gameMode) + 1) % ORDER.length]! });
  }
  fewerWins(): void {
    const { scoring } = this.lobby.setup;
    this.change({ scoring: { ...scoring, wins: scoring.wins - 1 } });
  }
  change(changes: SetupChanges): void {
    this.act({ type: "changeSetup", changes });
  }
  toggleReady(seat: number): void {
    this.act({ type: "ready", seat, ready: !this.lobby.seats[seat]!.ready });
  }
}

function room() {
  const table = new RoomTable({ scoring: DEFAULT_SCORING }, { delay: 6, jitter: 3 });
  const { guest } = table.join();
  table.wait(30);
  const [host, own] = [new Desk(table.host), new Desk(guest)];
  const settle = () => {
    for (let i = 0; i < 40; i++) {
      host.pass();
      own.pass();
      table.wait();
    }
  };
  const agree = () => {
    settle();
    const truth = table.host.state.lobby;
    for (const desk of [host, own]) {
      expect(desk.lobby.setup).toEqual(truth.setup);
      expect(desk.lobby.seats.map(({ ready }) => ready)).toEqual(truth.seats.map(({ ready }) => ready));
    }
    return truth;
  };
  return { table, guest, host, own, settle, agree };
}

describe("quick presses", () => {
  test("of the host all count", () => {
    const { host, agree } = room();
    host.fewerWins();
    host.fewerWins();
    expect(host.lobby.setup.scoring.wins).toBe(1);
    for (let i = 0; i < 3; i++) host.nextGame(0);
    host.toggleReady(0);
    const truth = agree();
    expect(truth.setup.scoring.wins).toBe(1);
    expect(boardOf(truth, 0).gameMode).toBe("panel");
    expect(truth.seats[0]!.ready).toBe(true);
  });

  test("of the host on many CPUs at once all count", () => {
    const { host, agree } = room();
    // As the card does it: each press goes on from the number on the screen.
    for (let i = 0; i < 3; i++) host.act({ type: "setCpuCount", count: host.lobby.seats.length - 2 + 10, added: { level: 2 } });
    host.act({ type: "changeCpus", changes: { level: 5 } });
    expect(cpuLevels(host.lobby.setup)).toEqual([null, null, ...Array(30).fill(5)]);
    expect(cpuLevels(agree().setup)).toEqual([null, null, ...Array(30).fill(5)]);
  });

  test("of a guest all count, also readiness right after a choice", () => {
    const { own, agree } = room();
    for (let i = 0; i < 3; i++) own.nextGame(1);
    expect(boardOf(own.lobby, 1).gameMode).toBe("panel");
    own.toggleReady(1);
    expect(own.lobby.seats[1]!.ready).toBe(true);
    const truth = agree();
    expect(boardOf(truth, 1).gameMode).toBe("panel");
    expect(truth.seats[1]!.ready).toBe(true);
    for (let i = 0; i < 3; i++) own.toggleReady(1);
    expect(agree().seats[1]!.ready).toBe(false);
  });

  test("on a player who was just added, and on the one who moves up after a removal", () => {
    const { own, agree } = room();
    own.act({ type: "addSeat", level: null });
    expect(own.lobby.seats.map(({ player }) => player.kind)).toEqual(["remote", "local", "local"]);
    own.nextGame(2);
    own.toggleReady(2);
    let truth = agree();
    expect(boardOf(truth, 2).gameMode).toBe("blob");
    expect(truth.seats[2]!.ready).toBe(true);
    own.act({ type: "removeSeat", seat: 1 });
    own.nextGame(1);
    truth = agree();
    expect(truth.seats).toHaveLength(2);
    expect(boardOf(truth, 1).gameMode).toBe("capsule");
  });
});

describe("the host's answer is the truth", () => {
  test("when a guest changes something meanwhile, which leaves the host ready", () => {
    const { table, host, own, agree } = room();
    own.nextGame(1);
    own.pass();
    table.wait(20);
    host.toggleReady(0);
    const truth = agree();
    expect(boardOf(truth, 1).gameMode).toBe("blob");
    expect(truth.seats[0]!.ready).toBe(true);
  });

  test("when it refuses", () => {
    const { host, own, agree } = room();
    host.change({ selection: "shared" });
    host.pass();
    own.nextGame(1);
    own.toggleReady(1);
    const truth = agree();
    expect(truth.setup.selection).toBe("shared");
    expect(truth.setup.seats[1]!.choices.versus).toEqual(modern("tetra"));
    // It was agreed to a setup that nobody had any more.
    expect(truth.seats[1]!.ready).toBe(false);
    own.nextGame(1);
    expect(own.lobby.setup).toEqual(truth.setup);
  });

  test("when the match has begun meanwhile, and in the lobby after it", () => {
    const { table, guest, host, own, agree } = room();
    host.toggleReady(0);
    own.toggleReady(1);
    agree();
    table.host.act({ type: "startMatch" });
    own.nextGame(1);
    for (let i = 0; i < 40; i++) {
      own.pass();
      table.wait();
    }
    expect(guest.state!.phase).toBe("playing");
    table.host["toLobby"]();
    expect(boardOf(agree(), 1).gameMode).toBe("tetra");
    own.nextGame(1);
    expect(boardOf(own.lobby, 1).gameMode).toBe("blob");
    expect(boardOf(agree(), 1).gameMode).toBe("blob");
  });

  test("when seats have moved up meanwhile: a press never hits another person", () => {
    const table = new RoomTable();
    const first = table.join();
    const second = table.join();
    const [host, own] = [new Desk(table.host), new Desk(second.guest)];
    first.guest.leave();
    // Neither screen has seen it.
    host.act({ type: "removeSeat", seat: 1 });
    own.nextGame(2);
    host.pass();
    own.pass();
    const { setup } = table.host.state.lobby;
    expect(setup.seats.map(({ player }) => player.kind === "person" && player.computer)).toEqual([0, 2]);
    expect(setup.seats[1]!.choices.versus).toEqual(modern("blob"));
    host.pass();
    own.pass();
    expect(own.lobby.setup).toEqual(setup);
    expect(host.lobby.setup).toEqual(setup);
  });
});
