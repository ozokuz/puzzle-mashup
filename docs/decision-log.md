# Decision log

Choices made where [GDD.md](../GDD.md) is silent. The owner can overrule any of them. Each entry says where to change it.

## Ticket 4: Classic Tetra and foundations

### Game

| Question | Choice | Where |
| --- | --- | --- |
| Delay between a lock, a line clear and the next piece | None. The next piece appears on the frame the last one locks. GDD 2.1 lists no delay, though it gives settling times for other games. | `tetra/tetraBoard.ts`, `lock` |
| Where pieces appear | In the two hidden rows, centered, rounding left | `tetraBoard.ts`, `spawn` |
| Showing the hidden rows | Drawn as a dim area above the board, so a new piece and any blocks there are visible | `render/boardRenderer.ts` |
| Full lines in the hidden rows | They clear like any other | `tetraBoard.ts`, `clearLines` |
| Soft drop on a grounded Classic piece | Its next step fails and locks the piece, because soft drop is faster gravity | `tetraBoard.ts`, `step` |
| Left and right held together | The one pressed last wins. Releasing it hands over to the other. | `core/repeat.ts` |
| Sideways repeat when a new piece appears | A held direction keeps its repeat | `core/repeat.ts` |
| Order within a frame | Rotate, move sideways, then fall | `tetraBoard.ts`, `step` |
| Clockwise and counterclockwise pressed on the same frame | They cancel out | `tetraBoard.ts`, `step` |
| Pieces dealt to players of the same game | The same sequence for everyone. Garbage positions differ per seat. | `core/random.ts`, `seedsForSeat` |
| Under 6 units waiting for a Tetra board | They wait for a full row, as #3 settles. They join the next attack and use its hole. | `core/garbage.ts`, `takeGarbage` |
| Garbage that pushes blocks past the hidden rows | The player tops out at once | `tetraBoard.ts`, `landGarbage` |

### Interface

| Question | Choice | Where |
| --- | --- | --- |
| Playing alone, which GDD 7's screen map doesn't show | Each built game and preset is an item on the title screen until a lobby exists | `ui/screens/titleScreen.ts` |
| Keys in menus | Arrows move, Enter or Space selects, Escape goes back | `input/keyboard.ts` |
| Escape during play | Pauses, like P | `ui/screens/playScreen.ts` |
| Resuming from pause | Immediately. GDD 5.4 gives countdowns only after a disconnect. | `ui/screens/playScreen.ts` |
| Results after playing alone | Time, lines and pieces, shown 0.9 seconds after the top-out. Input is ignored for the first 0.4 seconds, so mashed keys don't pick an item. | `ui/screens/resultsScreen.ts` |
| Keyboard layouts | Bindings name physical key positions, so the letters in GDD 6.1 are where they sit on a US keyboard | `input/bindings.ts` |

### Technology

| Question | Choice |
| --- | --- |
| Build tooling | esbuild alone, run by one script. App tests use `playwright-core`'s Electron driver through Vitest. |
| Electron download | On the first `pnpm build`, not on install, so CI doesn't fetch it |
| After a stall of more than 6 frames | Play continues from now instead of racing to catch up |
| Pause, fullscreen and settings storage | Ticket 5 lists these, but GDD 6.1 and 7 are in ticket 4's scope too. A minimal version is in place, without Options. |
