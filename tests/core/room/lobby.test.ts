// GDD 4.1, 5.1, 5.3 and 5.4.
import { expect, test } from "vitest";
import { builtBoards, type BoardSetup } from "../../../src/core/board";
import { DEFAULT_CPU_LEVEL } from "../../../src/core/cpu/levels";
import { createMatch } from "../../../src/core/match";
import { readSettings, type Settings } from "../../../src/app/shared/settings";
import { DEFAULT_TUNING, matchupPercent, setLandingLimit, setMatchup, TUNING_CHOICES, type MatchTuning } from "../../../src/core/tuning";
import {
  boardOf, canStart, changeSetup, chooseBoard, createLobby, matchSetupOf, mayPause, readLobbySetup, setCpu, setReady,
  type Lobby,
} from "../../../src/core/room/lobby";

const CLASSIC: BoardSetup = { gameMode: "tetra", rulePreset: "classic" };
const MODERN: BoardSetup = { gameMode: "tetra", rulePreset: "modern" };
const HOST = 0;
const GUEST = 1;
const readied = (lobby = createLobby()): Lobby => setReady(setReady(lobby, HOST, true), GUEST, true);
const readiness = (lobby: Lobby) => lobby.seats.map((seat) => seat.ready);

test("a new match is Versus, First-to 3, and anyone can pause", () => {
  const { setup } = createLobby();
  expect(setup.matchType).toBe("versus");
  expect(setup.scoring).toEqual({ mode: "firstTo", wins: 3 });
  expect(setup.hostOnlyPause).toBe(false);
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
    changeSetup(readied(), { scoring: { mode: "firstTo", wins: 5 } }),
    changeSetup(readied(), { hostOnlyPause: true }),
    chooseBoard(changeSetup(readied(), { selection: "perPlayer" }), HOST, CLASSIC),
    chooseBoard(changeSetup(readied(), { selection: "perPlayer" }), GUEST, CLASSIC),
  ];
  for (const lobby of changed) expect(readiness(lobby)).toEqual([true, false]);
});

test("a change that changes nothing keeps everyone ready", () => {
  const lobby = readied();
  expect(readiness(changeSetup(lobby, { scoring: { mode: "firstTo", wins: 3 } }))).toEqual([true, true]);
});

test("per-player selection gives each seat its own game and preset", () => {
  let lobby = changeSetup(createLobby(), { selection: "perPlayer" });
  lobby = chooseBoard(chooseBoard(lobby, HOST, CLASSIC), GUEST, MODERN);
  expect(matchSetupOf(lobby)).toEqual({ matchType: "versus", seats: [{ board: CLASSIC }, { board: MODERN }], tuning: DEFAULT_TUNING });
});

test("shared selection gives everyone the host's choice", () => {
  let lobby = changeSetup(createLobby(), { selection: "shared" });
  lobby = chooseBoard(lobby, HOST, CLASSIC);
  expect(matchSetupOf(lobby).seats).toEqual([{ board: CLASSIC }, { board: CLASSIC }]);
  expect(() => chooseBoard(lobby, GUEST, MODERN)).toThrow(/host/);
});

test("trying shared selection doesn't lose the guest's own choice", () => {
  let lobby = chooseBoard(changeSetup(createLobby(), { selection: "perPlayer" }), GUEST, CLASSIC);
  lobby = chooseBoard(changeSetup(lobby, { selection: "shared" }), HOST, MODERN);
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
    setMatchup(DEFAULT_TUNING, "tetra", "blob", 80),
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
  const raw = { multiplierPercent: -5, matchups: { tetra: { blob: 1e9 } }, landingLimits: { tetra: 1.5 }, travelFrames: "x", openerPlacements: null };
  expect(readLobbySetup({ tuning: raw }).tuning).toEqual(DEFAULT_TUNING);
});

/** What the game remembered before the balance changes of #24. */
const FIRST_DEFAULTS: MatchTuning = {
  multiplierPercent: 100,
  matchups: {
    tetra: { tetra: 100, blob: 50, capsule: 33, panel: 50 },
    blob: { tetra: 100, blob: 75, capsule: 33, panel: 50 },
    capsule: { tetra: 100, blob: 100, capsule: 100, panel: 100 },
    panel: { tetra: 100, blob: 75, capsule: 33, panel: 100 },
    fusion: { fusion: 100 },
  },
  landingLimits: { tetra: 48, blob: 24, capsule: 4, panel: 24, fusion: 16 },
  travelFrames: 20,
  openerPlacements: 14,
};
const saved = (value: unknown) => JSON.parse(JSON.stringify(value));
const oldSettings = (tuning: MatchTuning) => ({ fullscreen: true, lobbySetup: { ...createLobby().setup, tuning } });

test("saved garbage settings that were never changed move to the new defaults", () => {
  const loaded = readSettings(saved(oldSettings(FIRST_DEFAULTS)));
  expect(loaded.lobbySetup.tuning).toEqual(DEFAULT_TUNING);
  expect(loaded.fullscreen).toBe(true);
});

test("saved garbage settings with any change keep every value", () => {
  for (const tuning of [
    { ...FIRST_DEFAULTS, travelFrames: 60 },
    setMatchup(FIRST_DEFAULTS, "tetra", "blob", 80),
    setLandingLimit(FIRST_DEFAULTS, "capsule", 6),
  ]) {
    expect(readSettings(saved(oldSettings(tuning))).lobbySetup.tuning).toEqual(tuning);
  }
});

test("a host who goes back to the old defaults by hand keeps them", () => {
  const now: Settings = readSettings(null);
  const chosen = { ...now, lobbySetup: { ...now.lobbySetup, tuning: FIRST_DEFAULTS } };
  expect(readSettings(saved(chosen)).lobbySetup.tuning).toEqual(FIRST_DEFAULTS);
});

test("a guest gets the host's garbage settings as they are, even the old defaults", () => {
  expect(readLobbySetup(saved({ ...createLobby().setup, tuning: FIRST_DEFAULTS })).tuning).toEqual(FIRST_DEFAULTS);
});

test("the host can pick every default, the old ones too", () => {
  for (const tuning of [DEFAULT_TUNING, FIRST_DEFAULTS]) {
    for (const [sender, row] of Object.entries(tuning.matchups)) {
      for (const receiver of Object.keys(row)) {
        const pair = [sender, receiver] as [keyof typeof tuning.matchups, keyof typeof tuning.matchups];
        expect(TUNING_CHOICES.matchup(...pair), pair.join()).toContain(matchupPercent(tuning, ...pair));
      }
    }
    for (const [game, units] of Object.entries(tuning.landingLimits)) {
      expect(TUNING_CHOICES.landingLimit(game as keyof typeof tuning.landingLimits)).toContain(units);
    }
    expect(TUNING_CHOICES.travelFrames).toContain(tuning.travelFrames);
    expect(TUNING_CHOICES.openerPlacements).toContain(tuning.openerPlacements);
    expect(TUNING_CHOICES.multiplierPercent).toContain(tuning.multiplierPercent);
  }
});

test("the match setup survives being saved, and nobody is ready afterwards", () => {
  let lobby = changeSetup(readied(), { selection: "perPlayer", scoring: { mode: "firstTo", wins: 5 }, hostOnlyPause: true });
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
  expect(readLobbySetup({ boards: [{ gameMode: "none" }, CLASSIC] }).boards).toEqual([defaults.boards[0], CLASSIC]);
});

test("a CPU can take either seat or both, is always ready, and starts at the middle level", () => {
  const people = createLobby();
  expect(people.setup.cpus).toEqual([null, null]);
  const one = setCpu(people, GUEST, DEFAULT_CPU_LEVEL);
  expect(one.seats[GUEST]).toEqual({ player: { kind: "cpu", level: 3, name: "CPU 2 (level 3)" }, ready: true });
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
  for (const cpus of [undefined, 3, [6, 0], [1.5, "3"], [{}]]) expect(readLobbySetup({ cpus }).cpus).toEqual([null, null]);
  expect(readLobbySetup({ cpus: ["x", 4] }).cpus).toEqual([null, 4]);
});
