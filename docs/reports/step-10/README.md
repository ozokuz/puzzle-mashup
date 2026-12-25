# Step 10 report: polish, and the whole game

2026-12-24. Covers tickets #46 to #51.

- **The final playtest passed:** 75,367 rounds and matches from all steps, on fresh seeds. Nothing crashed, broke a rule, replayed differently or disagreed between two computers.
- **Every CPU level beats the one below** in all 208 comparisons.
- **Balance targets are missed in 7 of 20 Versus matchups and 5 of 11 Fusion combinations.** Both are open for you to judge by playing.

**Nobody has played the finished game yet, and online play was only tried on one computer.** What only you can decide, try or judge is in [a short list at the end](#for-you-to-judge-and-decide).

## What was built

- **Profiles** can be exported to a file and imported on another computer (#47).
- **Rooms on the local network** can be found by searching, if the host allows it (#48).
- **Music:** one original track per game, made in code. It gets more intense in danger (#49).
- **Art** for all four games, menus and displays, and a color-blind look as an option (#50).
- **Fusion tuning** (#46): many values tried, and [no change proposed](../fusion-tuning/README.md).
- **Small preferences for Fusion's CPUs,** like those of the other games. The owner decided this on 24 December, and it is final.

## How to run it

| Command | Does |
| --- | --- |
| `pnpm install`, then `pnpm start` | Starts the game |
| `pnpm playtest step-10` | Repeats the playtests of all steps on fresh seeds: about three hours on 4 threads. It can be [played in shares and parts](../../architecture.md#the-last-plan-in-shares) |
| `pnpm test` and `pnpm test:app` | All tests, and those that play the real app |
| `pnpm benchmark --cpus all --lineup mixed` | 99 live CPUs. Close other programs first |

## Playtest of all steps

All earlier plans again, on seeds from 10,000,001 that were never played before: 2,432 cases with 166,881 simulated minutes. The [full results](playtest.md) have every case (4.6 MB). They count 77,164 rounds, because a match has several.

| Share | Rounds and matches | Commit | Result |
| --- | --- | --- | --- |
| Versus | 17,359 | `ad08dd0` | passed |
| Versus balance | 16,000 | `ad08dd0` | passed |
| Swap | 4,652 | `ad08dd0` | passed |
| Rounds with a provisional percentage | 26,716 | `ad08dd0` | passed |
| Fusion | 10,640 | `6f28448` | passed |

**Why two commits?** Fusion's CPUs were changed last. Between the two commits, only their planner, an option in the shared search and the handling of a key pressed right after a swap changed. **507 rounds of the four earlier shares, from 435 cases, were played again on `6f28448`, and all were identical to the last checksum.** After it, only the inspector's explanation of a Fusion CPU's choice and the profile menus changed. No round was played again after that.

**Three rounds went over 30 simulated minutes.** That is listed, but isn't a failure. In all three, a simple script plays Blob alone and gets no garbage. The step 2 report has two of the same kind.

### CPU levels

The closest step is level 2 against 1 in Classic Blob: 63.5% (58.7–68.1%). All others are at 71% or more, where luck would give 50%.

### Versus: 7 matchups miss a target

CPUs of equal level on the same preset. The targets for levels 3–5 are 35–65% of wins together, 20–80% at each level, and a median of 1–5 minutes. Bold misses. The other 13 matchups meet everything. All seven missed in the [balance report](../versus-balance/per-preset/README.md#why-some-matchups-miss) too, which has the reasons.

| Matchup | First one wins | Levels 3 / 4 / 5 | Median |
| --- | --- | --- | --- |
| Classic Tetra vs Capsule | 38.6% | **1** / 31 / **83** | 3:31 |
| Classic Capsule vs Panel | 50.5% | **90** / 58 / **3** | 3:55 |
| Modern Tetra vs Blob | 55.4% | **8** / 62 / **97** | 1:29 |
| Modern Tetra vs Capsule | **66.8%** | **17** / **85** / **99** | 4:53 |
| Modern Tetra vs Panel | 60.8% | 30 / 69 / **83** | 4:45 |
| Modern Blob vs Blob | – | – | **0:50** |
| Modern Blob vs Capsule | 55.6% | 53 / 53 / 61 | **0:50** |

**Four percentages are provisional** until the owner has played: Modern Tetra to Capsule, Modern Blob to Blob, Modern Blob to Capsule, and Classic Capsule to Capsule. If one changes, only the share `open`, the "rounds with a provisional percentage", has to be played again: about an hour on 4 threads.

### Fusion: 5 combinations miss the length

Medians between equal CPUs, levels 3–5 together. The aim is 1–5 minutes.

| Combination | Median | |
| --- | --- | --- |
| Tetra + Blob | 6:34 | **too long** |
| Blob + Capsule | 0:49 | **too short** |
| Blob + Capsule + Panel | 0:43 | **too short** |
| Blob + Panel | 0:41 | **too short** |
| Capsule + Panel | 0:38 | **too short** |
| Tetra + Panel | 4:02 | met |
| Tetra + Blob + Panel | 2:18 | met |
| Tetra + Blob + Capsule | 2:06 | met |
| Tetra + Capsule | 1:52 | met |
| Tetra + Capsule + Panel | 1:50 | met |
| All four | 1:34 | met |

## Speed

**60 pictures a second with 99 boards, in every kind of match and at every CPU level.** All 20 runs met both targets. They were measured in the real app on `f986cf5`, after which only the profile menus changed, for 12 seconds each:

| 99 live CPUs | Rules of a frame, 99% within (target 4 ms) | Everything in a frame, mean / 99% within / longest | Frames missed |
| --- | --- | --- | --- |
| All four games, level 1 | 1.2 ms | 1.8 / 3.0 / 5.1 ms | 0 of 720 |
| All four games, level 3 | 1.4 ms | 2.3 / 3.5 / 3.9 ms | 0 of 720 |
| All four games, level 5 | 1.8 ms | 2.7 / 4.9 / 7.1 ms | 0 of 720 |
| Every Fusion combination, level 1 | 2.1 ms | 4.2 / 5.8 / 7.5 ms | 0 of 720 |
| Every Fusion combination, level 3 | 2.1 ms | 4.0 / 6.0 / 7.6 ms | 0 of 720 |
| Every Fusion combination, level 5 | 2.4 ms | 4.3 / 7.5 / 8.9 ms | 0 of 720 |
| Swap, level 1 | 1.8 ms | 2.6 / 4.4 / 9.0 ms | 0 of 720 |
| Swap, level 3 | 1.8 ms | 2.5 / 4.1 / 7.4 ms | 0 of 720 |
| Swap, level 5 | 2.1 ms | 2.8 / 5.3 / 9.6 ms | 0 of 720 |

- **A frame has 16.7 ms.** Everything here includes the CPUs' part on the game's own thread. They think on other threads, and no search came too late.
- **One picture came late in all 20 runs,** in Swap with level 5: 33 ms instead of 17.
- **Levels 2, 4 and mixed, and two recorded rounds,** met the targets too, with no frame missed.
- **The step 7 report has lower times for the rules** because it lists them measured alone, outside the app. That way they are 0.3 to 1.6 ms here.

**Conditions:** the reference machine on 24 December, 14:00 to 14:08, at 1920 × 1080 on its real graphics chip, in a hidden window. The game wasn't open elsewhere. Discord, Bitwarden and T3 Code were. The load was 0.2 at the start and at most 2.0 between runs, and at least 7.3 GB of memory was available.

## The real app

Each match type is played from the setup to the results by app tests, on one computer and between two copies of the app:

| | On one computer | Online |
| --- | --- | --- |
| **Versus** | `localVersus`, `localMany`, `placement`, `cpu`, `ninetyNine` | `online`, `onlineMany`, `onlineCpus`, `onlineSpectators`, `onlineLoss`, `onlineKick`, `capsuleVsPanel` |
| **Swap** | `swap`: keyboard, controller, 4, 8 and 99 players | `swapOnline`: different games, results, and a spectator |
| **Fusion** | `fusion`: keyboard, controller, shifters, fillers; `fusionCpu` | `fusionOnline`: different games, a shifter, a raise, a panel swap, results. New in this step |

All are in `tests/app/`. Two things are only tested without the app's window: a Fusion or Swap match online in which a connection breaks, and Fusion online with spectators. For Fusion, only the playtest does it.

**Everything passed on `f986cf5`:** type checking, 2,868 headless tests and 93 app tests, none skipped. Two small fixes to profiles came later, each with a test. The numbers for the last commit are in pull request #81.

## Art

All of it is drawn in code. The choices and their reasons are in the [decision log](../../decision-log.md) under "Issue 50". How to replace any of it is in [architecture.md](../../architecture.md).

### Two looks

The owner asked for the familiar pieces on 24 December. They are the default again, drawn by the same code as before #50. **"Color-blind look" in Options** switches all pieces to this ticket's drawings, at once and also during a round. Frames, board tints and the logo are the same in both.

**[off-and-on.webp](off-and-on.webp)** shows both: off on the left, on on the right.

**To weigh before a public release:** the default brings back drawings that this ticket had replaced for being close to the original games: Blob's round bodies with large eyes, Panel's heart, triangle, diamond, star and circle, and Tetra's well-known colors.

Every other picture below shows the color-blind look.

### Look at these first

1. [before-and-after.webp](before-and-after.webp): title, Tetra, Blob, Capsule, Panel and Fusion, old on the left, new on the right
2. [mixed.webp](mixed.webp): all games in one match. Can you name each at a glance?
3. [99-players.webp](99-players.webp): the smallest boards. The smallest stacks are only outlines.
4. [all-tiles.webp](all-tiles.webp): every tile from 48 to 3 pixels, and [the same without green cones](all-tiles-without-green-cones.webp), a common kind of color blindness

Then one by one: [title](title.webp), [Tetra](tetra.webp), [Blob](blob.webp), [Capsule](capsule.webp), [Panel](panel.webp), [clear notices](notices.webp), [Fusion](fusion.webp), [Swap just before a swap](swap.webp), [targets and attackers](targets.webp), [match setup](lobby.webp).

### Colors, measured

Smallest difference (CIEDE2000) between any two colors that must be told apart, for normal sight and three kinds of color blindness. With normal sight alone, the familiar look is over 13.5 too.

| What | Familiar look | Color-blind look |
| --- | --- | --- |
| Tetra's pieces | 0.7 | over 13.5 |
| What matches in the other games | 2.3 (Blob) | over 13.5 |
| Frames of the games, the same in both looks | over 17 | over 17 |
| Tiles of 4 to 9 pixels, all pixels mixed | not measured | 8 or more |

From 10 pixels on, signs also tell colors apart. There, mixing all pixels of a tile isn't what the eye does, and by that measure Blob and Panel come as close as 3 to 5.

## Gaps settled

All are in the [decision log](../../decision-log.md), under tickets 47 to 51. These deserve a look first:

1. **Inputs you never changed aren't in an exported profile.** They follow the game's defaults.
2. **Rooms are called "Room" and three digits,** so that no personal name is sent around.
3. **Danger in the music** starts at 50% of the board's height and is full at 90%. The volume starts at 6 of 10, and menus have no music.
4. **The color-blind look is saved in the profile.** The screen follows the profile of player 1.
5. **Each game's board has its own tint and frame,** in both looks.

## Missing or failing

- **Not tried in any step: several real computers, a LAN, a VPN or Windows.** Online play ran over simulated connections, or between copies of the app on one computer.
- **Not tried by hand:** real controllers, and the system's own file window for profiles. Tests stand in for both.
- **Nobody has judged how the music and sounds sound.** Tests only check that they play, loop and follow the danger.
- **The familiar look doesn't meet two points of ticket #50,** which only the color-blind look does: its colors aren't easy to tell apart with color blindness, and some of its shapes are close to the original games.
- **The missed targets above:** 7 Versus matchups and 5 Fusion combinations. Different presets against each other aren't balanced at all.
- **Blob rarely wins with three or more players** as long as everybody targets by Even. See the [step 7 report](../step-7/README.md#games-against-each-other).
- CPUs always target by Even, don't look at other boards, and don't plan for swaps in Swap.
- When somebody leaves during a match, the others get no message.
- The host can't kick a lost player between rounds, only once the next round has paused. A single spectator can't be put out at all.
- With 98 guests, the host needs about 20 Mbit/s of upload.
- Connections aren't encrypted. A VPN such as Tailscale encrypts its own traffic.

## For you to judge and decide

Questions you have already answered are left out.

### Decide

| # | Question | Now | Otherwise |
| --- | --- | --- | --- |
| 1 | **Keep the four provisional percentages?** Modern Tetra to Capsule, Modern Blob to Blob, Modern Blob to Capsule, Classic Capsule to Capsule | 25%, 12%, 33%, 240% | 20%, 10%, 20% (with 75% back), 200%. [What each does](../versus-balance/per-preset/README.md#what-you-can-choose) |
| 2 | **Is the length of Fusion rounds fine?** Four combinations without Tetra are short, and Tetra + Blob is long | As above | Something else that removes grey garbage without Tetra (open in GDD 11), or a [smaller chain bonus](../fusion-tuning/README.md), which makes others too long |
| 3 | **How many viruses does a Fusion board start with?** (GDD 11) | 4, one of each color | Any number |
| 4 | **What does raising do in Fusion without Capsule?** (GDD 11) | Nothing | For example a row of loose pieces |
| 5 | **Before a public release: is the default look too close to the original games?** | The familiar look is the default, the color-blind look an option | The color-blind look as default, or a third look |
| 6 | **Does Even count garbage before or after the percentages?** | After, so Blob draws more attacks and rarely wins among several | Before |
| 7 | **Small rules:** does the clear that starts a swap combo send 25% more, and do minis and other spins in Tetra get the back-to-back bonus? | Yes to both | Only from the next clear on. They only keep the streak alive |
| 8 | **Rooms:** can a host put out a spectator or name the room, and are the others told when somebody leaves mid-match? | No | Yes |

Changing 2, 3 or 4 means playing the Fusion share again, about an hour on 4 threads. Smaller choices are in the [decision log](../../decision-log.md), marked **provisional**.

### Try, because no test could

1. **Two computers on your network:** does searching find the room, does joining work, and does the firewall ask first? Then over your VPN.
2. **Pull the cable** during a match. Are the pause and coming back clear?
3. **The real file window:** export and import a profile.
4. **Real controllers,** two at once.
5. **Windows,** if somebody will play there.

### Judge by playing

1. **Is it fun?** Versus, 3 to 8 people, Swap and Fusion. For the last two, start with Tetra and Blob.
2. **Versus:** start with Modern Tetra vs Capsule, Modern Blob vs Blob, Modern Blob vs Capsule and Classic Capsule vs Capsule, which answer question 1. Do the other matchups that miss a target feel unfair to people too?
3. **Fusion rounds:** are those without Tetra too short, and is Tetra + Blob too long?
4. **Fusion:** can you follow sinking, rain and the shared chain?
5. **Swap:** how long should a turn be? Try 10, 30 and 60 seconds.
6. **CPUs:** is level 3 a fair default, and can a beginner beat level 1?
7. **Controls:** does each game feel right, and does your own board feel the same online?
8. **Garbage:** do you notice it in time to answer it?
9. **Music and sounds** for ten minutes: pleasant? Do you notice danger by ear?
10. **Looks:** can you name each game at a glance, also among 99 small boards? Try both looks.

The reports of steps 1 to 9 have more detailed questions under "What to judge by playing".
