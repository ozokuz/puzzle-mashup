// #28: rounds of three in every mix of games and presets, to a last player standing.
import { builtBoards } from "../../../src/core/board";
import type { MatchSetup } from "../../../src/core/match";
import { crowdOf, nameOf, testLastStanding } from "../../support/lastStanding";

const boards = builtBoards();
const trios = boards.flatMap((a, i) => boards.slice(i).flatMap((b, j) => boards.slice(i + j).map((c) => crowdOf([a, b, c]))));

testLastStanding(trios.map((setup): [string, MatchSetup] => [nameOf(setup), setup]));
