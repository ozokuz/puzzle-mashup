# Step 6 report: rough Fusion

2026-12-23. Covers tickets #18, #19 and #20. **Whether Fusion is fun is still unanswered.** This step was built to find that out, and only playing it can. Nobody has played it yet, and CPUs can't tell.

**The full automated playtest has not finished yet, so step 6 is not shown to pass.** Smaller trials went well: CPUs played all 11 combinations, and every trial round ended.

## What was built

- Fusion (GDD 4.3) with every combination of 2–4 games on one 8 × 16 board: 11 in all, shared by the host or chosen per player.
- Tetra pieces that sink through loose ones, which rain back in; one shared chain; grey garbage.
- Each chosen game's own clear rule, with other games' pieces joining color matches.
- Viruses and raising with Capsule, and swapping within a meter with Panel.
- A basic CPU at all five levels for every combination. It presses the same buttons as a person and sees only the visible board, the next pieces and the chosen games.

Left out on purpose until step 9: shifter pieces, fillers, final looks and any tuning.

## How to run it

| Command | Does |
| --- | --- |
| `pnpm install`, then `pnpm start` | "Host", set "Match type" to Fusion, and "Played by" of player 2 to CPU |
| `pnpm playtest step-6` | Repeats the playtest: more than 10 minutes on 8 threads while other programs run |
| `pnpm test:app` | Plays the real app, with a whole Fusion match against a CPU |

Fusion can't be played alone without an opponent. The title screen lists only the single games.

## Playtest

**Not finished when this was written.** The plan has 1,364 rounds: every combination at equal levels, each level against the one below, random buttons, and online play over a poor connection. It fails if a round crashes, breaks a rule check or replays differently, or if a level isn't clearly better than the one below.

Until then there are only trials, without rule checks or replays.

| Trial, seeds from 1 | Result |
| --- | --- |
| Level 2 against 1, 14 rounds for each of 10 combinations | Level 2 won 127 of 140. The weakest were Blob + Panel and Blob + Capsule + Panel, with 10 of 14 each. All four games together ran out of time |
| Levels 3 to 5 against the one below, 6 rounds each | The higher level won 4 to 6 of 6 everywhere. Tetra + Capsule + Panel at 5 against 4 ran out of time |

- **The second trial is older than the current CPU.** Since then, level 2 can use hold, which may narrow its gap to level 3.
- **Six rounds can't rule out luck,** so "each level beats the one below" is not met yet for levels 3 to 5.
- Average rounds took from 19 seconds to 7 minutes, and the longest 8:17.

## The real app

An app test plays a Fusion match against a level 3 CPU from setup to results, with all four games on both boards. The screenshots were inspected at 1280 × 800 and in the smallest window. Everything is readable, and nothing is clipped or overlapping.

| Match setup | The CPU clears its first virus |
| --- | --- |
| ![Fusion against a CPU in the match setup](cpu-lobby.webp) | ![Player 1 against a level 3 CPU](cpu-later.webp) |

| Early in the match | The result |
| --- | --- |
| ![Both boards have viruses and pieces of all four games](cpu-play.webp) | ![The CPU wins the match](cpu-results.webp) |

A headless test also plays Fusion with all four games online, over a simulated slow connection. Both computers agreed on boards, garbage and winner. Fusion was not tried online between two copies of the app.

## Bug found and fixed

**The shared chain lasted too long.** Its half second stood still while later pieces settled, so slow play kept a chain alive. It now runs on every frame once the last clear has settled. The trials above were run after the fix.

## Gaps settled

All are in the [decision log](../../decision-log.md). GDD section 11 leaves the first three open for you, and the values only make the prototype run:

1. **Starting viruses:** 4, one of each color.
2. **Raising without Capsule:** the button does nothing.
3. **Grey garbage without Tetra:** only a clear beside it removes it.
4. **Panel's piece always stays a row.** Turning it moves the colors along.
5. **The next piece waits** until sinking, rain and clears are over. The original lets you play on.

## Missing or failing

- The CPU is basic. It doesn't build long chains on purpose, and swaps only when one swap clears something at once.
- **The step 6 playtest has no result yet.**

## What to judge by playing

1. **Is Fusion fun at all?** Start with Tetra + Blob, the closest to the original.
2. **Does every added game make it better,** or do three and four games become a mess?
3. **Sinking and rain:** can you follow what happens, and plan with it?
4. **The shared chain:** can you extend one within half a second?
5. **Swapping:** is the meter long enough to be useful?
6. **Viruses with Tetra:** they block full lines. Is that interesting or just annoying?
