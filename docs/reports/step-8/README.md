# Step 8 report: Swap

2026-12-24. Covers tickets #38 to #41. **This report is not finished.** The numbers marked *provisional* come from a trial. The record run follows once #58's new Versus percentages are in, because Swap uses them.

**Nobody has played Swap yet.** CPUs can show that it works, not that it is fun.

## What was built

- Swap (GDD 4.2) with every set of 2–4 games, each with its own preset, chosen by each player or by the host for all.
- An interval from 10 to 120 seconds, with a visible clock and a 3-second warning.
- The board you leave finishes its piece, clears and chains, then freezes.
- Swap combos, up to double, shown at the board with the time left.
- Waiting garbage that follows you and is worth what the new game says.
- CPUs at all five levels, online play, spectators and up to 99 players.

## How to run it

| Command | Does |
| --- | --- |
| `pnpm install`, then `pnpm start` | "Host", then set "Match type" to Swap. "Games" opens the order of games |
| `pnpm playtest step-8 --part 1/PARTS --out test-results/step-8` | One of PARTS parts of the playtest |
| `pnpm playtest --join test-results/step-8` | Makes the report from the parts |
| `pnpm test:app tests/app/swap.test.ts tests/app/swapOnline.test.ts` | Plays Swap in the real app |

## Playtest

RESULTS

## The real app

The app tests play Swap from the setup to the results: with two people on the keyboard, with a controller against a CPU, with four people here, and with 8 and 99 players. They also play it online between two copies of the app. I looked at the pictures at 1280 × 800 and 960 × 600. Everything is readable and nothing is cut off, with one flaw: in the smallest window, a spectator's note "You are watching" lies over the lower edge of the boards. The pictures show the look before step 10's art.

| | |
| --- | --- |
| ![The match setup with Swap](lobby.webp) The match setup | ![Choosing a player's games](games.webp) The order of a player's games |
| ![Red frames and a countdown](warning.webp) The last seconds before a swap | ![A swap combo of 25%](combo.webp) A swap combo across Tetra and Blob |
| ![Against a CPU on Panel](against-cpu.webp) A CPU with a swap combo of 50% | ![Four players at one computer](four-here.webp) Four players here |
| ![Two people and six CPUs](eight-players.webp) Two people and six CPUs | ![99 players](99-players.webp) 99 players |
| ![A round over the network](online-guest.webp) The guest's side of an online round | ![A spectator's view](spectator.webp) A spectator |

## Bugs found and fixed

BUGS

## Gaps settled

Everything is in the [decision log](../../decision-log.md). These deserve a look first, and all but the last wait for your word:

1. **The clear that starts a swap combo already sends 25% more.** The GDD says "each further clear", so it could also begin with the clear after that.
2. **An untouched piece vanishes as soon as it reaches the ground,** without the lock delay.
3. **Holding soft drop touches a piece,** even if it is on the ground already. Hold doesn't.
4. **A raise in Capsule that you asked for just before a swap** comes when you are back.
5. **The interval changes in steps of 5 seconds.**
6. **New players start with Tetra Modern, then Blob Modern.**
7. **Fractions of waiting garbage** aren't shown and can't land, but stay. They can make a whole unit on another board.

## Missing or failing

- **CPUs don't play for swaps.** They play each board as if it were the only one, so swap combos in this report are lucky ones. A person can plan them.
- **The spectator's note covers part of the lowest row of a Tetra board** in the smallest window. The note comes from step 7. In Versus it only touches the board's edge, but Swap's boards reach lower.
- **Not tried: several real computers, a LAN, a VPN or Windows.** Online rounds ran over simulated connections, or between copies of the app on one computer.

## What to judge by playing

1. **Is Swap fun, and does it stay fun with four games?** Start with Tetra and Blob.
2. **How long should a turn be?** Try 10, 30 and 60 seconds.
3. **Does a swap surprise you?** The warning is a red frame and a number for 3 seconds.
4. **Do you find your way back into a board** you left half a minute ago?
5. **Swap combos:** can you plan one, and is 5 seconds enough for a slower game such as Capsule?
6. **Should the first clear on the new board already get the bonus?**
7. **Garbage that changes size at a swap:** is it clear why?
8. **Losing right at a swap** because the board was blocked: fair or annoying?
9. **Keys that change with the game:** do you misplay, especially with two people on one keyboard?
10. **Are the other boards beside yours large enough to plan with?**
