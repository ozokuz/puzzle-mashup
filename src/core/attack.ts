import { type GarbageReceiver, matchupPercent, type GarbageGame, type MatchTuning } from "./tuning";
import { sumOf, takeFrom, type SentAttack, type WaitingGarbage } from "./garbage";

/** 1 unit, in the parts that scaling works with: percent × percent × thousandths. */
export const UNIT = 100 * 100 * 1000;

/** What decides an attack's worth to one kind of board, and so its worth against that board's garbage. */
export interface AttackTable {
  /** That board plays the attacker's game, so the game's own garbage counts. */
  sameGame: boolean;
  /** The overall multiplier times the matchup percentage. */
  strength: number;
}

/**
 * What is left of an attack, for every kind of board it could go to, in parts of a unit. The attacker's seat
 * doesn't know which one that will be. Several amounts arrive as separate pieces.
 */
export type AttackAmounts = Record<string, number[]>;

/** Boards of the same kind take the same garbage. */
export function boardKind(board: GarbageReceiver): string {
  return board.gameMode === "fusion" ? "fusion" : `${board.gameMode} ${board.rulePreset}`;
}

export function attackTable(tuning: MatchTuning, sender: GarbageGame, receiver: GarbageReceiver): AttackTable {
  return { sameGame: receiver.gameMode === sender, strength: tuning.multiplierPercent * matchupPercent(tuning, sender, receiver) };
}

/** For garbage that no player sent, which only tests and playtests have. */
export const tableForNobody = (tuning: MatchTuning): AttackTable => ({ sameGame: false, strength: tuning.multiplierPercent * 100 });

/** Whole units, and the fraction left over. That starts with what was left before. */
export function wholeUnits(amounts: readonly number[], fraction: number): { units: number[]; fraction: number } {
  const units = amounts.map((amount) => {
    const total = amount + fraction;
    fraction = total % UNIT;
    return Math.floor(total / UNIT);
  });
  return { units, fraction };
}

/** A whole attack for a board with this table, piece by piece, in parts of a unit. */
export function attackParts({ units, sameGame, growth }: SentAttack, table: AttackTable): number[] {
  return ((table.sameGame && sameGame) || [units]).map((each) => each * table.strength * growth);
}

/** What `left` of `whole` is of another whole. Rounded up, so that no attack loses a unit to rounding. */
export function rescale(left: number, whole: number, otherWhole: number): number {
  return Number((BigInt(left) * BigInt(otherWhole) + BigInt(whole) - 1n) / BigInt(whole));
}

/**
 * An attack on its way through its sender's waiting garbage. The same clear is worth more against one game's
 * garbage than against another's, so what is left is a share of the attack, measured by the table it last met.
 */
export class AttackShare {
  private table: AttackTable | null = null;
  private left = 0;

  /** `fraction` is what the sender's earlier attacks left over. It is used first. */
  constructor(
    private readonly attack: SentAttack,
    public fraction: number,
  ) {}

  /** Uses up as much of the waiting garbage as it can, oldest first. Returns how many units that was. */
  cancel(waiting: WaitingGarbage[], tableOf: (garbage: WaitingGarbage) => AttackTable): number {
    let cancelled = 0;
    for (const garbage of waiting) {
      const table = tableOf(garbage);
      this.left = this.leftAgainst(table);
      this.table = table;
      const units = Math.min(garbage.units, Math.floor((this.fraction + this.left) / UNIT));
      const fromFraction = Math.min(this.fraction, units * UNIT);
      this.fraction -= fromFraction;
      this.left -= units * UNIT - fromFraction;
      garbage.units -= units;
      cancelled += units;
      if (garbage.units === 0) continue;
      // Less than a unit is left, and older garbage is in the way.
      this.fraction += this.left;
      this.left = 0;
      break;
    }
    return cancelled;
  }

  /** What is left for a board with this table. The attack is used up from its first part on. */
  amounts(table: AttackTable): number[] {
    const parts = this.parts(table);
    return takeFrom(parts, sumOf(parts) - this.leftAgainst(table));
  }

  private parts(table: AttackTable): number[] {
    return attackParts(this.attack, table);
  }

  /** The same share by another table. Rounded up, so that no attack loses a unit to rounding. */
  private leftAgainst(table: AttackTable): number {
    const whole = sumOf(this.parts(table));
    if (!this.table) return whole;
    if (this.left === 0) return 0;
    return rescale(this.left, sumOf(this.parts(this.table)), whole);
  }
}
