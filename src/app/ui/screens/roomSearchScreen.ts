import type { FoundRoom } from "../../../net/discovery";
import { PROTOCOL_VERSION } from "../../../net/protocol";
import type { App } from "../../app";
import { Menu, type MenuItem } from "../menu";
import type { Screen } from "../screen";
import { menuCard } from "./menuCard";

/** Lists the rooms on the local network. It searches for as long as it is open. */
export function roomSearchScreen(app: App, onPick: (address: string) => void): Screen {
  const close = () => app.screens.pop();
  const roomItem = ({ id, name, address, version }: FoundRoom): MenuItem => {
    const isOther = version !== PROTOCOL_VERSION;
    return {
      key: id,
      label: name,
      detail: isOther ? `${address} · Different version` : address,
      dimmed: () => isOther,
      run: () => {
        // First, so the screen below shows it when this one closes.
        onPick(address);
        close();
      },
    };
  };
  const items = (rooms: FoundRoom[] | null): MenuItem[] => [
    // Without a key, so that focus goes on to the first room that takes its place.
    ...(rooms?.length ? rooms.map(roomItem) : [{ label: rooms ? "Searching…" : "Can't search this network", dimmed: () => true }]),
    { key: "back", label: "Back", run: close },
  ];
  const menu = new Menu(app.sounds, items([]), close);
  return {
    ...menuCard("room-search", "Rooms on the LAN", menu, "Only rooms whose host shows them. If yours is missing, type its address."),
    onOpen: () => void window.desktop.searchRooms((rooms) => menu.setItems(items(rooms))),
    onClose: () => void window.desktop.stopSearch(),
  };
}
