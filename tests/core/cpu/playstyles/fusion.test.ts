// #90: one playstyle of Fusion clears at once, the other saves clears up for the shared chain.
import { expect, test } from "vitest";
import { fusionBoards } from "../../../../src/core/board";
import { playEach, share } from "../../../support/playstyles";

const average = (chains: number[]) => chains.reduce((sum, count, links) => sum + count * links, 0) / chains.reduce((sum, count) => sum + count, 0);

test.concurrent.each(fusionBoards().map((board) => ({ board, games: board.games.join(" + ") })))("with $games, the builder's chains are longer", ({ board }) => {
  const { fastClearer, sharedChainBuilder } = playEach(["fastClearer", "sharedChainBuilder"], board, 6, 6);
  expect(average(sharedChainBuilder.chains)).toBeGreaterThan(average(fastClearer.chains) * 1.05);
  expect(share(sharedChainBuilder.chains, 1, 2)).toBeLessThan(share(fastClearer.chains, 1, 2));
});
