// The lobby in two halves for a host, a guest and somebody who only watches (GDD 5.1 and 7).
import { afterEach, beforeEach, expect, test } from "vitest";
import type { DesktopApp } from "../support/desktopApp";
import { lookAtLobby } from "../support/lobbyLook";
import { heading, joinRoom, launchTwo, openRoom, top } from "../support/twoApps";

let host: DesktopApp;
let guest: DesktopApp;
let close: (() => Promise<void>) | undefined;

beforeEach(async () => {
  ({ host, guest, close } = await launchTwo());
});

afterEach(() => close?.());

const counts = (app: DesktopApp, text: string) => expect.poll(() => app.playerCount(), { timeout: 5000 }).toBe(text);

test("focus and an open side panel stay with the same player while others come and go", async () => {
  await joinRoom(guest, await openRoom(host));
  await host.addCpus(2, 4);
  await guest.choose("Add a player");
  await counts(host, "5 of 99 · 1 of 8 here");

  await host.focus("CPU 3");
  await guest.focus("Player 5 (you)");
  await guest.choose("Remove", "Player 2 (you)");
  await counts(host, "4 of 99 · 1 of 8 here");
  expect(await host.focusedItem()).toBe("CPU 2");

  await guest.focus("Player 4 (you)");
  await host.choose("Remove", "CPU 2");
  await counts(guest, "3 of 99 · 1 of 8 here");
  expect(await guest.focusedItem()).toBe("Player 3");

  // The panel of a player moves along with them, and closes when they are gone.
  await host.choose("Player 3");
  await top(host, "seat");
  await guest.choose("Add a player");
  await counts(guest, "4 of 99 · 2 of 8 here");
  expect(await heading(host)).toBe("Player 3");
  await guest.choose("Remove", "Player 3 (you)");
  await top(host, "lobby");
  await host.choose("Player 3");
  await top(host, "seat");
  expect(await heading(host)).toBe("Player 3");
  await guest.choose("Only watch");
  await top(host, "lobby");
  await counts(host, "2 of 99 · 1 of 8 here");
  expect([...host.errors, ...guest.errors]).toEqual([]);
});

test("host, guest and spectator get along with 2, 8 and 99 players", { timeout: 150_000 }, async () => {
  await joinRoom(guest, await openRoom(host));
  await counts(host, "2 of 99 · 1 of 8 here");
  expect(await host.playerRow(1)).toMatchObject({ name: "Player 1", role: "host, you", state: "Not ready" });
  expect(await host.playerRow(2)).toMatchObject({ name: "Player 2", role: "player", controls: "Another computer" });
  expect(await guest.playerRow(1)).toMatchObject({ role: "host", controls: "Another computer" });
  expect(await guest.playerRow(2)).toMatchObject({ role: "you", controls: "Keyboard · Standard" });
  // The host passes on the address and the code. Guests don't have them.
  expect(await host.page.locator(".lobby .invitation").textContent()).toMatch(/Address .*Room code {2}[A-Z]{4}$/s);
  expect(await guest.page.locator(".lobby .invitation").isVisible()).toBe(false);
  await Promise.all([lookAtLobby(host, "online-2-host"), lookAtLobby(guest, "online-2-guest")]);

  for (const count of [8, 99]) {
    if (count === 8) await host.addCpus(6);
    else {
      await host.choose("All CPUs");
      await host.choose("Fill the room");
      await host.press("Escape");
    }
    await counts(guest, `${count} of 99 · 1 of 8 here`);
    // The shoulder buttons' keys get to Start from the middle of the list, and to who isn't ready beside it.
    await guest.focus("CPU 7");
    await guest.press("Tab");
    expect(await guest.focusedItem()).toBe("Start");
    expect(await guest.focusedDetail()).toBe(`${count - 2} of ${count} ready · Waiting for Player 1 and Player ${count === 8 ? 2 : 8}`);
    await host.focus("CPU 7");
    await Promise.all([lookAtLobby(host, `online-${count}-host`), lookAtLobby(guest, `online-${count}-guest`)]);
    await guest.choose("Only watch");
    await counts(guest, `${count - 1} of 99 · You are watching`);
    await guest.focus(`CPU ${count - 1}`);
    await lookAtLobby(guest, `online-${count}-spectator`);
    // A spectator looks at a player like everyone else, and changes nothing.
    const before = await guest.playerRow(count - 1);
    await guest.press("Enter");
    await top(guest, "seat");
    await guest.press("ArrowRight", "Enter");
    await guest.page.waitForTimeout(200);
    expect(await guest.playerRow(count - 1)).toEqual(before);
    await guest.choose("Add a player");
    await counts(guest, `${count} of 99 · 1 of 8 here`);
  }
  expect([...host.errors, ...guest.errors]).toEqual([]);
});
