# Step 4 report: online play for two players

2026-12-23. Covers tickets #13 and #14. **The automated playtest passed: in 960 rounds over good, average and poor simulated connections, both computers always agreed on boards, garbage and winner.** Two copies of the real app also played whole matches against each other, both on one computer.

**A real LAN or VPN between two computers was not tried.** Nobody has played online yet either.

## What was built

- One player hosts from inside the game. A friend joins with an address and a 4-letter room code.
- Your own board responds at once. The other one runs a little behind, by as much as the connection is slow.
- Boards are compared every second. If they differ, the host works out the right board, sends it whole, and play goes on.
- The host checks everything a guest sends. A guest who sends something impossible is put out, and the room stays open.
- If the connection breaks, the match ends. The host returns to the lobby and the guest to the title, each with a message. This is the temporary rule until step 7.

## How to run it

| Command | Does |
| --- | --- |
| `pnpm install`, then `pnpm start` | "Host", then set player 2's "Played by" to "Online friend". The lobby shows the address and code. The friend chooses "Join". |
| `pnpm playtest step-4` | Repeats the playtest: about 1.5 minutes on 6 threads |
| `pnpm test:app` | Includes two real copies of the app playing each other |

To try it on one computer, start the game twice and join `127.0.0.1`.

## Playtest

960 rounds between level 3 CPUs, seeds 1–20 for each case, 1,056 simulated minutes. Every pairing of Tetra and Blob on both presets was played, with each side hosting. The [full results](playtest.md) have every case.

| Connection | One way | Rounds | Longest | Crashed, disagreed or fell out of step | Ended in 1st minute | Garbage landed per round |
| --- | --- | --- | --- | --- | --- | --- |
| Good | 17–33 ms | 320 | 5:32 | 0 | 64% | 128 units |
| Average | 50–100 ms | 320 | 5:31 | 0 | 65% | 124 units |
| Poor | 150–350 ms, 1% of messages half a second more | 320 | 5:11 | 0 | 65% | 124 units |

- Each round was also replayed from its inputs and ended the same way.
- **Hosting gives no clear advantage.** Between equal games the host won 43, 40 and 45 of 80 rounds.

Wins for host / guest in 20 rounds, and the median length. With 20 rounds, only large differences mean anything.

| Host vs guest | Good | Average | Poor |
| --- | --- | --- | --- |
| Tetra Classic vs Tetra Classic | 11 / 9, 2:50 | 11 / 9, 2:59 | 14 / 6, 2:15 |
| Tetra Classic vs Tetra Modern | 0 / 20, 1:12 | 0 / 20, 1:12 | 0 / 20, 1:07 |
| Tetra Classic vs Blob Classic | 2 / 18, 0:59 | 1 / 19, 0:59 | 3 / 17, 1:01 |
| Tetra Classic vs Blob Modern | 1 / 19, 0:26 | 1 / 19, 0:26 | 1 / 19, 0:26 |
| Tetra Modern vs Tetra Classic | 20 / 0, 1:13 | 20 / 0, 1:11 | 20 / 0, 1:09 |
| Tetra Modern vs Tetra Modern | 10 / 10, 4:20 | 7 / 13, 3:36 | 8 / 12, 3:48 |
| Tetra Modern vs Blob Classic | 20 / 0, 0:43 | 20 / 0, 0:39 | 20 / 0, 0:40 |
| Tetra Modern vs Blob Modern | 9 / 11, 0:55 | 9 / 11, 0:48 | 11 / 9, 0:43 |
| Blob Classic vs Tetra Classic | 15 / 5, 1:11 | 15 / 5, 1:11 | 15 / 5, 1:15 |
| Blob Classic vs Tetra Modern | 1 / 19, 0:49 | 1 / 19, 0:46 | 0 / 20, 0:50 |
| Blob Classic vs Blob Classic | 10 / 10, 0:38 | 10 / 10, 0:38 | 10 / 10, 0:39 |
| Blob Classic vs Blob Modern | 3 / 17, 0:22 | 3 / 17, 0:22 | 3 / 17, 0:23 |
| Blob Modern vs Tetra Classic | 19 / 1, 0:24 | 19 / 1, 0:24 | 19 / 1, 0:25 |
| Blob Modern vs Tetra Modern | 11 / 9, 0:46 | 10 / 10, 0:46 | 11 / 9, 0:42 |
| Blob Modern vs Blob Classic | 19 / 1, 0:26 | 19 / 1, 0:26 | 18 / 2, 0:27 |
| Blob Modern vs Blob Modern | 12 / 8, 0:23 | 12 / 8, 0:23 | 13 / 7, 0:23 |

**Balance, reported and not changed:** the connection barely changes who wins. As in step 3, median rounds with Blob last about a minute or less, and Modern beats Classic.

## Poor connections and bad data

Tests, not the playtest, cover these:

| What | Result |
| --- | --- |
| A board damaged on purpose, on either computer, for either player, over all three connections | Found within a second of play and repaired. It then equals the board from an undamaged round, and the match goes on to an agreed end. |
| 15 kinds of malformed, oversized or forged messages in the middle of a match | The guest is put out. The host's board is unchanged and the next guest can join. |
| Randomly damaged messages, up to 10 in each of 150 matches | No crash |
| A guest who hides that garbage arrived | Refused at once if their own messages contradict it, and after 5 seconds of play at most |
| One copy of the real app halted during a match | From 5 seconds on, play waits and says so. After about 10 seconds the other player gets the message and is out of the match. |

- Repairing a 4-minute round took 56 ms once, on the reference machine (i7-13700H). A longer first repair takes longer, but a second one starts from the first.
- A board that is damaged in the last second of a round may stay different on the two screens. The host's result still counts for both.

## Screenshots

Taken by the app tests and inspected against GDD 7 and 8. Everything is readable. The waiting message covers part of the "Next" pieces while play stands still.

| Lobby | The guest's view | The result |
| --- | --- | --- |
| ![The host's lobby with a guest](lobby-host.webp) | ![Playing as the guest](play-guest.webp) | ![The guest's results screen](results-guest.webp) |

| Nothing arrives any more | The host is gone |
| --- | --- |
| ![Waiting for the other computer](waiting.webp) | ![The title screen with a message](host-lost.webp) |

## Gaps settled

All are in the [decision log](../../decision-log.md). These deserve a look first:

1. **A connection counts as lost after 10 silent seconds.** GDD 5.4 has a pause and a return instead, which step 7 adds.
2. **The host's record decides when boards differ.** A guest's board is never believed, because it could be made up.
3. **Garbage reaches a slow connection later.** It never rewinds a board.
4. **Both boards may stop a few frames apart when paused,** each where it was.

## Missing or failing

- Nothing in step 4 is known to fail.
- **Not tried: two computers, a real LAN, a VPN, a firewall's questions, or Windows.** All real connections were on one computer, and the slow ones were simulated.
- There is no coming back after losing the connection, and no kicking. Both belong to step 7.
- The connection isn't encrypted. Someone who can listen in on the network could read the room code. A VPN such as Tailscale encrypts its own traffic.
- A guest who floods the room with valid messages isn't slowed down.

## What to judge by playing

1. **Two computers on your network, then over your VPN:** does joining work, and does the firewall ask first?
2. **Your own board:** does it feel the same as offline?
3. **The other board:** is its delay bothersome?
4. **Garbage on a slow connection:** can you still answer it in time?
5. **Pull the cable:** are 5 and 10 seconds the right waits?
