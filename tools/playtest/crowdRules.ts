import type { BoardView } from "../../src/core/boardView";
import type { MatchEvent } from "../../src/core/events";
import { isPanelGarbage } from "../../src/core/panel/panelCells";
import { Tile } from "../../src/core/tiles";
import type { TargetingChoice, TargetingInput } from "../../src/core/targeting";

/** What a round shows of its targets, by seat. -1 is nobody. */
export interface ShownTargets {
  targets: readonly number[];
  choices: readonly TargetingChoice[];
}

/** One frame of a round. */
export interface CrowdFrame {
  frame: number;
  /** What players chose on this frame. */
  chosen: readonly TargetingInput[];
  /** From nobody, stamped for this frame. */
  pressure: readonly { seat: number; units: number }[];
  events: readonly MatchEvent[];
  /** The boards after the frame. */
  views: readonly BoardView[];
  /** After the frame. */
  shown: ShownTargets;
}

/** Between these lies how much of its height a board has filled. */
type Stack = { low: number; high: number };

/** Exact but for Panel: the view doesn't tell a garbage block that is still coming in, nor how far one reaches above the board. */
function stackOf({ cells, width, height, visibleHeight, gameMode }: BoardView): Stack {
  let [low, high] = [0, 0];
  cells.forEach((tile, at) => {
    if (tile === Tile.Empty) return;
    const rows = Math.floor(at / width) + 1;
    high = rows;
    if (!isPanelGarbage(tile)) low = rows;
  });
  if (gameMode !== "panel") return { low: high / visibleHeight, high: high / visibleHeight };
  return { low: low / visibleHeight, high: high === height ? Infinity : high / visibleHeight };
}

/** The game of one of the player's boards in Swap, of which the view has the active one first. */
function gameOn(view: BoardView, board = 0): BoardView["gameMode"] {
  const boards = [view, ...(view.swap?.others ?? [])];
  return boards[(board - (view.swap?.active ?? 0) + boards.length) % boards.length]!.gameMode;
}

/**
 * The rules between players, GDD 5.2 and 5.3, followed from what everyone can see: who is aimed at, who gets garbage,
 * and who finishes where. It works them out by itself instead of asking the referee. Call `after` for every frame.
 */
export class CrowdRules {
  private readonly alive: boolean[];
  private readonly choices: TargetingChoice[];
  /** Units sent to each seat, those of the last frame apart. They wait from the next frame on. */
  private readonly sentTo: number[];
  private readonly sentNow: number[];
  /** The units of those that came from nobody, by seat. */
  private readonly fromNobody: number[];
  /** Units that landed or were cancelled, by seat. */
  private readonly used: number[];
  /** In Swap, what waits for each seat as its view last showed it. */
  private readonly waited: { active: number; units: number }[];
  /** Per seat, those who may have been the last to attack it. More than one after attacks on the same frame. Null: it can't be seen. */
  private readonly attackers: (Set<number> | null)[];
  /** Who fell, in groups that fell together. */
  private readonly fallen: number[][] = [];

  constructor(private shown: ShownTargets) {
    const perSeat = <T>(make: () => T) => shown.targets.map(make);
    this.alive = perSeat(() => true);
    this.choices = perSeat(() => "even");
    this.sentTo = perSeat(() => 0);
    this.sentNow = perSeat(() => 0);
    this.fromNobody = perSeat(() => 0);
    this.used = perSeat(() => 0);
    this.waited = perSeat(() => ({ active: 0, units: 0 }));
    this.attackers = perSeat(() => new Set<number>());
    this.checkTargets(new Set(), null);
  }

  after({ chosen, pressure, events, views, shown }: CrowdFrame): void {
    const { alive } = this;
    const before = this.shown.targets;
    const falling = events.flatMap((event) => (event.type === "toppedOut" ? [event.seat] : []));
    for (const seat of falling) {
      if (!alive[seat]) throw new Error(`Seat ${seat} fell twice`);
      alive[seat] = false;
    }
    if (falling.length > 0) this.fallen.push(falling);
    views.forEach((view, seat) => {
      if (view.alive !== alive[seat]) throw new Error(`Seat ${seat} is ${alive[seat] ? "in" : "out"}, but its board isn't`);
    });

    const change = [...this.sentNow];
    this.sentNow.forEach((units, seat) => (this.sentTo[seat]! += units));
    this.sentNow.fill(0);
    for (const { seat, units } of pressure) {
      this.sentTo[seat]! += units;
      change[seat]! += units;
      this.fromNobody[seat]! += units;
    }
    const attacked = new Set<number>();
    const senders = new Map<number, Set<number>>();
    for (const event of events) {
      if (event.type === "attack") attacked.add(event.seat);
      if (event.type === "garbageLanded" || event.type === "garbageCancelled") {
        this.used[event.seat]! += event.units;
        // On Panel it stopped waiting when it fell in, which can be long before.
        if (event.type === "garbageCancelled" || gameOn(views[event.seat]!, event.board) !== "panel") change[event.seat]! -= event.units;
      }
      if (event.type !== "garbageSent") continue;
      const { seat, to, units } = event;
      if (to !== before[seat]) throw new Error(`Seat ${seat} aimed at ${before[seat]}, but hit ${to}`);
      if (!alive[to]) throw new Error(`Seat ${to} is out, but got garbage`);
      if (!Number.isSafeInteger(units) || units <= 0) throw new Error(`Seat ${seat} sent ${units} units`);
      this.sentNow[to]! += units;
      senders.set(to, (senders.get(to) ?? new Set()).add(seat));
    }
    for (const seat of this.living()) {
      if (views[seat]!.swap) {
        this.checkSwapWaiting(seat, views[seat]!, change[seat]!);
        continue;
      }
      const rest = this.sentTo[seat]! - this.used[seat]!;
      const { waitingGarbage: waits, gameMode } = views[seat]!;
      // Panel's garbage waits no more once it falls in, but lands only at the bottom.
      if (gameMode === "panel" ? waits > rest : waits !== rest) throw new Error(`${waits} garbage waits for seat ${seat}, not ${rest}`);
    }

    this.rememberAttackers(senders);
    for (const { seat, choice } of chosen) if (alive[seat]) this.choices[seat] = choice;
    this.choices.forEach((choice, seat) => {
      if (typeof choice === "number" && !alive[choice]) this.choices[seat] = "random";
    });
    this.shown = { targets: [...shown.targets], choices: [...shown.choices] };
    const over = events.find((event) => event.type === "roundOver");
    if (over) return this.checkFinish(over.winners, over.finish);
    if (this.living().length < 2 && alive.length > 1) throw new Error("One player is left, but the round goes on");
    this.checkTargets(new Set([...attacked, ...chosen.map(({ seat }) => seat)]), views, before);
  }

  /**
   * A swap makes other units of what waits, so in Swap the balance runs from frame to frame, and starts anew at each swap.
   * Fractions of units wait unseen. Together they can make a unit more, or a unit less once something was cancelled.
   */
  private checkSwapWaiting(seat: number, { swap, waitingGarbage: units, gameMode }: BoardView, change: number): void {
    const before = this.waited[seat]!;
    const { active } = swap!;
    this.waited[seat] = { active, units };
    if (active !== before.active) return;
    const expected = before.units + change;
    if (units > expected + 1 || (gameMode !== "panel" && units < expected - 1)) throw new Error(`${units} garbage waits for seat ${seat}, not about ${expected}`);
  }

  private living(): number[] {
    return this.alive.flatMap((isAlive, seat) => (isAlive ? [seat] : []));
  }

  private rememberAttackers(senders: ReadonlyMap<number, ReadonlySet<number>>): void {
    this.attackers.forEach((last, seat) => {
      const now = [...(senders.get(seat) ?? [])].filter((other) => this.alive[other]);
      const known = last && new Set([...last].filter((other) => this.alive[other]));
      if (now.length === 0) {
        // Of several who may have been the last, one fell. If it was that one, nobody is left.
        this.attackers[seat] = known && last!.size > 1 && known.size < last!.size ? null : known;
      } else if (now.length > 1 && !known) {
        this.attackers[seat] = new Set(now);
      } else if (!(now.length > 1 && known!.size === 1 && now.includes([...known!][0]!))) {
        this.attackers[seat] = new Set(now);
      }
    });
  }

  /** `free` are those whose random target may have changed. */
  private checkTargets(free: ReadonlySet<number>, views: readonly BoardView[] | null, before: readonly number[] = this.shown.targets): void {
    const { alive, shown: { targets, choices } } = this;
    const living = this.living();
    const isBestFor = (values: ReadonlyMap<number, Stack>) => {
      // The two highest lower ends say for everybody what the others reach at least.
      const sure = [...values].sort(([, a], [, b]) => b.low - a.low).slice(0, 2);
      return (seat: number, target: number) => values.get(target)!.high >= (sure.find(([other]) => other !== seat)?.[1].low ?? 0);
    };
    const received = isBestFor(new Map(living.map((seat) => [seat, { low: -this.receivedBy(seat), high: -this.receivedBy(seat) }])));
    let tallest: ((seat: number, target: number) => boolean) | null = null;
    targets.forEach((target, seat) => {
      if (!alive[seat] || alive.length < 2) {
        if (target !== -1) throw new Error(`Seat ${seat} has nobody to aim at, but aims at ${target}`);
        return;
      }
      const choice = this.choices[seat]!;
      const wrong = (why: string) => new Error(`Seat ${seat} (${choice}) aims at ${target}: ${why}`);
      if (choices[seat] !== choice) throw wrong(`its choice is shown as ${choices[seat]}`);
      if (target === seat || !alive[target]) throw wrong("not a living opponent");
      const old = before[seat]!;
      const couldStay = old >= 0 && alive[old]!;
      if (typeof choice === "number") {
        if (target !== choice) throw wrong("not the one chosen");
      } else if (choice === "even" || choice === "eliminations") {
        // Nobody has a stack before the first frame.
        if (choice === "eliminations" && !views) return;
        const isBest = choice === "even" ? received : (tallest ??= isBestFor(new Map(living.map((own) => [own, stackOf(views![own]!)]))));
        if (!isBest(seat, target)) throw wrong(choice === "even" ? "others have received less" : "others are higher");
        const isExact = choice === "even" || living.every((own) => views![own]!.gameMode !== "panel");
        if (target !== old && couldStay && isExact && isBest(seat, old)) throw wrong(`${old} is still tied`);
      } else {
        const last = choice === "payback" ? this.attackers[seat]! : new Set<number>();
        if (last === null) return;
        if (last.size > 0) {
          if (!last.has(target)) throw wrong("somebody else attacked last");
          this.attackers[seat] = new Set([target]);
        } else if (target !== old && couldStay && !free.has(seat)) throw wrong(`left ${old} without an attack`);
      }
    });
  }

  /** From opponents. Garbage from nobody doesn't count for targets. */
  private receivedBy(seat: number): number {
    return this.sentTo[seat]! + this.sentNow[seat]! - this.fromNobody[seat]!;
  }

  private checkFinish(winners: readonly number[], finish: readonly (readonly number[])[]): void {
    const living = this.living();
    if (living.length > 1) throw new Error(`The round is over with ${living.length} players left`);
    const expected = [...(living.length > 0 ? [living] : []), ...[...this.fallen].reverse()].map((group) => [...group].sort((a, b) => a - b));
    // Alone there is nobody to win against.
    if (this.alive.length === 1) return;
    const shown = finish.map((group) => [...group].sort((a, b) => a - b));
    if (JSON.stringify(shown) !== JSON.stringify(expected)) throw new Error(`Finished as ${JSON.stringify(shown)}, not ${JSON.stringify(expected)}`);
    if (JSON.stringify([...winners].sort((a, b) => a - b)) !== JSON.stringify(expected[0])) throw new Error(`Won by ${winners.join()}, not ${expected[0]!.join()}`);
  }
}
