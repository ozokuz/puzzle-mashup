// GDD 4.2, 5.1 and 9.2: Swap chosen in a real online lobby, and which board a computer's buttons are for.
import { expect, test } from "vitest";
import type { GameMode, RulePreset } from "../../../src/core/gameModes";
import { DEFAULT_HANDLING } from "../../../src/core/handling";
import { DEFAULT_LOBBY_SETUP, matchSetupOf, type LobbySetup } from "../../../src/core/room/lobby";
import { DEFAULT_SCORING } from "../../../src/core/room/series";
import { activeBoard, boardsOf } from "../../../src/core/swap";
import { expectAlike } from "../../support/midMatch";
import { GOOD, modern, POOR } from "../../support/severalGuests";
import { expectSameRoom, roundCpus, run, start, threeComputers } from "../../support/severalRooms";
import { endRound } from "../../support/swapAway";
import { expectNoRepairs, expectSameCopies, roundOf } from "../../support/swapRooms";

const classic = (gameMode: GameMode): { gameMode: GameMode; rulePreset: RulePreset } => ({ gameMode, rulePreset: "classic" });

/** The host has seat 0, the first guest seats 1 and 2 and the second one seat 3. Each has other games, and a swap comes every 10 seconds. */
function swapLobby(quality = GOOD) {
  const setup: Partial<LobbySetup> = { matchType: "swap", swapSeconds: 10, selection: "perPlayer", scoring: { ...DEFAULT_SCORING, rounds: 1 } };
  const room = threeComputers(setup, quality);
  const { table, first, second } = room;
  first.guest.act({ type: "choose", seat: 1, board: { boards: [modern("panel"), modern("tetra")] } });
  first.guest.act({ type: "choose", seat: 2, board: { boards: [modern("capsule"), modern("panel"), modern("blob")] } });
  second.guest.act({ type: "choose", seat: 3, board: { boards: [classic("blob"), classic("capsule"), modern("panel"), classic("tetra")] } });
  table.wait(60);
  return room;
}

test("everyone's own games and the interval chosen in the lobby are what all computers play, to the end and through a break", () => {
  const { table, first } = swapLobby(POOR);
  expectSameRoom(table);
  start(table);
  const cpus = roundCpus(table, []);
  const play = (ticks: number) => {
    let i = 0;
    table.play(cpus, () => i++ >= ticks);
  };
  play(100);
  for (const room of [table.host, ...table.guests]) {
    const { setup } = roundOf(table, room === table.host ? undefined : table.guests.indexOf(room as never))["options"];
    expect(setup).toEqual(matchSetupOf(table.host.state.lobby, undefined, Array(4).fill(DEFAULT_HANDLING)));
    expect(setup).toMatchObject({ matchType: "swap", swapFrames: 600 });
    expect(setup.seats.map((seat) => boardsOf(seat).map(({ gameMode }) => gameMode))).toEqual([
      DEFAULT_LOBBY_SETUP.seats[0]!.choices.swap.boards.map(({ gameMode }) => gameMode),
      ["panel", "tetra"], ["capsule", "panel", "blob"], ["blob", "capsule", "panel", "tetra"],
    ]);
  }
  // Over the first swap, and then away and back.
  play(700);
  expect(table.host.views().map((view) => view.swap!.active)).toEqual([1, 1, 1, 1]);
  first.cut();
  play(320);
  first.back();
  play(150);
  expectAlike(table);
  expectSameCopies(table);
  table.host.act({ type: "resume" });
  play(400);
  endRound(table, [3, 1, 2]);
  run(table, 100);
  expect(table.host.state.phase).toBe("matchOver");
  expect(table.host.state.series!.rounds).toHaveLength(1);
  expectAlike(table);
  expectSameCopies(table);
  expectNoRepairs(table);
});

test("a computer asks for the buttons of the frame it plays next, also twice in one tick and while it catches up over a swap", () => {
  /** What the first and the second frame of a tick were, by computer. */
  const swapsAt = { first: 0, second: 0 };
  // How far behind it is decides on which frames it plays two.
  for (let frozen = 40; frozen < 48; frozen++) {
    const { table } = swapLobby();
    start(table);
    table.wait(20);
    expect(table.guests.map((guest) => guest.state!.phase)).toEqual(["playing", "playing"]);
    const { swapFrames, seats } = matchSetupOf(table.host.state.lobby);
    for (let tick = 0; tick < 900; tick++) {
      table.wait();
      for (const [i, room] of [table.host, ...table.guests].entries()) {
        // The first guest's computer stands still for a while.
        if (i === 1 && tick >= 440 && tick < 440 + frozen) continue;
        const round = roundOf(table, i === 0 ? undefined : i - 1);
        const asked = new Map<number, number[]>();
        room.tick((seat) => {
          expect(room.frame, `computer ${i}`).toBe(round.framesPlayed(seat));
          asked.set(seat, [...(asked.get(seat) ?? []), room.frame]);
          return 0;
        });
        for (const [seat, frames] of asked) {
          const boards = boardsOf(seats[seat]!).length;
          expect(room.views()[seat]!.swap!.active).toBe(activeBoard(swapFrames, boards, frames.at(-1)!));
          expect(frames).toEqual(frames.length === 1 ? [room.frame - 1] : [room.frame - 2, room.frame - 1]);
          if (i === 1 && frames.length === 2) for (const [at, frame] of frames.entries()) if (frame === swapFrames) swapsAt[at === 0 ? "first" : "second"]++;
        }
      }
    }
    expectNoRepairs(table);
  }
  expect(swapsAt.first, "a swap on the first of two frames").toBeGreaterThan(0);
  expect(swapsAt.second, "a swap on the second of two frames").toBeGreaterThan(0);
});
