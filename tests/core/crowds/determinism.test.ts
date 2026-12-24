// #28: the randomized and determinism tests with mixed seats. Three of the same game are in ../determinism.test.ts.
import { builtBoards, fusionBoards } from "../../../src/core/board";
import type { MatchSetup } from "../../../src/core/match";
import { testDeterminism } from "../../support/determinism";
import { seatsOf } from "../../support/lastStanding";

const mixed = (seats: number, from: number): [string, MatchSetup] => [
  `${seats} seats of different games, from board ${from}`, seatsOf(seats, [...builtBoards().slice(from), ...builtBoards().slice(0, from)]),
];

testDeterminism([
  mixed(3, 0), mixed(3, 3), mixed(3, 5), mixed(4, 2), mixed(8, 0), mixed(20, 0),
  ["5 seats of different Fusion combinations", seatsOf(5, fusionBoards())],
], 5);
