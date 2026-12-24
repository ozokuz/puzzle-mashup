import { expect } from "vitest";
import { Button } from "./drive";
import type { MatchSetup } from "../../src/core/match";
import type { LinkQuality } from "../../src/net/simulatedLink";
import type { Buttons, OnlineTable } from "./online";

export const modern = (gameMode: "tetra" | "blob" | "capsule" | "panel") => ({ gameMode, rulePreset: "modern" }) as const;
export const setupOf = (...boards: MatchSetup["seats"][number]["board"][]): MatchSetup => ({ matchType: "versus", seats: boards.map((board) => ({ board })) });
export const GOOD: LinkQuality = { delay: 1, jitter: 1 };
export const POOR: LinkQuality = { delay: 9, jitter: 12, hiccups: { percent: 1, ticks: 30 } };
export const nothing: Buttons = () => 0;
export const quadAt = (at: number): Buttons => (frame) => (frame === at ? Button.RotateCw : frame === at + 1 ? Button.HardDrop : 0);

/** The host with a CPU, a guest with two players and two guests with one each. A fourth only watches. */
export const MIXED = setupOf(modern("tetra"), modern("blob"), modern("capsule"), modern("panel"), modern("tetra"));
export const OWNERS = [0, 1, 1, 2, 3];

export function expectAgreement(online: OnlineTable): void {
  const [host, ...guests] = online.rounds;
  for (const [i, guest] of guests.entries()) {
    expect(guest.result, `guest ${i + 1}, seed ${online.seed}`).toEqual(host!.result);
    expect(guest.targeting).toEqual(host!.targeting);
  }
  for (const boards of online.boards()) expect(boards, `seed ${online.seed}`).toEqual(online.boards()[0]);
  for (const type of ["garbageSent", "garbageLanded", "garbageCancelled", "toppedOut"] as const) {
    for (const computer of online.rounds.keys()) expect(online.count(computer, type), `${type} at computer ${computer}`).toBe(online.count(0, type));
  }
}


/**
 * CPU rounds with five boards take minutes of play. So from here on one player after the other fills their own board.
 * The last one plays on, so everyone's position is known beforehand unless garbage is faster.
 */
export function endingFrom(start: number, buttons: readonly Buttons[]): Buttons[] {
  return buttons.map((held, seat) => (frame) => {
    const normal = held(frame);
    if (seat === buttons.length - 1 || frame < start + 250 * seat) return normal;
    return frame % 2 === 0 ? Button.HardDrop | Button.Raise : 0;
  });
}
