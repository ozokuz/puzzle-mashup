import { builtBoards, fusionBoards } from "../../../core/board";
import { MATCH_TYPES } from "../../../core/match";
import { CPU_LEVELS, DEFAULT_CPU_LEVEL } from "../../../core/cpu/levels";
import {
  boardOf, canStart, HOST_SEAT, MAX_WINS, type BoardChoice,
} from "../../../core/room/lobby";
import { checksumPlain } from "../../../core/plainData";
import { DEFAULT_TUNING, type MatchTuning } from "../../../core/tuning";
import type { App } from "../../app";
import { isConnected, sharedInputs } from "../../input/seatControls";
import type { Room, SeatChoice } from "../../room/room";
import { DEVICE_CHOICES } from "../../shared/localPlayers";
import { el } from "../dom";
import { choice, cycle, Menu, readOnly, type MenuItem } from "../menu";
import { boardName, DEVICE_NAMES, inputName, MATCH_TYPE_NAMES } from "../names";
import type { Screen } from "../screen";
import { tuningSummary } from "../tuning";
import { bindingsScreen } from "./bindingsScreen";
import { tuningScreen } from "./tuningScreen";

/** How many shared inputs the warning names. */
const SHARED_SHOWN = 6;

/** Where to start in the list. */
export interface LobbyFocus {
  label: string;
  seat: number;
}

const SEAT_CHOICES: Record<SeatChoice, string> = { person: "Person here", cpu: "CPU", online: "Online friend" };

/** Says when one press would act for two players. Empty if none does. It never stops anyone. */
function overlapWarning(room: Room): string {
  if (room.online || room.lobby.setup.cpus.some((level) => level !== null)) return "";
  const [first, second] = room.controls();
  const shared = sharedInputs(first!, second!).map(inputName);
  if (shared.length === 0) return "";
  const names = room.lobby.seats.map((seat) => seat.player.name).join(" and ");
  const more = shared.length > SHARED_SHOWN ? ` and ${shared.length - SHARED_SHOWN} more` : "";
  return `⚠ ${names} share ${shared.slice(0, SHARED_SHOWN).join("  ")}${more}. Pick another profile or device.`;
}

function isDefault(tuning: MatchTuning): boolean {
  return checksumPlain(tuning) === checksumPlain(DEFAULT_TUNING);
}

/**
 * Match setup. Any device can move through all of it. Everyone in an online room sees the same, and can
 * change what is theirs.
 */
export function lobbyScreen(app: App, room: Room, focus?: LobbyFocus): Screen {
  const isHere = (seat: number) => room.localPlayer(seat) !== null;
  const forHost = (item: MenuItem) => (room.isHost ? item : readOnly(item));
  const forSeat = (seat: number, item: MenuItem) => (isHere(seat) ? item : readOnly(item));
  const isShared = () => room.lobby.setup.selection === "shared";

  /** Only rows that are hidden ask about a seat that nobody here plays. */
  const player = (seat: number) => app.settings.localPlayers[room.localPlayer(seat) ?? 0]!;
  const warning = el("p", { class: "warning", role: "status" });
  const tuning = el("p", { class: "hint tuning" });
  const invitation = el("p", { class: "invitation" });
  const refreshAround = () => {
    tuning.textContent = tuningSummary(room.lobby.setup.tuning, room.lobby.seats.map((_, seat) => boardOf(room.lobby, seat)));
    warning.textContent = room.online?.warning || overlapWarning(room);
    // A guest has no use for it, and nor has the host while the seat is taken.
    invitation.textContent = room.lobby.seats.some((seat) => seat.player.kind === "open") ? (room.online?.invitation ?? "") : "";
  };
  const game = (seat: number) =>
    choice("Game", () => boardName(boardOf(room.lobby, seat)), (direction) => {
      const built: BoardChoice[] = room.lobby.setup.matchType === "fusion" ? fusionBoards() : builtBoards();
      const now = boardName(boardOf(room.lobby, seat));
      const at = built.findIndex((board) => boardName(board) === now);
      room.chooseBoard(seat, cycle(built, at, direction));
    });
  const cpuLevel = (seat: number) => room.lobby.setup.cpus[seat] ?? null;
  const isCpu = (seat: number) => cpuLevel(seat) !== null;
  /** A seat that was a CPU before gets the same level back. */
  const lastLevels = room.lobby.seats.map((_, seat) => cpuLevel(seat) ?? DEFAULT_CPU_LEVEL);
  const playedBy = (seat: number): MenuItem => {
    // Someone on another computer can only take a guest's seat.
    const choices = (): SeatChoice[] => [
      "person",
      "cpu" as const,
      ...(seat === HOST_SEAT ? [] : ["online" as const]),
    ];
    const kind = () => room.lobby.seats[seat]!.player.kind;
    const now = (): SeatChoice => (kind() === "cpu" ? "cpu" : kind() === "local" ? "person" : "online");
    const text = () => (kind() === "open" ? "Online friend (nobody yet)" : isHere(seat) || isCpu(seat) ? SEAT_CHOICES[now()] : "Online friend");
    const item = choice("Played by", text, (direction) => {
      // Nobody is thrown out by a stray press. Closing the room does that.
      if (kind() !== "remote") room.setPlayer(seat, cycle(choices(), choices().indexOf(now()), direction), lastLevels[seat]!);
    });
    return forHost({ ...item, dimmed: () => kind() === "remote" });
  };
  const level = (seat: number) =>
    choice("CPU level", () => `${cpuLevel(seat)} of ${CPU_LEVELS.length}`, (direction) => {
      lastLevels[seat] = cycle(CPU_LEVELS, CPU_LEVELS.indexOf(lastLevels[seat]!), direction);
      room.setPlayer(seat, "cpu", lastLevels[seat]!);
    });
  const input = (seat: number) =>
    choice(
      "Controls",
      () => DEVICE_NAMES[player(seat).device] + (isConnected(player(seat).device) ? "" : " (not connected)"),
      (direction) => {
        const { device } = player(seat);
        const available = DEVICE_CHOICES.filter((c) => c === device || isConnected(c));
        app.setLocalPlayer(room.localPlayer(seat)!, { device: cycle(available, available.indexOf(device), direction) });
      },
    );
  /** Left and right pick a profile. Selecting it opens its bindings. */
  const profile = (seat: number): MenuItem => ({
    label: "Profile",
    detail: () => app.profile(player(seat).profileId).name,
    adjust: (direction) => {
      const ids = app.settings.profiles.map(({ id }) => id);
      app.setLocalPlayer(room.localPlayer(seat)!, { profileId: cycle(ids, ids.indexOf(player(seat).profileId), direction) });
    },
    run: () => {
      const kind = player(seat).device === "keyboard" ? "keyboard" : "controller";
      app.screens.push(bindingsScreen(app, player(seat).profileId, boardOf(room.lobby, seat).gameMode, kind));
    },
  });
  const ready = (seat: number) =>
    choice("Ready", () => (room.lobby.seats[seat]!.ready ? "✔ Ready" : "Not ready"), () =>
      room.setReady(seat, !room.lobby.seats[seat]!.ready),
    );
  const waitingFor = () => room.lobby.seats.filter((seat) => !seat.ready).map((seat) => seat.player.name).join(" and ");
  const seatHeading = (seat: number) => {
    const notes = [...(seat === HOST_SEAT ? ["host"] : []), ...(room.online && isHere(seat) ? ["you"] : [])];
    return `Player ${seat + 1}${notes.length > 0 ? ` (${notes.join(", ")})` : ""}`;
  };

  const menu = new Menu(
    app.sounds,
    [
      forHost(choice("Match type", () => MATCH_TYPE_NAMES[room.lobby.setup.matchType], (direction) =>
        room.changeSetup({ matchType: cycle(MATCH_TYPES, MATCH_TYPES.indexOf(room.lobby.setup.matchType), direction) }),
      )),
      forHost(choice("Game choice", () => (isShared() ? "Same for everyone" : "Each player picks"), () =>
        room.changeSetup({ selection: isShared() ? "perPlayer" : "shared" }),
      )),
      { ...forHost(game(HOST_SEAT)), hidden: () => !isShared() },
      forHost(choice("First to", () => `${room.lobby.setup.scoring.wins} ${room.lobby.setup.scoring.wins === 1 ? "win" : "wins"}`, (direction) =>
        room.changeSetup({ scoring: { mode: "firstTo", wins: ((room.lobby.setup.scoring.wins - 1 + direction + MAX_WINS) % MAX_WINS) + 1 } }),
      )),
      forHost(choice("Pausing", () => (room.lobby.setup.hostOnlyPause ? "Only the host" : "Anyone"), () =>
        room.changeSetup({ hostOnlyPause: !room.lobby.setup.hostOnlyPause }),
      )),
      {
        label: "Match tuning",
        detail: () => (isDefault(room.lobby.setup.tuning) ? "Defaults" : "Changed"),
        run: () => app.screens.push(tuningScreen(app, room)),
      },
      ...room.lobby.seats.flatMap((_, seat): MenuItem[] => [
        { ...playedBy(seat), heading: seatHeading(seat) },
        { ...forHost(level(seat)), hidden: () => !isCpu(seat) },
        { ...input(seat), hidden: () => isCpu(seat) || !isHere(seat) },
        { ...profile(seat), hidden: () => isCpu(seat) || !isHere(seat) },
        { ...forSeat(seat, game(seat)), hidden: isShared },
        { ...forSeat(seat, ready(seat)), hidden: () => isCpu(seat) },
      ]),
      {
        heading: "Match",
        ...choice("Show on LAN", () => (app.settings.findableOnLan ? `On, as ${room.online?.name || "a room"}` : "Off"), () =>
          app.saveSettings({ findableOnLan: !app.settings.findableOnLan }),
        ),
        hidden: () => !room.isHost || !room.online,
      },
      {
        label: "Start",
        detail: () => (!canStart(room.lobby) ? `Waiting for ${waitingFor()}` : room.isHost ? "" : "The host starts the match"),
        dimmed: () => !room.isHost || !canStart(room.lobby),
        run: () => room.startMatch(),
      },
      { label: "Options", run: () => app.openOptions() },
      { label: room.leaveLabel, run: () => app.showTitle() },
    ],
    () => app.showTitle(),
  );
  menu.onRefresh = refreshAround;
  refreshAround();
  if (focus) menu.focusItem(focus.label, seatHeading(focus.seat));
  return {
    element: el(
      "section",
      { class: "screen lobby compact", "data-screen": "lobby" },
      el(
        "div",
        { class: "card" },
        el("h2", {}, "Match setup"),
        warning,
        invitation,
        menu.element,
        tuning,
        el("p", { class: "hint" }, "← → change · Select a profile to see and change its controls"),
      ),
    ),
    onNav: (command) => menu.onNav(command),
    onReturn: () => menu.refresh(),
    onRoomChanged: () => menu.refresh(),
  };
}
