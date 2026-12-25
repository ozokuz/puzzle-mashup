import { afterEach, beforeEach, expect, test } from "vitest";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";

const HOST = "Player 1 (host)";
const GUEST = "Player 2";

let userData: ReturnType<typeof temporaryUserData>;
let app: DesktopApp;

beforeEach(async () => {
  userData = temporaryUserData();
  app = await DesktopApp.launch(userData.folder);
});

afterEach(async () => {
  await app?.close();
  userData.remove();
});

const onTop = (screen: string) => expect.poll(() => app.topScreen()).toBe(screen);
const warning = () => app.page.locator('[data-screen="lobby"] .warning').textContent();
const labels = () => app.page.locator(".screen:last-child .menu-item").evaluateAll((all) => all.map((row) => row.firstChild!.textContent));

async function detailOf(label: string, group?: string): Promise<string> {
  await app.focus(label, group);
  return app.focusedDetail();
}

test("with the keyboard alone, a player makes a profile, rebinds it, and it survives a restart", async () => {
  await app.choose("Options");
  await app.choose("Player profiles");
  await app.choose("New profile");
  await onTop("text-entry");
  await app.press(...Array.from({ length: 16 }, () => "Backspace"));
  await app.page.keyboard.type("Ada L");
  await app.screenshotSizes("profile-name");
  await app.press("Enter");
  await onTop("profiles");
  await app.screenshotSizes("profiles");
  await app.choose("Ada L", "Profiles");
  await app.choose("Controls");
  expect(await detailOf("Hold")).toBe("C · Right Shift");
  await app.screenshotSizes("bindings");
  await app.press("Enter");
  await app.choose("C");
  await app.choose("Add an input");
  await onTop("listen");
  await app.screenshot("listen");
  await app.press("Escape");
  await onTop("action");
  // Keys that menus use can be bound too, and don't move the menu while listening.
  for (const key of ["KeyG", "ArrowDown"]) {
    await app.choose("Add an input");
    await app.press(key);
    await onTop("action");
  }
  await app.screenshotSizes("action");
  expect(await labels()).toEqual(["Add an input", "Right Shift", "G", "↓", "Back"]);
  expect(await detailOf("↓")).toBe("Also soft drop · Remove");
  await app.press("Escape");
  expect(await detailOf("Hold")).toBe("Right Shift · G · ↓");
  await app.press("Escape", "Escape");
  await app.focus("Player 1 and playing alone");
  while ((await app.focusedDetail()) !== "Ada L") await app.press("ArrowRight");
  await app.close();

  app = await DesktopApp.launch(userData.folder);
  await app.choose("Options");
  await app.choose("Player profiles");
  expect(await detailOf("Player 1 and playing alone")).toBe("Ada L");
  await app.choose("Ada L", "Profiles");
  await app.choose("Controls");
  expect(await detailOf("Hold")).toBe("Right Shift · G · ↓");
  await app.choose("Restore defaults");
  expect(await detailOf("Hold")).toBe("C · Right Shift");
  await app.press("Escape");
  await app.choose("Rename");
  await app.press("Backspace", "Backspace", "Enter");
  await onTop("profiles");
  expect(await detailOf("Player 1 and playing alone")).toBe("Ada");
  await app.choose("Ada", "Profiles");
  await app.choose("Delete");
  await onTop("delete-profile");
  await app.choose("Delete");
  await onTop("profiles");
  expect(await labels()).not.toContain("Ada");
  expect(await detailOf("Player 1 and playing alone")).toBe("Standard");
  expect(app.errors).toEqual([]);
});

test("with a controller alone, a player makes, rebinds, renames and deletes a profile", async () => {
  await app.connectController();
  const go = async (label: string, button: "DpadDown" | "DpadUp" | "DpadLeft" = "DpadDown") => {
    for (let i = 0; i < 40 && (await app.focusedItem()) !== label; i++) await app.pressPad(button);
    expect(await app.focusedItem()).toBe(label);
  };
  const pick = async (label: string) => {
    await go(label);
    await app.pressPad("A");
  };
  await pick("Options");
  await pick("Player profiles");
  await pick("New profile");
  await onTop("text-entry");
  await go("Erase", "DpadLeft");
  for (let i = 0; i < 6; i++) await app.pressPad("A");
  await app.pressPad("DpadUp");
  await go("W", "DpadLeft");
  await app.pressPad("A", "DpadUp", "DpadUp", "DpadUp", "DpadDown", "DpadDown", "DpadDown");
  await app.screenshot("profile-name-controller");
  await app.pressPad("DpadDown");
  await go("Done", "DpadLeft");
  await app.pressPad("A");
  await onTop("profiles");
  await pick("W");
  await pick("Controls");
  await go("Device");
  await app.pressPad("DpadRight");
  await go("Hold");
  expect(await app.focusedDetail()).toBe("X · LB");
  await app.pressPad("A");
  // B goes back in menus, but can still be bound.
  await pick("Add an input");
  await app.pressPad("B");
  await onTop("action");
  expect(await labels()).toEqual(["Add an input", "X", "LB", "B", "Back"]);
  // Without a spare button to cancel with, waiting ends it.
  await pick("Add an input");
  await onTop("listen");
  await expect.poll(() => app.topScreen(), { timeout: 8000 }).toBe("action");
  await pick("X");
  await app.pressPad("B");
  await onTop("bindings");
  expect(await app.focusedDetail()).toBe("LB · B");
  await app.pressPad("B");
  await onTop("profile");
  await pick("Rename");
  await go("Space", "DpadLeft");
  await app.pressPad("DpadUp", "A");
  await app.pressPad("DpadDown");
  await go("Done", "DpadLeft");
  await app.pressPad("A");
  await onTop("profiles");
  const renamed = (await labels()).find((label) => /^W.$/.test(label ?? ""))!;
  await pick(renamed);
  await pick("Delete");
  await pick("Delete");
  await onTop("profiles");
  expect(await labels()).not.toContain(renamed);
  expect(app.errors).toEqual([]);
});

test("the lobby warns about overlapping bindings without blocking, and a rebound key works mid-match", async () => {
  await app.choose("Host");
  await app.screen("lobby");
  expect(await warning()).toBe("");
  await app.focus("Profile", GUEST);
  await app.press("ArrowRight");
  expect(await app.focusedDetail()).toBe("Standard");
  expect(await warning()).toMatch(/^⚠ Player 1 and Player 2 share A {2}← {2}D/);
  await app.screenshotSizes("lobby-overlap");
  await app.page.setViewportSize({ width: 960, height: 600 });
  // The list scrolls to the focused item once the window's new size is laid out.
  await app.page.evaluate(() => new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn))));
  await app.focus("Profile", GUEST);
  for (let i = 0; i < 2; i++) {
    await app.press("ArrowRight");
    await app.page.waitForTimeout(50);
    expect(await app.focusedItem()).toBe("Profile");
  }
  await app.page.setViewportSize({ width: 1280, height: 800 });
  await app.choose("Ready", HOST);
  await app.choose("Ready", GUEST);
  await app.choose("Start");
  await onTop("play");

  // Rebinding from the pause screen counts as soon as play goes on.
  await app.press("Escape");
  await app.choose("Options");
  await app.choose("Player profiles");
  await app.choose("Standard", "Profiles");
  await app.choose("Controls");
  await app.choose("Pause");
  await app.choose("Add an input");
  await app.press("KeyG");
  await onTop("action");
  await app.press("Escape", "Escape", "Escape", "Escape", "Escape", "Escape");
  await onTop("play");
  await app.press("KeyG");
  await onTop("pause");
  expect(app.errors).toEqual([]);
});

test("a resting mouse doesn't take the focus when the page shifts under it, but a moving one does", async () => {
  await app.choose("Options");
  await app.focus("Player profiles");
  const pointerOverBack = (movementX: number) =>
    app.page.locator(".screen:last-child .menu-item", { hasText: "Back" }).evaluate(
      (row, movementX) => row.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, movementX })),
      movementX,
    );
  await pointerOverBack(0);
  expect(await app.focusedItem()).toBe("Player profiles");
  await pointerOverBack(3);
  expect(await app.focusedItem()).toBe("Back");
});
