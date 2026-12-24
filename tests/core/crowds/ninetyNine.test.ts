// #28: a round of 99 random players of all games, to a last player standing.
import { builtBoards } from "../../../src/core/board";
import { seatsOf, testLastStanding } from "../../support/lastStanding";

testLastStanding([["99 of all games and presets", seatsOf(99, builtBoards())]]);
