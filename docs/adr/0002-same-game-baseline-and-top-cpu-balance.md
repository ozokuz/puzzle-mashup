# 100% same-game baseline and top-CPU-only Versus balance

Previously (#68), Versus balance tuned matchup percentages across CPU levels 3–5, including non-100% same-game percentages (such as 12–15% for Blob vs Blob, 200–240% for Capsule vs Capsule, and 70% for Panel vs Panel) to keep median round lengths within 1–5 minutes. Because lower CPU levels are not equally strong across game modes (#53), a single matchup percentage could not balance all levels at once, and non-100% same-game percentages distorted game modes whose native attack formulas already match their source games.

We decided that every same-game matchup in `DEFAULT_TUNING` defaults to **100%** (while remaining editable in Match Tuning), and cross-game matchup percentages are measured and balanced at the **top CPU level only** (level 6 Insane from #90), Classic-vs-Classic and Modern-vs-Modern, with a 40–60% win-rate target over 200 rounds per matchup and a 5-minute ceiling (`≤ 5:00`, no lower bound).

## Considered Options

- **Continue multi-level percentage-only tuning (#68):** Rejected because CPU strength scales unevenly across game modes (e.g. Tetra gains much more from level 3 to 5 than Capsule), making many matchups impossible to satisfy at every level simultaneously.
- **Self-balance Blob and Panel attack tables to hit a 1-minute floor:** Rejected because Blob's (`POINTS_PER_UNIT = 70`, Tsu/PPT2 chain power) and Panel's (Planet Puzzle League) attack tables are authentic to their source games; fast same-game rounds are acceptable.

## Consequences

- Tetra, Blob, and Panel keep their authentic attack tables untouched at 100%; only CPU play may be improved if a CPU has a clear weakness or bug.
- Capsule's raising and virus-ammunition attack system is original `[Start]` design, so its `[Start]` attack parameters (`capsuleAttack`, `GARBAGE_ROW_UNITS`) may be adjusted if CPU improvements alone cannot keep 100% Capsule vs Capsule within the 5-minute ceiling.
- `pnpm playtest balance` runs and judges only the top CPU level, enforcing `40–60%` wins and `≤ 5:00` median round length. Lower CPU levels are not balanced by matchup percentages.
