# Architecture

How the code is laid out and how to extend it. The rules of the game are in [GDD.md](../GDD.md); choices it leaves open are in [decision-log.md](decision-log.md).

## Commands

| Command | Does |
| --- | --- |
| `pnpm start` | Builds and opens the game |
| `pnpm typecheck` | Checks the core alone (no DOM or Node types), then everything |
| `pnpm test` | Headless tests, as in CI |
| `pnpm test:app` | Builds and drives the real app. Needs a display. Screenshots go to `test-results/screenshots/` |
| `pnpm build` | Bundles into `dist/` with esbuild. Downloads the Electron binary the first time |

## Parts

- **`src/core/`**: the simulation. It imports nothing from the other parts and uses no DOM, Node, clock or `Math.random`.
- **`src/app/`**: Electron, screens, input, drawing and the simulation worker.
- **`src/net/`**: doesn't exist yet. Networking goes here and may import `core`, not `app`.

## Core

| File | Holds |
| --- | --- |
| `match.ts` | `Match`, the main interface: `createMatch(setup, seed)`, `step(buttons, garbage)`, `view`, `checksum`, `save`, `restoreMatch` |
| `seat.ts` | One player's board and waiting garbage. `createSeat` and `stepSeat` work without a match, for a computer that runs only its own board |
| `board.ts` | `BoardModule`, the shared board interface; the list of built games; `BoardSetup` and `PreparedBoard` |
| `garbage.ts` | Waiting garbage and how much lands at once |
| `boardView.ts` | `BoardView`: what a person can see. The renderer and CPUs read only this |
| `buttons.ts`, `repeat.ts` | Button bitmasks and sideways repeat |
| `random.ts`, `plainData.ts` | Separate seeded streams; generic clone and checksum |
| `tetra/` | Tetra's pieces, kicks, rules as data, attack scoring and board |

Rules to keep:

- **State is JSON-shaped and integer-only.** Save, restore and checksum are generic because of this, and `checksum` throws on a fraction.
- **A seat depends only on its setup, seeds, own buttons and stamped garbage.** Garbage stamped for a frame already played is refused. Garbage for a later frame is left out of the checksum, since computers may hear of it at different times.
- **A board knows nothing about opponents.** It emits `attack` in units at full strength, and calls `context.takeGarbage(pieceUnits)` when its rules let garbage land. Nothing routes attacks yet: cancelling, scaling and travel belong between `Match` and `stepSeat`.
- **Speed is `context.speed`**, in tenths of normal. It is always 10 today.
- **Rows count from the bottom.** Row 0 is the floor; rows from `visibleHeight` up are hidden.
- **Pausing means not stepping**, so every clock counted in frames stops too.

## App

`main/` is the Electron process, with `preload.ts` exposing `DesktopBridge` as `window.desktop`. The page is served from `app://game/`. `app.ts` builds the `App` object that every screen receives.

- **Simulation:** `sim/simWorker.ts` steps the match at 60 frames per second and posts views and events. `SimClient` is the UI's handle on it. A crash logs the setup, seed and buttons.
- **Drawing:** `SpriteBatch` draws everything in one instanced WebGL call from an atlas. `BoardRenderer.drawBoard(view, x, y, cell)` draws any board at any size, using flat colors when cells are tiny. Menus are HTML above the canvas.
- **Assets:** `assets/assets.ts` defines `AssetSet`: tiles, colors, font and sounds. `drawnAssets.ts` is the current set and `synthSounds.ts` its sounds. To replace them, pass another set in `app.ts`. A `SoundSource` may also play a decoded file.
- **Sounds:** `sound/matchSounds.ts` maps match events to sound names; `SoundPlayer` plays them.
- **Clear notices:** `ui/notices.ts` turns `linesCleared` events into words. The renderer draws them, and hold and streaks from the `BoardView`.
- **Input:** `Keyboard` and `Controllers` are `InputDevice`s that report a `Press`, a `NavCommand` or a change in what is held. `input/bindings.ts` holds the defaults as data, per game mode and device. `heldButtons(bindings, devices)` makes a board's mask. All controllers count as one until profiles exist.
- **Screens:** a `Screen` has an element and handlers, and `ScreenStack` shows, pushes and pops them. Only the top one gets input. Start work in `onOpen`, not while building the screen, because the replaced screen's `onClose` runs in between.
- **Menus:** `Menu` has one focused item and takes `NavCommand`s from any device. Items can have a value that left and right change. Options opens over any screen with `app.openOptions()`.
- **Settings:** add a field, default and check in `shared/settings.ts`. The main process saves them to `settings.json` in the user data folder.

## Adding a game mode

1. Write `src/core/<game>/` with a `BoardModule`, and its rules as data.
2. Register it in `BOARDS` (`board.ts`) and `LANDING_LIMIT` (`garbage.ts`), and give its tiles a range in `tiles.ts`.
3. Add its tile looks to `drawnAssets.ts` and its keys to `input/bindings.ts`.

It then appears on the title screen and in the randomized and determinism tests, which cover everything `builtBoards()` lists. Extend `BoardView` if the game shows something new. A new rule preset only needs its rules and an entry in the module's `rulePresets`.

## Tests

- `tests/core/` drives the headless match. `SoloDriver` in `tests/support/drive.ts` plays one seat by frame.
- Start from a prepared board with `start: { rows, pieces }`. Rows run top to bottom and rest on the floor. In Tetra, `.` is empty, `#` is garbage and `IJLOSTZ` are blocks. `pieces` are dealt before the random ones.
- `playRandomly` in `tests/support/randomPlay.ts` prints the setup and seed of any failure and saves a recording to `test-results/recordings/`. `replay(recording)` plays it again.
- `tests/input/` compares the default bindings with GDD 6.1 and 6.2.
- `tests/app/` uses `DesktopApp`, which can plug in a pretend controller (`connectController`, `pressPad`), which gives each launch its own user data folder and collects console errors.
