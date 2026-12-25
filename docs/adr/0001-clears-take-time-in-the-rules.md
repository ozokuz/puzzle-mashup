---
status: accepted
---

# Clears take time in the rules, not only in the picture

Clears were too quick to see: Tetra removed rows on the lock frame, and Blob and Capsule had 18 to 24 frames for falling, landing and flashing together. We could have animated over a board that had already moved on, as Fusion's crush and rain do. Instead we lengthen the clear delay in the rules, because in the prototypes a purely visual flash either lasted too short to read or showed a stack that no longer matched where the next piece could go.

## Considered options

- **Visual only.** It keeps the pace, the balance and old replays. But Blob would have about 9 frames for its flashes after a fall of 5 rows, and Tetra would show the old stack while the next piece already falls through it.
- **A delay in the rules (chosen).** Tetra stops for 20 frames per clear. Blob takes 42 before each pop, and Capsule 36 before later links and clears made by garbage. A wait without a clear stays as it was.

Fusion keeps its waits and has shorter flashes instead, so its shared chain isn't touched. Panel already had a clear delay.

## Consequences

- Clear delays are part of the simulation. No setting may change them, so "Effects: Reduced" changes only how they look.
- Tuning a delay later means raising `RULES_VERSION` and `PROTOCOL_VERSION`: older replays can't be watched, and different versions can't play together.
- Chains and combos take longer, which moves the balance between games. Matchup percentages are measured again in #93.
- Everything else that moves, such as falling, springs, trails and shake, still only follows what the rules have done.
