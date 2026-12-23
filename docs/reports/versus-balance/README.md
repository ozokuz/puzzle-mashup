# Versus balance report

Work in progress for #24 and the balance part of #25.

## The chain rule: how it is judged

Written before any round with the rule was played.

**Compared:** today's rule and the chain rule, with all other values as today. Every same-preset matchup with Blob or Panel in it, CPU levels 3–5, 40 rounds per level and preset, half in each seat order. Seeds 310001–310040 for both.

**A chance to answer** is one placement of the defender (one swap in Panel) that is finished while garbage from the attack is waiting and hasn't landed. Only attacks count that come from a chain of two or more links.

| Measure | What it says |
| --- | --- |
| A. Placements before the first hit | Per chain: from the frame its first garbage shows until any of it lands. Chains of which nothing lands are left out |
| B. Placements per unit | Per unit that lands: from the frame that unit shows until it lands. The last links send the most, so this asks about the bulk of a chain |
| C. Share cancelled | Of a chain's units that reach the defender, how many the defender cancels |

**Adopt the rule if all of this holds** for chains by Blob, over all four defenders and both presets, with 95% intervals from resampling whole rounds:

1. A rises by at least one placement and B by at least half of one, and neither pair of intervals overlaps.
2. A isn't clearly lower for any single defender.
3. C isn't clearly lower.

Panel's chains are reported separately. Wins and lengths are reported, but don't decide this.

## The final run, fixed beforehand

- **Balance:** `pnpm playtest balance`, 200 rounds per matchup, preset and level, so 600 over levels 3–5. Different games play half in each seat order. Seeds 700001–700200.
- **CPU levels:** `pnpm playtest step-5 --case ", level " --seed 800001`, with that plan's rounds. Seeds 800001–800100.

Neither range was played before this was committed. There is one attempt with these values, whatever it shows.
