# Issue 60: Panel's waits

| Wait | Before | After |
| --- | --- | --- |
| Clearing 3 panels | 73 frames | 42 |
| Pause of the rise after a plain clear of 3 | 60 frames | None |
| Clearing 3 panels beside a garbage block of 4 full rows | 265 frames | 66 |
| Pressing raise during a clear or chain | Lost | One row, right after it |

## Panel vs Panel, level 5

200 rounds per preset and version, seeds 6050001–6050200, the same for both. "Before" is `acd6e17`. The script was tried on seeds 6000001–6000012 first. It wraps the board's step and notes for every frame and board whether the stack rose, and if not, why. The CPU is the same in both, so nothing here comes from #61. The numbers were the same after merging #59.

| | Classic before | Classic after | Modern before | Modern after |
| --- | --- | --- | --- | --- |
| **Stack rises** | 27.1% | **38.6%** | 27.6% | **37.8%** |
| Still: something clears | 51.4% | 45.1% | 53.6% | 46.1% |
| Still: a chain's panels hover or fall | 3.8% | 6.1% | 3.9% | 6.0% |
| Still: pause | 15.7% | 8.4% | 12.6% | 7.4% |
| Still: at the top | 2.0% | 1.7% | 2.4% | 2.7% |
| **Median round** | 51.4 s | **37.5 s** | 56.3 s | **39.0 s** |

How often each chain length happens. ×1 is a clear without a chain.

| | Classic before | Classic after | Modern before | Modern after |
| --- | --- | --- | --- | --- |
| ×1 | 50.7% | 54.3% | 42.7% | 46.6% |
| ×2 | 20.9% | 20.4% | 19.8% | 20.4% |
| ×3 | 12.0% | 12.3% | 14.0% | 12.8% |
| ×4 | 8.2% | 7.5% | 11.0% | 9.9% |
| ×5 | 5.4% | 3.6% | 7.1% | 5.5% |
| ×6 and longer | 2.8% | 1.9% | 5.4% | 4.8% |
| All, per minute and player | 9.8 | 15.3 | 8.8 | 13.4 |

- **The stack still stands still for about 60% of the time.** Clears cause most of it: CPUs clear so often that shorter clears are partly made up for by more of them.
- **Long chains are a slightly smaller share,** as #58 feared, though there are more of them per minute.
- **Rounds are shorter still.** The median was already under #58's target of 1–5 minutes and is further below it now. The percentages of #67 have to make up for that.

## Levels

`pnpm playtest panel --case level --seed 6050001`: 200 rounds per step, seeds 6050001–6050100 in each seat. Every level still beats the one below.

| Higher level's wins | 2 vs 1 | 3 vs 2 | 4 vs 3 | 5 vs 4 |
| --- | --- | --- | --- | --- |
| Classic before | 69.5% | 81.5% | 83.5% | 77.5% |
| Classic after | 73% | 79.5% | 78% | 80.5% |
| Modern before | 71% | 79.5% | 81.5% | 76% |
| Modern after | 69.5% | 80% | 76.5% | 76.5% |

The lowest end of a 95% range after the change is 62.8%.

## The other waits

None of them clearly holds the player up, so they stay.

| Wait | Frames | What it is for |
| --- | --- | --- |
| Swap | 4 | Shows the swap. Nothing falls into it, so panels can be slipped under others. |
| Hover | 9 | Time to swap a panel under one that is about to fall. Chains built by hand need it. |
| Panels made from garbage | 21 | Time to see their random colors before they fall. They can continue the chain. |
| Between batches of garbage | 60 | Makes the limit of 4 rows mean something. It delays only the garbage, not the player or the rise. |

The second and third are the 6% "hover or fall" in the first table.

## Side effects

- **At the top, a plain clear buys less time:** its own 42 frames, before 73 and a pause of 60. The idle count of 60 (Classic) or 120 (Modern) frames is unchanged, holds during a clear, and starts over once the stack comes down.
- **Opener protection:** `pnpm opener-swaps` (seeds 1–40) now gives 20 swaps. The old rules give 19 today, and the constant is 18. It is unchanged here, because #61 changes how often CPUs swap. Measure it again after that.
- **An app test had a seed picked for a 69-second round,** Capsule CPU against Panel CPU. With the new rules it lasts longer than the test waits, so the test uses seed 30 now, whose round takes 68 seconds. Changes to either CPU will need another one.

## For the owner to play

Please play Panel on **both presets** and judge:

1. Does it still wait too much?
2. Can you still build chains by hand? A clear of three now leaves 0.7 seconds for it, before 1.2.
3. Is there enough time to save yourself at the top, above all on Classic?

The new numbers (30 + 4 frames, and the row that counts) are **[Start]** until then.

## Not run

- People playing it. The CPUs show nothing about whether chains are still fun to build by hand.
- `pnpm test:app` apart from `panel.test.ts` and `capsuleVsPanel.test.ts`, and other matchups with Panel. #67 measures those.
