# Step 7 report: 3 to 99 players

2026-12-24. Covers tickets #28 to #37. **Finished, except that four percentages may still change.** What depends on them is marked provisional.

**Nobody has played this step yet, and online play was only tried on one computer.**

## What was built

- Rounds and matches with up to 99 players: people here, CPUs and guests in any mix.
- Targeting (GDD 5.2): four strategies or one opponent, by keyboard, controller or mouse.
- Placement scoring (GDD 5.3) with both point schedules, a round limit or a target score, and tiebreaks or a shared win.
- A layout for many boards: yours stay large, and whoever you target or who attacks you grows.
- Online rooms with several guests, each with one or more players.
- A lost connection pauses the round, and the player can come back to it. The host can kick them, or choose to eliminate lost players instead.
- Spectators, and joining while a match is on.
- 99 CPU players on one computer, thinking on several threads.

## How to run it

| Command | Does |
| --- | --- |
| `pnpm install`, then `pnpm start` | "Host", then add players and CPUs. "CPU players" adds many at once, and "Guests" opens the room |
| `pnpm playtest step-7 --workers 4` | Repeats the playtest: about 70 minutes on 4 threads. It can also be [played in parts](../../architecture.md#playing-a-plan-in-parts) |
| `pnpm test:app` | Plays the real app, with several copies of it online |
| `pnpm benchmark --cpus all --lineup mixed` | 99 live CPUs. Close other programs first |

To try online play on one computer, start the game several times and join `127.0.0.1`.

## Playtest

**One match in 3,886 failed, and its bug is fixed.** The record has 3,886 rounds and matches on fixed seeds from 7,000,001, 15,281 simulated minutes. Nothing crashed, no replay differed, and no round lasted 30 minutes: the longest took 16:29. After the fix the failed match ends as it should. See [Bugs found](#bugs-found). The [full results](playtest.md) have every case.

| | Players | Played | Median round | Longest |
| --- | --- | --- | --- | --- |
| Rounds between CPUs | 3 | 326 | 3:59 | 11:03 |
| | 4 | 1,526 | 5:28 | 11:55 |
| | 8 | 554 | 6:21 | 12:12 |
| | 99 | 30 | 11:13 | 16:29 |
| Whole matches on one computer | 3 to 99 | 720 | 0:11 | 6:06 |
| Online matches | 3 to 8 | 108 | 1:33 | 9:50 |
| | 99 | 2 | 9:20 | 9:20 |
| Random buttons | 3 to 99 | 620 | 0:11 | 1:01 |

"Rounds between CPUs" includes those where everybody picks targets at random or attacks one opponent all the time. Whole matches are short because most of them press random buttons.

After every frame a checker of its own counts garbage and targets, so that each attack lands once and at a player who is still in. After every round it counts places, points, standings and tiebreaks again. Every round is also replayed from its inputs.

### Which part ran on which code

| Part | Commit | Why |
| --- | --- | --- |
| 3,462 rounds without a level 4 or 5 CPU at Tetra | `f59a69e` | Final percentages |
| 314 rounds with one | `2fa01e4` | Those CPUs were fixed in between |
| All 110 online matches | `7e9c80e` | Played again after the bug was fixed |

- **The Tetra fix changed nothing else.** I played one round of 49 other cases again on `2fa01e4`, of every size. All were identical.
- **The bug fix changed only the match that had failed.** The other 109 online matches came out exactly as recorded before it, and no other recorded match has such a tie.
- To repeat everything on one commit: `pnpm playtest step-7 --workers 4`.

**Provisional:** the owner may still change four percentages after playing: Modern Tetra to Capsule, Modern Blob to Blob, Modern Blob to Capsule, and Classic Capsule to Capsule. That touches 131 of the 346 cases, among them most rounds with several Versus games. Modern and Classic results below are therefore provisional. Fusion isn't affected.

### Targeting strategies

Equal level 3 CPUs, a quarter of them on each strategy, with 4, 8 and 99 players. With 4 and 8 everyone has the same game, and with 99 each strategy gets every game equally often. 1,312 rounds:

| Strategy | Rounds won (95% range) | Chance | Mean position (95% range) |
| --- | --- | --- | --- |
| Eliminations | 32% (30–35) | 25% | 61 (59–62) |
| Payback | 28% (26–30) | 25% | 53 (52–55) |
| Random | 19% (17–21) | 25% | 44 (42–45) |
| Even | 21% (19–24) | 25% | 42 (40–44) |

100 is always first, 50 is chance and 0 is always last.

- **Eliminations is the best choice,** probably because finishing off whoever is closest to the top gets rid of attackers. Payback comes second.
- **Even, the default, is among the weakest.** It spreads its garbage, so it finishes nobody off.
- **More players make a larger difference.** With 8 players of one game, Even wins 8–15% of the rounds and Eliminations 33–43%. With 4 players it is 20–28% and 28–35%.

### Games against each other

Equal CPUs at one level, each with another game, with 3 to 99 players. 343 rounds per preset in Versus and 94 in Fusion:

| Versus, provisional | Modern: won | Modern: position | Classic: won | Classic: position |
| --- | --- | --- | --- | --- |
| Tetra | 47% (42–52) | 64 (60–68) | 29% (24–34) | 57 (54–61) |
| Blob | 5% (3–7) | 14 (11–16) | 2% (1–4) | 13 (11–15) |
| Capsule | 26% (21–31) | 55 (52–58) | 58% (53–63) | 76 (73–79) |
| Panel | 30% (25–35) | 68 (65–70) | 19% (15–23) | 54 (51–57) |

Chance is 27% rather than 25%, because the rounds with 3 players count too.

| Fusion | Won, chance 20% | Position |
| --- | --- | --- |
| Blob + Panel | 49% (39–59) | 75 (69–81) |
| Tetra + Blob | 17% (11–26) | 72 (68–77) |
| Tetra + Panel | 32% (23–42) | 68 (61–74) |
| Tetra + Blob + Panel | 26% (18–35) | 67 (61–72) |
| Blob + Capsule + Panel | 33% (24–43) | 66 (60–72) |
| Capsule + Panel | 27% (19–36) | 57 (50–63) |
| Tetra + Blob + Capsule + Panel | 10% (5–17) | 43 (37–49) |
| Blob + Capsule | 13% (8–21) | 40 (33–46) |
| Tetra + Capsule + Panel | 7% (4–15) | 32 (26–38) |
| Tetra + Blob + Capsule | 2% (1–7) | 26 (20–31) |
| Tetra + Capsule | 0% (0–4) | 6 (3–9) |

**The winner depends on the level.** With 4 players, Capsule wins most rounds at levels 1 and 2, and Tetra at level 5: 78% on Classic and 73% on Modern. In Fusion, Tetra + Capsule won none of its 94 rounds.

**Blob almost never wins among several, and Even is the main reason.** Every CPU aims by Even. The matchup percentages give Blob less garbage for the same attack, but Even counts garbage *after* the percentages. So it aims at Blob until Blob has received as much as everyone else, which undoes the discount. I checked that with 40 rounds in each of these settings, with 8 players at level 3 on seeds outside the record:

| Blob players | Everyone on Even | Everyone on Random |
| --- | --- | --- |
| Modern: rounds won, position | 0 of 40, 14 (11–16) | 10 of 40, 44 (36–51) |
| Classic: rounds won, position | 0 of 40, 13 (10–15) | 15 of 40, 52 (45–59) |

**For you to decide:** if Even counted garbage *before* the percentages, the attacks would be shared out equally, and the percentages would work as they do between two players. GDD 5.2 says "has received the least garbage", which can be read either way. Nothing was changed.

### Matches and online play

- **830 whole matches,** the online ones included: First to 2 wins, and Placement with both point schedules, ended by rounds or by points, with a tiebreak or a shared win. Five of their 2,479 rounds were tiebreaks.
- **110 online matches** with 2 to 4 guests on simulated good, average and poor connections. In every round the plan tries to make everything happen: silence, a pause, a spectator, someone joining late, a short break, a pulled cable, a long break, a kick and a player leaving. Each happened 96 to 212 times, and all computers agreed on every board and result.

## Bandwidth

Measured at one guest over the first 60 seconds of a round on simulated links, headers included. Level 5 CPUs pressed the buttons for everyone, which is more than people press. The host's upload is that guest's traffic times the number of guests, as if everyone had their own computer.

| Room | A guest gets | In its worst second | A guest sends | The host sends to all |
| --- | --- | --- | --- | --- |
| 8 players | 9.5 kB/s, 60 messages/s | 9.9 kB | 7.4 kB/s | 66.4 kB/s (0.5 Mbit/s) |
| 99 players | 25.1 kB/s, 15 messages/s | 29.4 kB | 1.2 kB/s | 2,464 kB/s (19.7 Mbit/s) |

**A full room of 98 guests needs about 20 Mbit/s of upload from the host,** more than many home connections have. CPU players run on the host's computer, but guests still get their boards.

At the end all 8 and 77 of 99 players were still in. Measured on commit `2fa01e4`.

## 99 live CPU players

**60 pictures a second with 99 CPUs at every level, in Versus and in Fusion.** The rounds were measured in the real app at 1920 × 1080 on this computer, for 12 seconds each, with little else running:

| 99 CPUs | Rules of a frame, 99% within | Everything in a frame, mean / 99% within / longest | Frames missed |
| --- | --- | --- | --- |
| All four games, level 1 | 0.5 ms | 2.2 / 3.5 / 4.1 ms | 0 of 720 |
| All four games, level 3 | 0.3 ms | 2.0 / 3.2 / 3.6 ms | 0 of 720 |
| All four games, level 5 | 0.6 ms | 2.6 / 4.8 / 5.7 ms | 0 of 720 |
| Every Fusion combination, level 1 | 0.8 ms | 4.2 / 6.1 / 7.1 ms | 0 of 720 |
| Every Fusion combination, level 3 | 1.3 ms | 4.0 / 6.4 / 7.5 ms | 0 of 720 |
| Every Fusion combination, level 5 | 1.5 ms | 4.3 / 7.8 / 10.6 ms | 1 of 720 |

The target for the rules is 4 ms, and a frame has 16.7 ms. Everything here includes the CPUs' part on the game's own thread. They think on other threads, and no search came too late. Level 4 in Fusion also missed one frame, so once in 12 seconds one picture can be shown twice there.

Measured on commit `ef45db6`, which also has steps 8 and 9, and on which Tetra CPUs of level 4 and 5 still lacked their last fix. The fix changes what they choose at the edge of losing. It was not measured again.

## The real app

The app tests played this through the real windows, and I looked at the pictures at 1280 × 800 and 960 × 600: nothing overlaps or is cut off.

| | |
| --- | --- |
| ![The lobby with several players](lobby.webp) The lobby | ![Adding CPU players](cpu-players.webp) Adding many CPUs at once |
| ![Eight boards](eight-players.webp) Eight players | ![99 boards](99-players.webp) 99 players |
| ![The attackers' boards have grown](attackers.webp) Boards of attackers grow | ![Standings after a round](standings.webp) Standings between rounds |
| ![The round waits for a lost player](lost-connection.webp) A lost connection | ![Countdown before the round goes on](countdown.webp) The countdown after it |
| ![A spectator's view](spectator.webp) A spectator | |

## Bugs found

**A match could go on forever, now fixed.** It took three things at once: the host eliminates lost players instead of pausing, the match ends in a tie, and all tied players have lost their connection. Every tiebreak round then ended at once in the same tie. After 1,000 rounds the guests refused the next one, and everybody was put out of the room.

Now three such rounds in a row end the match, and those players share the win. That leaves them time to come back. The rule is provisional, because the GDD doesn't cover it.

**Reported to #58:** none from this playtest. The Tetra CPU bug at levels 4 and 5 was found there.

The playtest had mistakes of its own, which are fixed too. One of them took garbage that nobody sent for an attack, another expected the wrong players in a round that is over as soon as it begins.

## Gaps settled

Everything is in the [decision log](../../decision-log.md), with those that wait for your word marked provisional. These deserve a look first:

1. **Even counts garbage after the matchup percentages.** Blob players, who receive less for the same attack, therefore draw more attacks. [The playtest](#games-against-each-other) shows that this costs them places.
2. **An "attacker" is an opponent whose garbage waits for you,** not everyone who aims at you. With Even that is often everybody.
3. **Payback remembers only the last attacker.** Once that player is out, it picks at random until the next attack.
4. **The default target score is 30 points.** GDD 5.3 gives none.
5. **After a tiebreak, the other tied leaders share second place,** however long they lasted.
6. **Three tiebreak rounds in a row that all tied players lose together end the match,** and they share the win. See [Bugs found](#bugs-found).
7. **A lost connection pauses the round even if all players of that computer are already out,** as GDD 5.4 reads.
8. **Two losses that overlap are one pause,** and its 5 seconds count from the first.
9. **A kicked player who comes back watches** the rest of the match and plays in the next one.
10. **Whoever joins during a match to play gets a seat when the lobby opens.** A rematch opens the lobby first if someone waits.
11. **Guests hear about others 60 times a second with up to 8 players, and 15 times from 25 on.** This keeps the host's upload down.
12. **With three or more players you hear only the players here,** and every top-out.

## Missing or failing

- **Not tried: several real computers, a LAN, a VPN or Windows.** All real connections were on one computer, and the poor ones were simulated.
- With many guests the host needs a fast upload. See [Bandwidth](#bandwidth).
- When somebody leaves during a match, the others get no message about it.
- Between rounds the host can't kick a player who is lost, only once the next round has paused.
- The host can't put out a single spectator, only close the room.
- CPUs always target by Even and don't look at other boards. The playtest gave them the other strategies.

## What to judge by playing

1. **Is it fun with 3 to 8 people?** That is what this step is for.
2. **Can you follow who attacks you,** and does choosing a target change how you play?
3. **Boards that grow and shrink** with the targets: helpful or restless?
4. **Standings between rounds:** are 4 seconds right?
5. **Being out early in a long round:** is watching enough?
6. **Pull a cable with several people in the room.** Are the pause, the countdown and coming back clear to everyone?
7. **99 players with a few people among CPUs:** does your own play still matter there?
8. **Placement points:** do they feel fair with 4, 8 and many players?
