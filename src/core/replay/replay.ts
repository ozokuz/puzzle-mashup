import type { BoardSetup } from "../board";
import { MATCH_TYPES, MAX_SEATS, type MatchType } from "../match";
import { fields } from "../plainData";
import { readFusionBoard, type BoardChoice } from "../room/lobby";
import { readSeries, type MatchSeries } from "../room/series";
import { readGame } from "../room/swapChoice";
import { boardsOf, SWAP_BOARDS } from "../swap";
import { readRecording, type RoundRecording } from "./recording";

/** How a replay file is laid out. Raise it when that changes. */
export const REPLAY_VERSION = 1;

/**
 * Raise it whenever a round with the same setup, seed and inputs would go differently: when the rules, timings or
 * attacks of any game change, or how random numbers are drawn. Replays from before then can't be played any more, and say so.
 * New default settings don't count, because every replay has its own. `tests/replay/rules.test.ts` notices most changes.
 */
export const RULES_VERSION = 4;

/** What a list of replays shows. Seats are the lobby's, and there is one player if somebody played alone. */
export interface ReplayInfo {
  /** When the match ended, in milliseconds since 1970. */
  playedAt: number;
  matchType: MatchType;
  players: ReplayPlayer[];
  /** Null for somebody who played alone. */
  series: MatchSeries | null;
  /** Per round, how many frames it took. */
  frames: number[];
}

export interface ReplayPlayer {
  name: string;
  /** Played at the computer that saved the replay. */
  isOwn: boolean;
  /** In the order they take turns. Only Swap has several. */
  boards: BoardChoice[];
}

export interface Replay {
  info: ReplayInfo;
  rounds: RoundRecording[];
}

/** Why a replay can't be watched: another version of the game wrote it, or it is damaged. */
export type ReplayProblem = "newer" | "older" | "broken";

/** The start of a file. With a problem there may still be something to show. */
export type ReplayHeader = { problem: null; info: ReplayInfo } | { problem: ReplayProblem; info: ReplayInfo | null };

const MAX_NAME_LENGTH = 100;

/** Without a prepared start, which a list doesn't show. */
function choiceOf(board: BoardSetup): BoardChoice {
  const { start: _, ...choice } = board;
  return choice;
}

export interface FinishedMatch {
  playedAt: number;
  players: { name: string; isOwn: boolean }[];
  series: MatchSeries | null;
  rounds: RoundRecording[];
}

export function createReplay({ playedAt, players, series, rounds }: FinishedMatch): Replay {
  // In the first round everybody still plays.
  const { matchType, seats } = rounds[0]!.setup;
  return {
    info: {
      playedAt, matchType, series, frames: rounds.map((round) => round.frames),
      players: players.map(({ name, isOwn }, seat) => ({ name, isOwn, boards: boardsOf(seats[seat]!).map(choiceOf) })),
    },
    rounds,
  };
}

/** Who played a round, by seat of the lobby, in the order of the round's own seats. */
export function playersIn({ series }: ReplayInfo, round: number): number[] {
  return series ? series.rounds[round]!.finish.flat().sort((a, b) => a - b) : [0];
}

/** How the match stood when a round began. */
export function seriesBefore(series: MatchSeries, round: number): MatchSeries {
  const rounds = series.rounds.slice(0, round);
  const { finish, isTiebreak } = series.rounds[round]!;
  return {
    ...series, rounds, tied: isTiebreak ? finish.flat().sort((a, b) => a - b) : [], winners: [],
    roundWins: series.roundWins.map((_, seat) => rounds.filter((own) => own.finish[0]!.includes(seat)).length),
    points: series.points.map((_, seat) => rounds.reduce((sum, own) => sum + own.points[seat]!, 0)),
  };
}

/**
 * The file. It is JSON, and everything but the rounds is on its first line, so that a list doesn't have to read all of it.
 */
export function writeReplay({ info, rounds }: Replay): string {
  const header = JSON.stringify({ version: REPLAY_VERSION, rules: RULES_VERSION, info });
  return `${header.slice(0, -1)},\n"rounds":[\n${rounds.map((round) => JSON.stringify(round)).join(",\n")}\n]}\n`;
}

/** Reads the first line of a file, or all of it. */
export function readReplayHeader(text: string): ReplayHeader {
  const end = text.indexOf("\n");
  const line = (end < 0 ? text : text.slice(0, end)).trimEnd();
  const { version, rules, info: raw } = fields(parse(line.endsWith(",") ? `${line.slice(0, -1)}}` : text));
  const info = readInfo(raw);
  if (!Number.isSafeInteger(version) || !Number.isSafeInteger(rules)) return { problem: "broken", info };
  if (Number(version) > REPLAY_VERSION || Number(rules) > RULES_VERSION) return { problem: "newer", info };
  if (Number(version) < REPLAY_VERSION || Number(rules) < RULES_VERSION) return { problem: "older", info };
  return info ? { problem: null, info } : { problem: "broken", info };
}

/** Reads a whole file, which can hold anything. */
export function readReplay(text: string): { problem: null; replay: Replay } | { problem: ReplayProblem } {
  const { problem, info } = readReplayHeader(text);
  if (problem) return { problem };
  const { rounds: raw } = fields(parse(text));
  const rounds = Array.isArray(raw) ? raw.map(readRecording) : [];
  const fits = rounds.length === info.frames.length && rounds.every((round, i) => round?.frames === info.frames[i] && round!.setup.seats.length === playersIn(info, i).length);
  return fits ? { problem: null, replay: { info, rounds: rounds as RoundRecording[] } } : { problem: "broken" };
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function readInfo(raw: unknown): ReplayInfo | null {
  const { playedAt, matchType, players, series: rawSeries, frames } = fields(raw);
  const type = MATCH_TYPES.find((own) => own === matchType);
  // The most that a date can hold.
  const isTime = Number.isSafeInteger(playedAt) && Math.abs(Number(playedAt)) <= 8.64e15;
  if (!isTime || !type || !Array.isArray(players) || players.length < 1 || players.length > MAX_SEATS) return null;
  const known = players.map(readPlayer);
  const series = rawSeries === null ? null : readSeries(rawSeries, players.length);
  if (!known.every((player) => player !== null) || !Array.isArray(frames) || !frames.every((count) => Number.isSafeInteger(count) && count > 0)) return null;
  if (rawSeries === null ? players.length > 1 || frames.length !== 1 : !series || series.winners.length === 0 || series.rounds.length !== frames.length || frames.length === 0) return null;
  return { playedAt: Number(playedAt), matchType: type, players: known, series, frames };
}

function readPlayer(raw: unknown): ReplayPlayer | null {
  const { name, isOwn, boards } = fields(raw);
  if (typeof name !== "string" || name.length > MAX_NAME_LENGTH || typeof isOwn !== "boolean" || !Array.isArray(boards)) return null;
  const known = boards.map((board) => readGame(board) ?? readFusionBoard(board));
  return known.length > 0 && known.length <= SWAP_BOARDS.most && known.every((board) => board !== undefined) ? { name, isOwn, boards: known } : null;
}
