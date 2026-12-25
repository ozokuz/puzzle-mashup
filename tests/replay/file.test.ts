// #91: the file of a replay, and what becomes of files that can't be played.
import { describe, expect, test } from "vitest";
import { createMatch } from "../../src/core/match";
import { finishingGroups } from "../../src/core/referee";
import { createSeries, currentRound, recordRound, standings } from "../../src/core/room/series";
import { createReplay, playersIn, readReplay, readReplayHeader, REPLAY_VERSION, RULES_VERSION, seriesBefore, writeReplay, type Replay } from "../../src/core/replay/replay";
import { RoundRecorder } from "../../src/core/replay/recording";
import { Button } from "../support/drive";
import { modern, setupOf } from "../support/severalGuests";

/** Three players, two rounds and a tiebreak between the first two. Everyone in `order` fills their board, one after the other. */
function threePlayers(): Replay {
  const boards = [modern("tetra"), modern("blob"), modern("tetra")];
  let series = createSeries(3, { mode: "placement", schedule: "playerCount", end: "rounds", count: 2, tie: "tiebreak" }, 77);
  const rounds = [];
  for (const order of [[2, 1, 0], [2, 0, 1], [1, 0]]) {
    const { players, seed } = currentRound(series);
    const setup = setupOf(...players.map((seat) => boards[seat]!));
    const match = createMatch(setup, seed);
    const recorder = new RoundRecorder(setup, seed);
    while (match.phase === "playing") {
      const buttons = players.map((seat) => (match.roundFrame >= order.indexOf(seat) * 200 && match.roundFrame % 2 === 0 ? Button.HardDrop : 0));
      buttons.forEach((mask, i) => recorder.play(i, mask));
      match.step(buttons);
    }
    rounds.push(recorder.finish(match.roundFrame));
    series = recordRound(series, finishingGroups(match.winners, match.eliminations));
  }
  const players = ["Player 1", "Player 2", "CPU 3 (level 2)"].map((name, seat) => ({ name, isOwn: seat === 1 }));
  return createReplay({ playedAt: 1_766_620_800_000, players, series, rounds });
}

const replay = threePlayers();
const text = writeReplay(replay);

test("a match comes back from its file, which is JSON with all that a list needs on the first line", () => {
  expect(readReplay(text)).toEqual({ problem: null, replay });
  const { version, rules, info, rounds } = JSON.parse(text);
  expect([version, rules, info, rounds]).toEqual([REPLAY_VERSION, RULES_VERSION, replay.info, replay.rounds]);
  const [first] = text.split("\n");
  expect(first).not.toContain("inputs");
  expect(readReplayHeader(first!)).toEqual({ problem: null, info: replay.info });
  // Laid out anew by another program, it is still the same.
  expect(readReplay(JSON.stringify(JSON.parse(text), null, 2))).toEqual({ problem: null, replay });
});

test("each round knows its players and the score before it", () => {
  const { info } = replay;
  expect(info.series!.rounds.map(({ isTiebreak }) => isTiebreak)).toEqual([false, false, true]);
  expect([0, 1, 2].map((round) => playersIn(info, round))).toEqual([[0, 1, 2], [0, 1, 2], [0, 1]]);
  expect([0, 1, 2].map((round) => seriesBefore(info.series!, round).points)).toEqual([[0, 0, 0], [3, 1, 0], [4, 4, 0]]);
  expect(currentRound(seriesBefore(info.series!, 2))).toMatchObject({ players: [0, 1], number: 3 });
  expect(standings(info.series!)[0]!.seat).toBe(0);
});

describe("files that can't be played say why", () => {
  const changed = (changes: object) => text.replace(/^\{/, "").replace(/"version":1,"rules":\d+/, JSON.stringify(changes).slice(1, -1)).replace(/^/, "{");

  test.each([
    ["a newer layout", { version: REPLAY_VERSION + 1, rules: RULES_VERSION }, "newer"],
    ["newer rules", { version: REPLAY_VERSION, rules: RULES_VERSION + 1 }, "newer"],
    ["older rules", { version: REPLAY_VERSION, rules: RULES_VERSION - 1 }, "older"],
    ["the rules before clears took time", { version: REPLAY_VERSION, rules: 2 }, "older"],
    ["an older layout", { version: REPLAY_VERSION - 1, rules: RULES_VERSION }, "older"],
  ])("%s", (_, versions, problem) => {
    expect(readReplay(changed(versions))).toEqual({ problem });
    // Its players and date are still shown.
    expect(readReplayHeader(changed(versions))).toEqual({ problem, info: replay.info });
  });

  test("a newer layout that nothing is known of", () => {
    expect(readReplayHeader('{"version":9,"rules":4,"chapters":[]}')).toEqual({ problem: "newer", info: null });
  });

  const broken: [string, string][] = [
    ["nothing", ""],
    ["no JSON", "\u0000\u0001 PNG"],
    ["other JSON", "[1, 2]"],
    ["null", "null"],
    ["the end missing", text.slice(0, -200)],
  ];
  const edit = (name: string, change: (file: any) => void): [string, string] => {
    const file = JSON.parse(text);
    change(file);
    return [name, JSON.stringify(file)];
  };
  broken.push(
    edit("a missing round", (file) => file.rounds.pop()),
    edit("no players", (file) => (file.info.players = [])),
    edit("too many players", (file) => (file.info.players = Array(100).fill(file.info.players[0]))),
    edit("a name that isn't text", (file) => (file.info.players[0].name = { toString: 1 })),
    edit("an impossible date", (file) => (file.info.playedAt = 1e300)),
    edit("an unknown match type", (file) => (file.info.matchType = "race")),
    edit("an unfinished match", (file) => (file.info.series.winners = [])),
    edit("a match alone with three players", (file) => (file.info.series = null)),
    edit("a round without a result", (file) => (file.info.series.rounds[1].finish = [])),
    edit("another number of frames", (file) => file.rounds[0].frames++),
    edit("a negative length", (file) => (file.info.frames[0] = file.rounds[0].frames = -5)),
    edit("an unknown game", (file) => (file.rounds[0].setup.seats[0].board.gameMode = "chess")),
    edit("a seat too few", (file) => file.rounds[0].setup.seats.pop()),
    edit("handling out of range", (file) => (file.rounds[0].setup.seats[0].handling = { arr: -1 })),
    edit("a swap interval in Versus", (file) => (file.rounds[0].setup.swapFrames = 60)),
    edit("percentages nobody can choose", (file) => (file.rounds[0].setup.tuning = { multiplierPercent: 1e9 })),
    edit("inputs that aren't runs", (file) => (file.rounds[0].inputs[1] = "%%")),
    edit("inputs beyond the end", (file) => (file.rounds[0].inputs[1] = "0zzzz1")),
    edit("inputs for too few seats", (file) => file.rounds[0].inputs.pop()),
    edit("a target that isn't there", (file) => file.rounds[0].targeting.push({ seat: 0, frame: 3, choice: 9 })),
    edit("two choices on one frame", (file) => file.rounds[0].targeting.push({ seat: 0, frame: 3, choice: 1 }, { seat: 0, frame: 3, choice: 2 })),
    edit("a fall after the end", (file) => file.rounds[0].eliminations.push({ seat: 0, frame: 1e9 })),
    edit("garbage from the future", (file) => file.rounds[0].late.push({ seat: 0, frame: 9, arrives: 2 })),
    edit("a broken seed", (file) => (file.rounds[0].seed = "7")),
    edit("a prepared board with nonsense", (file) => (file.rounds[0].setup.seats[0].board.start = { rows: ["????"] })),
  );
  test.each(broken)("%s", (_, file) => expect(readReplay(file)).toEqual({ problem: "broken" }));
});
