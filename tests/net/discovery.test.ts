// Finding rooms over real sockets, on this computer's loopback only.
import { createSocket, type Socket } from "node:dgram";
import { afterEach, beforeEach, expect, test } from "vitest";
import type { FoundRoom } from "../../src/net/discovery";
import { announceRoom, DISCOVERY_GROUP, searchRooms, type DiscoveryOptions } from "../../src/net/node/discovery";
import { PROTOCOL_VERSION } from "../../src/net/protocol";

const LOOPBACK = "127.0.0.1";
const stops: (() => void)[] = [];
let options: DiscoveryOptions;

/** A port that nobody else has, so that nothing outside the test is heard. */
beforeEach(async () => {
  const probe = await socketOn(LOOPBACK);
  options = { interfaces: () => [LOOPBACK], port: probe.address().port, announceMs: 50 };
  probe.close();
});
afterEach(() => stops.splice(0).forEach((stop) => stop()));

function socketOn(address: string, port = 0): Promise<Socket> {
  return new Promise((done, fail) => {
    const socket = createSocket({ type: "udp4", reuseAddr: port !== 0 });
    socket.once("error", fail);
    socket.bind({ address, port }, () => done(socket));
  });
}

function announce(name: string, port = 5000, changes: Partial<DiscoveryOptions> = {}): () => void {
  const { stop } = announceRoom({ name, port }, { ...options, ...changes });
  stops.push(stop);
  return stop;
}

/** Every list that a search has reported. */
function search(changes: Partial<DiscoveryOptions> = {}): { lists: (FoundRoom[] | null)[]; stop(): void } {
  const lists: (FoundRoom[] | null)[] = [];
  const { stop } = searchRooms((rooms) => lists.push(rooms), { ...options, ...changes });
  stops.push(stop);
  return { lists, stop };
}

/** Someone who sends whatever they like. */
async function stranger(address = LOOPBACK): Promise<{ send(data: string | object): Promise<void> }> {
  const socket = await socketOn(address);
  socket.setMulticastInterface(LOOPBACK);
  stops.push(() => socket.close());
  return {
    send: (data) =>
      new Promise((done, fail) => {
        const text = typeof data === "string" ? data : JSON.stringify(data);
        socket.send(text, options.port!, DISCOVERY_GROUP, (error) => (error ? fail(error) : done()));
      }),
  };
}
const valid = (changes: object = {}) => ({
  game: "puzzle-mashup", id: "0123456789abcdef", version: PROTOCOL_VERSION, name: "Stranger", address: "127.0.0.1:6000", ...changes,
});

const names = (lists: (FoundRoom[] | null)[]) => (lists.at(-1) ?? []).map(({ name }) => name);
const until = (read: () => unknown, wanted: unknown) => expect.poll(read, { timeout: 5000, interval: 10 }).toEqual(wanted);
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

test("a search finds a room with its name, address and version, and it disappears when it closes", async () => {
  const { lists } = search();
  const close = announce("Room 123", 5000);
  await until(() => lists.at(-1)?.map(({ name, address, version }) => ({ name, address, version })), [
    { name: "Room 123", address: "127.0.0.1:5000", version: PROTOCOL_VERSION },
  ]);
  close();
  await until(() => lists.at(-1), []);
});

test("several searches on one computer all find several rooms", async () => {
  announce("Room 1", 5001);
  announce("Room 2", 5002);
  const searches = [search(), search()];
  for (const { lists } of searches) await until(() => names(lists).sort(), ["Room 1", "Room 2"]);
});

test("a list is reported only when it changes", async () => {
  announce("Room 1");
  const { lists } = search();
  await until(() => names(lists), ["Room 1"]);
  const before = lists.length;
  await wait(400);
  expect(lists.length).toBe(before);
});

test("nothing is reported after a search has stopped", async () => {
  const { lists, stop } = search();
  await until(() => lists.length > 0, true);
  stop();
  const before = lists.length;
  announce("Room 1");
  await wait(300);
  expect(lists.length).toBe(before);
});

test("an announcement holds these things and nothing else", async () => {
  const listener = await socketOn("0.0.0.0", options.port);
  stops.push(() => listener.close());
  listener.addMembership(DISCOVERY_GROUP, LOOPBACK);
  const heard = new Promise<string>((done) => listener.once("message", (data) => done(data.toString())));
  announce("Room 123", 5000);
  expect(JSON.parse(await heard)).toEqual({
    game: "puzzle-mashup", id: expect.stringMatching(/^[0-9a-f]{16}$/), version: PROTOCOL_VERSION, name: "Room 123", address: "127.0.0.1:5000",
  });
});

test("a room of another version is found, whatever else it says", async () => {
  const { lists } = search();
  const other = await stranger();
  await until(() => lists.length > 0, true);
  await other.send(valid({ version: 999, mood: "new" }));
  await until(() => lists.at(-1)?.map(({ name, version }) => [name, version]), [["Stranger", 999]]);
});

test("a room heard over two networks is listed once", async () => {
  const { lists } = search();
  announce("Room 1", 5000, { interfaces: () => [LOOPBACK, "127.0.0.2"] });
  await until(() => names(lists), ["Room 1"]);
  await wait(300);
  expect(lists.every((rooms) => rooms!.length <= 1)).toBe(true);
});

test("malformed and oversized announcements are ignored", async () => {
  const { lists } = search();
  const other = await stranger();
  await until(() => lists.length > 0, true);
  const bad: (string | object)[] = [
    "", "{", "null", "[]", "7", "\u0000\u00ff", "[".repeat(400), "x".repeat(60_000),
    valid({ padding: "x".repeat(2000) }),
    valid({ game: "another" }), valid({ id: "" }), valid({ id: 5 }), valid({ id: "x".repeat(300) }),
    valid({ version: "13" }), valid({ version: 1.5 }), valid({ version: -1 }),
    valid({ name: "" }), valid({ name: "   " }), valid({ name: "x".repeat(31) }), valid({ name: "a\nb" }), valid({ name: "a\u202eb" }), valid({ name: {} }),
    valid({ address: "" }), valid({ address: "127.0.0.1:99999" }), valid({ address: "http://127.0.0.1" }), valid({ address: 5 }),
    // Nobody can send a guest to a third computer.
    valid({ address: "192.0.2.1:6000" }), valid({ address: "example.com" }),
  ];
  for (const data of bad) await other.send(data);
  await other.send(valid({ name: "Good" }));
  await until(() => names(lists), ["Good"]);
  expect(lists.flatMap((rooms) => rooms!.map(({ name }) => name)).every((name) => name === "Good")).toBe(true);
});

test("a flood neither fills the list nor hides a real room", async () => {
  const { lists } = search();
  const other = await stranger("127.0.0.2");
  await until(() => lists.length > 0, true);
  const flood = async (from: number) => {
    for (let i = from; i < from + 1000; i++) {
      await other.send(valid({ id: i.toString(16).padStart(16, "0"), name: `Flood ${i}`, address: `127.0.0.2:${1 + i}` }));
    }
  };
  const started = performance.now();
  await flood(0);
  announce("Room 1");
  await flood(1000);
  await until(() => names(lists).includes("Room 1"), true);
  await flood(2000);
  expect(names(lists)).toContain("Room 1");
  expect(Math.max(...lists.map((rooms) => rooms!.length))).toBeLessThanOrEqual(5);
  // However much arrives, the screen redraws only now and then.
  expect(lists.length).toBeLessThan(5 + (performance.now() - started) / 40);
});

test("many senders together can't fill memory either", async () => {
  const { lists } = search({ announceMs: 1000 });
  await until(() => lists.length > 0, true);
  for (let i = 2; i < 82; i++) {
    const address = `127.0.0.${i}`;
    await (await stranger(address)).send(valid({ id: i.toString(16).padStart(16, "0"), address }));
  }
  await until(() => lists.at(-1)!.length, 50);
  await wait(300);
  expect(lists.at(-1)!.length).toBe(50);
});

test("without a usable network a search says so, and announcing does nothing", async () => {
  // Reserved for documentation, so no computer has it.
  const interfaces = () => ["192.0.2.1"];
  announce("Room 1", 5000, { interfaces });
  const { lists } = search({ interfaces });
  await until(() => lists.at(-1), null);
  await wait(200);
  expect(lists).toEqual([null]);
});

test("a search that finds its port taken says so, and tries again", async () => {
  const other = await new Promise<Socket>((done) => {
    const socket = createSocket("udp4");
    socket.bind(options.port!, () => done(socket));
  });
  const { lists } = search();
  await until(() => lists, [null]);
  other.close();
  await until(() => lists.at(-1), []);
});

test("a network that comes up later is used from then on", async () => {
  let up = false;
  const interfaces = () => (up ? [LOOPBACK] : []);
  announce("Room 1", 5000, { interfaces });
  const { lists } = search({ interfaces });
  await until(() => lists, [null]);
  up = true;
  await until(() => names(lists), ["Room 1"]);
});
