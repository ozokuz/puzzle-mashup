// Shifters in the hands of a CPU (#43): on each board, only one of the shapes clears something.
import { describe, expect, test } from "vitest";
import { fusionBoards, type FusionBoardSetup } from "../../../../src/core/board";
import { createCpu } from "../../../../src/core/cpu/cpuPlayer";
import { CPU_LEVELS, CPU_SKILLS, type CpuLevel } from "../../../../src/core/cpu/levels";
import type { MatchEvent } from "../../../../src/core/events";
import { fusionTile } from "../../../../src/core/fusion/fusionCells";
import type { GameMode } from "../../../../src/core/gameModes";
import { createMatch } from "../../../../src/core/match";

/** Shapes and later pieces that can't clear anything with what is on the boards below. */
const USELESS: Record<GameMode, string> = { tetra: "T", blob: "gb", capsule: "vw", panel: "232" };

const BOARDS: Record<GameMode, { shape: string; rows: string[]; tiles: number }> = {
  tetra: { shape: "O", rows: ["III..III", "III..III"], tiles: 16 },
  blob: { shape: "rr", rows: ["......rr"], tiles: 4 },
  capsule: { shape: "uu", rows: ["......uu"], tiles: 4 },
  panel: { shape: "142", rows: ["......11"], tiles: 3 },
};

/** With Capsule, a virus that nothing here clears. Without any, a CPU raises the board first, and new viruses change what helps. */
function withVirus(games: GameMode[], rows: string[]): string[] {
  if (!games.includes("capsule")) return rows;
  return rows[0]!.startsWith(".") ? [`Y${rows[0]!.slice(1)}`, ...rows.slice(1)] : ["Y.......", ...rows];
}

/** What a CPU does up to its first locked piece and that piece's clears, and the game of the piece. */
function firstPiece(games: GameMode[], rows: string[], pieces: string, level: CpuLevel, seed: number): { events: MatchEvent[]; game: GameMode | null } {
  const board: FusionBoardSetup = { gameMode: "fusion", games, start: { rows, pieces } };
  const match = createMatch({ matchType: "fusion", seats: [{ board }] }, seed);
  const cpu = createCpu(board, level, seed, 0);
  const events: MatchEvent[] = [];
  let game: GameMode | null = null;
  while (!events.some(({ type }) => type === "pieceLocked") || match.view(0).falling.length === 0) {
    if (match.roundFrame > 1000) throw new Error("The CPU never placed the piece");
    const view = match.view(0);
    if (view.falling.length > 0) game = fusionTile(view.falling[0]!.tile)!.game;
    events.push(...match.step([cpu.buttons(view)]));
  }
  return { events, game };
}

/** The shapes in the order of the changes, starting with any of them. */
function shifters(games: GameMode[], shape: Record<GameMode, string>): string[] {
  return games.map((_, first) => `*${[...games.slice(first), ...games.slice(0, first)].map((game) => shape[game]).join("/")}`);
}

const FLAWLESS = CPU_LEVELS.filter((level) => CPU_SKILLS[level].mistakePercent === 0);

test("there is a level without mistakes", () => expect(FLAWLESS).toEqual([5]));

describe.each(fusionBoards())("a CPU at Fusion with $games", ({ games }) => {
  const later = Array.from({ length: 6 }, (_, i) => USELESS[games[i % games.length]!]).join(" ");

  test.each(games.map((game) => ({ game, ...BOARDS[game] })))("changes a shifter to $game where only that helps", ({ game, shape, rows, tiles }) => {
    for (const shifter of shifters(games, { ...USELESS, [game]: shape })) {
      for (const level of FLAWLESS) {
        for (const seed of [1, 2, 3]) {
          const first = firstPiece(games, withVirus(games, rows), `${shifter} ${later}`, level, seed);
          expect(first.game, shifter).toBe(game);
          expect(first.events.filter(({ type }) => type === "fusionCleared"), `${shifter} level ${level} seed ${seed}`).toMatchObject([{ chain: 1, tiles }]);
        }
      }
    }
  });
});
