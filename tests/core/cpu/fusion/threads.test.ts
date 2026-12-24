import { fusionBoards } from "../../../../src/core/board";
import { seatsOf, testThreads } from "../../../support/cpuThreads";

testThreads("Fusion", seatsOf(fusionBoards()), 900);
