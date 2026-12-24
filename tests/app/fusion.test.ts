// Step 6: local Fusion matches from setup to results.
import { afterEach, expect, test } from "vitest";
import type { PreparedBoard } from "../../src/core/board";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";
import { heading, top } from "../support/twoApps";

const HOST = "Player 1 (host)";
const GUEST = "Player 2";

let close: (() => Promise<void>) | undefined;
afterEach(async () => {
  await close?.();
  close = undefined;
});

test("two people at one computer play Fusion from setup to results", async () => {
  const userData = temporaryUserData();
  const app = await DesktopApp.launch(userData.folder);
  close = async () => {
    await app.close();
    userData.remove();
  };
  await app.choose("Host");
  await app.screen("lobby");
  await app.focus("Match type");
  await app.press("ArrowLeft");
  expect(await app.focusedDetail()).toBe("Fusion");
  await app.focus("Game", GUEST);
  expect(await app.focusedDetail()).toBe("Tetra + Blob");
  await app.focus("First to");
  await app.press("ArrowLeft", "ArrowLeft");
  expect(await app.focusedDetail()).toBe("1 win");
  await app.screenshotSizes("fusion-lobby");

  const starts: PreparedBoard[] = [
    // Two lines, then the red blobs meet: a 2-chain that sends 6 + 4 units.
    { rows: ["r.......", "III..III", "TTT..LLL", "rg.OO.yy", "rrbOO.#b"], pieces: "O rg T by I J" },
    { rows: ["...gb...", "...rg...", "JJ.by.SS", "ggby#rrb"], pieces: "O by L rr S gb" },
  ];
  await app.prepare(...starts);
  await app.choose("Ready", HOST);
  await app.choose("Ready", GUEST);
  await app.choose("Start");
  await app.screen("play");
  await app.page.waitForTimeout(300);
  await app.screenshotSizes("fusion-start");
  await app.press("Space");
  await app.page.waitForTimeout(150);
  await app.screenshot("fusion-clearing");
  await app.page.waitForTimeout(750);
  await app.screenshotSizes("fusion-chain");
  // The shared keyboard's bindings: a semicolon drops, H holds.
  await app.press("Semicolon");
  await app.page.waitForTimeout(900);
  await app.press("KeyH");
  await app.press("KeyC");
  await app.page.waitForTimeout(300);
  await app.screenshotSizes("fusion-landed");
  for (let i = 0; i < 90 && (await app.topScreen()) === "play"; i++) {
    await app.press("Semicolon");
    await app.page.waitForTimeout(250);
  }
  await top(app, "match-results");
  expect(await heading(app)).toBe("Player 1 wins the match");
  await app.screenshotSizes("fusion-results");
  expect(app.errors).toEqual([]);
});

test("all four games together: viruses, raising, and swapping within the meter", async () => {
  const userData = temporaryUserData();
  const app = await DesktopApp.launch(userData.folder);
  close = async () => {
    await app.close();
    userData.remove();
  };
  await app.choose("Host");
  await app.screen("lobby");
  await app.focus("Match type");
  await app.press("ArrowLeft");
  for (const seat of [HOST, GUEST]) {
    await app.focus("Game", seat);
    for (let i = 0; i < 11 && (await app.focusedDetail()) !== "Tetra + Blob + Capsule + Panel"; i++) await app.press("ArrowRight");
    expect(await app.focusedDetail()).toBe("Tetra + Blob + Capsule + Panel");
  }
  await app.focus("First to");
  await app.press("ArrowLeft", "ArrowLeft");
  await app.screenshotSizes("fusion-four-lobby");

  await app.prepare(
    // The panel at the cursor goes over the edge and lands beside a red virus and two red pieces.
    { rows: [".......3", ".1....2x", "gb.Rur.B", "TTGTLL4Y", "TT.R.LL#"], pieces: "T uv 123 rg O vw 341" },
    { rows: ["R.G.B.Y.", "uvwx1234", "rgby#JJJ"], pieces: "xu 412 O by I uw 324" },
  );
  await app.choose("Ready", HOST);
  await app.choose("Ready", GUEST);
  await app.choose("Start");
  await app.screen("play");
  const { keyboard } = app.page;
  await keyboard.down("KeyA");
  // The cursor starts at columns 4 and 5 of row 2.
  await app.press("ArrowLeft", "ArrowLeft", "ArrowUp", "ArrowUp");
  await app.page.waitForTimeout(200);
  await app.screenshotSizes("fusion-swapping");
  await app.press("KeyZ");
  await app.page.waitForTimeout(100);
  await app.screenshot("fusion-swap-match");
  await app.page.waitForTimeout(600);
  await keyboard.up("KeyA");
  await app.screenshotSizes("fusion-swap-cleared");
  await app.press("ShiftLeft");
  await app.press("Space");
  await app.page.waitForTimeout(700);
  await app.press("Space");
  await app.press("Semicolon");
  await app.page.waitForTimeout(700);
  await app.screenshotSizes("fusion-raised");
  for (let i = 0; i < 120 && (await app.topScreen()) === "play"; i++) {
    await app.press("Semicolon");
    await app.page.waitForTimeout(200);
  }
  await top(app, "match-results");
  expect(await heading(app)).toBe("Player 1 wins the match");
  expect(app.errors).toEqual([]);
});

test("fillers in play, in the next pieces, in hold and on the board (#42)", async () => {
  const userData = temporaryUserData();
  const app = await DesktopApp.launch(userData.folder);
  close = async () => {
    await app.close();
    userData.remove();
  };
  await app.choose("Host");
  await app.screen("lobby");
  await app.focus("Match type");
  await app.press("ArrowLeft");
  for (const seat of [HOST, GUEST]) {
    await app.focus("Game", seat);
    for (let i = 0; i < 11 && (await app.focusedDetail()) !== "Tetra + Blob + Capsule + Panel"; i++) await app.press("ArrowRight");
  }
  await app.prepare({ rows: [], pieces: "+II +I +r +u +1 +uv +12 +rg T" }, { rows: [], pieces: "+uv +12 +rg +II +u +1 +I T" });
  await app.choose("Ready", HOST);
  await app.choose("Ready", GUEST);
  await app.choose("Start");
  await app.screen("play");
  await app.page.waitForTimeout(300);
  await app.screenshotSizes("fusion-fillers");
  // Player 1 turns the two blocks and drops them at the wall, holds the single one, and spreads the next three out.
  await app.press("KeyX", "ArrowLeft", "ArrowLeft", "ArrowLeft", "Space");
  await app.page.waitForTimeout(700);
  await app.press("KeyC");
  for (const presses of [2, 1, 0]) {
    await app.press(...Array<string>(presses).fill("ArrowLeft"), "Space");
    await app.page.waitForTimeout(700);
  }
  await app.screenshotSizes("fusion-fillers-landed");
  expect(app.errors).toEqual([]);
});

/** One controller for player 2, all four games for both, and a match of one win. */
async function fourGamesWithController(): Promise<DesktopApp> {
  const userData = temporaryUserData();
  const app = await DesktopApp.launch(userData.folder);
  close = async () => {
    await app.close();
    userData.remove();
  };
  await app.connectController();
  await app.choose("Host");
  await app.screen("lobby");
  await app.focus("Match type");
  await app.press("ArrowLeft");
  for (const seat of [HOST, GUEST]) {
    await app.focus("Game", seat);
    for (let i = 0; i < 11 && (await app.focusedDetail()) !== "Tetra + Blob + Capsule + Panel"; i++) await app.press("ArrowRight");
  }
  await app.focus("Controls", GUEST);
  for (let i = 0; i < 4 && (await app.focusedDetail()) !== "Controller 1"; i++) await app.press("ArrowRight");
  expect(await app.focusedDetail()).toBe("Controller 1");
  await app.focus("First to");
  await app.press("ArrowLeft", "ArrowLeft");
  return app;
}

test("a shifter changes at a button press, by keyboard and by controller (#43)", async () => {
  const app = await fourGamesWithController();
  const pieces = "*I/rg/uv/123 *T/gb/vw/234 +r O *341/I/bb/ww T";
  const rows = ["...uuu.."];
  await app.prepare({ rows, pieces }, { rows: [], pieces });
  await app.choose("Ready", HOST);
  await app.choose("Ready", GUEST);
  await app.choose("Start");
  await app.screen("play");
  await app.page.waitForTimeout(900);
  await app.screenshotSizes("fusion-shifters");
  // The keyboard goes to the capsule and the controller to the blobs.
  await app.press("KeyS", "KeyS");
  await app.pressPad("Y");
  await app.page.waitForTimeout(900);
  await app.screenshotSizes("fusion-shifters-changed");
  // Once around in the air, then onto the board as ordinary pieces.
  await app.press("KeyS", "KeyS", "KeyS", "KeyS", "Space");
  await app.pressPad("DpadUp");
  await app.page.waitForTimeout(700);
  // The next shifter goes to hold with another shape.
  await app.press("KeyS", "KeyC");
  await app.pressPad("Y", "Y", "Y", "X");
  await app.page.waitForTimeout(300);
  await app.screenshotSizes("fusion-shifters-held");
  expect(app.errors).toEqual([]);
});

test("only a changed shifter saves these boards, by keyboard and by controller (#43)", async () => {
  const app = await fourGamesWithController();
  // The blobs would block the middle of the top row. The red capsule clears the line of four there.
  const start = { rows: [".rr.....", ...Array<string>(15).fill(".TTTT...")], pieces: "*gb/uu gb gb" };
  await app.prepare(start, start);
  await app.choose("Ready", HOST);
  await app.choose("Ready", GUEST);
  await app.choose("Start");
  await app.screen("play");
  await app.press("KeyS");
  await app.pressPad("Y");
  await app.press("Space");
  await app.pressPad("DpadUp");
  await app.page.waitForTimeout(600);
  expect(await app.topScreen()).toBe("play");
  await app.press("Space");
  await top(app, "match-results");
  expect(await heading(app)).toBe("Player 2 wins the match");
  expect(app.errors).toEqual([]);
});

test("Rotate 180° is bound by default on keyboard and controller, and can be rebound (#83)", async () => {
  const app = await fourGamesWithController();
  const start = { rows: [], pieces: "T T T T T T T" };
  await app.prepare(start, start);
  await app.choose("Ready", HOST);
  await app.choose("Ready", GUEST);
  await app.choose("Start");
  await app.screen("play");
  const turnsOf = async (seat: number) => (await app.matchEvents()).filter((event) => event.type === "pieceRotated" && event.seat === seat).length;
  /** Three blocks below one, once the T is upside down. */
  const isTurnedOver = async (seat: number) => {
    const rows = (await app.views())[seat]!.falling.map(({ y }) => y);
    return rows.filter((y) => y === Math.max(...rows)).length === 3;
  };
  await app.press("KeyQ");
  await app.pressPad("LT");
  for (const seat of [0, 1]) {
    await expect.poll(() => turnsOf(seat)).toBe(1);
    expect(await isTurnedOver(seat)).toBe(true);
  }

  // Rebinding from the pause screen counts as soon as play goes on.
  await app.press("Escape");
  await app.choose("Options");
  await app.choose("Player profiles");
  await app.choose("Standard", "Profiles");
  await app.choose("Controls");
  await app.focus("Game");
  for (let i = 0; i < 6 && (await app.focusedDetail()) !== "Fusion"; i++) await app.press("ArrowRight");
  await app.focus("Device");
  await app.press("ArrowRight");
  await app.focus("Rotate 180°");
  expect(await app.focusedDetail()).toBe("LT");
  await app.focus("Device");
  await app.press("ArrowRight");
  await app.focus("Rotate 180°");
  expect(await app.focusedDetail()).toBe("Q");
  await app.screenshotSizes("fusion-bindings");
  await app.press("Enter");
  await app.choose("Q");
  await app.choose("Add an input");
  await app.press("KeyW");
  await expect.poll(() => app.topScreen()).toBe("action");
  await app.press("Escape");
  expect(await app.focusedDetail()).toBe("W");
  await app.press("Escape", "Escape", "Escape", "Escape", "Escape");
  await expect.poll(() => app.topScreen()).toBe("play");
  await app.press("KeyQ", "KeyW");
  await expect.poll(() => turnsOf(0)).toBe(2);
  expect(await isTurnedOver(0)).toBe(false);
  expect(app.errors).toEqual([]);
});
