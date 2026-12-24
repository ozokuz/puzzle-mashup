import { boardsFor, gameSets, swapMatch } from "../../../tools/playtest/swapSets";
import { testThreads } from "../../support/cpuThreads";

// Three swaps, so that thinking is broken off on boards that come back later.
testThreads("Swap", swapMatch(gameSets().map((games, i) => boardsFor(games, i)), 10), 1900);
