# Step 1 report: Tetra for one player, plus the benchmark

2026-12-23. Covers tickets #4, #5 and #6. **The automated playtest passed, and 99 Tetra boards meet both targets in GDD 9.3.**

This shows that step 1 works. It doesn't show that Tetra feels good to play: nobody has played it yet.

## What was built

- A desktop app with title, play, pause, Options and results screens, usable by keyboard or controller.
- Tetra with Classic and Modern rules (GDD 2.1), drawn on one WebGL canvas, with synthesized sounds.
- The headless match that everything later builds on, with save, restore, checksums and replay.
- The playtest runner and the benchmark, both of which later steps reuse.

## How to run it

| Command | Does |
| --- | --- |
| `pnpm install`, then `pnpm start` | Opens the game |
| `pnpm playtest step-1` | Repeats the playtest: about 40 seconds on 8 threads |
| `pnpm benchmark` | Repeats the benchmark: about 30 seconds. Close other programs first. |
| `pnpm benchmark --window` | The same in a real fullscreen window |

## Playtest

2,000 rounds with fixed seeds, 2,152 simulated minutes. None crashed, broke a rule check, differed when replayed or passed 30 simulated minutes. The [full results](playtest.md) list seeds and clears.

| Player | Rounds per preset | Classic, median length | Modern, median length |
| --- | --- | --- | --- |
| Random buttons | 300 | 0:11 | 0:07 |
| Random buttons, with garbage | 300 | 0:10 | 0:07 |
| Script, 12% mistakes | 200 | 1:29 (longest 5:56) | 2:57 (longest 20:15) |
| Script, 3% mistakes, with growing garbage | 200 | 1:01 | 2:47 |

- The garbage comes from the runner, because step 1 has no opponent. It starts at 2 rows every 10 seconds and grows by half a row each time.
- After every frame the runner checks that no piece overlaps a block or leaves the board, no full row remains, Classic shows no Modern extras, and tiles appear and disappear only through locks, clears and garbage.
- **A script that makes no mistakes can outlast the limit alone.** One extra Modern round, seed 1, was still going at 30 minutes. That is expected: nothing presses a lone player until speed and garbage growth (GDD 3.4) arrive with step 2. It isn't part of the plan above.
- Win rates and cancelled garbage need two players, so they start with step 2.
- The scripts drop pieces straight down and never aim for spins. Playtest rounds had almost none, so spins rest on the rule tests.

## Benchmark

Machine: Intel i7-13700H, the reference machine, plugged in. GPU: its integrated Intel Iris Xe, not the NVIDIA one. Half the boards are Classic and half Modern, all still playing at the end of 20 seconds.

| Target | Measured | Result |
| --- | --- | --- |
| 99 boards simulated in under 4 ms per frame | 0.06 ms on average, 99% of frames within 0.25 ms | **Met** |
| 60 fps with 99 boards on screen, 1920 × 1080, no window | 60 fps, no late pictures | **Met** |
| The same, 3072 × 1920 fullscreen window | 60 fps, no late pictures | **Met** |

- **Room left:** drawing takes 3.5 ms (4.3 ms in the window) of the 16.7 ms available, CPU and GPU together.
- **Largest simulation cost:** building what the screen shows takes about 0.5 ms per frame, more than the rules do. The target doesn't count it, and it would still fit.
- **Single slow frames:** the slowest simulated frame took 4.1 ms in one run and 6.8 ms in the other, out of 1,200. The cause wasn't investigated. The app's own worker never took more than 1.2 ms.
- **These are Tetra boards only.** GDD 9.3 asks for mixed boards, which step 5 measures. CPU players' thinking isn't included; that is step 7.

Full results: [without a window](benchmark-headless.md), [in a window](benchmark-window.md).

![One large board and 98 small ones](99-boards.webp)

The large-lobby layout in this picture belongs to the benchmark. The game has no such screen yet.

## Screenshots

Taken by the app tests and inspected against GDD 7 and 8. Everything is readable, and nothing is clipped or overlapping. The desktop tiled this window, so it is tall.

| Title | Classic | Modern | Results |
| --- | --- | --- | --- |
| ![Title](title.webp) | ![Classic](classic-tetra-play.webp) | ![Modern](modern-tetra-notices.webp) | ![Results](results.webp) |

## Gaps settled

All are in the [decision log](../../decision-log.md) and easy to change. These deserve a look first:

1. **Back-to-back has two readings.** GDD 2.1 rewards "consecutive quads or spins", then says minis and other spins "keep the streak going". They now count fully and get the bonus. The other reading is that they only keep the streak alive.
2. **Under 6 units of garbage waits** until it makes a full Tetra row, as #3 settled for now.
3. **No pause after a lock or line clear.** The next piece appears at once, because the GDD lists no delay.
4. **180° kicks** follow a third-party table, since SRS doesn't define them.

## Missing or failing

- Nothing in step 1 is known to fail.
- Windows hasn't been tried. Everything ran on Linux.
- Controllers were tested with a simulated one, not real hardware.
- Sounds were checked for playing, not listened to.

## What to judge by playing

1. Modern: do sideways repeat (10 / 2), the lock delay and hard drop feel right?
2. Classic: is it slow and strict in a good way, with no kicks and 48-frame gravity?
3. Does the instant next piece feel rushed, above all after a quad?
4. Can you follow the clear notices without losing sight of the board?
5. Are the sounds pleasant after ten minutes?
