// Fillers in the hands of a CPU (#42): on each board, one place for the filler clears something.
import { describe, expect, test } from "vitest";
import { fusionBoards, type FusionBoardSetup } from "../../../../src/core/board";
import { createCpu } from "../../../../src/core/cpu/cpuPlayer";
import type { MatchEvent } from "../../../../src/core/events";
import type { GameMode } from "../../../../src/core/gameModes";
import { createMatch } from "../../../../src/core/match";

const SEEDS = Array.from({ length: 20 }, (_, i) => i + 1);

/** Later pieces that can't clear anything with what is on the boards below. */
const LATER: Record<GameMode, string> = { tetra: "T", blob: "gb", capsule: "vw", panel: "232" };

const BOARDS: Record<GameMode, { filler: string; rows: string[]; tiles: number }[]> = {
  tetra: [
    { filler: "+I", rows: ["IIIIII.I"], tiles: 8 },
    { filler: "+II", rows: ["I..IIIII"], tiles: 8 },
    { filler: "+II", rows: ["IIIIIII.", "IIIIIII."], tiles: 16 },
  ],
  blob: [
    { filler: "+r", rows: ["......r.", "......rr"], tiles: 4 },
    { filler: "+rr", rows: ["......rr"], tiles: 4 },
  ],
  capsule: [
    { filler: "+u", rows: [".....uuu"], tiles: 4 },
    { filler: "+uu", rows: ["......uu"], tiles: 4 },
  ],
  panel: [
    { filler: "+1", rows: ["......11"], tiles: 3 },
    { filler: "+12", rows: ["......11"], tiles: 3 },
  ],
};

/** What a level 2 CPU does with its first piece. It looks no further ahead, so it has no reason to save a clear for later. */
function firstPiece(games: GameMode[], rows: string[], pieces: string, seed: number): MatchEvent[] {
  const board: FusionBoardSetup = { gameMode: "fusion", games, start: { rows, pieces } };
  const match = createMatch({ matchType: "fusion", seats: [{ board }] }, seed);
  const cpu = createCpu(board, 2, seed, 0);
  const events: MatchEvent[] = [];
  while (!events.some(({ type }) => type === "pieceLocked") || match.view(0).falling.length === 0) {
    if (match.roundFrame > 1000) throw new Error("The CPU never placed the piece");
    events.push(...match.step([cpu.buttons(match.view(0))]));
  }
  return events;
}

describe.each(fusionBoards())("a CPU at Fusion with $games", ({ games }) => {
  test.each(games.flatMap((game) => BOARDS[game].map((board) => ({ game, ...board }))))("clears with the filler $filler on $rows", ({ filler, rows, tiles }) => {
    const later = Array.from({ length: 6 }, (_, i) => LATER[games[i % games.length]!]).join(" ");
    const clears = SEEDS.filter((seed) =>
      firstPiece(games, rows, `${filler} ${later}`, seed).some((event) => event.type === "fusionCleared" && event.chain === 1 && event.tiles === tiles),
    ).length;
    // It makes a mistake on purpose in 16 of 100 decisions.
    expect(clears).toBeGreaterThanOrEqual(SEEDS.length * 0.65);
  });
});
