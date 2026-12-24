import type { BoardView, HelperKind, PiecePreview, PlacedTile } from "../../src/core/boardView";
import { CPU_LEVELS, type CpuLevel } from "../../src/core/cpu/levels";
import type { MatchEvent } from "../../src/core/events";
import { fusionTile } from "../../src/core/fusion/fusionCells";
import { FRAMES_PER_SECOND } from "../../src/core/match";
import { table, time } from "./markdown";
import type { PlaytestCase } from "./playRound";
import { describeSeat } from "./players";
import type { CaseSummary, ReportedRound } from "./report";
import { mergeCounters, percentile, type Counters } from "./stats";

const PLURAL: Record<HelperKind, string> = { filler: "fillers", shifter: "shifters" };

const add = (counters: Counters, name: string) => {
  counters[name] = (counters[name] ?? 0) + 1;
};

const pieceInPlay = ({ falling, fallingHelper }: BoardView) => ({ cells: falling, helper: fallingHelper });

/** What one seat does with Fusion's helpers. Counts nothing on other boards. */
export class FusionUse {
  /** The shifter in play has been changed. One in hold keeps this. */
  private changed = false;
  private heldChanged = false;
  /** The helper that locked last, until the next piece comes. */
  private settling: HelperKind | null = null;

  /** Call it after every frame with the board before and after it. `events` are the seat's own. */
  count(counters: Counters, before: BoardView, after: BoardView, events: readonly MatchEvent[]): void {
    if (after.gameMode !== "fusion") return;
    let piece: { cells: readonly PlacedTile[]; helper?: HelperKind | undefined } = pieceInPlay(before);
    /** What it is after a change on this frame. */
    let shapes: readonly PiecePreview[] = before.fallingBecomes ?? [];
    if (before.falling.length === 0 && after.falling.length > 0) {
      this.settling = null;
      this.changed = false;
    }
    for (const event of events) {
      if (event.type === "pieceHeld") {
        if (piece.helper) add(counters, `${PLURAL[piece.helper]} held`);
        const incoming = before.hold?.piece ?? before.next[0]!;
        [this.changed, this.heldChanged] = [before.hold?.piece ? this.heldChanged : false, this.changed];
        piece = incoming;
        shapes = incoming.becomes ?? [];
      }
      if (event.type === "pieceShifted") {
        add(counters, "shifter changes");
        this.changed = true;
        piece = { ...piece, cells: shapes[0]!.cells };
      }
      if (event.type === "pieceLocked") {
        this.settling = piece.helper ?? null;
        if (!piece.helper) continue;
        add(counters, `${PLURAL[piece.helper]} placed`);
        if (piece.helper !== "shifter") continue;
        add(counters, `shifters placed as: ${fusionTile(piece.cells[0]!.tile)!.game}`);
        if (this.changed) add(counters, "shifters placed changed");
      }
      if (event.type === "fusionCleared" && this.settling) {
        add(counters, `${PLURAL[this.settling]} that cleared`);
        // Its later links aren't further helpers.
        this.settling = null;
      }
    }
  }
}

/** What #46 aims at: a median within these minutes between equal CPUs of these levels, over all of them. */
const TARGET = { levels: [3, 4, 5] as readonly CpuLevel[], minutes: [1, 5] } as const;
/** Chains this long and longer are counted together. */
const LONGEST_COLUMN = 5;

/** One combination against itself between equal CPUs, offline. */
export interface LengthResult {
  board: string;
  /** Over the target's levels. */
  rounds: number;
  seconds: number;
  /** The middle half of the rounds. */
  p25: number;
  p75: number;
  meetsLength: boolean;
  levels: { level: CpuLevel; rounds: number; seconds: number }[];
}

/** How the same rounds were played, over both seats and the target's levels. */
export interface PlayResult {
  board: string;
  pieces: number;
  /** `cleared`: something cleared before the next piece came. */
  fillers: { placed: number; cleared: number };
  /** `changed`: at least once while in play. */
  shifters: { placed: number; cleared: number; changed: number };
  /** Chains by their last link: of 1, 2, 3, 4, and 5 or more. */
  chains: number[];
  longest: number;
  swaps: number;
}

/** The combination and level of a case that counts here: equal CPUs with the same games, on one computer. */
function equalCase({ match, players, link }: PlaytestCase): { board: string; level: CpuLevel } | null {
  const [a, b] = players;
  const [first, second] = match.seats.map(describeSeat);
  if (match.matchType !== "fusion" || link || match.seats.length !== 2 || first !== second) return null;
  return a?.kind === "cpu" && b?.kind === "cpu" && a.level === b.level ? { board: first!, level: a.level } : null;
}

/** `cases` and `summaries` go together. */
export function comparePlay(cases: readonly PlaytestCase[], summaries: readonly Pick<CaseSummary, "seats">[]): PlayResult[] {
  const boards = new Map<string, Counters[]>();
  cases.forEach((test, i) => {
    const own = equalCase(test);
    if (own && TARGET.levels.includes(own.level)) boards.set(own.board, [...(boards.get(own.board) ?? []), ...summaries[i]!.seats.map(({ totals }) => totals)]);
  });
  return [...boards].map(([board, all]) => {
    const total = mergeCounters(all);
    const of = (name: string) => total[name] ?? 0;
    const reached = Array.from({ length: LONGEST_COLUMN }, (_, i) => of(`links: ${i + 1}`));
    return {
      board, pieces: of("pieces"), longest: of("longest chain"), swaps: of("swaps"),
      fillers: { placed: of("fillers placed"), cleared: of("fillers that cleared") },
      shifters: { placed: of("shifters placed"), cleared: of("shifters that cleared"), changed: of("shifters placed changed") },
      chains: reached.map((count, i) => count - (reached[i + 1] ?? 0)),
    };
  });
}

/** `cases` and `results` go together. */
export function compareLengths(cases: readonly PlaytestCase[], results: readonly (readonly ReportedRound[])[]): LengthResult[] {
  const boards = new Map<string, { level: CpuLevel; seconds: number }[]>();
  cases.forEach((test, i) => {
    const own = equalCase(test);
    if (!own) return;
    const played = boards.get(own.board) ?? [];
    for (const { outcome, frames } of results[i]!) {
      if (outcome === "finished" || outcome === "overLimit") played.push({ level: own.level, seconds: frames / FRAMES_PER_SECOND });
    }
    boards.set(own.board, played);
  });
  return [...boards].flatMap(([board, played]) => {
    const sorted = (levels: readonly CpuLevel[]) => played.filter(({ level }) => levels.includes(level)).map(({ seconds }) => seconds).sort((a, b) => a - b);
    const judged = sorted(TARGET.levels);
    if (judged.length === 0) return [];
    const seconds = percentile(judged, 0.5);
    const [least, most] = TARGET.minutes;
    return [{
      board, rounds: judged.length, seconds, p25: percentile(judged, 0.25), p75: percentile(judged, 0.75),
      meetsLength: seconds >= least * 60 && seconds <= most * 60,
      levels: CPU_LEVELS.map((level) => ({ level, own: sorted([level]) })).filter(({ own }) => own.length > 0)
        .map(({ level, own }) => ({ level, rounds: own.length, seconds: percentile(own, 0.5) })),
    }];
  });
}

const share = (part: number, whole: number) => (whole === 0 ? "–" : `${((100 * part) / whole).toFixed(1)}%`);

/** The report's sections on Fusion, as lines. */
export function fusionMarkdown(lengths: readonly LengthResult[], play: readonly PlayResult[]): string[] {
  const { levels, minutes } = TARGET;
  const together = `levels ${levels[0]}–${levels.at(-1)}`;
  return [
    "", "## Length of Fusion rounds", "",
    `Medians between CPUs of equal level with the same games. The aim is ${minutes.join("–")} minutes over ${together} together. Missing it doesn't fail the playtest.`, "",
    table(
      ["Games", `Median, ${together}`, "Middle half", "Rounds", "Aim", ...CPU_LEVELS.map((level) => `Level ${level}`)],
      lengths.map((l) => [
        l.board, time(l.seconds), `${time(l.p25)}–${time(l.p75)}`, l.rounds, l.meetsLength ? "met" : "**missed**",
        ...CPU_LEVELS.map((level) => {
          const own = l.levels.find((entry) => entry.level === level);
          return own ? time(own.seconds) : "–";
        }),
      ]),
    ),
    "", "## Helpers and chains in Fusion", "",
    `The same rounds, ${together}, over both players. Fillers and shifters are shares of all pieces that landed. "Cleared" means that something cleared before the next piece came, and "changed" that the shifter was changed at least once in play. Chains are counted once, by their last link.`, "",
    table(
      ["Games", "Fillers", "Cleared", "Shifters", "Cleared", "Changed", ...Array.from({ length: LONGEST_COLUMN }, (_, i) => `Chains of ${i + 1}${i + 1 === LONGEST_COLUMN ? "+" : ""}`), "Longest", "Swaps per 100 pieces"],
      play.map(({ board, pieces, fillers, shifters, chains, longest, swaps }) => {
        const all = chains.reduce((sum, count) => sum + count, 0);
        return [
          board, share(fillers.placed, pieces), share(fillers.cleared, fillers.placed), share(shifters.placed, pieces), share(shifters.cleared, shifters.placed),
          share(shifters.changed, shifters.placed), ...chains.map((count) => share(count, all)), longest, ((100 * swaps) / pieces).toFixed(1),
        ];
      }),
    ),
  ];
}
