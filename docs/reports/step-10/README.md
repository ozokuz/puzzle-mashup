# Step 10 report: polish, and the whole game

2026-12-24. Covers tickets #46 to #51. **Draft: the final playtest, benchmark and full test runs haven't been made yet.** They are marked "not run yet" below.

**Nobody has played the finished game yet, and online play was only tried on one computer.** Everything that only you can judge or decide, from all ten steps, is in [one list at the end](#for-you-to-judge-and-decide).

## What was built

- **Profiles** can be exported to a file and imported on another computer (#47).
- **Rooms on the local network** can be found by searching, if the host allows it (#48).
- **Music:** one original track per game, made in code. It gets more intense in danger (#49).
- **Art** for all four games, menus and displays, and a color-blind look as an option (#50).
- **Fusion tuning** is a proposal of its own for you to approve or reject (#46). Not finished yet.

## How to run it

| Command | Does |
| --- | --- |
| `pnpm install`, then `pnpm start` | Starts the game |
| `pnpm playtest step-10` | Repeats the playtests of all steps on fresh seeds: about five hours on 4 threads. It can be [played in shares and parts](../../architecture.md#the-last-plan-in-shares) |
| `pnpm test` and `pnpm test:app` | All tests, and those that play the real app |
| `pnpm benchmark --cpus all --lineup mixed` | 99 live CPUs. Close other programs first |

## Playtest of all steps

**Not run yet.** The plan has 75,367 rounds from all earlier plans, on seeds from 10,000,001 that were never played before. All of it has to run on one commit of the final code.

| Share | Rounds | Result |
| --- | --- | --- |
| Versus | 17,359 | not run yet |
| Versus balance | 16,000 | not run yet |
| Swap | 4,652 | not run yet |
| Fusion | 10,640 | not run yet |
| Rounds with a provisional percentage | 26,716 | not run yet |

## Speed

**Not run yet on the final code.** These are the last measurements on the reference machine with a real GPU, at 1920 × 1080 and little else running:

| 99 players | Rules of a frame, 99% within (target 4 ms) | Pictures a second (target 60) | Commit |
| --- | --- | --- | --- |
| Recorded round, all four games | 0.28 ms | 60, none late | `ef45db6` |
| Recorded round, Swap | 0.34 ms | 60, none late | `ef45db6` |
| Live CPUs of level 5, Swap | 0.64 ms | 60, none late, no frame missed | `07b88ad` |

The [step 7 report](../step-7/README.md#99-live-cpu-players) has live CPUs in Versus and Fusion. Both commits are older than the switch between the two looks, but have this ticket's art.

## The real app

Each match type is played from the setup to the results by app tests, on one computer and between two copies of the app:

| | On one computer | Online |
| --- | --- | --- |
| **Versus** | `localVersus`, `localMany`, `placement`, `cpu`, `ninetyNine` | `online`, `onlineMany`, `onlineCpus`, `onlineSpectators`, `onlineLoss`, `onlineKick`, `capsuleVsPanel` |
| **Swap** | `swap`: keyboard, controller, 4, 8 and 99 players | `swapOnline`: different games, results, and a spectator |
| **Fusion** | `fusion`: keyboard, controller, shifters, fillers; `fusionCpu` | `fusionOnline`: different games, a shifter, a raise, a panel swap, results. New in this step |

All are in `tests/app/`. Two things are only tested without the app's window: a Fusion or Swap match online in which a connection breaks, and Fusion online with spectators. For Fusion, only the playtest does it.

**The full suites are not run yet on the final code.**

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
- **Fusion rounds are too long or too short in 5 of 11 combinations** between CPUs. That is what #46 is about.
- **Some Versus matchups still miss a target.** The [balance report](../versus-balance/README.md) lists them. Different presets against each other aren't balanced at all.
- **Blob rarely wins with three or more players** as long as everybody targets by Even. See the [step 7 report](../step-7/README.md#games-against-each-other).
- CPUs always target by Even, don't look at other boards, and don't plan for swaps in Swap.
- **Tetra's yellow icon almost disappears on the selected row** of the match setup, which is yellow too. Seen in the familiar look; the other one wasn't checked.
- When somebody leaves during a match, the others get no message.
- The host can't kick a lost player between rounds, only once the next round has paused. A single spectator can't be put out at all.
- With 98 guests, the host needs about 20 Mbit/s of upload.
- Connections aren't encrypted. A VPN such as Tailscale encrypts its own traffic.

## For you to judge and decide

This is the whole list over all steps. Questions you have already answered are left out.

### Decide

| # | Question | Now | Otherwise | Cost |
| --- | --- | --- | --- | --- |
| 1 | **Four percentages: keep them after playing?** Modern Tetra to Capsule, Modern Blob to Blob and to Capsule, Classic Capsule to Capsule | 25%, 12%, 33%, 240% | 20%, 10%, 20% (with 75% back), 200%. [What each does](../versus-balance/README.md) | Small, but their rounds have to be played again |
| 2 | **Should Fusion's CPUs have small preferences of their own,** like those of other games? | Waits for your word, and isn't in this version | Without them, equal CPUs mirror each other and rounds get longer | Small, but Fusion's rounds and #46 have to be played again |
| 3 | **Fusion's tuning** (#46) | Not finished yet | Approve or reject the proposal | – |
| 4 | **How many viruses does a Fusion board start with?** (GDD 11) | 4, one of each color | Any number | Small, then Fusion's rounds again |
| 5 | **What does raising do in Fusion without Capsule?** (GDD 11) | Nothing | For example a row of loose pieces | Medium |
| 6 | **What else removes grey garbage in Fusion without Tetra?** (GDD 11) | Nothing, only a clear beside it. These rounds are too short | For example a clear of a certain size | Medium |
| 7 | **Does Even count garbage before or after the percentages?** | After. Blob players therefore draw more attacks | Before | Small, then about 70 minutes of rounds |
| 8 | **Before a public release: is the familiar look too close to the original games?** | It is the default | The color-blind look as default, or a third look | Small, or a new set of drawings |
| 9 | **Does the clear that starts a swap combo already send 25% more?** | Yes | Only from the next clear on | Small |
| 10 | **Do minis and other spins in Tetra get the back-to-back bonus?** | Yes, in full | They only keep the streak alive | Small |
| 11 | **Can a host put out a single spectator, or name the room?** | No | Yes | Small to medium |
| 12 | **Should the others be told when somebody leaves mid-match?** | No message | A short message | Small |

Smaller choices are in the [decision log](../../decision-log.md), marked **provisional**.

### Try first, because no test could

1. **Two or more computers** on your network, then over your VPN. Does joining work, and does the firewall ask first? Does searching for rooms find them?
2. **Pull the cable** with several people in the room. Are the pause, the countdown and coming back clear to everyone?
3. **Windows,** if somebody will play there.
4. **Real controllers,** two at once.
5. **Export and import a profile** through the real file window, with the keyboard alone.
6. **Music and sounds** for ten minutes: pleasant? Do you notice danger by ear, and is it easy to hear which game is on?

### Judge by playing

**Tetra**

1. Do sideways movement, the lock delay and hard drop feel right on Modern?
2. Is Classic slow and strict in a good way?
3. Does the next piece, which comes at once, feel rushed after a quad?

**Blob**

4. Blob vs Blob: is a chain worth building, does the first long one end every round, and are 50 seconds on Modern too short?
5. Is it fine that Modern nearly always beats Classic?

**Capsule and Panel**

6. Capsule vs Capsule: is it still too much garbage, and are rounds too long?
7. Is raising in Capsule worth using, and is one second between raises right?
8. Can you build chains in Panel by hand? Are the clear and swap times right, and the garbage blocks a good size?

**Different games against each other**

9. Tetra vs Blob: can Tetra survive a chain of 4 or 5 and hit back? On Modern, does Tetra's opening bury Blob first?
10. Modern Tetra vs Capsule: do Tetra's attacks still feel like anything at 25%, and does it still win too often?
11. Blob vs Capsule on Modern: are 51 seconds too short?
12. Classic Blob vs Panel: do Panel's attacks feel like anything at 10%?
13. Capsule vs Panel: does one Capsule clear hit Panel too hard?
14. Classic Tetra vs Panel: does Tetra hit too hard at 120%?
15. Does Tetra get stronger with skill as much for you as for CPUs?

**CPUs**

16. Is level 3 a fair default in every game and in Fusion, and can a beginner beat level 1?
17. Is the jump from level 2 to 3 too large?
18. Do CPUs feel human enough?

**Garbage and the screen**

19. Do you notice waiting garbage in time to answer it?
20. Can you follow the clear notices without losing sight of the board?
21. Two people on one keyboard: comfortable, or do hands collide?

**Online**

22. Does your own board feel the same as offline, and is the delay of the others bothersome?
23. On a slow connection, can you still answer garbage in time?
24. Are 5 and 10 seconds the right waits when a connection is lost?

**Three and more players**

25. Is it fun with 3 to 8 people?
26. Can you follow who attacks you, and does choosing a target change how you play?
27. Boards that grow and shrink with the targets: helpful or restless?
28. Do the points feel fair with 4, 8 and many players, and are 4 seconds of standings right?
29. Is watching enough when you are out early?
30. Does your own play still matter among 99?

**Swap**

31. Is it fun, and does it stay fun with four games? Start with Tetra and Blob.
32. How long should a turn be? Try 10, 30 and 60 seconds.
33. Does the warning come early enough, and do you find your way back into a board?
34. Can you plan a swap combo, and are 5 seconds enough for a slower game?
35. Is it clear why garbage changes size at a swap?
36. Losing right at a swap because the board was blocked: fair or annoying?
37. Do you press the wrong keys when the game changes?
38. Are the other boards beside yours large enough to plan with?

**Fusion**

39. Is it fun? Start with Tetra + Blob, the closest to the original.
40. Does it get better with three or four games, or a mess?
41. Can you follow sinking and rain, and plan with them?
42. Is half a second enough to extend the shared chain?
43. Is the swap meter long enough to be useful?
44. Shifters and fillers: do you change shifters in time, do fillers help, and is 1 in 10 right?
45. Viruses block full lines: interesting or annoying?
46. Are rounds without Tetra too short for people too?

**Look**

47. Can you name each game at a glance, also among 99 small boards?
48. Do the frames and tints of the boards help or distract?
