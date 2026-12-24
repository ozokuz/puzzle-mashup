# Issue 67: percentages per rule preset

**With equal values for both presets, nothing changed.** 150 of 150 CPU rounds had the same events and board checksums in every frame as before.

- **Before** is `24e5544`, the integration branch without this ticket.
- **Method:** the new version's CPUs played, and both versions got the same buttons on every frame. All events and the match checksum were compared after each one. Level 3, seeds 6750000–6750149, one round per case, stopped at 3:30 of play.
- **Cases:** all 64 ordered pairings of the eight games and presets, and all 11 Fusion combinations. Each was played with the default tuning and with a host's own percentages (Fusion at 130%).

| Rounds | Same | With mixed presets | Fusion | Longer than 3:01 | Attacks sent |
| --- | --- | --- | --- | --- | --- |
| 150 | 150 | 64 | 22 | 63 | 4,820 |

After 3:00 the growth of GDD 3.4 counts too, so 63 rounds cover that.

No percentage was tuned, so there are no tuning seeds. Earlier tries of this script, which were stopped before giving a result, used seeds from 6750000 as well.

## Not run

- Rounds past 3:30 and CPU levels other than 3 in the comparison.
- The playtest plans. No rule, default or CPU changed.
