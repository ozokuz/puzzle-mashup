import type { App } from "../app";
import { shortName } from "../ui/names";
import type { TargetingControls } from "../ui/screens/playScreen";
import type { Room } from "./room";

/** How the people here choose targets in a round. `players` are the lobby's seats that play it, in the round's order. */
export function roundTargeting(app: App, room: Room, players: readonly number[]): TargetingControls {
  const here = players.map((seat) => room.localPlayer(seat));
  return {
    controls: (i) => app.localTargeting(here[i]!),
    mouseSeat: () => here.indexOf(app.mouseOwner(here.filter((player) => player !== null))),
    names: players.map((seat) => shortName(room.lobby.seats[seat]!.player.name)),
  };
}
