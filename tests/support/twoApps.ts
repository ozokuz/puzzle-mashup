import { expect } from "vitest";
import { DesktopApp, DISCOVERY, temporaryUserData } from "./desktopApp";

export const HOST_SEAT = "Player 1 (host, you)";

/** Two copies of the app, each with its own user data. */
export async function launchTwo(discovery = DISCOVERY): Promise<{ host: DesktopApp; guest: DesktopApp; close(): Promise<void> }> {
  const folders = [temporaryUserData(), temporaryUserData()];
  const [host, guest] = await Promise.all([DesktopApp.launch(folders[0]!.folder, discovery), DesktopApp.launch(folders[1]!.folder, discovery)]);
  return {
    host,
    guest,
    async close() {
      await Promise.all([host.close(), guest.close()]);
      folders.forEach((folder) => folder.remove());
    },
  };
}

export const warning = (app: DesktopApp) => app.page.locator(".screen:last-child .warning").textContent();
export const heading = (app: DesktopApp) => app.page.locator(".screen:last-child h2").textContent();
export const top = (app: DesktopApp, screen: string, timeout = 5000) => expect.poll(() => app.topScreen(), { timeout }).toBe(screen);

export async function detail(app: DesktopApp, label: string, group?: string): Promise<string> {
  await app.focus(label, group);
  return app.focusedDetail();
}
export const shows = (app: DesktopApp, label: string, group: string | undefined, text: string) =>
  expect.poll(() => detail(app, label, group), { timeout: 5000 }).toBe(text);

export interface Invitation {
  address: string;
  code: string;
}

/** Opens the host's room, in which only the host plays. The guest is on this computer too, so they use its own address. */
export async function openRoom(host: DesktopApp): Promise<Invitation> {
  await host.choose("Host");
  await host.screen("lobby");
  // The setup is remembered, so a second room starts without them.
  if ((await host.page.locator('.screen:last-child .menu-item[data-group="Player 2"]').count()) > 0) await host.choose("Remove", "Player 2");
  await host.choose("Guests");
  const invitation = host.page.locator(".screen:last-child .invitation");
  await expect.poll(() => invitation.textContent(), { timeout: 5000 }).toMatch(/Room code {2}[A-Z]{4}$/);
  const text = (await invitation.textContent())!;
  await top(host, "lobby");
  return { address: `127.0.0.1${/:\d+/.exec(text)?.[0] ?? ""}`, code: text.slice(-4) };
}

export async function typeInto(guest: DesktopApp, label: string, text: string): Promise<void> {
  await guest.choose(label);
  await guest.screen("text-entry");
  for (let i = 0; i < 20; i++) await guest.page.keyboard.press("Backspace");
  await guest.page.keyboard.type(text);
  await guest.press("Enter");
}

/** From the title screen into the lobby, or during a match to its boards. */
export async function joinRoom(guest: DesktopApp, { address, code }: Invitation, as: "Player" | "Spectator" = "Player", lands = "lobby"): Promise<void> {
  await guest.choose("Join");
  await guest.screen("join");
  await typeInto(guest, "Address", address);
  await typeInto(guest, "Room code", code);
  if (as === "Spectator") await guest.choose("Join as");
  await shows(guest, "Join as", undefined, as);
  await guest.choose("Join");
  await top(guest, lands);
}

/** How many ports the app listens on. */
export const openPorts = (app: DesktopApp) =>
  app.electron.evaluate(() => process.getActiveResourcesInfo().filter((kind) => kind === "TCPServerWrap").length);
