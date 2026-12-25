import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { layCable, type Cable } from "../support/cable";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";
import { HOST_SEAT, joinRoom, openRoom, shows } from "../support/twoApps";

let folders: ReturnType<typeof temporaryUserData>[];
let app: DesktopApp;

/** Starts the app with user data that nobody has used. */
async function launchFresh(): Promise<string> {
  const userData = temporaryUserData();
  folders.push(userData);
  app = await DesktopApp.launch(userData.folder);
  return userData.folder;
}

beforeEach(() => {
  folders = [temporaryUserData()];
});

afterEach(async () => {
  await app?.close();
  folders.forEach((folder) => folder.remove());
});

const onTop = (screen: string) => expect.poll(() => app.topScreen()).toBe(screen);
const message = () => app.page.locator('[data-screen="message"] .message').textContent();
/** The names under "Profiles", without the three commands after them. */
const profiles = () =>
  app.page.locator('.screen:last-child .menu-item[data-group="Profiles"]').evaluateAll((all) => all.slice(0, -3).map((row) => row.firstChild!.textContent));
const saved = (folder: string) => readFileSync(join(folder, "settings.json"), "utf8");

/** Leaves the next windows for opening a file open until `answerDialog`. */
const holdFileDialog = () =>
  app.electron.evaluate(({ dialog }) => {
    const answer = dialog.showOpenDialog;
    dialog.showOpenDialog = (async (...asked: Parameters<typeof answer>) => {
      await new Promise<void>((done) => Object.assign(globalThis, { answerDialog: done }));
      return answer(...asked);
    }) as typeof answer;
  });
const answerDialog = () => app.electron.evaluate(() => (globalThis as unknown as { answerDialog(): void }).answerDialog());

test("with the keyboard alone, a profile goes from one computer to another, and bad files change nothing", async () => {
  const file = join(folders[0]!.folder, "ada.json");
  await launchFresh();
  await app.choose("Options");
  await app.choose("Player profiles");
  await app.choose("New profile");
  await app.press(...Array.from({ length: 16 }, () => "Backspace"));
  await app.page.keyboard.type("Ada");
  await app.press("Enter");
  await app.choose("Ada", "Profiles");
  await app.choose("Controls");
  await app.choose("Hold");
  await app.choose("Add an input");
  await app.press("KeyG");
  await onTop("action");
  await app.press("Escape", "Escape");
  await onTop("profile");
  await app.answerFileDialogs(null);
  await app.choose("Export");
  await onTop("profile");
  await app.answerFileDialogs(join(folders[0]!.folder, "no such folder", "ada.json"));
  await app.choose("Export");
  await onTop("message");
  expect(await message()).toMatch(/can't be saved/);
  await app.press("Enter");
  await app.answerFileDialogs(file);
  await app.screenshotSizes("profile-export");
  await app.choose("Export");
  await onTop("message");
  expect(await message()).toMatch(/^Ada is saved/);
  await app.screenshotSizes("profile-exported");
  await app.press("Enter");
  await onTop("profile");
  expect(app.errors).toEqual([]);
  await app.close();

  const folder = await launchFresh();
  await app.choose("Options");
  await app.choose("Player profiles");
  await app.answerFileDialogs(file);
  await app.choose("Import a profile");
  await onTop("message");
  expect(await message()).toBe("Ada is ready to use.");
  await app.press("Enter");
  await onTop("profiles");
  expect(await app.focusedItem()).toBe("Ada");
  await app.press("Enter");
  await app.choose("Controls");
  await app.focus("Hold");
  expect(await app.focusedDetail()).toBe("C · Right Shift · G");
  await app.press("Escape", "Escape");
  await onTop("profiles");

  await app.choose("Import a profile");
  await onTop("message");
  expect(await message()).toBe("The name Ada is taken, so it is now called Ada 2.");
  await app.screenshotSizes("profile-imported");
  await app.press("Escape");
  await onTop("profiles");
  const names = ["Standard", "Shared keyboard", "Ada", "Ada 2"];
  expect(await profiles()).toEqual(names);
  await app.screenshotSizes("profiles-import");

  const before = saved(folder);
  const whole = readFileSync(file, "utf8");
  const bad: [string, RegExp][] = [
    [whole.slice(0, 60), /damaged/],
    ["x".repeat(2_000_000), /too large/],
    [JSON.stringify({ hello: 1 }), /isn't a player profile/],
    [whole.replace('"version": 1', '"version": 2'), /newer version/],
  ];
  for (const [content, words] of bad) {
    writeFileSync(file, content);
    await app.choose("Import a profile");
    await onTop("message");
    expect(await message()).toMatch(words);
    if (content.includes('"version": 2')) await app.screenshotSizes("profile-refused");
    await app.press("Enter");
    await onTop("profiles");
  }
  for (const [path, screen] of [[folders[0]!.folder, "message"], [join(folder, "gone.json"), "message"], [null, "profiles"]] as const) {
    await app.answerFileDialogs(path);
    await app.choose("Import a profile");
    await onTop(screen);
    if (screen === "message") {
      expect(await message()).toMatch(/can't be read/);
      await app.press("Enter");
    }
    await onTop("profiles");
  }
  expect(await profiles()).toEqual(names);
  expect(saved(folder)).toBe(before);
  expect(app.errors).toEqual([]);
});

test("with a controller, a profile is exported and imported, and nothing reacts while the file dialog is open", async () => {
  await launchFresh();
  await app.connectController();
  const go = async (label: string) => {
    for (let i = 0; i < 40 && (await app.focusedItem()) !== label; i++) await app.pressPad("DpadDown");
    expect(await app.focusedItem()).toBe(label);
  };
  const pick = async (label: string) => {
    await go(label);
    await app.pressPad("A");
  };
  await app.answerFileDialogs(join(folders[0]!.folder, "standard.json"));
  // Options stands beside Replays.
  await go("Replays");
  await app.pressPad("DpadRight", "A");
  await pick("Player profiles");
  await pick("Standard");
  await pick("Export");
  await onTop("message");
  await app.pressPad("A");
  await onTop("profile");
  await app.pressPad("B");
  await onTop("profiles");
  await holdFileDialog();
  await pick("Import a profile");
  await onTop("file-dialog");
  await app.pressPad("A", "B", "DpadDown", "A");
  expect(await app.topScreen()).toBe("file-dialog");
  await app.screenshotSizes("file-dialog");
  await answerDialog();
  await onTop("message");
  await app.pressPad("A");
  await onTop("profiles");
  expect(await profiles()).toEqual(["Standard", "Shared keyboard", "Standard 2"]);
  expect(await app.focusedItem()).toBe("Standard 2");
  expect(app.errors).toEqual([]);
});

test("what became of a file still shows when a lost connection covered it meanwhile", async () => {
  const file = join(folders[0]!.folder, "standard.json");
  await launchFresh();
  await app.answerFileDialogs(file);
  await app.choose("Options");
  await app.choose("Player profiles");
  await app.choose("Standard", "Profiles");
  await app.choose("Export");
  await onTop("message");
  await app.press("Enter", "Escape", "Escape", "Escape");
  await onTop("title");

  const guest = app;
  const hostData = temporaryUserData();
  folders.push(hostData);
  const host = await DesktopApp.launch(hostData.folder);
  let cable: Cable | undefined;
  try {
    const { address, code } = await openRoom(host);
    cable = await layCable(Number(address.split(":")[1] ?? 47600));
    await joinRoom(guest, { address: `127.0.0.1:${cable.port}`, code });
    // The styles for these messages once made this empty box visible.
    expect(await guest.page.locator(".invitation").evaluateAll((all) => all.map((one) => getComputedStyle(one).display))).toEqual(["none"]);
    await guest.choose("Options");
    await guest.choose("Player profiles");
    await holdFileDialog();
    await guest.choose("Import a profile");
    await onTop("file-dialog");
    cable.cut();
    await onTop("reconnect");
    await answerDialog();
    await guest.page.waitForTimeout(500);
    expect(await guest.topScreen()).toBe("reconnect");
    cable.mend();
    await onTop("message");
    expect(await message()).toBe("The name Standard is taken, so it is now called Standard 2.");
    await guest.press("Enter");
    await onTop("profiles");
    expect([...host.errors, ...guest.errors]).toEqual([]);
  } finally {
    await host.close();
    await cable?.close();
  }
});

test("what became of a file still shows after a match that started meanwhile, but not during it", async () => {
  const file = join(folders[0]!.folder, "standard.json");
  await launchFresh();
  await app.answerFileDialogs(file);
  await app.choose("Options");
  await app.choose("Player profiles");
  await app.choose("Standard", "Profiles");
  await app.choose("Export");
  await onTop("message");
  await app.press("Enter", "Escape", "Escape", "Escape");
  await onTop("title");

  const guest = app;
  const hostData = temporaryUserData();
  folders.push(hostData);
  const host = await DesktopApp.launch(hostData.folder);
  try {
    await joinRoom(guest, await openRoom(host));
    await guest.choose("Ready", "Player 2 (you)");
    await host.choose("Ready", HOST_SEAT);
    await shows(host, "Ready", "Player 2", "✔ Ready");
    await guest.choose("Options");
    await guest.choose("Player profiles");
    await holdFileDialog();
    await guest.choose("Import a profile");
    await onTop("file-dialog");
    await host.choose("Start");
    await onTop("play");
    await answerDialog();
    await guest.page.waitForTimeout(500);
    expect(await guest.topScreen()).toBe("play");
    // Closes the room, so the guest is back on the title screen.
    await host.close();
    await guest.screen("message");
    expect(await message()).toBe("The name Standard is taken, so it is now called Standard 2.");
    await guest.press("Enter");
    await onTop("title");
    expect(guest.errors).toEqual([]);
  } finally {
    await host.close();
  }
});
