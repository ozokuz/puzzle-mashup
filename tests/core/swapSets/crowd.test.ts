// #38: many Swap players with different games, some of them with more boards than others.
import { nameOf, testLastStanding } from "../../support/lastStanding";
import type { MatchSetup } from "../../../src/core/match";
import { boardsFor, gameSets, swapSetup } from "../../support/swap";

const crowd = (seats: number, interval: number): MatchSetup =>
  swapSetup(Array.from({ length: seats }, (_, i) => boardsFor(gameSets()[(i * 3) % gameSets().length]!, i)), interval);

testLastStanding([5, 11].map((seats): [string, MatchSetup] => [`${seats} Swap players, from ${nameOf(crowd(1, 600))} on`, crowd(seats, 600)]), [1, 2]);
