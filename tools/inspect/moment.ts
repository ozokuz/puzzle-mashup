import { describeBoard, type BoardSetup } from "../../src/core/board";
import type { BoardView } from "../../src/core/boardView";
import type { PlanInfo, RatedPlan } from "../../src/core/cpu/planner";
import type { Match, SavedMatch } from "../../src/core/match";
import { boardsOf } from "../../src/core/swap";
import { ROUND_LIMIT_FRAMES, type PlaytestCase } from "../playtest/playRound";
import { describePlayer, describeSeat, type PlayerSpec } from "../playtest/players";
import { replay, type Recording } from "../playtest/recording";
import { boardText, LEGEND } from "./boardText";
import { DecisionLog, type DecisionRecord } from "./decisions";

/** A round just before one of its frames is played. */
export interface Moment {
  ended: false;
  frame: number;
  views: BoardView[];
  saved: SavedMatch;
  seats: {
    /** In Swap, all of the seat's boards. */
    boards: BoardSetup[];
    game: string;
    /** Null for a recording, which doesn't say. */
    player: PlayerSpec | null;
    /** Null for a player without decisions. */
    decision: DecisionRecord | null;
  }[];
}

/** The round was over, or the recording stops, before the frame. `lastFrame` is the last one that can be shown. */
export interface Ended {
  ended: true;
  lastFrame: number;
  /** Seats from 1. Null if the round didn't get to its end. */
  winners: number[] | null;
}

const endOf = (match: Match): Ended => ({
  ended: true,
  // The position after the deciding frame is never played on.
  lastFrame: match.phase === "finished" ? match.roundFrame - 1 : match.roundFrame,
  winners: match.phase === "finished" ? match.winners.map((seat) => seat + 1) : null,
});

/** Plays a round of a case up to the frame. The CPUs have seen it and may have started to decide, but it isn't played. */
export function caseMoment(test: PlaytestCase, seed: number, frame: number): Moment | Ended {
  const log = new DecisionLog(test, seed);
  const { match } = log.round;
  while (match.phase === "playing" && match.roundFrame < Math.min(frame, ROUND_LIMIT_FRAMES)) log.step();
  if (match.phase === "finished" || match.roundFrame < frame) return endOf(match);
  log.round.choose();
  return momentOf(match, test.players.map((spec, seat) => ({ player: spec, decision: log.latestOf(seat) })));
}

/** Plays a recording up to the frame. */
export function recordingMoment(recording: Recording, frame: number): Moment | Ended {
  if ("link" in recording) throw new Error("This recording is of a round over a simulated link, which can't be inspected");
  if ("test" in recording) throw new Error("This recording is of an online match, which can't be inspected");
  const match = replay({ ...recording, buttons: recording.buttons.slice(0, frame) });
  if (match.phase === "finished" || match.roundFrame < frame) return endOf(match);
  return momentOf(match, recording.setup.seats.map(() => ({ player: null, decision: null })));
}

function momentOf(match: Match, seats: Omit<Moment["seats"][number], "game" | "boards">[]): Moment {
  return {
    ended: false, frame: match.roundFrame, views: match.views(), saved: match.save(),
    seats: seats.map((seat, i) => ({ boards: boardsOf(match.setup.seats[i]!), game: describeSeat(match.setup.seats[i]!), ...seat })),
  };
}

export function describeMoment({ frame, views, seats }: Moment): string {
  const games = [...new Set(views.flatMap((view) => [view, ...(view.swap?.others ?? [])]).map(({ gameMode }) => gameMode))];
  const isRecording = seats.some(({ player }) => player === null);
  return [
    `Before frame ${frame} is played. Positions are column,row from 0; row 0 is the floor.`,
    ...games.map((game) => `${game}: ${LEGEND[game]}`),
    ...(isRecording ? ["CPU decisions aren't available: a recording doesn't say which seats were CPUs, or their levels."] : []),
    ...seats.flatMap(({ boards, game, player, decision }, i) => [
      "",
      `seat ${i + 1}: ${game}${player === null ? "" : `, ${describePlayer(player)}`}`,
      ...swapLines(views[i]!, boards),
      ...(player === null ? [] : decision ? decisionLines(decision) : [player.kind === "cpu" ? "no decision yet" : "no decisions: only CPUs have them"]),
    ]),
  ].join("\n");
}

/** The active board. In Swap also the others, in the order in which they come, and the clock. */
function swapLines(view: BoardView, boards: readonly BoardSetup[]): string[] {
  const { swap } = view;
  if (!swap) return [boardText(view)];
  const { active, framesLeft, others, combo } = swap;
  const name = (at: number) => `board ${at + 1} of ${boards.length}, ${describeBoard(boards[at]!)},`;
  return [
    `${name(active)} is active. Swap in ${framesLeft} frames${combo ? `. Swap combo +${combo.bonusPercent}%, ${combo.framesLeft} frames left` : ""}`,
    boardText(view),
    ...others.flatMap((other, i) => [`${name((active + 1 + i) % boards.length)} was left`, boardText(other)]),
  ];
}

function decisionLines({ frame, options, optionCount, chosen, mistake, placements, followed }: DecisionRecord): string[] {
  const lines = [`latest decision, frame ${frame}${chosen === null ? ": still thinking" : `: option ${chosen + 1} of ${optionCount}${mistake ? ", a deliberate mistake" : ""}`}`];
  options.forEach((option, i) => lines.push(`${i === chosen ? ">" : " "} ${i + 1}. ${optionText(option)}`));
  if (placements) {
    for (const [name, best] of [["without hold", placements.withoutHold], ["with hold", placements.withHold]] as const) {
      lines.push(`  best placement ${name}: ${best ? `${optionText(best)}, ${best.considered ? "considered" : "not considered"}${best.ahead ? ", looking ahead from these alone" : ""}` : "none"}`);
    }
  }
  const { untilFrame, clears, chainLinks, garbageSent, garbageCancelled } = followed;
  if (untilFrame === frame) return [...lines, "followed by nothing yet"];
  return [
    ...lines,
    `followed so far by ${clears.length} clears${chainLinks === null ? "" : `, chain links ${chainLinks}`}, garbage sent ${garbageSent}, cancelled ${garbageCancelled}`,
  ];
}

function optionText({ plan: { kind, ...details }, score, scoreKind, ahead, board, placementScores, sequence }: RatedPlan<PlanInfo>): string {
  const words = Object.entries(details).filter(([, value]) => value !== null).map(([name, value]) => `${name}=${Array.isArray(value) ? value.join("+") || "none" : value}`);
  return [
    [kind, ...words].join(" "),
    score === null ? "no score" : `${scoreKind} score ${score}`,
    ...(sequence ? [`for a ${sequence.kind === "combo" ? "combo" : "perfect clear"} of ${sequence.pieces} pieces that sends ${sequence.units.toFixed(0)} units`] : []),
    ...(ahead ? [`${ahead.score} after ${ahead.pieces} pieces`] : []),
    ...(board ? [`board rating ${board.before} before, ${board.after} after`] : []),
    ...(placementScores ? [`best placement ${placementScores.withoutSwap} without, ${placementScores.afterSwap} after`] : []),
  ].join(", ");
}
