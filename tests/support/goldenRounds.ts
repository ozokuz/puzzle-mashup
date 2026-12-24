import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { deflateSync, inflateSync } from "node:zlib";
import { builtBoards, describeBoard } from "../../src/core/board";
import type { MatchEvent } from "../../src/core/events";
import { createMatch, restoreMatch, type Match, type MatchSetup } from "../../src/core/match";
import { mixSeed } from "../../src/core/random";
import { RECORDED_TUNING } from "./oldDefaults";
import { playRandomly } from "./randomPlay";

export const GOLDEN_FILE = resolve(import.meta.dirname, "fixtures/twoPlayerRounds.json");
export const RANDOM_FILE = resolve(import.meta.dirname, "fixtures/twoPlayerRandom.json");

/** A two-player round as it was played before step 7, when a match knew only one opponent. */
export interface GoldenRound {
  name: string;
  setup: MatchSetup;
  seed: number;
  /** The round frame it starts at. Late ones have growing garbage and speed. */
  startFrame: number;
  /** Both seats' button masks, frame by frame, deflated. */
  buttons: string;
  frames: number;
  /** Over the match's and both seats' checksums after every 20th frame, and at the end. */
  checksum: number;
  /** Units sent and cancelled, to show that the round is worth comparing. */
  sent: number;
  cancelled: number;
}

export const packButtons = (masks: readonly number[][]): string => deflateSync(Buffer.from(Uint16Array.from(masks.flat()).buffer)).toString("base64");

export function unpackButtons(packed: string): number[][] {
  const bytes = inflateSync(Buffer.from(packed, "base64"));
  const masks = Array.from({ length: bytes.length / 2 }, (_, i) => bytes.readUInt16LE(i * 2));
  return Array.from({ length: masks.length / 2 }, (_, i) => masks.slice(i * 2, i * 2 + 2));
}

export function startGolden(setup: MatchSetup, seed: number, startFrame: number): Match {
  const saved = createMatch({ tuning: RECORDED_TUNING, ...setup }, seed).save();
  saved.state.round.frame = startFrame;
  return restoreMatch(saved);
}

/** Plays with `buttonsAt` until it has no more, and sums up what happened. */
export function sumUp(match: Match, buttonsAt: (frame: number, match: Match) => number[] | undefined): Pick<GoldenRound, "frames" | "checksum" | "sent" | "cancelled"> {
  let [frames, checksum, sent, cancelled] = [0, 0, 0, 0];
  const add = () => (checksum = mixSeed(checksum, match.checksum(), match.checksum(0), match.checksum(1)));
  for (let buttons = buttonsAt(0, match); buttons && match.phase === "playing"; buttons = buttonsAt(frames, match)) {
    for (const event of match.step(buttons) as MatchEvent[]) {
      if (event.type === "garbageSent") sent += event.units;
      if (event.type === "garbageCancelled") cancelled += event.units;
    }
    frames++;
    if (frames % 20 === 0) add();
  }
  add();
  return { frames, checksum, sent, cancelled };
}

export const goldenRounds = (): GoldenRound[] => JSON.parse(readFileSync(GOLDEN_FILE, "utf8")) as GoldenRound[];

/** Every pairing with random buttons, and with garbage from nobody, which counts as the opponent's. */
export function randomPairings(): { name: string; checksum: () => number }[] {
  return builtBoards().flatMap((a) =>
    builtBoards().map((b) => ({
      name: `${describeBoard(a)} vs ${describeBoard(b)}`,
      checksum: () => {
        let sum = 0;
        for (let seed = 1; seed <= 3; seed++) {
          playRandomly({ matchType: "versus", seats: [{ board: a }, { board: b }], tuning: RECORDED_TUNING }, seed, 6000, (match) => {
            if (match.roundFrame % 50 === 0 || match.phase === "finished") sum = mixSeed(sum, match.checksum(), match.checksum(0), match.checksum(1));
          });
        }
        return sum;
      },
    })),
  );
}

export const goldenPairings = (): Record<string, number> => JSON.parse(readFileSync(RANDOM_FILE, "utf8")) as Record<string, number>;
