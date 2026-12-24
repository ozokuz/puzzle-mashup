/** Seeded integer random numbers (sfc32). The state is plain data, so it saves and restores with the board. */
export type RandomStream = [number, number, number, number];

const UINT32 = 0x1_0000_0000;

/** Mixes any number of integers into one uint32. */
export function mixSeed(...parts: number[]): number {
  let h = 0x9e3779b9;
  for (const part of parts) {
    h = Math.imul(h ^ (part >>> 0), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    h ^= h >>> 16;
  }
  return h >>> 0;
}

export function createStream(seed: number): RandomStream {
  const stream: RandomStream = [mixSeed(seed, 1) | 0, mixSeed(seed, 2) | 0, mixSeed(seed, 3) | 0, 1];
  for (let i = 0; i < 12; i++) nextUint32(stream);
  return stream;
}

export function nextUint32(s: RandomStream): number {
  const t = (((s[0] + s[1]) | 0) + s[3]) | 0;
  s[3] = (s[3] + 1) | 0;
  s[0] = s[1] ^ (s[1] >>> 9);
  s[1] = (s[2] + (s[2] << 3)) | 0;
  s[2] = (((s[2] << 21) | (s[2] >>> 11)) + t) | 0;
  return t >>> 0;
}

/** An unbiased integer in 0..bound-1. */
export function nextInt(stream: RandomStream, bound: number): number {
  const limit = UINT32 - (UINT32 % bound);
  let value = nextUint32(stream);
  while (value >= limit) value = nextUint32(stream);
  return value % bound;
}

/** The columns 0..width-1 in random order. The same roll always gives the same order. */
export function shuffledColumns(width: number, roll: number): number[] {
  const stream = createStream(roll);
  const columns = Array.from({ length: width }, (_, x) => x);
  for (let i = width - 1; i > 0; i--) {
    const j = nextInt(stream, i + 1);
    [columns[i], columns[j]] = [columns[j]!, columns[i]!];
  }
  return columns;
}

/**
 * One seed per kind of random choice, so drawing from one never shifts another (GDD 3.3).
 * Every seat gets the same piece seed: players of the same game are dealt the same pieces.
 */
export interface BoardSeeds {
  pieces: number;
  garbage: number;
  other: number;
}

export function seedsForSeat(matchSeed: number, round: number, seat: number): BoardSeeds {
  return {
    pieces: mixSeed(matchSeed, round, 1),
    garbage: mixSeed(matchSeed, round, 2, seat),
    other: mixSeed(matchSeed, round, 3, seat),
  };
}

/** For ties between targets and for the Random strategy, which no board depends on. */
export function refereeSeed(matchSeed: number, round: number): number {
  return mixSeed(matchSeed, round, 4);
}
