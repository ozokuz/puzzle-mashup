import type { BoardSetup } from "../../src/core/board";
import type { CpuLevel } from "../../src/core/cpu/levels";
import type { CpuPersonality, Playstyle } from "../../src/core/cpu/playstyles";
import { CpuAlone } from "./cpu";

/** What one CPU did in some rounds of a minute each, with a little garbage now and then. */
export interface Played {
  quads: number;
  tSpinDoubles: number;
  tSpinTriples: number;
  perfectClears: number;
  /** Clears that were at least the sixth in a row. */
  longCombos: number;
  viruses: number;
  /** How many moves set off so many lines. */
  moves: number[];
  /** How many chains had so many links. */
  chains: number[];
}

const FRAMES = 3600;

export function playMinutes(board: BoardSetup, level: CpuLevel, personality: Partial<CpuPersonality>, minutes: number, garbageEvery = 900): Played {
  const played: Played = { quads: 0, tSpinDoubles: 0, tSpinTriples: 0, perfectClears: 0, longCombos: 0, viruses: 0, moves: [], chains: [] };
  const count = (list: number[], at: number) => (list[at] = (list[at] ?? 0) + 1);
  for (let seed = 1; seed <= minutes; seed++) {
    const { events } = new CpuAlone(board, level, { seed, garbageEvery, personality }).playFrames(FRAMES);
    let links = 0;
    let lines = 0;
    const end = () => {
      if (links > 0) count(played.chains, links);
      if (lines > 0) count(played.moves, lines);
      links = lines = 0;
    };
    for (const event of events) {
      if (event.type === "linesCleared") {
        const isSpin = event.spin === "tSpin";
        if (event.lines === 4) played.quads++;
        if (isSpin && event.lines === 2) played.tSpinDoubles++;
        if (isSpin && event.lines === 3) played.tSpinTriples++;
        if (event.perfectClear) played.perfectClears++;
        if (event.combo >= 6) played.longCombos++;
      }
      if (event.type === "capsulesCleared") played.viruses += event.viruses;
      if (!("chain" in event) || typeof event.chain !== "number") continue;
      // A chain ends where the next one starts from 1 again.
      if (event.chain <= links) end();
      links = event.chain;
      if (event.type === "capsulesCleared") lines += event.lines;
    }
    end();
  }
  return played;
}

/** The same rounds once for each of these. */
export const playEach = <T extends Playstyle>(styles: readonly T[], board: BoardSetup, level: CpuLevel, minutes: number, garbageEvery?: number) =>
  Object.fromEntries(styles.map((playstyle) => [playstyle, playMinutes(board, level, { playstyle }, minutes, garbageEvery)])) as Record<T, Played>;

const sum = (list: number[]) => list.reduce((total, own) => total + (own ?? 0), 0);
/** How many were at least this long. */
export const from = (list: number[], least: number) => sum(list.slice(least));
/** Which share was at least this long, and shorter than `below`. */
export const share = (list: number[], least: number, below = Infinity) => sum(list.slice(least, below)) / sum(list);
