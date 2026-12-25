# Puzzle Mashup glossary

Use these terms in code, the interface and issues. The rules themselves are in [GDD.md](GDD.md).

## Games and rules

**Game mode**: one of the four puzzle games: Tetra, Blob, Capsule or Panel.
_Avoid_: "mode" on its own; the original game titles

**Match type**: how game modes are used in a match: Versus, Swap or Fusion.
_Avoid_: game mode, format

**Versus**: a match type in which each player plays one game mode.

**Swap**: a match type in which each player rotates through several game modes on a timer, with a separate board for each.

**Fusion**: a match type in which each player combines several game modes on one shared board.

**Rule preset**: a named set of rules for one game mode: Classic or Modern. Fusion has none.
_Avoid_: "preset" when the game mode isn't clear

**Match setup**: the match type, game modes, rule presets and match tuning, fixed for the whole match.

**Match tuning**: the host's garbage settings.
_Avoid_: rule preset

**Board**: one player's playing area for a game mode, or for Fusion.

**Top-out**: losing because a board overflows or a new piece can't spawn.

**Raise**: an upward shift that adds a row at the bottom, in Capsule, Panel and Fusion. The player asks for it: in Panel for as long as the button is held, otherwise a row at a time. Only Capsule's stall protection makes one by itself.
_Avoid_: rise, which is Panel's stack moving up by itself; garbage row

**Virus**: a fixed colored cell in Capsule and Fusion. Clearing one strengthens the attack.

**Emptied bottle**: the removal of the last virus from a Capsule board. It sends a bonus attack and never wins the round.
_Avoid_: virus clear, win

## Garbage

**Attack**: the garbage produced by a clear.

**Garbage unit**: the shared measure of garbage. Six units equal one Tetra row.

**Matchup percentage**: the strength multiplier for one sending game mode against one receiving game mode. Each of the receiver's rule presets has its own. Fusion has a single one.

**Waiting garbage**: garbage sent to a player that hasn't landed. It can still be cancelled.

**Received garbage**: all garbage accepted into a player's waiting garbage during a round, including garbage cancelled later.

**Garbage row**: in Capsule, garbage that lands as a row of viruses at the bottom and moves the stack up. It isn't a raise.
_Avoid_: raised row

**Travel time**: the delay before sent garbage can land.

**Opener protection**: extra defensive strength during a player's first placements.

## Clears

**Combo**: in Tetra, consecutive placements that clear; in Panel, a single clear of four or more panels.

**Chain**: clears that follow from one another, such as when pieces fall into a new match.

**Shared chain**: Fusion's single chain, extended by clears from any chosen game mode.

**Clear delay**: the pause in which clearing cells flash before they disappear. It is part of the rules, so it is the same for everyone.
_Avoid_: settling, which is pieces falling into place

**Swap combo**: clears on different Swap boards within the combo window, which strengthen the attack.

## Fusion

**Sinking**: a Tetra piece passing through loose pieces, which then fall back in from the top.

**Loose piece**: a blob, capsule half or panel on a Fusion board.

**Shifter piece**: a piece that changes between the chosen games' shapes at a button press.

**Filler**: a piece of one or two blocks.

**Swap meter**: the limit on how long a player can freeze the falling piece to swap panels.

## Competition

**Match**: a series of rounds under one scoring mode.
_Avoid_: round

**Round**: one contest, won by the last player standing.
_Avoid_: match, game

**Scoring mode**: how rounds decide the match: First-to or Placement.

**First-to**: a scoring mode won by reaching a set number of round wins.
_Avoid_: best-of

**Placement**: a scoring mode that awards points for finishing position.
_Avoid_: rank

**Player-count points** and **15-point curve**: the two point schedules for Placement.

**Shared position**: a finishing position held by players eliminated at exactly the same moment.

**Round limit** and **target score**: the two ways a Placement match can end.

**Tiebreak round**: an extra round between players tied for the lead.

**Shared victory**: the alternative to tiebreak rounds, in which all tied leaders win.

**PPS**: pieces per second, the pace in every game but Panel.

**SPS**: swaps per second, the pace in Panel.

**Score**: a player's points in a round played alone. They decide nothing.
_Avoid_: for Blob's attack points or match points

**APM**: attack per minute, the garbage sent to others, in Tetra rows.

**VS Score**: the garbage sent and removed per 100 pieces, in Tetra rows. Panel counts swaps for pieces.

**Recording**: everything that made a round go as it did: its setup, its seed, and what every seat pressed.

**Replay**: a finished match that can be watched again. It holds the recording of each of its rounds.
_Avoid_: video; "replay" for playing a match anew, which is a rematch

## Targeting

**Targeting strategy**: an automatic way to choose who receives attacks: Even, Eliminations, Random or Payback.

**Specific-player targeting**: a player's direct choice of one opponent.
_Avoid_: targeting strategy

**Attacker**: a living opponent whose garbage waits for you.
_Avoid_: anyone who only aims at you

## People and rooms

**Room**: the space owned by a host, which closes when the host leaves.

**Lobby**: the gathering in a room before a match.

**Host**: the person managing a room, whether or not they play.
_Avoid_: player 1

**Guest**: a computer in the room other than the host's, with any number of players.
_Avoid_: player, spectator

**Player**: a human or CPU in a competing seat.

**CPU level**: a CPU's difficulty setting, from 0 (Starter) to 6 (Insane). It governs speed, accuracy, and which **playstyles** the CPU knows.
_Avoid_: difficulty, skill level

**Playstyle**: a CPU's preferred strategic approach for a **game mode** or **Fusion**, rolled once per **match** from the pool available at its **CPU level**.
_Avoid_: archetype, strategy, personality (which refers to per-match variation in aggression, speed, and playstyle adherence)

**Spectator**: someone watching without a seat. Spectators don't count toward the player limit.

**Match roster**: the players locked in when a match starts.

**Absent player**: a roster member who is disconnected.

**Kick**: the host's removal of a player from the match roster.

**Player profile**: a named, locally stored set of bindings and handling.

**Handling**: how a player's falling pieces answer the buttons: ARR, DAS, DCD, SDF and three choices. It belongs to the player, not to the match.
_Avoid_: rule preset; controls, which are the bindings

**ARR**, **DAS**, **DCD** and **SDF**: auto repeat rate, delayed auto shift, DAS cut delay and soft drop factor.

## Music

**Track**: one piece of music, which plays for a whole round. It has a base layer, and a danger layer that fades in when a player is in danger.

**Song list**: the tracks that a round's music is picked from: Calm, Battle or Random, which has all of them.
_Avoid_: playlist

## Interface

**Theme**: one of the ready-made sets of colors for everything around the boards. It never changes the pieces.
_Avoid_: preset, which is a rule preset; look, which is how pieces are drawn, as in the color-blind look

**Effects**: how much moves and flashes on the boards, Full or Reduced. Never changes a rule or its timing.
_Avoid_: animations for the setting, which are what it makes fewer of; sound effects
