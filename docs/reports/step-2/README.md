# Step 2 report: local Tetra vs Blob with garbage

2026-12-23. Covers tickets #7 to #11. **The automated playtest passed for every pairing of Tetra and Blob, on both presets.**

**The main finding is balance: most rounds with Blob end within a minute, usually to one long chain.** It isn't a rule bug, as explained [below](#why-blob-rounds-are-short). No GDD number was changed. Nobody has played this step yet.

## What was built

- Blob with Classic and Modern rules (GDD 2.2), alone or against another player.
- Local two-player matches: lobby, readiness, first-to scoring, results and rematch.
- Player profiles with their own keyboard and controller bindings.
- Garbage between players (GDD 3): cancelling, matchup percentages, travel, landing limits, opener protection, and growth after 3 minutes.
- Waiting garbage beside each board, and match tuning for the host.

## How to run it

| Command | Does |
| --- | --- |
| `pnpm install`, then `pnpm start` | Opens the game. "Host" leads to the two-player lobby |
| `pnpm playtest step-2` | Repeats the playtest: about 2 minutes on 8 threads |
| `pnpm test:app` | Plays the real app, garbage match included: about 90 seconds |
| `pnpm benchmark --lineup mixed` | 99 Tetra and Blob boards. Close other programs first |

## Playtest

3,280 rounds with fixed seeds, 3,013 simulated minutes. None crashed, broke a rule check or differed when replayed. The [full results](playtest.md) have every case, including random buttons, clears and chains.

- **Every two-player round ended**, the longest after 6:18. There were 1,800.
- **Two rounds of Blob Modern alone passed 30 minutes** (seeds 32 and 35 of 40). A lone player gets no garbage, and faster falling doesn't stop a script that builds chains. The growth in GDD 3.4 needs an opponent to end a round.

Scripted players with 3% mistakes, 40 rounds per pairing (seeds 1–40). Garbage is in units per round.

| A vs B | Wins A / B | Median length | Ended in 1st minute | Sent A / B | Landed on A / B | Cancelled by A / B |
| --- | --- | --- | --- | --- | --- | --- |
| Tetra Classic vs Tetra Classic | 20 / 20 | 2:49 | 0% | 89 / 88 | 76 / 78 | 12 / 10 |
| Tetra Classic vs Tetra Modern | 0 / 40 | 1:46 | 5% | 56 / 121 | 111 / 49 | 10 / 7 |
| Tetra Modern vs Tetra Modern | 22 / 18 | 5:28 | 3% | 614 / 604 | 489 / 495 | 111 / 114 |
| Tetra Classic vs Blob Classic | 6 / 34 | 0:44 | 90% | 7 / 131 | 102 / 6 | 4 / 1 |
| Tetra Classic vs Blob Modern | 3 / 37 | 0:21 | 100% | 4 / 171 | 121 / 3 | 4 / 0 |
| Tetra Modern vs Blob Classic | 28 / 12 | 0:49 | 58% | 40 / 115 | 94 / 36 | 16 / 4 |
| Tetra Modern vs Blob Modern | 14 / 26 | 0:25 | 88% | 30 / 180 | 141 / 22 | 16 / 7 |
| Blob Classic vs Blob Classic | 17 / 20, 3 draws | 0:42 | 85% | 29 / 43 | 22 / 16 | 6 / 5 |
| Blob Classic vs Blob Modern | 1 / 39 | 0:18 | 100% | 0 / 96 | 55 / 0 | 4 / 0 |
| Blob Modern vs Blob Modern | 17 / 23 | 0:19 | 100% | 46 / 52 | 24 / 23 | 11 / 10 |

The longest chains were 6 or 7 links, except 4 for Blob Classic against Blob Modern. The longest Tetra combo was 8. With 12% mistakes, rounds are mostly shorter and the pattern is similar, except that Tetra Modern vs Blob Classic is about even (21 / 19).

## Why Blob rounds are short

This was checked as a possible bug first.

**The rules do what the GDD says.** A separate model of GDD 3.3 followed about 1,000 rounds frame by frame. Every amount sent matched it, nothing landed after a pop or line clear, and no landing went over the default limits.

**The GDD's own numbers make one chain decisive.** These are the smallest possible chains, one group of four per link:

| Chain | Units in total | To Blob (75%) | To Tetra (100%) |
| --- | --- | --- | --- |
| 3 links | 14 | 10 | 2 rows |
| 4 links | 32 | 24 | 5 rows |
| 5 links | 69 | 51 | 11 rows |

A Blob board has 72 visible cells, and by then the loser has usually filled some of them. The winner's longest chain was typically 5 links, after about 30 pairs. GDD 3.2 already notes that the first 4-chain usually won Blob vs Blob.

**These changes were tried and don't alter the picture.** Blob Modern against itself, 60 rounds each. Only the test setup changed.

| Change | Median length | Ended in 1st minute |
| --- | --- | --- |
| None | 0:22 | 97% |
| Script waits 40 frames before each pair, not 12 | 0:36 | 80% |
| Script waits 80 frames | 0:54 | 65% |
| Script plays it safer and reconsiders when garbage appears | 0:24 | 95% |
| Opener protection off, or 40 placements | 0:22, 0:23 | 97% |
| At most 12 land at once | 0:23 | 95% |
| Travel time 120 frames | 0:30 | 92% |
| Overall multiplier 0.5 | 0:28 | 88% |
| Overall multiplier 0.25 | 0:41 | 70% |

- **Pace matters most.** The script places about 1.5 pairs per second and plans chains without effort. People are slower, so expect longer rounds, but not necessarily balanced ones.
- **Opener protection rarely acts.** The first big chain usually comes after its 14 placements.
- **Garbage lands during the attacker's chain.** GDD 3.3 lets each link's garbage land 20 frames after it. The original game holds garbage until the chain ends, which gives the defender time to answer. This may be worth a look before any percentage.

**Limits of these scripts:** the Tetra script rarely makes quads and never spins, so it attacks weakly and Blob's lead over Tetra is probably overstated. In Blob against itself, both players get the same pairs and think alike, so many attacks fall on the same frame and cancel out. Two different people won't do that.

## Benchmark

Run again briefly because garbage routing is new. Same reference machine as step 1, 1920 × 1080 without a window.

| 99 boards | Simulated, average | 99% of frames within | Target: under 4 ms | On screen | Target: 60 fps |
| --- | --- | --- | --- | --- | --- |
| Tetra ([full](benchmark-tetra.md)) | 0.07 ms | 0.28 ms | **Met** | 60 fps, none late | **Met** |
| Tetra and Blob ([full](benchmark-mixed.md)) | 0.06 ms | 0.22 ms | **Met** | 60 fps, none late | **Met** |

- Tetra costs about the same as in step 1 (0.06 ms on average).
- **Attacks between 99 players aren't measured.** Choosing a target comes with step 7, so here the boards only cancel garbage sent from nobody.
- The mixed run is a preview. GDD 9.3's mixed boards also need Capsule and Panel (step 5). One of its 99 boards topped out before the end.

## Screenshots

Taken by the app tests and inspected against GDD 7 and 8. Everything is readable, and nothing is clipped or overlapping, also in the smallest window.

A new app test plays a whole match with the multiplier at 3. Garbage lands on both players and decides it.

| | Waiting | Landed |
| --- | --- | --- |
| Tetra | ![Seven rows wait beside Tetra](tetra-waiting.webp) | ![The seven rows have landed](tetra-landed.webp) |
| Blob | ![81 units wait beside Blob](blob-waiting.webp) | ![24 units have landed, 57 wait](blob-landed.webp) |

| On the way (blue) | End of the match | Match tuning | Lobby |
| --- | --- | --- | --- |
| ![Garbage on the way](garbage-on-the-way.webp) | ![Results](match-results.webp) | ![Match tuning](match-tuning.webp) | ![Lobby](lobby.webp) |

## Bugs found and fixed

- **Playtest reports contained full folder paths** from the computer that ran them, so the same run gave different reports on different machines. They now use paths from the project folder, with a test.

No rule bugs were found.

## Gaps settled

All are in the [decision log](../../decision-log.md). These deserve a look first:

1. **Opener protection:** an attack smaller than the waiting garbage sends nothing on, even if doubling leaves some over.
2. **Landing during a chain:** allowed, as described above.
3. **A draw at match point** gives both players the match.
4. **Shared keyboard:** player 2 starts with a ready-made profile on J, K, L, U, I and O. Step 7's targeting needs four of those keys.

## Missing or failing

- Nothing in step 2 is known to fail.
- Not tried on Windows, with a real controller or with two real controllers at once.
- Sounds were checked for playing, not listened to.

## What to judge by playing

1. **Blob vs Blob:** does the first long chain end every round, and does it feel deserved?
2. **Tetra vs Blob:** can Tetra survive a 4- or 5-link chain and hit back?
3. **Waiting garbage:** do you notice it in time to answer? Are blue and red clear enough?
4. **Blob Classic vs Modern:** is it fine that Modern nearly always wins?
5. **One keyboard:** are both players comfortable, or do hands collide?
