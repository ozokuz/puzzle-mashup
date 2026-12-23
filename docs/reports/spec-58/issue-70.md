# Issue 70: cancelling costs as much as sending

**Equal level 5 CPUs now mirror each other.** Both players are dealt the same pieces and the CPUs play almost alike, so their attacks are equal and cancel exactly. In 398 of 400 rounds nothing landed in the first 3 minutes. Rounds last two to three times as long. That comes from the two CPUs being alike, not from the rule: with different pieces per player it doesn't happen. #68 can't tune these two matchups on such rounds.

"Before" is `acd6e17` (main). "After" is the same plus this ticket, without #59 or #60. Percentages are unchanged. Level 5, seeds 7050000–7050099, 100 rounds per row. Garbage is per minute and player, in units, or pieces for Capsule. No round reached 30 minutes.

## As CPUs play today: both players get the same pieces

| Matchup | Sent | Cancelled | Landed | Median round | Nothing landed by 3:00 |
| --- | --- | --- | --- | --- | --- |
| Blob vs Blob, Classic | 21.1 → 22.2 | 6.6 → 19.6 | 14.5 → 2.4 | 2:10 → 5:36 | 1 → 100 |
| Blob vs Blob, Modern | 50.4 → 43.4 | 17.6 → 35.7 | 32.7 → 7.4 | 1:27 → 4:38 | 1 → 98 |
| Capsule vs Capsule, Classic | 51.5 → 88.6 | 8.3 → 53.0 | 34.1 → 21.2 | 3:48 → 7:58 | 0 → 100 |
| Capsule vs Capsule, Modern | 67.5 → 111.7 | 12.1 → 69.0 | 47.8 → 22.6 | 2:16 → 6:23 | 0 → 100 |

The last column counts rounds. It includes rounds that ended before 3:00 without anything landing.

Before, an attack cancelled the equal one and still sent something, so the boards soon differed. In the logged round that was followed, one player's attack of 24 sent 3, and the other's equal attack two frames later cancelled those 3. Before, it then sent 2 more. Now nothing is left.

## Different pieces for each player

The same rounds, but the second player's board and CPU come from seed + 1,000,000,000. This shows the rule without the mirroring.

| Matchup | Sent | Cancelled | Landed | Median round | Nothing landed by 3:00 |
| --- | --- | --- | --- | --- | --- |
| Blob vs Blob, Classic | 20.5 → 17.5 | 4.5 → 2.0 | 15.9 → 15.5 | 1:46 → 1:25 | 0 → 0 |
| Blob vs Blob, Modern | 49.4 → 43.8 | 14.7 → 8.9 | 34.5 → 34.5 | 1:17 → 1:18 | 0 → 0 |
| Capsule vs Capsule, Classic | 53.7 → 65.9 | 7.2 → 25.8 | 33.7 → 32.6 | 3:53 → 4:53 | 0 → 0 |
| Capsule vs Capsule, Modern | 67.7 → 79.2 | 12.3 → 29.0 | 47.8 → 42.5 | 1:57 → 2:44 | 0 → 0 |

Here Blob defends less and Capsule more, as the ticket expects.

## Other checks

- **Fusion is unchanged for 3 minutes.** 44 CPU rounds at level 5, seeds 7050000–7050043, over every combination: all events and boards were the same as before in every frame until the first growth (frame 10,860) or the end. 37 of them reached 3:00.
- **Online, before merging #59:** no disagreement in 331 CPU rounds from seed 7060000. 192 were Tetra and Blob over good, average and poor links (`step-4`, 4 rounds per case instead of 20), 128 all Versus games over a poor link (`step-5 --case poor`), and 11 Fusion over a poor link (`step-6 --case poor`).
- Tuning seeds: none, since nothing was tuned. 7000000–7000040 were used to try out the measurement.

- **The branch now has #59 and #60 merged in.** After #59, two of its tests needed a change. One pinned cancelling at full strength. The online test, over two links, counted raised rows only on the guest's board. In its Capsule vs Capsule round the rows now land on the host's, so it counts both. The computers agree as before.
- **`pnpm test:app`** passes with #59 and #60. The round between a Capsule and a Panel CPU had to get another fixed seed (30 → 9), because the old one now lasts longer than the test waits.

## Not run

The balance plan for other matchups or levels, and the CPU level checks. The tables and the 331 online rounds weren't repeated with #59 and #60 merged in.
