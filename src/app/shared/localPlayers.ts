import { MAX_LOCAL_PLAYERS } from "../../core/room/lobby";
import type { Profile } from "./profiles";

/** The devices a local player can hold. Several may share one, such as two people at a keyboard. */
export const DEVICE_CHOICES = ["keyboard", "controller1", "controller2", "controller3", "controller4"] as const;
export type DeviceChoice = (typeof DEVICE_CHOICES)[number];

/** How one person on this computer plays. */
export interface LocalPlayer {
  device: DeviceChoice;
  profileId: string;
}

/** Everyone starts with this many. More are added with their seats. */
const LOCAL_PLAYERS = 2;

/** Reads saved choices from untrusted JSON. A profile that is gone gives way to the first one. */
export function readLocalPlayers(raw: unknown, profiles: readonly Profile[]): LocalPlayer[] {
  const all: unknown[] = Array.isArray(raw) ? raw.slice(0, MAX_LOCAL_PLAYERS) : [];
  return Array.from({ length: Math.max(LOCAL_PLAYERS, all.length) }, (_, index) => {
    const saved = all[index] as Partial<LocalPlayer> | null | undefined;
    // With nothing saved, each player starts with their own profile.
    const fallback = saved ? profiles[0]! : (profiles[index] ?? profiles[0]!);
    return {
      device: DEVICE_CHOICES.find((device) => device === saved?.device) ?? "keyboard",
      profileId: (profiles.find(({ id }) => id === saved?.profileId) ?? fallback).id,
    };
  });
}

/**
 * The local players with one more, up to `index`. Each new one gets a connected controller that nobody holds yet, or
 * else the keyboard, and the first profile.
 */
export function withLocalPlayer(players: readonly LocalPlayer[], index: number, profiles: readonly Profile[], isConnected: (device: DeviceChoice) => boolean): LocalPlayer[] {
  const all = [...players];
  while (all.length <= index) {
    const free = DEVICE_CHOICES.find((device) => device !== "keyboard" && isConnected(device) && !all.some((player) => player.device === device));
    all.push({ device: free ?? "keyboard", profileId: profiles[0]!.id });
  }
  return all;
}
