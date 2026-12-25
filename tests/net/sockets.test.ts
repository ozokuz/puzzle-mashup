// The same rooms over real sockets on this computer.
import { DEFAULT_SCORING } from "../../src/core/room/series";
import { afterEach, expect, test } from "vitest";
import { WebSocket, WebSocketServer } from "ws";
import { createCpu } from "../../src/core/cpu/cpuPlayer";
import { DEFAULT_PORT, formatAddress, parseAddress } from "../../src/net/address";
import { GuestRoom } from "../../src/net/guestRoom";
import { HostRoom } from "../../src/net/hostRoom";
import type { Link } from "../../src/net/link";
import { connectTo, MAX_MISSED_PINGS, openRoomServer, type RoomServer, type ServerLimits } from "../../src/net/node/sockets";
import type { LeaveReason } from "../../src/net/room";
import { layCable } from "../support/cable";
import { hostAlone } from "../support/online";

const newToken = () => crypto.randomUUID();
let server: RoomServer | null = null;
afterEach(async () => {
  await server?.close();
  server = null;
});

async function openRoom(limits?: Partial<ServerLimits>): Promise<HostRoom> {
  const room = new HostRoom({
    setup: { ...hostAlone({ gameMode: "blob", rulePreset: "modern" }), scoring: { ...DEFAULT_SCORING, wins: 1 } },
    code: "ABCD", randomSeed: () => 21, newToken, onState: () => {},
  });
  server = await openRoomServer((link) => room.accept(link), 0, limits);
  return room;
}

async function join(code = "ABCD"): Promise<{ guest: GuestRoom; ended: LeaveReason[] }> {
  const link = await connectTo({ host: "127.0.0.1", port: server!.port });
  const ended: LeaveReason[] = [];
  return { guest: new GuestRoom({ link, code, onState: () => {}, onEnd: (reason) => ended.push(reason), onCutOff: () => {} }), ended };
}

const until = (done: () => boolean) => expect.poll(done, { timeout: 5000, interval: 5 }).toBe(true);
/** Lets waiting socket messages through. */
const breathe = () => new Promise<void>((done) => setImmediate(done));

test("two computers join, play a match and agree on boards, garbage and the winner", async () => {
  // They play faster here than anyone could.
  const host = await openRoom({ messagesPerSecond: 100_000 });
  const { guest } = await join();
  await until(() => guest.state !== null);
  host.act({ type: "ready", seat: 0, ready: true });
  guest.act({ type: "ready", seat: 1, ready: true });
  await until(() => host.state.lobby.seats.every((seat) => seat.ready));
  host.act({ type: "startMatch" });
  const cpus = [createCpu({ gameMode: "blob", rulePreset: "modern" }, 4, 21, 0), createCpu({ gameMode: "tetra", rulePreset: "modern" }, 4, 21, 1)];
  const sent = [0, 0];
  const count = (side: number, room: HostRoom | GuestRoom) => {
    for (const event of room.takeEvents()) if (event.type === "garbageSent") sent[side]! += event.units;
  };
  for (let i = 0; i < 200_000 && !(host.state.phase === "matchOver" && guest.state!.phase === "matchOver"); i++) {
    host.tick(() => cpus[0]!.buttons(host.views()[0]!));
    guest.tick(() => cpus[1]!.buttons(guest.views()[1]!));
    count(0, host);
    count(1, guest);
    await breathe();
  }
  await until(() => JSON.stringify(host.views()) === JSON.stringify(guest.views()));
  expect(guest.state!.series).toEqual(host.state.series);
  expect(guest.state!.series!.winners).toHaveLength(1);
  expect(sent[0]).toBeGreaterThan(0);
  expect(sent[0]).toBe(sent[1]);
});

test("a server that closes takes nobody in, and gives its guests a moment to hang up", async () => {
  const links: Link[] = [];
  const open = async () => {
    server = await openRoomServer((link) => links.push(link), 0, { retryMs: 0 });
    return connectTo({ host: "127.0.0.1", port: server.port });
  };
  const guest = await open();
  const heard: string[] = [];
  guest.onMessage = (text) => heard.push(text);
  await until(() => links.length === 1);
  let isClosed = false;
  const closing = server!.close(60_000).then(() => (isClosed = true));
  await expect(connectTo({ host: "127.0.0.1", port: server!.port })).rejects.toThrow();
  links[0]!.send("still here");
  await until(() => heard.length === 1);
  expect(isClosed).toBe(false);
  guest.close();
  await closing;

  const stubborn = await open();
  let wasLost: boolean | null = null;
  stubborn.onClose = (lost) => (wasLost = lost);
  await server!.close(50);
  await until(() => wasLost === false);
});

test("a refused guest hears why, and leaving reaches the other side", async () => {
  const host = await openRoom();
  const wrong = await join("NOPE");
  await until(() => wrong.ended.length > 0);
  expect(wrong.ended).toEqual(["code"]);
  const first = await join();
  await until(() => first.guest.state !== null);
  for (let i = 0; i < 97; i++) host.act({ type: "addSeat", level: 1 });
  const second = await join();
  await until(() => second.ended.length > 0);
  expect(second.ended).toEqual(["full"]);
  first.guest.leave();
  await until(() => host.state.notice?.what === "left");
  const third = await join();
  await until(() => third.guest.state !== null);
  host.leave();
  await until(() => third.ended.length > 0);
  expect(third.ended).toEqual(["hostLeft"]);
});

test("nobody answers at an address without a room", async () => {
  await openRoom();
  const { port } = server!;
  await server!.close();
  server = null;
  await expect(connectTo({ host: "127.0.0.1", port }, 1000)).rejects.toThrow();
});

test("a second room on the same computer gets another port, and says so in its address", async () => {
  await openRoom();
  const second = await openRoomServer(() => {}, server!.port);
  expect(second.port).not.toBe(server!.port);
  for (const address of second.addresses) expect(address).toMatch(/^[\d.]+:\d+$/);
  await second.close();
});

test("addresses are read as people type them", () => {
  expect(parseAddress(" 192.168.1.5 ")).toEqual({ host: "192.168.1.5", port: DEFAULT_PORT });
  expect(parseAddress("my-pc.local:5000")).toEqual({ host: "my-pc.local", port: 5000 });
  expect(parseAddress("[fe80::1]:5000")).toEqual({ host: "[fe80::1]", port: 5000 });
  expect(parseAddress("fe80::1")).toEqual({ host: "[fe80::1]", port: DEFAULT_PORT });
  for (const bad of ["", "a b", "http://x", "x:0", "x:99999", "x/y", "user@x"]) expect(parseAddress(bad), bad).toBeNull();
  expect(formatAddress({ host: "10.0.0.1", port: DEFAULT_PORT })).toBe("10.0.0.1");
});

test("someone who connects and says nothing is hung up on", async () => {
  server = await openRoomServer(() => {}, 0, { introductionMs: 100 });
  const link = await connectTo({ host: "127.0.0.1", port: server.port });
  let lost: boolean | null = null;
  link.onClose = (how) => (lost = how);
  await until(() => lost !== null);
});

test("tries at the room code from one address have to wait for each other", async () => {
  const room = new HostRoom({ setup: hostAlone(), code: "ABCD", randomSeed: () => 1, newToken, onState: () => {} });
  server = await openRoomServer((link) => room.accept(link), 0, { retryMs: 150 });
  const started = performance.now();
  const tries = await Promise.all(["AAAA", "BBBB", "CCCC", "ABCD"].map((code) => join(code)));
  await until(() => tries[3]!.guest.state !== null);
  expect(performance.now() - started).toBeGreaterThanOrEqual(440);
  expect(tries.map(({ ended }) => ended)).toEqual([["code"], ["code"], ["code"], []]);
});

test("too many connections at once are turned away", async () => {
  server = await openRoomServer(() => {}, 0, { connections: 2, retryMs: 0 });
  const links = await Promise.all([0, 1, 2].map(() => connectTo({ host: "127.0.0.1", port: server!.port })));
  let closed = 0;
  for (const link of links) link.onClose = () => closed++;
  await until(() => closed === 1);
});

test("callers who say nothing take no places from guests", async () => {
  server = await openRoomServer(() => {}, 0, { callers: 2, retryMs: 0 });
  const connect = () => connectTo({ host: "127.0.0.1", port: server!.port });
  let closed = 0;
  // Whoever has said something makes room for the next.
  for (let i = 0; i < 5; i++) (await connect()).send("hello");
  await breathe();
  const silent = await Promise.all([connect(), connect(), connect()]);
  for (const link of silent) link.onClose = () => closed++;
  await until(() => closed === 1);
});

test("more than thirty guests are in one room at once", async () => {
  const room = new HostRoom({ setup: hostAlone(), code: "ABCD", randomSeed: () => 1, newToken, onState: () => {} });
  server = await openRoomServer((link) => room.accept(link), 0, { retryMs: 0 });
  const joined: Awaited<ReturnType<typeof join>>[] = [];
  for (let i = 0; i < 32; i++) {
    joined.push(await join());
    await until(() => joined.at(-1)!.guest.state !== null);
  }
  expect(room.state.lobby.seats).toHaveLength(33);
  await until(() => joined.every(({ guest }) => guest.state!.lobby.seats.length === 33));
  expect(joined.flatMap(({ ended }) => ended)).toEqual([]);
});

test("a guest may catch up after a pause in the connection, but one who floods the room is put out", async () => {
  const host = await openRoom();
  const { guest } = await join();
  await until(() => guest.state !== null);
  const { link } = guest["options"];
  const message = JSON.stringify({ type: "pause", player: 0, paused: true });
  for (let i = 0; i < 600; i++) link.send(message);
  guest.act({ type: "addSeat", level: null });
  await until(() => host.state.lobby.seats.length === 3);
  for (let i = 0; i < 3000; i++) link.send(message);
  await until(() => host.state.lobby.seats.length === 1);
  expect(host.state.notice).toMatchObject({ what: "broke" });
});

test("an oversized message ends that connection, and the room takes the next guest", async () => {
  const host = await openRoom();
  const { guest } = await join();
  await until(() => guest.state !== null);
  guest["options"].link.send("x".repeat(9000));
  await until(() => host.state.lobby.seats.length === 1);
  const next = await join();
  await until(() => next.guest.state !== null);
});

test("a guest whose connection breaks is known again by its token, and gets the round as it stands", async () => {
  const host = await openRoom({ retryMs: 0 });
  const cable = await layCable(server!.port);
  const connect = () => connectTo({ host: "127.0.0.1", port: cable.port });
  let cutOffs = 0;
  const ended: LeaveReason[] = [];
  const guest = new GuestRoom({ link: await connect(), code: "ABCD", onState: () => {}, onEnd: (reason) => ended.push(reason), onCutOff: () => cutOffs++ });
  await until(() => guest.state !== null);
  host.act({ type: "ready", seat: 0, ready: true });
  guest.act({ type: "ready", seat: 1, ready: true });
  await until(() => host.state.lobby.seats.every((seat) => seat.ready));
  host.act({ type: "startMatch" });
  await until(() => guest.state!.phase === "playing");
  const tick = async (ticks: number) => {
    for (let i = 0; i < ticks; i++) {
      host.tick(() => 0);
      guest.tick(() => 0);
      await breathe();
    }
  };
  await tick(100);
  // As if the network had gone away: nobody says goodbye.
  cable.cut();
  await until(() => cutOffs === 1 && host.state.absent.length === 1);
  await tick(20);
  const [hostFrame, guestFrame] = [host.frame, guest.frame];
  await expect(connect()).rejects.toThrow();
  cable.mend();
  guest.reconnect(await connect());
  await until(() => !guest.state!.cutOff);
  expect([host.frame, guest.frame]).toEqual([hostFrame, guestFrame]);
  await until(() => JSON.stringify(host.views()) === JSON.stringify(guest.views()));
  await tick(120);
  expect(host.state).toMatchObject({ phase: "playing", absent: [], interruption: null });
  expect(host.frame).toBeGreaterThan(hostFrame);
  expect(ended).toEqual([]);
  await cable.close();
});

test("a guest who reads too slowly is cut off before much waits for it, and nobody else notices", async () => {
  const links: Link[] = [];
  server = await openRoomServer((link) => links.push(link), 0, { retryMs: 0, backlog: 200_000 });
  const connect = () => connectTo({ host: "127.0.0.1", port: server!.port });
  const slow = new WebSocket(`ws://127.0.0.1:${server.port}`);
  await until(() => links.length === 1);
  const fast = await connect();
  await until(() => links.length === 2);
  slow.pause();
  let got = 0;
  fast.onMessage = () => got++;
  const lost: boolean[] = [];
  for (const link of links) link.onClose = (how) => lost.push(how);
  // The system holds some megabytes on its own before anything has to wait here.
  const text = "x".repeat(20_000);
  let sent = 0;
  while (lost.length === 0) {
    expect(sent, "it goes on for ever").toBeLessThan(5000);
    for (const link of links) link.send(text);
    sent++;
    await breathe();
  }
  await until(() => got === sent);
  expect(lost).toEqual([true]);
  slow.terminate();
});

test("a computer that no longer answers counts as lost, though nothing was closed", async () => {
  const silent = new WebSocketServer({ port: 0, autoPong: false });
  const { port } = silent.address() as { port: number };
  const link = await connectTo({ host: "127.0.0.1", port }, 1000, 10);
  const started = performance.now();
  let lost: boolean | null = null;
  link.onClose = (how) => (lost = how);
  await until(() => lost !== null);
  expect(lost).toBe(true);
  expect(performance.now() - started).toBeGreaterThan(10 * (MAX_MISSED_PINGS - 1));
  silent.close();
});
