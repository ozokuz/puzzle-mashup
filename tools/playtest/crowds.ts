import { describeBoard } from "../../src/core/board";
import { table } from "./markdown";
import type { Compared, PlaytestCase } from "./playRound";
import type { ReportedRound } from "./report";
import { winRate, type WinRate } from "./stats";

/** How players who differ in one thing do against each other among three or more. */
export interface GroupResult extends Compared {
  /** Finished rounds, those won by several players together included. */
  rounds: number;
  groups: {
    group: string;
    /** Rounds in which the group had a player. */
    rounds: number;
    /** Of those, won by one of its players alone. */
    wins: number;
    winRate: WinRate;
    /** What its share of the players would give, in percent. */
    chance: number;
    /** The mean position of its players in percent: 100 is always first, 0 always last, and 50 is chance. With its 95% confidence interval. */
    position: { mean: number; low: number; high: number };
  }[];
}

const LABELS = { even: "Even", eliminations: "Eliminations", random: "Random", payback: "Payback" };

/** The group a seat is in, by what the case compares. */
export function labelOf(test: Pick<PlaytestCase, "match" | "targeting" | "compared">, seat: number): string {
  const choice = test.targeting?.[seat];
  if (choice === undefined || test.compared?.what === "game") return describeBoard(test.match.seats[seat]!.board);
  return typeof choice === "number" ? "One opponent" : LABELS[choice];
}

interface Tally {
  wins: number;
  /** Expected wins. */
  chance: number;
  /** One per round. */
  positions: number[];
}

/** In percent, by seat. Those who share a position get the middle of the places they take up. */
function positionsOf(finish: readonly (readonly number[])[]): Map<number, number> {
  const others = finish.flat().length - 1;
  const positions = new Map<number, number>();
  let ahead = 0;
  for (const group of finish) {
    for (const seat of group) positions.set(seat, 100 * (1 - (ahead + (group.length - 1) / 2) / others));
    ahead += group.length;
  }
  return positions;
}

/** `cases` and `results` go together. A comparison made in several places also gets one with all of them. */
export function compareGroups(cases: readonly PlaytestCase[], results: readonly (readonly ReportedRound[])[]): GroupResult[] {
  const comparisons = new Map<string, Compared & { rounds: number; tallies: Map<string, Tally> }>();
  const places = new Map<Compared["what"], Set<string>>();
  for (const { compared } of cases) if (compared) places.set(compared.what, (places.get(compared.what) ?? new Set()).add(compared.where));
  cases.forEach((test, i) => {
    const { compared } = test;
    if (!compared) return;
    const { what, where } = compared;
    for (const place of places.get(what)!.size > 1 ? [ALL, where] : [where]) {
      const key = `${what} ${place}`;
      const own = comparisons.get(key) ?? { what, where: place, rounds: 0, tallies: new Map<string, Tally>() };
      comparisons.set(key, own);
      for (const { outcome, winners, finish } of results[i]!) {
        if (outcome !== "finished" || !finish) continue;
        own.rounds++;
        const positions = positionsOf(finish);
        const groups = new Map<string, number[]>();
        for (const seat of positions.keys()) groups.set(labelOf(test, seat), [...(groups.get(labelOf(test, seat)) ?? []), seat]);
        for (const [group, seats] of groups) {
          const tally = own.tallies.get(group) ?? { wins: 0, chance: 0, positions: [] };
          own.tallies.set(group, tally);
          if (winners.length === 1 && seats.includes(winners[0]!)) tally.wins++;
          tally.chance += seats.length / positions.size;
          tally.positions.push(seats.reduce((sum, seat) => sum + positions.get(seat)!, 0) / seats.length);
        }
      }
    }
  });
  return [...comparisons.values()].map(({ what, where, rounds, tallies }) => ({
    what, where, rounds,
    groups: [...tallies].map(([group, { wins, chance, positions }]) => ({
      group, rounds: positions.length, wins, winRate: winRate(wins, positions.length), chance: tenth((100 * chance) / positions.length), position: meanOf(positions),
    })).sort((a, b) => b.position.mean - a.position.mean),
  }));
}

const ALL = "all together";
const tenth = (value: number) => Math.round(value * 10) / 10;

/** With its 95% confidence interval. Rounds don't depend on each other, though players of one round do. */
function meanOf(values: readonly number[]): { mean: number; low: number; high: number } {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  if (values.length < 2) return { mean: tenth(mean), low: 0, high: 100 };
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1);
  const spread = 1.96 * Math.sqrt(variance / values.length);
  return { mean: tenth(mean), low: tenth(Math.max(0, mean - spread)), high: tenth(Math.min(100, mean + spread)) };
}

const HEADINGS: Record<Compared["what"], string> = {
  game: "Games among many players",
  targeting: "Targeting strategies",
};

/** The report's sections on them, as lines. */
export function groupsMarkdown(results: readonly GroupResult[]): string[] {
  return (Object.keys(HEADINGS) as Compared["what"][]).flatMap((what) => {
    const own = results.filter((result) => result.what === what);
    if (own.length === 0) return [];
    return [
      "", `## ${HEADINGS[what]}`, "",
      "“Won” is how many of the rounds one of the group's players won, and “Chance” what it would be if all players were equal. “Position” is the mean finishing position: 100 is always first, 50 is chance and 0 always last. Ranges are 95% confidence intervals.", "",
      table(
        ["Where", "Group", "Won", "95% range", "Chance", "Position", "95% range", "Rounds"],
        own.flatMap(({ where, groups }) => groups.map((g) => [
          where, g.group, `${g.winRate.percent}%`, `${g.winRate.low}–${g.winRate.high}%`, `${g.chance}%`, g.position.mean, `${g.position.low}–${g.position.high}`, g.rounds,
        ])),
      ),
    ];
  });
}
