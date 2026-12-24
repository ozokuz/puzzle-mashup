// #28: rounds of eight, and of different Fusion combinations, to a last player standing.
import { builtBoards, fusionBoards } from "../../../src/core/board";
import { seatsOf, testLastStanding, testRealAttacks } from "../../support/lastStanding";

const boards = builtBoards();

testLastStanding([
  ["8 of all games and presets", seatsOf(8, boards)],
  ["8 of all Fusion combinations", seatsOf(8, fusionBoards())],
  ["3 of different Fusion combinations", seatsOf(3, fusionBoards().slice(3))],
], [1, 2, 3]);
testRealAttacks("8 scripted players of all games and presets", seatsOf(8, boards), { kind: "scripted", mistakes: 20, thinkFrames: 8 }, 8 * 3600);
testRealAttacks("4 CPUs in Fusion", seatsOf(4, fusionBoards()), { kind: "cpu", level: 2 }, 8 * 3600);
