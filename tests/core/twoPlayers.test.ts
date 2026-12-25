// #28: a match with any number of seats plays two of them exactly as before. The rounds were recorded with the
// code of 18ad9b6, by CPUs of levels 4 and 5 and by random buttons. The results of the 19 with Panel were taken again
// from ae0ee6f, also before #28, because #58 changed when a raise ends there. The buttons stayed the same.
// The 4 Fusion rounds were recorded again with #42 and #43 (4ef5bb5 and ae0ee6f together), also before #28, because fillers and
// shifters changed what is dealt.
// The 12 rounds with Panel were played and recorded anew with #85, by CPUs of levels 4 and 5, because a raise lasts only as
// long as its button is held. The 28 random pairings with Panel were taken again. The rounds without Panel stayed the same.
// The 26 rounds and 39 random pairings whose results changed with #105, where clears take longer in Tetra, Blob and Capsule,
// were taken again. CPUs of levels 4 and 5 played those rounds anew. The rounds of Fusion, and of Panel alone, stayed the same.
// The 2 rounds of Modern Capsule against itself changed with #93, where Capsule players send each other more. CPUs of levels 4 and 5 played them anew.
// All of them play with the percentages of that time, which are written out, so that new defaults change nothing here.
import { expect, test } from "vitest";
import { goldenPairings, goldenRounds, randomPairings, startGolden, sumUp, unpackButtons } from "../support/goldenRounds";

test.each(goldenRounds().map((round) => [round.name, round] as const))("%s: the same checksums as before", (_, { setup, seed, startFrame, buttons, frames, checksum, sent, cancelled }) => {
  const masks = unpackButtons(buttons);
  expect(sumUp(startGolden(setup, seed, startFrame), (frame) => masks[frame])).toEqual({ frames, checksum, sent, cancelled });
});

test.each(randomPairings().map(({ name, checksum }) => [name, checksum] as const))("%s with random buttons: the same checksums as before", (name, checksum) => {
  expect(checksum()).toBe(goldenPairings()[name]);
});
