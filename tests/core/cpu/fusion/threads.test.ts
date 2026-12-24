import { fusionBoards } from "../../../../src/core/board";
import { testThreads } from "../../../support/cpuThreads";

testThreads("Fusion", fusionBoards(), 900);
