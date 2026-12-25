import type { LobbySetup, SeatPlayer } from "../../core/room/lobby";

type Seat = Pick<LobbySetup["seats"][number], "player">;

const isSame = (a: SeatPlayer | undefined, b: SeatPlayer | undefined): boolean =>
  a?.kind === "person" && b?.kind === "person" && a.computer === b.computer && a.localPlayer === b.localPlayer;

/**
 * Tells the players of a lobby apart while seats come and go, because a seat's number and name only say its place.
 * People are known by their computer. CPUs are all alike, so they are counted: the third one stays the third.
 */
export class SeatIds {
  private seen: readonly Seat[] = [];
  private ids: number[] = [];
  private next = 0;

  /** `seats` is asked again each time. It gives a new list after every change. */
  constructor(private readonly seats: () => readonly Seat[]) {}

  /** One for each seat, in their order. */
  get all(): readonly number[] {
    const now = this.seats();
    if (now !== this.seen) {
      this.ids = this.follow(this.seen.map(({ player }) => player), now.map(({ player }) => player));
      this.seen = now;
    }
    return this.ids;
  }

  /** Where this player is now, or null once they are gone. */
  seatOf(id: number): number | null {
    const seat = this.all.indexOf(id);
    return seat < 0 ? null : seat;
  }

  private follow(before: readonly SeatPlayer[], now: readonly SeatPlayer[]): number[] {
    const placeBefore = (player: SeatPlayer) => before.findIndex((other) => isSame(other, player));
    // Nobody moved, so at most a CPU and a person took turns in a seat.
    const isInPlace = (player: SeatPlayer, seat: number) =>
      isSame(player, before[seat]) || (placeBefore(player) < 0 && (player.kind === "cpu" || before[seat]!.kind === "cpu"));
    if (before.length === now.length && now.every(isInPlace)) return this.ids;
    const cpus = before.flatMap(({ kind }, seat) => (kind === "cpu" ? [this.ids[seat]!] : []));
    return now.map((player) => (player.kind === "cpu" ? cpus.shift() : this.ids[placeBefore(player)]) ?? this.next++);
  }
}
