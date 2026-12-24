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

/** Opens the host's room. The friend is on this computer too, so they use its own address. */
export async function openRoom(host: DesktopApp): Promise<{ address: string; code: string }> {
  await host.choose("Host");
  await host.screen("lobby");
  await host.focus("Played by", "Player 2");
  await host.press("ArrowRight", "ArrowRight");
  const invitation = host.page.locator(".screen:last-child .invitation");
  await expect.poll(() => invitation.textContent(), { timeout: 5000 }).toMatch(/Room code {2}[A-Z]{4}$/);
  const text = (await invitation.textContent())!;
  return { address: `127.0.0.1${/:\d+/.exec(text)?.[0] ?? ""}`, code: text.slice(-4) };
}
