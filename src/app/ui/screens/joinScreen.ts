import type { App } from "../../app";
import { CODE_LENGTH } from "../../room/onlineRoom";
import { el } from "../dom";
import { choice, Menu } from "../menu";
import type { Screen } from "../screen";
import { roomSearchScreen } from "./roomSearchScreen";
import { textEntryScreen } from "./textEntryScreen";

const ADDRESS_KEYS = ["1234567890", "ABCDEFGHIJ", "KLMNOPQRST", "UVWXYZ.:-_"];
const CODE_KEYS = ["ABCDEFGH", "JKLMNPQR", "STUVWXYZ"];
const MAX_ADDRESS_LENGTH = 60;

export interface JoinScreen extends Screen {
  /** Why it didn't work. The player can change something and try again. */
  fail(message: string): void;
}

/** Asks for the address and room code that the host sees in their lobby. */
export function joinScreen(app: App): JoinScreen {
  let address = "";
  let code = "";
  let watches = false;
  let connecting = false;
  const warning = el("p", { class: "warning", role: "status" });

  // The title also leaves a room that hasn't answered yet.
  const close = () => app.screens.pop();
  const change = (run: () => void) => () => {
    warning.textContent = "";
    run();
  };
  const menu = new Menu(
    app.sounds,
    [
      {
        label: "Address",
        detail: () => address || "Not set",
        dimmed: () => connecting,
        run: change(() =>
          app.screens.push(
            textEntryScreen(app, {
              title: "The host's address", initial: address, maxLength: MAX_ADDRESS_LENGTH, characters: ADDRESS_KEYS,
              onDone: (text) => (address = text),
            }),
          ),
        ),
      },
      {
        label: "Room code",
        detail: () => code || "Not set",
        dimmed: () => connecting,
        run: change(() =>
          app.screens.push(
            textEntryScreen(app, {
              title: "Room code", initial: code, maxLength: CODE_LENGTH, characters: CODE_KEYS, capitals: true, onDone: (text) => (code = text),
            }),
          ),
        ),
      },
      { ...choice("Join as", () => (watches ? "Spectator" : "Player"), change(() => {
        if (!connecting) watches = !watches;
      })), dimmed: () => connecting },
      {
        label: "Join",
        detail: () => (connecting ? "Connecting…" : address && code ? "" : "Needs an address and a code"),
        dimmed: () => connecting || !address || !code,
        run: change(() => {
          connecting = true;
          void app.join(address, code, watches);
        }),
      },
      {
        label: "Search the LAN",
        dimmed: () => connecting,
        run: change(() =>
          app.screens.push(
            roomSearchScreen(app, (found) => {
              address = found;
              menu.focusItem("Room code", "");
            }),
          ),
        ),
      },
      { label: "Back", run: close },
    ],
    close,
  );
  return {
    element: el(
      "section",
      { class: "screen compact", "data-screen": "join" },
      el(
        "div",
        { class: "card" },
        el("h2", {}, "Join a room"),
        warning,
        menu.element,
        el("p", { class: "hint" }, "The host sees both in the lobby once the room is open to guests"),
      ),
    ),
    onNav: (command) => menu.onNav(command),
    onReturn: () => menu.refresh(),
    fail(message) {
      connecting = false;
      warning.textContent = message;
      menu.refresh();
    },
  };
}
