// GDD 4.2, 5.4 and 5.5: Swap rounds that computers come back to or begin to watch, with every set of games, part 1 of 2.
import { vi } from "vitest";
import { testAway } from "../../support/swapAway";

vi.mock("../../../src/core/room/lobby", async (load) => (await import("../../support/swapLobby")).lobbyWithSwap(load as never));
testAway(0);
