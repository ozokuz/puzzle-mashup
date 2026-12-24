import { builtBoards, fusionBoards, type BoardSetup } from "../../src/core/board";
import { CPU_LEVELS, type CpuLevel } from "../../src/core/cpu/levels";
import { RULE_PRESETS, type RulePreset } from "../../src/core/gameModes";
import { DEFAULT_SCORING, type ScoringChoices } from "../../src/core/room/series";
import { TARGETING_STRATEGIES, type TargetingChoice } from "../../src/core/targeting";
import type { LinkQuality } from "../../src/net/simulatedLink";
import { TROUBLES, type RoomPlan } from "./playRoom";
import type { PlaytestCase } from "./playRound";
import type { PlayerSpec } from "./players";

/** First seeds, far from any that was used before. The trial found the plan's own mistakes, so the record has others. */
export const RECORD_SEED = 7_000_001;
export const TRIAL_SEED = 7_100_001;

/** Seeds that one comparison may use for each of its seat orders. */
const SEEDS_PER_ORDER = 1000;

const cpu = (level: CpuLevel): PlayerSpec => ({ kind: "cpu", level });
const times = <T>(count: number, of: (i: number) => T) => Array.from({ length: count }, (_, i) => of(i));

/** Every game on one preset. */
const games = (preset: RulePreset): BoardSetup[] => builtBoards().filter((board) => "rulePreset" in board && board.rulePreset === preset);
/** `count` seats with these boards in turn, starting at `from`. */
const inTurn = (boards: readonly BoardSetup[], count: number, from = 0) => times(count, (i) => boards[(from + i) % boards.length]!);
const nameOf = (board: BoardSetup) => (board.gameMode === "fusion" ? `Fusion of ${board.games.join(", ")}` : board.gameMode);

/**
 * More than two players: every game and targeting strategy against the others, every scoring mode, and online matches in
 * which connections break and people come and go. Long rounds are first, so that the threads finish together.
 * The trial plays one in `reduce` rounds, and at least one of every case.
 */
export function manyPlayers(seed: number, links: Record<"good" | "average" | "poor", LinkQuality>, reduce = 1): PlaytestCase[] {
  const versus = games("modern");
  const fusion = fusionBoards();
  const everyGame = fusion.find((board) => board.gameMode === "fusion" && board.games.length === 4)!;
  const sizes = [99, 8, 4, 3];

  const one = (name: string, boards: BoardSetup[], player: PlayerSpec | ((seat: number) => PlayerSpec), rounds: number, more: Partial<PlaytestCase> = {}): PlaytestCase => ({
    name: `${boards.length} players, ${name}`,
    match: { matchType: boards[0]!.gameMode === "fusion" ? "fusion" : "versus", seats: boards.map((board) => ({ board })) },
    players: boards.map((_, seat) => (typeof player === "function" ? player(seat) : player)),
    rounds: Math.ceil(rounds / reduce), firstSeed: seed, ...more,
  });

  /** The same players in each seat order, all with their own seeds. */
  const orders = (count: number, of: (order: number) => PlaytestCase) =>
    times(count, (order) => {
      const test = of(order);
      return { ...test, name: `${test.name}, order ${order + 1}`, firstSeed: seed + order * SEEDS_PER_ORDER };
    });

  /** Equal CPUs with different games. */
  const compareGames = (count: number, kind: string, boards: readonly BoardSetup[], level: CpuLevel, rounds: number, seatOrders = boards.length) =>
    orders(seatOrders, (order) =>
      one(`${kind}, CPU level ${level}`, inTurn(boards, count, order), cpu(level), rounds, { compared: { what: "game", where: `${kind}, ${count} players, level ${level}` } }));

  /** Equal CPUs with the same game that differ only in their strategy. Among 99, every strategy gets every game about equally often. */
  const compareTargeting = (count: number, kind: string, boards: readonly BoardSetup[], level: CpuLevel, rounds: number) =>
    orders(TARGETING_STRATEGIES.length, (order) =>
      one(`${kind}, every strategy, CPU level ${level}`, inTurn(boards, count), cpu(level), rounds, {
        targeting: times(count, (seat): TargetingChoice => TARGETING_STRATEGIES[(Math.floor(seat / boards.length) + (seat % boards.length) + order) % TARGETING_STRATEGIES.length]!),
        compared: { what: "targeting", where: `${kind}, ${count} players, level ${level}` },
      }));

  const placement = (choices: Partial<ScoringChoices>): ScoringChoices => ({ ...DEFAULT_SCORING, mode: "placement", ...choices });
  const scorings: [string, ScoringChoices][] = [
    ["first to 2 wins", { ...DEFAULT_SCORING, mode: "firstTo", wins: 2 }],
    ["points by players, 3 rounds, tiebreak", placement({ schedule: "playerCount", rounds: 3 })],
    ["points by players, target of 20, shared win", placement({ schedule: "playerCount", end: "points", points: 20, tie: "shared" })],
    ["15-point curve, 3 rounds, shared win", placement({ schedule: "curve15", rounds: 3, tie: "shared" })],
    ["15-point curve, target of 30, tiebreak", placement({ schedule: "curve15", end: "points", points: 30 })],
  ];

  const online = (name: string, boards: BoardSetup[], plan: RoomPlan, scoring: ScoringChoices, matches: number, level: CpuLevel = 3) =>
    one(`online, ${name}`, boards, cpu(level), matches, { scoring, room: plan, choosing: 600 });
  const short = placement({ rounds: 2 });
  const guests = (link: LinkQuality, ...people: number[]) => people.map((count) => ({ people: count, link }));
  const absence = [["pauses for lost players", false], ["eliminates lost players", true]] as const;

  return [
    // Online with 99. The host's CPUs take most seats, and every computer plays all boards.
    ...absence.map(([rule, eliminateAbsent], i) => online(`${i === 0 ? "Versus" : "Fusion"}, ${rule}`, inTurn(i === 0 ? versus : fusion, 99),
      { hostPeople: 1, guests: guests(links.average, 1, 1, 2), eliminateAbsent, trouble: [...TROUBLES] }, placement({ rounds: 1, tie: "shared" }), 1, 1)),

    // Games against each other.
    ...compareGames(99, "every combination in Fusion", fusion, 3, 1, 4),
    ...compareTargeting(99, "Fusion", fusion, 3, 1),
    ...compareTargeting(99, "Modern", versus, 3, 2),
    ...RULE_PRESETS.flatMap((preset) => compareGames(99, `every ${preset} game`, games(preset), 3, 1)),
    ...([3, 5] as const).flatMap((level) => compareGames(8, "every combination in Fusion", fusion, level, 3)),
    ...RULE_PRESETS.flatMap((preset) => [
      ...([3, 5] as const).flatMap((level) => compareGames(8, `every ${preset} game`, games(preset), level, 8)),
      ...CPU_LEVELS.flatMap((level) => compareGames(4, `every ${preset} game`, games(preset), level, 10)),
      ...CPU_LEVELS.flatMap((level) => compareGames(3, `three ${preset} games`, games(preset), level, 5)),
    ]),
    ...([1, 3, 5] as const).flatMap((level) => compareGames(4, "every combination in Fusion", fusion, level, 2)),
    ...([1, 3, 5] as const).flatMap((level) => compareGames(3, "every combination in Fusion", fusion, level, 2)),

    // Targeting strategies against each other.
    ...[...versus, everyGame].flatMap((board) => [
      ...compareTargeting(8, nameOf(board), [board], 3, 15),
      ...compareTargeting(4, nameOf(board), [board], 3, 50),
    ]),
    // Everybody picks strategies and opponents at random, or attacks the next player for the whole round.
    ...sizes.flatMap((count) => [["Versus", versus], ["Fusion", fusion]].flatMap(([kind, boards]) => [
      one(`${kind as string}, choosing targets all the time`, inTurn(boards as BoardSetup[], count), cpu(2), count === 99 ? 2 : 20, { choosing: 120 }),
      one(`${kind as string}, each attacks the next one`, inTurn(boards as BoardSetup[], count), cpu(3), count === 99 ? 1 : 10, { targeting: times(count, (seat) => (seat + 1) % count) }),
      one(`${kind as string}, random buttons`, inTurn(boards as BoardSetup[], count), { kind: "random" }, count === 99 ? 10 : 100, { choosing: 300 }),
    ])),

    // Whole matches. CPUs of different levels, because equal ones would rarely end a First-to.
    ...scorings.flatMap(([name, scoring]) => [
      ...sizes.filter((count) => count < 99).map((count) => one(name, inTurn(versus, count), (seat) => cpu(CPU_LEVELS[seat % CPU_LEVELS.length]!), 6, { scoring })),
      one(`Fusion, ${name}`, inTurn(fusion, 4), (seat) => cpu(CPU_LEVELS[seat % CPU_LEVELS.length]!), 4, { scoring }),
      ...sizes.map((count) => one(`random buttons, ${name}`, inTurn(versus, count), { kind: "random" }, count === 99 ? 2 : 40, { scoring })),
    ]),

    // Online matches. Everything that can go wrong does, in every round.
    ...Object.entries(links).flatMap(([quality, link]) => absence.flatMap(([rule, eliminateAbsent]) =>
      [["Versus", versus], ["Fusion", fusion]].flatMap(([kind, boards], i) => {
        const name = `${kind as string}, ${quality} link, ${rule}`;
        const seats = (count: number) => inTurn(boards as BoardSetup[], count, count);
        const trouble = [...TROUBLES];
        return [
          online(name, seats(8), { hostPeople: 2, guests: guests(link, 1, 2, 1, 1), eliminateAbsent, trouble }, short, 2),
          online(`${name}, host without a seat`, seats(4), { hostPeople: 0, guests: guests(link, 1, 1, 1, 1), eliminateAbsent, trouble }, scorings[i]![1], 3),
          online(name, seats(3), { hostPeople: 1, guests: guests(link, 1, 1), eliminateAbsent, trouble }, short, 4),
        ];
      }))),
  ];
}

/**
 * Whether #58's last changes touch it, so that the record plays it last: a CPU of level 1 to 3 at Modern Tetra, or an
 * attack from Tetra on Modern Capsule or from Capsule on Modern Tetra. The attacker's preset doesn't matter.
 * Filter the finished plan with it, so that the seeds stay the same.
 */
export function waitsForModernTetra({ match, players }: PlaytestCase): boolean {
  const boards = match.seats.map(({ board }) => board);
  const has = (game: string, preset?: RulePreset) => boards.some((board) => board.gameMode === game && (!preset || ("rulePreset" in board && board.rulePreset === preset)));
  const hasLowTetra = players.some((player, seat) => {
    const board = boards[seat]!;
    return player.kind === "cpu" && player.level <= 3 && board.gameMode === "tetra" && board.rulePreset === "modern";
  });
  return hasLowTetra || (has("capsule", "modern") && has("tetra")) || (has("tetra", "modern") && has("capsule"));
}
