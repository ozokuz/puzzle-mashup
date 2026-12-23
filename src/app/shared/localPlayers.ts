import type { Profile } from "./profiles";

/** The devices a local player can hold. Several may share one, such as two people at a keyboard. */
export const DEVICE_CHOICES = ["keyboard", "controller1", "controller2", "controller3", "controller4"] as const;
export type DeviceChoice = (typeof DEVICE_CHOICES)[number];

/** How one person on this computer plays. */
export interface LocalPlayer {
  device: DeviceChoice;
  profileId: string;
}

const LOCAL_PLAYERS = 2;

/** Reads saved choices from untrusted JSON. A profile that is gone gives way to the first one. */
export function readLocalPlayers(raw: unknown, profiles: readonly Profile[]): LocalPlayer[] {
  return Array.from({ length: LOCAL_PLAYERS }, (_, seat) => {
    const saved = Array.isArray(raw) ? (raw[seat] as Partial<LocalPlayer> | null | undefined) : undefined;
    // With nothing saved, each player starts with their own profile.
    const fallback = saved ? profiles[0]! : (profiles[seat] ?? profiles[0]!);
    return {
      device: DEVICE_CHOICES.find((device) => device === saved?.device) ?? "keyboard",
      profileId: (profiles.find(({ id }) => id === saved?.profileId) ?? fallback).id,
    };
  });
}
