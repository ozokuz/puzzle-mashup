// GDD 4.1, 5.1, 5.3 and 5.4.
import { expect, test } from "vitest";
import { builtBoards, type BoardSetup } from "../../../src/core/board";
import { DEFAULT_CPU_LEVEL } from "../../../src/core/cpu/levels";
import { GAME_MODES } from "../../../src/core/gameModes";
import { createMatch } from "../../../src/core/match";
import { DEFAULT_TUNING, matchupPercent, setLandingLimit, setMatchup, TUNING_CHOICES } from "../../../src/core/tuning";
import { DEFAULT_HANDLING } from "../../../src/core/handling";
import {
  addSeat, changeCpus, boardOf, canAddSeat, canStart, changeSetup, chooseBoard, cpuLevels, createLobby, hostSeat, matchSetupOf, mayPause, readLobbySetup,
  rememberedSetup, removeSeat, scoringOf, setCpu, setCpuCount, setReady, type Lobby,
} from "../../../src/core/room/lobby";
import { DEFAULT_SCORING } from "../../../src/core/room/series";
import { forBothPresets, SAVED_FIRST_DEFAULTS, SAVED_SECOND_DEFAULTS } from "../../support/oldDefaults";

const CLASSIC: BoardSetup = { gameMode: "tetra", rulePreset: "classic" };
const MODERN: BoardSetup = { gameMode: "tetra", rulePreset: "modern" };
const HOST = 0;
const GUEST = 1;
const readied = (lobby = createLobby()): Lobby => setReady(setReady(lobby, HOST, true), GUEST, true);
const readiness = (lobby: Lobby) => lobby.seats.map((seat) => seat.ready);

test("a new match is Versus, First-to 3, and anyone can pause", () => {
  const { setup } = createLobby();
  expect(setup.matchType).toBe("versus");
  expect(scoringOf(setup)).toEqual({ mode: "firstTo", wins: 3 });
  expect(setup.hostOnlyPause).toBe(false);
  expect(setup.eliminateAbsent).toBe(false);
});

test("both seats must be ready to start", () => {
  const lobby = createLobby();
  expect(canStart(lobby)).toBe(false);
  expect(canStart(setReady(lobby, HOST, true))).toBe(false);
  expect(canStart(setReady(lobby, GUEST, true))).toBe(false);
  expect(canStart(readied())).toBe(true);
  expect(canStart(setReady(readied(), HOST, false))).toBe(false);
});

test("changing the setup clears the guest's readiness and leaves the host's", () => {
  const changed: Lobby[] = [
    changeSetup(readied(), { selection: "shared" }),
    changeSetup(readied(), { scoring: { ...DEFAULT_SCORING, wins: 5 } }),
    changeSetup(readied(), { hostOnlyPause: true }),
    chooseBoard(changeSetup(readied(), { selection: "perPlayer" }), HOST, CLASSIC),
    chooseBoard(changeSetup(readied(), { selection: "perPlayer" }), GUEST, CLASSIC),
  ];
  for (const lobby of changed) expect(readiness(lobby)).toEqual([true, false]);
});

test("a change that changes nothing keeps everyone ready", () => {
  const lobby = readied();
  expect(readiness(changeSetup(lobby, { scoring: { ...DEFAULT_SCORING, wins: 3 } }))).toEqual([true, true]);
});

test("per-player selection gives each seat its own game and preset", () => {
  let lobby = changeSetup(createLobby(), { selection: "perPlayer" });
  lobby = chooseBoard(chooseBoard(lobby, HOST, CLASSIC), GUEST, MODERN);
  expect(matchSetupOf(lobby)).toEqual({ matchType: "versus", seats: [{ board: CLASSIC }, { board: MODERN }], tuning: DEFAULT_TUNING });
});

test("shared selection gives everyone the host's choice", () => {
  let lobby = changeSetup(createLobby(), { selection: "shared" });
  lobby = chooseBoard(lobby, "shared", CLASSIC);
  expect(matchSetupOf(lobby).seats).toEqual([{ board: CLASSIC }, { board: CLASSIC }]);
  expect(() => chooseBoard(lobby, GUEST, MODERN)).toThrow(/host/);
});

test("trying shared selection doesn't lose the guest's own choice", () => {
  let lobby = chooseBoard(changeSetup(createLobby(), { selection: "perPlayer" }), GUEST, CLASSIC);
  lobby = chooseBoard(changeSetup(lobby, { selection: "shared" }), "shared", MODERN);
  expect(boardOf(changeSetup(lobby, { selection: "perPlayer" }), GUEST)).toEqual(CLASSIC);
});

test("every built game mode and preset can be chosen and played", () => {
  for (const board of builtBoards()) {
    const lobby = chooseBoard(changeSetup(createLobby(), { selection: "perPlayer" }), GUEST, board);
    expect(createMatch(matchSetupOf(lobby), 1).view(GUEST)).toMatchObject(board);
  }
});

test("any player can pause unless the host keeps pausing to themselves", () => {
  const open = createLobby();
  expect([mayPause(open, HOST), mayPause(open, GUEST)]).toEqual([true, true]);
  const restricted = changeSetup(open, { hostOnlyPause: true });
  expect([mayPause(restricted, HOST), mayPause(restricted, GUEST)]).toEqual([true, false]);
});

test("the host can change all five garbage settings, which reach the match and clear the guest's readiness", () => {
  const settings = [
    { ...DEFAULT_TUNING, multiplierPercent: 150 },
    setMatchup(DEFAULT_TUNING, "tetra", { gameMode: "blob", rulePreset: "classic" }, 80),
    setMatchup(DEFAULT_TUNING, "tetra", { gameMode: "blob", rulePreset: "modern" }, 80),
    setMatchup(DEFAULT_TUNING, "fusion", { gameMode: "fusion" }, 80),
    setLandingLimit(DEFAULT_TUNING, "blob", 30),
    { ...DEFAULT_TUNING, travelFrames: 60 },
    { ...DEFAULT_TUNING, openerPlacements: 0 },
  ];
  for (const tuning of settings) {
    const lobby = changeSetup(readied(), { tuning });
    expect(readiness(lobby)).toEqual([true, false]);
    expect(matchSetupOf(lobby).tuning).toEqual(tuning);
    expect(readLobbySetup(JSON.parse(JSON.stringify(lobby.setup))).tuning).toEqual(tuning);
  }
});

test("garbage settings a host couldn't have picked fall back to their defaults", () => {
  const raw = { multiplierPercent: -5, matchups: { classic: { tetra: { blob: 1e9 } }, modern: 3 }, fusionPercent: "100", landingLimits: { tetra: 1.5 }, travelFrames: "x", openerPlacements: null };
  expect(readLobbySetup({ tuning: raw }).tuning).toEqual(DEFAULT_TUNING);
});

const saved = (value: unknown) => JSON.parse(JSON.stringify(value));
test("a guest gets the host's garbage settings as they are, even the old defaults", () => {
  for (const tuning of [SAVED_FIRST_DEFAULTS, SAVED_SECOND_DEFAULTS].map(forBothPresets)) {
    expect(readLobbySetup(saved({ ...createLobby().setup, tuning })).tuning).toEqual(tuning);
  }
});

test("the host can pick every default, the old ones too", () => {
  for (const tuning of [DEFAULT_TUNING, ...[SAVED_FIRST_DEFAULTS, SAVED_SECOND_DEFAULTS].map(forBothPresets)]) {
    for (const receiver of builtBoards()) {
      for (const sender of GAME_MODES) {
        expect(TUNING_CHOICES.matchup(sender, receiver), `${sender}, ${JSON.stringify(receiver)}`).toContain(matchupPercent(tuning, sender, receiver));
      }
    }
    expect(TUNING_CHOICES.matchup("fusion", { gameMode: "fusion" })).toContain(tuning.fusionPercent);
    for (const [game, units] of Object.entries(tuning.landingLimits)) {
      expect(TUNING_CHOICES.landingLimit(game as keyof typeof tuning.landingLimits)).toContain(units);
    }
    expect(TUNING_CHOICES.travelFrames).toContain(tuning.travelFrames);
    expect(TUNING_CHOICES.openerPlacements).toContain(tuning.openerPlacements);
    expect(TUNING_CHOICES.multiplierPercent).toContain(tuning.multiplierPercent);
  }
});

test("the match setup survives being saved, and nobody is ready afterwards", () => {
  let lobby = changeSetup(readied(), { selection: "perPlayer", scoring: { ...DEFAULT_SCORING, wins: 5 }, hostOnlyPause: true });
  lobby = chooseBoard(chooseBoard(lobby, HOST, CLASSIC), GUEST, MODERN);
  const loaded = createLobby(readLobbySetup(JSON.parse(JSON.stringify(lobby.setup))));
  expect(loaded.setup).toEqual(lobby.setup);
  expect(readiness(loaded)).toEqual([false, false]);
});

test("a damaged or outdated saved setup falls back to defaults", () => {
  const defaults = createLobby().setup;
  for (const raw of [null, 3, "x", [], { scoring: { mode: "firstTo", wins: 0 } }, { scoring: { mode: "firstTo", wins: 1.5 } }, { boards: 4 }, {
    selection: "nobody", boards: [{ gameMode: "chess", rulePreset: "modern" }, null], hostOnlyPause: "yes",
  }]) {
    expect(readLobbySetup(raw), JSON.stringify(raw)).toEqual(defaults);
  }
  const versus = readLobbySetup({ boards: [{ gameMode: "none" }, CLASSIC] }).seats.map((seat) => seat.choices.versus);
  expect(versus).toEqual([MODERN, CLASSIC]);
});

test("a CPU can take either seat or both, is always ready, and starts at the middle level", () => {
  const people = createLobby();
  expect(cpuLevels(people.setup)).toEqual([null, null]);
  const one = setCpu(people, GUEST, DEFAULT_CPU_LEVEL);
  expect(one.seats[GUEST]).toEqual({ player: { kind: "cpu", level: 3, name: "CPU 2 (Medium)" }, ready: true });
  expect(canStart(one)).toBe(false);
  expect(canStart(setReady(one, HOST, true))).toBe(true);
  expect(canStart(setCpu(one, HOST, 5))).toBe(true);
  // CPUs stay ready whatever the host changes.
  expect(readiness(changeSetup(one, { hostOnlyPause: true }))).toEqual([false, true]);
});

test("a person who takes a CPU's seat back has to get ready", () => {
  const cpus = setCpu(setCpu(createLobby(), HOST, 1), GUEST, 2);
  const lobby = setCpu(setCpu(cpus, GUEST, null), HOST, null);
  expect(readiness(lobby)).toEqual([false, false]);
  expect(lobby.seats.map((seat) => seat.player)).toEqual(createLobby().seats.map((seat) => seat.player));
});

test("a CPU gets no other rules than a person", () => {
  expect(matchSetupOf(setCpu(createLobby(), GUEST, 5))).toEqual(matchSetupOf(createLobby()));
});

test("someone can always pause, even if the host only watches", () => {
  const watching = changeSetup(setCpu(createLobby(), HOST, 3), { hostOnlyPause: true });
  expect(mayPause(watching, GUEST)).toBe(true);
});

test("CPU seats and their levels are remembered, and wrong ones are left out", () => {
  const lobby = setCpu(setCpu(createLobby(), HOST, 1), GUEST, 5);
  expect(createLobby(readLobbySetup(JSON.parse(JSON.stringify(lobby.setup))))).toEqual(lobby);
  for (const cpus of [undefined, 3, [7, -1], [1.5, "3"], [{}]]) expect(cpuLevels(readLobbySetup({ cpus }))).toEqual([null, null]);
  expect(cpuLevels(readLobbySetup({ cpus: ["x", 4] }))).toEqual([null, 4]);
});

test("the lowest level is 0, and counts like every other", () => {
  const lobby = changeCpus(setCpuCount(addSeat(setCpu(createLobby(), GUEST, 0), 0), 3, { level: 0 }), { level: 0 });
  expect(cpuLevels(lobby.setup)).toEqual([null, 0, 0, 0]);
  expect(lobby.seats[1]).toEqual({ player: { kind: "cpu", level: 0, name: "CPU 2 (Starter)" }, ready: true });
  expect(createLobby(readLobbySetup(JSON.parse(JSON.stringify(lobby.setup))))).toEqual(lobby);
  expect(cpuLevels(readLobbySetup({ cpus: [null, 0] }))).toEqual([null, 0]);
});

const names = (lobby: Lobby) => lobby.seats.map((seat) => seat.player.name);
const localPlayers = (lobby: Lobby) => lobby.setup.seats.map(({ player }) => (player.kind === "person" ? player.localPlayer : "cpu"));
const reload = (lobby: Lobby) => createLobby(readLobbySetup(saved(lobby.setup)));
/** The same action a number of times. */
const times = (count: number, lobby: Lobby, change: (lobby: Lobby) => Lobby) => Array.from({ length: count }).reduce<Lobby>(change, lobby);

test("seats for people and CPUs can be added and removed, and everyone is named after their place", () => {
  let lobby = addSeat(addSeat(createLobby(), 4), null);
  expect(names(lobby)).toEqual(["Player 1", "Player 2", "CPU 3 (Hard)", "Player 4"]);
  lobby = removeSeat(lobby, 1);
  expect(names(lobby)).toEqual(["Player 1", "CPU 2 (Hard)", "Player 3"]);
  // Whoever stays keeps their own device and profile. The next one gets those that are free.
  expect(localPlayers(lobby)).toEqual([0, "cpu", 2]);
  expect(localPlayers(addSeat(lobby, null))).toEqual([0, "cpu", 2, 1]);
  expect(matchSetupOf(lobby).seats).toHaveLength(3);
});

test("a match has at most 99 players, and 8 of them can be people at this computer", () => {
  const people = times(20, createLobby(), (lobby) => addSeat(lobby, null));
  expect(people.seats).toHaveLength(8);
  expect(canAddSeat(people, "person")).toBe(false);
  const full = times(200, people, (lobby) => addSeat(lobby, 3));
  expect(full.seats).toHaveLength(99);
  expect(canAddSeat(full, "cpu")).toBe(false);
  expect(reload(full)).toEqual(full);
  // No ninth person takes a CPU's seat either.
  expect(setCpu(full, 50, null)).toEqual(full);
});

test("every seat must be ready, and a match needs two", () => {
  const three = addSeat(readied(), null);
  expect(canStart(setReady(setReady(three, 1, true), 2, false))).toBe(false);
  expect(canStart(setReady(setReady(three, 1, true), 2, true))).toBe(true);
  const alone = setReady(removeSeat(createLobby(), 1), 0, true);
  expect(canStart(alone)).toBe(false);
  expect(canStart(removeSeat(alone, 0))).toBe(false);
});

test("adding or removing a seat clears everyone's readiness but the host's", () => {
  const four = [1, 2, 3].reduce((lobby, seat) => setReady(lobby, seat, true), addSeat(addSeat(readied(), null), null));
  expect(readiness(addSeat(four, 2))).toEqual([true, false, false, false, true]);
  expect(readiness(removeSeat(four, 2))).toEqual([true, false, false]);
  expect(readiness(removeSeat(four, 0))).toEqual([false, false, false]);
});

test("the host can give up their seat, still makes the shared choice, and takes a seat again", () => {
  let lobby = removeSeat(addSeat(addSeat(changeSetup(createLobby(), { selection: "shared" }), 1), 1), 0);
  expect(hostSeat(lobby.setup)).toBeNull();
  lobby = removeSeat(chooseBoard(lobby, "shared", CLASSIC), 0);
  expect(matchSetupOf(lobby).seats).toEqual([{ board: CLASSIC }, { board: CLASSIC }]);
  expect(canStart(lobby)).toBe(true);
  expect(hostSeat(addSeat(lobby, null).setup)).toBe(2);
});

test("the setup comes back with all its seats, whoever has them", () => {
  let lobby = times(3, addSeat(addSeat(createLobby(), 5), null), (own) => addSeat(own, 1));
  lobby = removeSeat(chooseBoard(chooseBoard(lobby, 3, CLASSIC), 2, { gameMode: "panel", rulePreset: "modern" }), 0);
  expect(reload(lobby)).toEqual(lobby);
  const empty = removeSeat(removeSeat(createLobby(), 0), 0);
  expect(reload(empty)).toEqual(empty);
});

test("a setup saved while a lobby had two seats still loads, the host's choice being the shared one", () => {
  // As version 13 saved it.
  const old = {
    matchType: "fusion", selection: "shared", boards: [{ gameMode: "tetra", rulePreset: "classic" }, { gameMode: "blob", rulePreset: "modern" }],
    fusionBoards: [{ gameMode: "fusion", games: ["tetra", "panel"] }, { gameMode: "fusion", games: ["tetra", "blob"] }],
    cpus: [null, 5], scoring: { mode: "firstTo", wins: 7 }, hostOnlyPause: true, tuning: DEFAULT_TUNING,
  };
  const lobby = createLobby(readLobbySetup(saved(old)));
  expect(names(lobby)).toEqual(["Player 1", "CPU 2 (Very Hard)"]);
  expect(lobby.setup).toMatchObject({ scoring: { wins: 7 }, hostOnlyPause: true });
  expect(matchSetupOf(lobby).seats.map((seat) => seat.board)).toEqual(Array(2).fill({ gameMode: "fusion", games: ["tetra", "panel"] }));
  const own = changeSetup(lobby, { matchType: "versus", selection: "perPlayer" });
  expect([boardOf(own, 0), boardOf(own, 1)]).toEqual([CLASSIC, { gameMode: "blob", rulePreset: "modern" }]);
});

test("damaged seats become people here, and nobody sits twice", () => {
  const person = (localPlayer: unknown, computer: unknown = 0) => ({ player: { kind: "person", computer, localPlayer } });
  const lobby = createLobby(readLobbySetup({ seats: [person(1), null, person(1), person(9), { player: { kind: "cpu", level: 7 } }, { player: { kind: "cpu", level: 2 } }] }));
  expect(localPlayers(lobby)).toEqual([1, 0, 2, 3, 4, "cpu"]);
  expect(readLobbySetup({ seats: Array(500).fill({ player: { kind: "cpu", level: 1 } }) }).seats).toHaveLength(99);
});

test("guests are not remembered, because the next room starts without them", () => {
  const lobby = addSeat(addSeat(removeSeat(createLobby(), 1), null, 1), 3);
  expect(lobby.seats.map((seat) => seat.player.kind)).toEqual(["local", "remote", "cpu"]);
  // On the guest's own computer it is the other way round.
  expect(createLobby(lobby.setup, 1).seats.map((seat) => seat.player.kind)).toEqual(["remote", "local", "cpu"]);
  expect(localPlayers(createLobby(rememberedSetup(lobby.setup)))).toEqual([0, "cpu"]);
});

test("the scoring follows the number of players as seats come and go, until the host chooses", () => {
  let lobby = createLobby();
  const now = () => scoringOf(lobby.setup);
  lobby = addSeat(lobby, 3);
  expect(now()).toMatchObject({ mode: "placement", schedule: "playerCount", end: "rounds", count: 5, tie: "tiebreak" });
  while (lobby.seats.length < 9) lobby = addSeat(lobby, 3);
  expect(now()).toMatchObject({ mode: "placement", schedule: "curve15" });
  lobby = changeSetup(lobby, { scoring: { ...lobby.setup.scoring, schedule: "playerCount" } });
  expect(now()).toMatchObject({ schedule: "playerCount" });
  lobby = changeSetup(lobby, { scoring: { ...lobby.setup.scoring, mode: "placement" } });
  while (lobby.seats.length > 2) lobby = removeSeat(lobby, 2);
  expect(now()).toMatchObject({ mode: "placement" });
});

test("all scoring choices are remembered, and wrong ones fall back to their defaults", () => {
  const scoring = { mode: "firstTo", wins: 7, schedule: "curve15", end: "points", rounds: 12, points: 45, tie: "shared" } as const;
  const lobby = changeSetup(readied(), { scoring });
  expect(readiness(lobby)).toEqual([true, false]);
  expect(readLobbySetup(saved(lobby.setup)).scoring).toEqual(scoring);
  const wrong = { mode: "best", wins: 0, schedule: "x", end: 3, rounds: 21, points: 7, tie: null };
  expect(readLobbySetup({ scoring: wrong }).scoring).toEqual(DEFAULT_SCORING);
});

test("a setup saved before there was Placement keeps its wins, and more players still get Placement", () => {
  const { setup } = createLobby(readLobbySetup({ scoring: { mode: "firstTo", wins: 5 } }));
  expect(scoringOf(setup)).toEqual({ mode: "firstTo", wins: 5 });
  expect(scoringOf(addSeat(createLobby(setup), 3).setup).mode).toBe("placement");
});

test("whether lost players are eliminated is remembered, clears guests' readiness, and is off in older setups", () => {
  const lobby = changeSetup(readied(), { eliminateAbsent: true });
  expect(lobby.seats.map((seat) => seat.ready)).toEqual([true, false]);
  const saved = JSON.parse(JSON.stringify(rememberedSetup(lobby.setup)));
  expect(readLobbySetup(saved)).toMatchObject({ eliminateAbsent: true });
  delete saved.eliminateAbsent;
  expect(readLobbySetup(saved)).toMatchObject({ eliminateAbsent: false });
  expect(readLobbySetup({ ...saved, eliminateAbsent: "yes" })).toMatchObject({ eliminateAbsent: false });
});

test("people play with the handling given for their seat, in their round's order, and a CPU never has one", () => {
  const [first, second] = [{ ...DEFAULT_HANDLING, arr: 1 }, { ...DEFAULT_HANDLING, arr: 2 }];
  const lobby = addSeat(createLobby(), 3);
  const seats = (players?: number[]) => matchSetupOf(lobby, players, [first, second, first]).seats.map(({ handling }) => handling);
  expect(seats()).toEqual([first, second, undefined]);
  expect(seats([2, 1])).toEqual([undefined, second]);
});
