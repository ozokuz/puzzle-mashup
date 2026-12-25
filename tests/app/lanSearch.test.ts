// Two copies of the app find each other. Discovery uses loopback only.
import { createSocket } from "node:dgram";
import { afterEach, expect, test } from "vitest";
import { DISCOVERY_GROUP } from "../../src/net/node/discovery";
import { PROTOCOL_VERSION } from "../../src/net/protocol";
import { DISCOVERY, type DesktopApp } from "../support/desktopApp";
import { detail, launchTwo, openRoom, top } from "../support/twoApps";

let host: DesktopApp;
let guest: DesktopApp;
let close: (() => Promise<void>) | undefined;

async function launch(...args: Parameters<typeof launchTwo>): Promise<void> {
  ({ host, guest, close } = await launchTwo(...args));
}
const cleanUps: (() => void)[] = [];
afterEach(async () => {
  cleanUps.splice(0).forEach((run) => run());
  await close?.();
  close = undefined;
});

const items = (app: DesktopApp) => app.page.locator(".screen:last-child .menu-item").allTextContents();
const lists = (app: DesktopApp, wanted: unknown) => expect.poll(() => items(app), { timeout: 10_000 }).toEqual(wanted);

/** Everything announced on this test's port. */
async function eavesdrop(): Promise<{ heard: string[]; send(data: object): void }> {
  const socket = createSocket({ type: "udp4", reuseAddr: true });
  const heard: string[] = [];
  socket.on("message", (data) => heard.push(data.toString()));
  await new Promise<void>((done) => socket.bind(DISCOVERY.port, done));
  socket.addMembership(DISCOVERY_GROUP, DISCOVERY.host);
  socket.setMulticastInterface(DISCOVERY.host);
  cleanUps.push(() => socket.close());
  return { heard, send: (data) => socket.send(JSON.stringify(data), DISCOVERY.port, DISCOVERY_GROUP) };
}

test("by keyboard: a guest finds the room once its host allows it, and joins with the code", async () => {
  await launch();
  const { heard, send } = await eavesdrop();
  const { address, code } = await openRoom(host);
  await guest.choose("Join");
  await guest.screen("join");
  await guest.choose("Search the LAN");
  await guest.screen("room-search");
  await guest.page.waitForTimeout(1500);
  expect(heard).toEqual([]);
  expect(await items(guest)).toEqual(["Searching…", "Back"]);
  await guest.screenshotSizes("lan-search-empty");

  expect(await detail(host, "Show on LAN")).toBe("Off");
  await host.press("ArrowRight");
  const shown = await host.focusedDetail();
  expect(shown).toMatch(/^On, as Room \d{3}$/);
  await host.screenshotSizes("lan-lobby-host");
  const name = shown.slice("On, as ".length);
  await lists(guest, [`${name}${address}`, "Back"]);
  // The first room to appear takes the focus from "Searching…".
  expect(await guest.focusedItem()).toBe(name);

  const other = { game: "puzzle-mashup", id: "00000000000000ff", version: PROTOCOL_VERSION + 1, name: "Room 1", address: "127.0.0.1:9" };
  const repeat = setInterval(() => send(other), 300);
  cleanUps.push(() => clearInterval(repeat));
  await lists(guest, [`${name}${address}`, "Room 1127.0.0.1:9 · Different version", "Back"]);
  await guest.screenshotSizes("lan-search-found");
  await guest.choose("Room 1");
  expect(await guest.topScreen()).toBe("room-search");
  // Focus stays on a room when the list changes around it.
  await host.press("ArrowRight");
  await lists(guest, ["Room 1127.0.0.1:9 · Different version", "Back"]);
  expect(await guest.focusedItem()).toBe("Room 1");
  clearInterval(repeat);
  await lists(guest, ["Searching…", "Back"]);
  const before = heard.length;
  await guest.page.waitForTimeout(1500);
  expect(heard.length).toBe(before);

  await host.press("ArrowRight");
  await lists(guest, [`${name}${address}`, "Back"]);
  await guest.choose(name);
  await top(guest, "join");
  expect(await guest.focusedItem()).toBe("Room code");
  expect(await detail(guest, "Address")).toBe(address);
  expect(await detail(guest, "Join")).toBe("Needs an address and a code");
  await guest.screenshot("lan-join-picked");
  await guest.choose("Room code");
  await guest.page.keyboard.type(code);
  await guest.press("Enter");
  await guest.choose("Join");
  await top(guest, "lobby");
  expect(await items(guest)).not.toContain(shown);

  // A closed room falls silent. The next one remembers the choice, under another code.
  await host.choose("Close the room");
  await top(host, "title");
  await top(guest, "title");
  const after = heard.length;
  await host.page.waitForTimeout(1500);
  expect(heard.length).toBe(after);
  const next = await openRoom(host);
  expect(await detail(host, "Show on LAN")).toMatch(/^On, as Room \d{3}$/);
  await expect.poll(() => heard.length, { timeout: 5000 }).toBeGreaterThan(after);
  for (const text of heard) for (const secret of [code, next.code]) expect(text).not.toContain(secret);
  expect([...host.errors, ...guest.errors]).toEqual([]);
});

test("by controller: the host allows it, and a guest finds the room and picks it", async () => {
  await launch();
  const { address } = await openRoom(host);
  await Promise.all([host.connectController(), guest.connectController()]);
  const go = async (app: DesktopApp, label: string) => {
    for (let i = 0; i < 40 && (await app.focusedItem()) !== label; i++) await app.pressPad("DpadDown");
    expect(await app.focusedItem()).toBe(label);
  };
  await go(host, "Show on LAN");
  await host.pressPad("A");
  const name = (await host.focusedDetail()).slice("On, as ".length);
  await go(guest, "Join a room");
  await guest.pressPad("A");
  await guest.screen("join");
  await go(guest, "Search the LAN");
  await guest.pressPad("A");
  await lists(guest, [`${name}${address}`, "Back"]);
  await guest.pressPad("A");
  await top(guest, "join");
  expect(await guest.focusedItem()).toBe("Room code");
  expect(await detail(guest, "Address")).toBe(address);
  await go(guest, "Search the LAN");
  await guest.pressPad("A");
  await guest.screen("room-search");
  await guest.pressPad("B");
  await top(guest, "join");
  expect([...host.errors, ...guest.errors]).toEqual([]);
});

test("a network without discovery says so, and a typed address still works", async () => {
  // Reserved for documentation, so no computer has it.
  await launch({ host: "192.0.2.1", port: DISCOVERY.port });
  const { address, code } = await openRoom(host);
  await host.choose("Show on LAN");
  await guest.choose("Join");
  await guest.screen("join");
  await guest.choose("Search the LAN");
  await lists(guest, ["Can't search this network", "Back"]);
  await guest.screenshot("lan-search-impossible");
  await guest.press("Escape");
  await top(guest, "join");
  for (const [label, text] of [["Address", address], ["Room code", code]] as const) {
    await guest.choose(label);
    await guest.screen("text-entry");
    await guest.page.keyboard.type(text);
    await guest.press("Enter");
  }
  await guest.choose("Join");
  await top(guest, "lobby");
  expect([...host.errors, ...guest.errors]).toEqual([]);
});
