// #28: a round of 99 players who really attack each other, to a last player standing.
import { builtBoards } from "../../../src/core/board";
import { seatsOf, testRealAttacks } from "../../support/lastStanding";

testRealAttacks("99 scripted players of all games and presets", seatsOf(99, builtBoards()), { kind: "scripted", mistakes: 60, thinkFrames: 8 }, 12 * 3600);
