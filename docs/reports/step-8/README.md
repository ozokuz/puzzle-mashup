# Step 8 report: Swap

2026-12-24. Covers tickets #38 to #41. **Finished, except that four percentages may still change.** What depends on them is marked provisional.

**Nobody has played Swap yet.** CPUs can show that it works, not that it is fun.

## What was built

- Swap (GDD 4.2) with every set of 2–4 games, each with its own preset, chosen by each player or by the host for all.
- An interval from 10 to 120 seconds, with a visible clock and a 3-second warning.
- The board you leave finishes its piece, clears and chains, then freezes.
- Swap combos, up to double, shown at the board with the time left.
- Waiting garbage that follows you and is worth what the new game says.
- CPUs at all five levels, online play, spectators and up to 99 players.

## How to run it

| Command | Does |
| --- | --- |
| `pnpm install`, then `pnpm start` | "Host", then set "Match type" to Swap. "Games" opens the order of games |
| `pnpm playtest step-8 --workers 4` | Repeats the playtest: about 70 minutes. It can also be [played in parts](../../architecture.md#playing-a-plan-in-parts) |
| `pnpm test:app tests/app/swap.test.ts tests/app/swapOnline.test.ts` | Plays Swap in the real app |

## Playtest

**It passed.** The record has 21,777 rounds on fixed seeds from 8,000,001: 44,591 simulated minutes. Nothing crashed, no rule was broken, and every replay came out the same. No round lasted 30 minutes: the longest took 8:19. The [full results](playtest.md) have every case.

| | Rounds | Median | Longest |
| --- | --- | --- | --- |
| Two equal CPUs | 3,300 | 1:45 | 7:40 |
| Each CPU level against the one below | 17,200 | 1:51 | 7:17 |
| 3 and 4 players | 120 | 3:54 and 3:21 | 6:49 |
| 8 and 12 players | 120 | 4:51 and 5:00 | 7:08 |
| 99 players | 3 | 7:01 | 8:19 |
| Online, two computers | 242 | 2:44 | 6:43 |
| Random buttons | 660 | 0:06 | 0:24 |
| Simple scripts | 132 | 1:44 | 6:34 |

All 11 sets of games are played with a swap every 10, 30 and 120 seconds. Online rounds run over a good, an average and a poor simulated connection. The mixed rounds with many players have all 11 sets in one round, from 12 players up.

### Which code

All rounds ran on commit `8d3b433`, which has the final CPUs and percentages of #58. To repeat them: `pnpm playtest step-8 --workers 4`, about 70 minutes of undisturbed 4 threads. The same code gives the same bytes.

- **#58's last fix only changed Tetra CPUs of levels 4 and 5.** 1,279 rounds without one were also played on `39e3fcb`, before the fix, and all came out the same.
- **Merging step 7 changed nothing.** With it and #32's fix below, on `a9eb545`, 218 rounds of the record came out the same again.
- **The number of rounds was fixed beforehand.** A trial on other seeds, from 8,100,001, had 30 to 40 rounds for each level step. Steps that were close there got 200 or 400 rounds instead of 100.

**Provisional:** the owner may still change four percentages after playing: Modern Tetra to Capsule, Modern Blob to Blob, Modern Blob to Capsule, and Classic Capsule to Capsule. That touches 17,159 of the 21,777 rounds. Only Tetra + Panel and Blob + Panel are final at every interval, and the level steps of Tetra + Blob + Panel at 120 seconds. After a change, `step-8-waiting` repeats just the rest.

### Whole matches

`pnpm playtest step-8-matches` plays 91 more Swap matches of 3 to 99 players, 61 of them in online rooms. There, connections break, and people come late, leave, get kicked and watch. All 91 finished with the right places and points, and all computers showed the same. They ran on `a9eb545`, which has step 7 merged in. Its stricter checks count all garbage and targets a second time.

### CPU levels

**Every level clearly beats the one below, in all 132 steps.** The weakest is level 2 against 1 on Tetra + Blob every 10 seconds, with 72% (68–76), and on Blob + Capsule every 120 seconds, with 73% (68–77). Brackets are 95% ranges, which must stay above 50.

| Interval | 2 vs 1 | 3 vs 2 | 4 vs 3 | 5 vs 4 |
| --- | --- | --- | --- | --- |
| 10 s | 82.2% (81–84) | 95.4% (94–96) | 87.5% (86–89) | 89.6% (88–91) |
| 30 s | 86.4% (85–88) | 95.5% (94–97) | 89.4% (88–91) | 89.8% (88–91) |
| 120 s | 83.3% (82–85) | 96.7% (96–98) | 90% (88–92) | 88.9% (87–90) |

<details>
<summary>Every set of games</summary>

| Every 10 s | 2 vs 1 | 3 vs 2 | 4 vs 3 | 5 vs 4 |
| --- | --- | --- | --- | --- |
| Tetra + Blob | 72.3% (68–76) | 99% (95–100) | 92.5% (88–95) | 97% (92–99) |
| Tetra + Capsule | 82% (73–88) | 95% (89–98) | 96% (90–98) | 91% (84–95) |
| Blob + Capsule | 85% (77–91) | 98% (93–99) | 78.5% (72–84) | 89% (84–93) |
| Tetra + Blob + Capsule | 82.3% (78–86) | 99% (95–100) | 90% (83–94) | 97% (92–99) |
| Tetra + Panel | 74.4% (68–80) | 92% (85–96) | 93% (86–97) | 86% (81–90) |
| Blob + Panel | 82.5% (77–87) | 97% (92–99) | 76.5% (70–82) | 80.5% (74–85) |
| Tetra + Blob + Panel | 94% (88–97) | 95% (89–98) | 90% (83–94) | 96% (90–98) |
| Capsule + Panel | 88% (80–93) | 88% (80–93) | 89% (81–94) | 91% (84–95) |
| Tetra + Capsule + Panel | 90% (85–93) | 96% (90–98) | 94% (88–97) | 89% (81–94) |
| Blob + Capsule + Panel | 93% (86–97) | 95% (89–98) | 85% (77–91) | 97% (92–99) |
| Tetra + Blob + Capsule + Panel | 86.5% (81–91) | 95% (89–98) | 90.5% (86–94) | 87.5% (82–91) |

| Every 30 s | 2 vs 1 | 3 vs 2 | 4 vs 3 | 5 vs 4 |
| --- | --- | --- | --- | --- |
| Tetra + Blob | 78.5% (72–84) | 98% (93–99) | 92% (85–96) | 96% (90–98) |
| Tetra + Capsule | 87% (82–91) | 95% (89–98) | 93% (86–97) | 91% (84–95) |
| Blob + Capsule | 83% (74–89) | 99% (95–100) | 86% (81–90) | 92% (85–96) |
| Tetra + Blob + Capsule | 87.5% (82–91) | 99% (95–100) | 94% (88–97) | 98% (93–99) |
| Tetra + Panel | 87% (79–92) | 93% (86–97) | 90% (83–94) | 85% (77–91) |
| Blob + Panel | 82% (76–87) | 99% (95–100) | 79% (70–86) | 81.5% (76–86) |
| Tetra + Blob + Panel | 94% (88–97) | 98% (93–99) | 90% (83–94) | 98% (93–99) |
| Capsule + Panel | 91% (84–95) | 83% (74–89) | 86% (78–91) | 83.5% (78–88) |
| Tetra + Capsule + Panel | 92% (85–96) | 96% (90–98) | 94% (88–97) | 92% (85–96) |
| Blob + Capsule + Panel | 91% (84–95) | 93% (86–97) | 95% (89–98) | 90% (83–94) |
| Tetra + Blob + Capsule + Panel | 87.5% (82–91) | 97% (92–99) | 88% (80–93) | 96% (90–98) |

| Every 120 s | 2 vs 1 | 3 vs 2 | 4 vs 3 | 5 vs 4 |
| --- | --- | --- | --- | --- |
| Tetra + Blob | 81.5% (76–86) | 98% (93–99) | 95% (89–98) | 96% (90–98) |
| Tetra + Capsule | 82% (76–87) | 96% (90–98) | 97% (92–99) | 96% (90–98) |
| Blob + Capsule | 72.5% (68–77) | 94% (88–97) | 78% (69–85) | 89% (81–94) |
| Tetra + Blob + Capsule | 89% (81–94) | 99% (95–100) | 94% (88–97) | 94% (88–97) |
| Tetra + Panel | 82% (76–87) | 97% (92–99) | 96% (90–98) | 86% (78–91) |
| Blob + Panel | 77% (71–82) | 94% (88–97) | 78% (69–85) | 85% (77–91) |
| Tetra + Blob + Panel | 95% (89–98) | 100% (96–100) | 95% (89–98) | 99% (95–100) |
| Capsule + Panel | 95% (89–98) | 94% (88–97) | 86% (81–90) | 81.5% (76–86) |
| Tetra + Capsule + Panel | 95% (89–98) | 100% (96–100) | 97% (92–99) | 99% (95–100) |
| Blob + Capsule + Panel | 95% (89–98) | 100% (96–100) | 95% (89–98) | 98% (93–99) |
| Tetra + Blob + Capsule + Panel | 89.5% (84–93) | 92% (85–96) | 86.5% (81–91) | 82% (78–85) |

</details>

### Rounds and swap combos

Between two equal CPUs, over all sets, 220 rounds per row. "Reached" is the share of swap combos that got at least that bonus.

| Level | Interval | Median length | Ended before a swap | Rounds with a combo | Combos per player and minute | Reached 50% | 100% | Lost within 1 s of a swap |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 10 s | 2:31 | 0% | 98% | 1.10 | 69% | 29% | 12% |
| 2 | 10 s | 2:57 | 0% | 100% | 1.62 | 80% | 49% | 14% |
| 3 | 10 s | 1:50 | 0% | 98% | 1.48 | 92% | 75% | 8% |
| 4 | 10 s | 1:15 | 0% | 93% | 1.39 | 94% | 84% | 11% |
| 5 | 10 s | 1:02 | 0% | 97% | 1.40 | 96% | 87% | 9% |
| 1 | 30 s | 2:23 | 4% | 79% | 0.37 | 69% | 38% | 5% |
| 2 | 30 s | 3:12 | 3% | 88% | 0.62 | 78% | 53% | 4% |
| 3 | 30 s | 2:02 | 3% | 91% | 0.66 | 92% | 76% | 3% |
| 4 | 30 s | 1:20 | 10% | 82% | 0.67 | 96% | 85% | 1% |
| 5 | 30 s | 0:56 | 15% | 82% | 0.69 | 98% | 93% | 0% |
| 1 | 120 s | 1:25 | 80% | 12% | 0.04 | 76% | 41% | 0% |
| 2 | 120 s | 1:59 | 51% | 32% | 0.09 | 76% | 64% | 0% |
| 3 | 120 s | 2:37 | 47% | 35% | 0.10 | 92% | 82% | 0% |
| 4 | 120 s | 1:09 | 65% | 30% | 0.11 | 95% | 86% | 0% |
| 5 | 120 s | 1:04 | 74% | 21% | 0.10 | 100% | 97% | 0% |

- **Swap combos happen a lot with short turns.** At 10 seconds nearly every round has one, about 1.1 to 1.6 per player and minute. At 30 seconds it is 0.4 to 0.7, and at 120 seconds 0.1.
- **From level 3 up, most of them reach the full 100%:** three in four at level 3 and more above. At level 1 it is about three in ten at 10 seconds. CPUs don't plan for them, so people who do may get there more often.
- **At 120 seconds, about two rounds in three end before the first swap.** Then only the first game of the set counts.
- **Short turns cost some players the round.** At 10 seconds, 8 to 14% of losses come within a second after a swap. It is highest with Tetra + Capsule, 20%. At 30 seconds it is 5% or less.

## The real app

The app tests play Swap from the setup to the results: with two people on the keyboard, with a controller against a CPU, with four people here, and with 8 and 99 players. They also play it online between two copies of the app. I looked at the pictures at 1280 × 800 and 960 × 600. Everything is readable and nothing is cut off, with one flaw: in the smallest window, a spectator's note "You are watching" lies over the lower edge of the boards. The pictures show the look before step 10's art.

| | |
| --- | --- |
| ![The match setup with Swap](lobby.webp) The match setup | ![Choosing a player's games](games.webp) The order of a player's games |
| ![Red frames and a countdown](warning.webp) The last seconds before a swap | ![A swap combo of 25%](combo.webp) A swap combo across Tetra and Blob |
| ![Against a CPU on Panel](against-cpu.webp) A CPU with a swap combo of 50% | ![Four players at one computer](four-here.webp) Four players here |
| ![Two people and six CPUs](eight-players.webp) Two people and six CPUs | ![99 players](99-players.webp) 99 players |
| ![A round over the network](online-guest.webp) The guest's side of an online round | ![A spectator's view](spectator.webp) A spectator |

## Bugs found and fixed

- **Tetra CPUs of levels 4 and 5 could choose a move that loses at once,** high on the board with much garbage waiting. #58 found and fixed it before this record.
- **A hitch at the moment of a swap with 99 level 5 CPUs,** because all of them search at once. #32 fixed it after this record. By its account, CPUs play as before.
- **The playtest found no bug in Swap,** but one in itself: a guest who was lost just as a round ended never came back, so one online match stood still. The match now finishes, and a test plays it.

## Gaps settled

Everything is in the [decision log](../../decision-log.md). These deserve a look first, and all but the last wait for your word:

1. **The clear that starts a swap combo already sends 25% more.** The GDD says "each further clear", so it could also begin with the clear after that.
2. **An untouched piece vanishes as soon as it reaches the ground,** without the lock delay.
3. **Holding soft drop touches a piece,** even if it is on the ground already. Hold doesn't.
4. **A raise in Capsule that you asked for just before a swap** comes when you are back.
5. **The interval changes in steps of 5 seconds.**
6. **New players start with Tetra Modern, then Blob Modern.**
7. **Fractions of waiting garbage** aren't shown and can't land, but stay. They can make a whole unit on another board.

## Missing or failing

- **CPUs don't play for swaps.** They play each board as if it were the only one, so swap combos in this report are lucky ones. A person can plan them.
- **The spectator's note covers part of the lowest row of a Tetra board** in the smallest window. The note comes from step 7. In Versus it only touches the board's edge, but Swap's boards reach lower.
- **Not tried: several real computers, a LAN, a VPN or Windows.** Online rounds ran over simulated connections, or between copies of the app on one computer.

## What to judge by playing

1. **Is Swap fun, and does it stay fun with four games?** Start with Tetra and Blob.
2. **How long should a turn be?** Try 10, 30 and 60 seconds.
3. **Does a swap surprise you?** The warning is a red frame and a number for 3 seconds.
4. **Do you find your way back into a board** you left half a minute ago?
5. **Swap combos:** can you plan one, and is 5 seconds enough for a slower game such as Capsule?
6. **Should the first clear on the new board already get the bonus?**
7. **Garbage that changes size at a swap:** is it clear why?
8. **Losing right at a swap** because the board was blocked: fair or annoying?
9. **Keys that change with the game:** do you misplay, especially with two people on one keyboard?
10. **Are the other boards beside yours large enough to plan with?**
