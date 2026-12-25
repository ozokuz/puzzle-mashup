import { expect, test } from "vitest";
import { playSwapSounds } from "../../src/app/sound/matchSounds";
import type { BoardView } from "../../src/core/boardView";
import { game, SwapDriver } from "../support/swap";

const TWO = [game("tetra"), game("blob")];

/** Plays two seats for some frames, `step` at a time, and says on which frame which sound was asked for. */
function heard(people: readonly number[], from: number, frames: number, step = 1): [frame: number, sound: string, level: number][] {
  const driver = new SwapDriver([TWO, TWO]).retime(600, 0, from);
  const sounds: [number, string, number][] = [];
  let before: readonly BoardView[] = [driver.view(0), driver.view(1)];
  for (let frame = from; frame < from + frames; frame += step) {
    const known = driver.events.length;
    driver.frames(step);
    const views = [driver.view(0), driver.view(1)];
    playSwapSounds({ play: (name, level = 0) => sounds.push([frame + step, name, level]) }, driver.events.slice(known), before, views, people);
    before = views;
  }
  return sounds;
}

test("each of the last five seconds before a swap ticks once, higher each time, and then the swap sounds once", () => {
  const expected = [[300, "swapWarning", 0], [360, "swapWarning", 1], [420, "swapWarning", 2], [480, "swapWarning", 3], [540, "swapWarning", 4], [601, "gameSwap", 0]];
  expect(heard([0], 200, 500)).toEqual(expected);
  // Two people here swap together, and hear it once.
  expect(heard([0, 1], 200, 500)).toEqual(expected);
});

test("a second that passes between two pictures still ticks", () => {
  expect(heard([0], 200, 500, 7).map(([, sound, level]) => [sound, level])).toEqual([["swapWarning", 0], ["swapWarning", 1], ["swapWarning", 2], ["swapWarning", 3], ["swapWarning", 4], ["gameSwap", 0]]);
});

test("swaps of players at other computers make no sound", () => {
  expect(heard([], 200, 500)).toEqual([]);
});

test("a player who is out hears no more swaps", () => {
  const views = (framesLeft: number): BoardView[] => {
    const view = new SwapDriver([TWO]).view();
    return [{ ...view, alive: false, swap: { ...view.swap!, framesLeft } }];
  };
  const sounds: string[] = [];
  playSwapSounds({ play: (name) => sounds.push(name) }, [], views(301), views(300), [0]);
  expect(sounds).toEqual([]);
});
