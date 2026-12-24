// #28: a round of 99 random players of all Fusion combinations, to a last player standing.
import { fusionBoards } from "../../../src/core/board";
import { seatsOf, testLastStanding } from "../../support/lastStanding";

testLastStanding([["99 of all Fusion combinations", seatsOf(99, fusionBoards())]]);
