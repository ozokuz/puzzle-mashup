# Step 10: the art of the four games (#50)

2026-12-24. All of it is drawn in code. The choices and their reasons are in the [decision log](../../decision-log.md) under "Issue 50". How to replace any of it is in [architecture.md](../../architecture.md).

## Two looks

The owner asked for the familiar pieces on 24 December. They are the default again, drawn by the same code as before #50. **"Color-blind look" in Options** switches all pieces to this ticket's drawings, at once and also during a round. Frames, board tints and the logo are the same in both.

**[off-and-on.webp](off-and-on.webp)** shows both: off on the left, on on the right.

**To weigh before a public release:** the default brings back drawings that this ticket had replaced for being close to the original games: Blob's round bodies with large eyes, Panel's heart, triangle, diamond, star and circle, and Tetra's well-known colors.

Every other picture below shows the color-blind look.

## Look at these first

1. [before-and-after.webp](before-and-after.webp): title, Tetra, Blob, Capsule, Panel and Fusion, old on the left, new on the right
2. [mixed.webp](mixed.webp): all games in one match. Can you name each at a glance?
3. [99-players.webp](99-players.webp): the smallest boards. The smallest stacks are only outlines.
4. [all-tiles.webp](all-tiles.webp): every tile from 48 to 3 pixels, and [the same without green cones](all-tiles-without-green-cones.webp), a common kind of color blindness

Then one by one: [title](title.webp), [Tetra](tetra.webp), [Blob](blob.webp), [Capsule](capsule.webp), [Panel](panel.webp), [clear notices](notices.webp), [Fusion](fusion.webp), [Swap just before a swap](swap.webp), [targets and attackers](targets.webp), [match setup](lobby.webp).

## Colors, measured

Smallest difference (CIEDE2000) between any two colors that must be told apart, for normal sight and three kinds of color blindness. With normal sight alone, the familiar look is over 13.5 too.

| What | Familiar look | Color-blind look |
| --- | --- | --- |
| Tetra's pieces | 0.7 | over 13.5 |
| What matches in the other games | 2.3 (Blob) | over 13.5 |
| Frames of the games, the same in both looks | over 17 | over 17 |
| Tiles of 4 to 9 pixels, all pixels mixed | not measured | 8 or more |

From 10 pixels on, signs also tell colors apart. There, mixing all pixels of a tile isn't what the eye does, and by that measure Blob and Panel come as close as 3 to 5.

## Not run

The benchmark with 99 boards for the record, which needs a quiet machine. A rough comparison on a busy one showed no clear change: 99 mixed boards took 5.7, 6.9 and 8.7 ms to draw at 960×600, 1280×800 and 1920×1080. Before, they took 4.7, 8.3 and 10.5 ms.
