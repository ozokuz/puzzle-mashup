import { describeBoard, type BoardSetup } from "../../src/core/board";
import { OPTIONS_IN_REACH, type CpuDecision, type CpuObserver } from "../../src/core/cpu/cpuPlayer";
import { boardsOf } from "../../src/core/swap";
import type { CpuLevel } from "../../src/core/cpu/levels";
import type { MatchEvent } from "../../src/core/events";
import { CaseRound } from "../playtest/caseRound";
import { ROUND_LIMIT_FRAMES, type PlaytestCase } from "../playtest/playRound";

const CLEARS: readonly MatchEvent["type"][] = ["linesCleared", "blobsPopped", "capsulesCleared", "panelsCleared", "fusionCleared"];

/** A clear as the board reported it, with its frame. `chain` is its place in the chain, where the game has one. */
interface Clear {
  frame: number;
  [detail: string]: unknown;
}

/** What happened to the seat in a window of time. The decision needn't be the cause: see docs/architecture.md. */
export interface Followed {
  /** The seat's next decision, or the end of the round. The window stops before this frame. */
  untilFrame: number;
  clears: Clear[];
  /** The furthest link of a chain among the clears, or 0. Null in Tetra, which has no chains. */
  chainLinks: number | null;
  /** After cancelling and scaling. */
  garbageSent: number;
  /** Of its own waiting garbage. */
  garbageCancelled: number;
}

/** One line of the decisions file. */
export interface DecisionRecord {
  case: string;
  seed: number;
  frame: number;
  /** From 1, as in the names of cases. */
  seat: number;
  /** In Swap, of the board that was active. */
  game: string;
  level: CpuLevel;
  /** The best few. `chosen` is an index into them. */
  options: CpuDecision["options"];
  /** How many there were. */
  optionCount: number;
  chosen: CpuDecision["chosen"];
  mistake: boolean;
  placements?: NonNullable<CpuDecision["placements"]>;
  followed: Followed;
}

/** Collects the decisions of a round while it is played, and what follows them. */
export class DecisionLog {
  private readonly entries: { seat: number; board: BoardSetup; frame: number; decision: CpuDecision; followed: Followed }[] = [];
  private readonly latest = new Map<number, (typeof this.entries)[number]>();
  readonly round: CaseRound;

  constructor(private readonly test: PlaytestCase, private readonly seed: number) {
    if (test.link) throw new Error(`"${test.name}" is played over a simulated link, which can't be inspected`);
    if (test.scoring) throw new Error(`"${test.name}" is a whole match, which can't be inspected`);
    this.round = new CaseRound(test, seed, { observerFor: (seat) => this.observe(seat) });
  }

  private observe(seat: number): CpuObserver {
    const boards = boardsOf(this.test.match.seats[seat]!);
    return (decision) => {
      const board = boards[this.round.views[seat]!.swap?.active ?? 0]!;
      const frame = this.round.match.roundFrame;
      const followed = { untilFrame: frame, clears: [], chainLinks: board.gameMode === "tetra" ? null : 0, garbageSent: 0, garbageCancelled: 0 };
      const entry = { seat, board, frame, decision, followed };
      this.entries.push(entry);
      this.latest.set(seat, entry);
    };
  }

  /** Plays one frame. */
  step(): void {
    const { round } = this;
    const frame = round.match.roundFrame;
    round.play(round.choose());
    for (const [seat, { followed }] of this.latest) {
      followed.untilFrame = frame + 1;
      for (const event of round.events[seat]!) follow(followed, event, frame);
    }
  }

  /** The seat's last decision so far. Null if it has none. */
  latestOf(seat: number): DecisionRecord | null {
    const entry = this.latest.get(seat);
    return entry ? this.recordOf(entry) : null;
  }

  records(): DecisionRecord[] {
    return this.entries.map((entry) => this.recordOf(entry));
  }

  private recordOf({ seat, board, frame, decision, followed }: (typeof this.entries)[number]): DecisionRecord {
    const { options, chosen, mistake, placements } = decision;
    const player = this.test.players[seat]!;
    if (player.kind !== "cpu") throw new Error("Only CPUs decide");
    return {
      case: this.test.name, seed: this.seed, frame, seat: seat + 1,
      game: describeBoard(board), level: player.level,
      options: options.slice(0, OPTIONS_IN_REACH), optionCount: options.length, chosen, mistake,
      ...(placements ? { placements } : {}),
      followed,
    };
  }
}

function follow(followed: Followed, event: MatchEvent, frame: number): void {
  if (event.type === "garbageSent") followed.garbageSent += event.units;
  if (event.type === "garbageCancelled") followed.garbageCancelled += event.units;
  if (!CLEARS.includes(event.type)) return;
  const { type, seat: _, ...details } = event as Extract<MatchEvent, { seat: number }>;
  followed.clears.push({ frame, type, ...details });
  if ("chain" in event && followed.chainLinks !== null) followed.chainLinks = Math.max(followed.chainLinks, event.chain);
}

export interface InspectedRound {
  records: DecisionRecord[];
  frames: number;
  /** Seats from 1. Empty if the round was still going at the frame limit. */
  winners: number[];
  checksum: number;
}

/** Plays a whole round, up to the playtest's limit. */
export function decisionsOf(test: PlaytestCase, seed: number, frameLimit = ROUND_LIMIT_FRAMES): InspectedRound {
  const log = new DecisionLog(test, seed);
  const { match } = log.round;
  while (match.phase === "playing" && match.roundFrame < frameLimit) log.step();
  return { records: log.records(), frames: match.roundFrame, winners: match.winners.map((seat) => seat + 1), checksum: match.checksum() };
}
