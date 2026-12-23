// GDD 5.6 and 9.2: Fusion online, with all four games on both boards.
import { testOnlinePair } from "../../support/onlinePairs";
import { fusionBoards } from "../../../src/core/board";

const board = fusionBoards().find(({ games }) => games.length === 4)!;
testOnlinePair("Fusion with all four games", { matchType: "fusion", seats: [{ board }, { board }] });
