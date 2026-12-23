# Issue 70: cancelling costs as much as sending

**Equal level 5 CPUs now mirror each other.** Both players are dealt the same pieces and the CPUs play almost alike, so their attacks are equal and cancel exactly. In all 400 rounds nothing landed in the first 3 minutes. The median round lasts 1.6 to 3.1 times as long. That comes from the two CPUs being alike, not from the rule: with different pieces per player it doesn't happen. #68 can't tune these two matchups on such rounds.

Both sides have #59 and #60. "Before" is `799df73`, the last commit without this ticket. "After" is the branch `rules-review`, which adds this ticket and a cleanup that changes no rule. Percentages are unchanged. Level 5, seeds 7051000–7051099 for both, 100 rounds per row. Seeds and rounds were fixed before the run. Garbage is per minute and player, in units, or pieces for Capsule. No round reached 30 minutes.

## As CPUs play today: both players get the same pieces

| Matchup | Sent | Cancelled | Landed | Median round | Nothing landed by 3:00 |
| --- | --- | --- | --- | --- | --- |
| Blob vs Blob, Classic | 21.9 → 23.7 | 6.8 → 20.7 | 14.9 → 2.7 | 2:06 → 5:32 | 2 → 100 |
| Blob vs Blob, Modern | 50.2 → 42.1 | 17.3 → 36.1 | 32.6 → 5.8 | 1:29 → 4:34 | 0 → 100 |
| Capsule vs Capsule, Classic | 46.3 → 60.3 | 7.5 → 42.5 | 37.9 → 16.6 | 3:47 → 6:01 | 0 → 100 |
| Capsule vs Capsule, Modern | 64.2 → 84.0 | 12.1 → 63.1 | 51.0 → 19.8 | 2:08 → 5:12 | 0 → 100 |

The last column counts rounds. It includes rounds that ended before 3:00 without anything landing.

Before, an attack cancelled the equal one and still sent something, so the boards soon differed. In a round followed frame by frame, before #59 and #60 were merged in, one player's attack of 24 sent 3, and the other's equal attack two frames later cancelled those 3. Before, it then sent 2 more. Now nothing is left.

## Different pieces for each player

The same rounds, but the second player's board and CPU come from seed + 1,000,000,000. This shows the rule without the mirroring.

| Matchup | Sent | Cancelled | Landed | Median round | Nothing landed by 3:00 |
| --- | --- | --- | --- | --- | --- |
| Blob vs Blob, Classic | 20.5 → 18.8 | 4.2 → 2.6 | 16.2 → 16.1 | 1:39 → 1:59 | 0 → 0 |
| Blob vs Blob, Modern | 49.3 → 43.5 | 14.4 → 9.3 | 34.8 → 34.0 | 1:14 → 1:10 | 0 → 0 |
| Capsule vs Capsule, Classic | 45.2 → 53.8 | 6.5 → 16.9 | 37.7 → 36.0 | 3:57 → 4:17 | 0 → 0 |
| Capsule vs Capsule, Modern | 66.2 → 71.8 | 11.5 → 24.5 | 53.4 → 46.4 | 1:45 → 2:28 | 0 → 0 |

Here Blob defends less and Capsule more, as the ticket expects.

## Other checks

- **Fusion is unchanged for 3 minutes** by this ticket, compared with `acd6e17` (main) before #59 and #60 were merged in. 44 CPU rounds at level 5, seeds 7050000–7050043, over every combination: all events and boards were the same as before in every frame until the first growth (frame 10,860) or the end. 37 of them reached 3:00.
- **Online, before merging #59:** no disagreement in 331 CPU rounds from seed 7060000. 192 were Tetra and Blob over good, average and poor links (`step-4`, 4 rounds per case instead of 20), 128 all Versus games over a poor link (`step-5 --case poor`), and 11 Fusion over a poor link (`step-6 --case poor`).
- Tuning seeds: none, since nothing was tuned. 7000000–7000040 and 7000100–7000110 were used to try out measurements and to check the cleanup. An earlier version of the tables, without #59 and #60, used 7050000–7050099.

- **The branch now has #59 and #60 merged in.** After #59, two of its tests needed a change. One pinned cancelling at full strength. The online test, over two links, counted garbage rows only on the guest's board. In its Capsule vs Capsule round the rows now land on the host's, so it counts both. The computers agree as before.
- **`pnpm test:app`** passes with #59 and #60. The round between a Capsule and a Panel CPU had to get another fixed seed (30 → 9), because the old one now lasts longer than the test waits.

- **The cleanup after review changes no rule:** 11 CPU rounds at level 3, seeds 7000100–7000110, gave the same events, boards and checksums as `24e5544` in each of 76,763 frames, for up to 2 minutes per round. The only difference is the new `garbage` mark on garbage rows.

## Not run

The balance plan for other matchups or levels, and the CPU level checks. The 331 online rounds and the Fusion comparison weren't repeated with #59 and #60 merged in.
