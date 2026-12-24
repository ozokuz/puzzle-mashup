import type { MatchSeries, ScoringChoices } from "../../src/core/room/series";

/** GDD 5.3, in its words: "first place gets the number of players, second gets two fewer, then one fewer per place down to 0". */
function playerCountPoints(players: number, place: number): number {
  let points = players;
  for (let at = 2; at <= place; at++) points = Math.max(0, points - (at === 2 ? 2 : 1));
  return points;
}

/** GDD 5.3: "first place gets 15. Everyone else gets round(12 × ((players − place) / (players − 1))²)". */
const curvePoints = (players: number, place: number) => (place === 1 ? 15 : Math.round(12 * ((players - place) / (players - 1)) ** 2));

const byNumber = (seats: Iterable<number>) => [...seats].sort((a, b) => a - b);

/**
 * GDD 5.3 worked out a second time, from the finishing positions alone, to compare a match with. Seats are the lobby's.
 */
export class ScoringRules {
  private readonly mode: "firstTo" | "placement";
  private readonly points: number[];
  private readonly wins: number[];
  /** Out of the match: kicked or gone. */
  private readonly out = new Set<number>();
  private counted = 0;
  private tied: number[] = [];
  /** Tiebreak rounds in a row that everyone in them lost together. */
  private undecided = 0;
  private winners: number[] = [];

  constructor(private readonly choices: ScoringChoices, private readonly seats: number) {
    this.mode = choices.mode ?? (seats === 2 ? "firstTo" : "placement");
    this.points = Array.from({ length: seats }, () => 0);
    this.wins = [...this.points];
  }

  get isOver(): boolean {
    return this.winners.length > 0;
  }

  /** Who has to play the next round. */
  get players(): number[] {
    return this.tied.length > 0 ? this.tied : this.roster();
  }

  private roster(): number[] {
    return Array.from({ length: this.seats }, (_, seat) => seat).filter((seat) => !this.out.has(seat));
  }

  /** The result of a round, best first in groups that share a position. `out` are all who are out of the match by its end. */
  record(finish: readonly (readonly number[])[], out: readonly number[] = []): void {
    if (this.isOver) throw new Error("A round was played after the match was over");
    const { players } = this;
    if (byNumber(finish.flat()).join() !== byNumber(players).join()) throw new Error(`Players ${players.join()} had to play, but ${byNumber(finish.flat()).join()} did`);
    const isTiebreak = this.tied.length > 0;
    for (const seat of finish[0]!) this.wins[seat]!++;
    if (this.mode === "placement" && !isTiebreak) {
      const isCurve = (this.choices.schedule ?? (this.seats >= 9 ? "curve15" : "playerCount")) === "curve15";
      let ahead = 0;
      for (const group of finish) {
        for (const seat of group) this.points[seat]! += (isCurve ? curvePoints : playerCountPoints)(players.length, ahead + 1);
        ahead += group.length;
      }
    }
    if (!isTiebreak) this.counted++;
    for (const seat of out) this.out.add(seat);
    this.undecided = isTiebreak && finish.length === 1 ? this.undecided + 1 : 0;
    this.decide(finish, isTiebreak ? finish[0]! : null);
  }

  /** Between rounds, more players are out. */
  drop(out: readonly number[], finish: readonly (readonly number[])[]): void {
    if (this.isOver || out.every((seat) => this.out.has(seat))) return;
    for (const seat of out) this.out.add(seat);
    if (this.roster().length < 2 || this.tied.length > 0) this.decide(finish, this.tied.length > 0 ? this.tied : null);
  }

  /** `leaders` are those whom a tiebreak has left. */
  private decide(finish: readonly (readonly number[])[], leaders: readonly number[] | null): void {
    const roster = this.roster();
    const { choices } = this;
    this.tied = [];
    if (roster.length < 2) {
      this.winners = roster.length === 1 ? roster : [...finish[0]!];
      return;
    }
    if (this.mode === "firstTo") {
      this.winners = roster.filter((seat) => this.wins[seat]! >= choices.wins);
      return;
    }
    const isDone = choices.end === "rounds" ? this.counted >= choices.rounds : Math.max(...this.points) >= choices.points;
    if (!isDone && !leaders) return;
    const staying = (leaders ?? []).filter((seat) => !this.out.has(seat));
    const most = Math.max(...roster.map((seat) => this.points[seat]!));
    const first = staying.length > 0 ? staying : roster.filter((seat) => this.points[seat] === most);
    if (first.length === 1 || choices.tie === "shared" || this.undecided >= 3) this.winners = byNumber(first);
    else this.tied = byNumber(first);
  }

  /** Throws unless the match stands as it should. */
  check(series: MatchSeries): void {
    const same = (what: string, shown: readonly number[], expected: readonly number[]) => {
      if (shown.join() !== expected.join()) throw new Error(`${what}: ${shown.join() || "nobody"} instead of ${expected.join() || "nobody"}`);
    };
    same("Points", series.points, this.points);
    same("Round wins", series.roundWins, this.wins);
    same("Out of the match", series.outOfMatch, byNumber(this.out));
    same("Winners", byNumber(series.winners), byNumber(this.winners));
    same("Tied for the lead", this.isOver ? [] : byNumber(series.tied), this.tied);
  }
}
