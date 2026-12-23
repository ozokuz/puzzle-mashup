import { builtBoards } from "../../../core/board";
import { CPU_LEVELS, DEFAULT_CPU_LEVEL } from "../../../core/cpu/levels";
import {
  boardOf, canStart, changeSetup, chooseBoard, HOST_SEAT, MAX_WINS, setCpu, setReady, type LobbySetup,
} from "../../../core/room/lobby";
import { checksumPlain } from "../../../core/plainData";
import { DEFAULT_TUNING, type MatchTuning } from "../../../core/tuning";
import type { App } from "../../app";
import { isConnected, sharedInputs } from "../../input/seatControls";
import type { LocalRoom } from "../../room/localRoom";
import { DEVICE_CHOICES } from "../../shared/localPlayers";
import { el } from "../dom";
import { choice, cycle, Menu, type MenuItem } from "../menu";
import { boardName, DEVICE_NAMES, inputName } from "../names";
import type { Screen } from "../screen";
import { tuningSummary } from "../tuning";
import { bindingsScreen } from "./bindingsScreen";
import { tuningScreen } from "./tuningScreen";

/** How many shared inputs the warning names. */
const SHARED_SHOWN = 6;

/** Says when one press would act for two players. Empty if none does. It never stops anyone. */
function overlapWarning(room: LocalRoom): string {
  if (room.lobby.setup.cpus.some((level) => level !== null)) return "";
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

/** Match setup for the players on this computer. Any device can move through all of it. */
export function lobbyScreen(app: App, room: LocalRoom): Screen {
  const change = (changes: Partial<LobbySetup>) => room.update(changeSetup(room.lobby, changes));
  const isShared = () => room.lobby.setup.selection === "shared";

  const player = (seat: number) => app.settings.localPlayers[seat]!;
  const warning = el("p", { class: "warning", role: "status" });
  const tuning = el("p", { class: "hint tuning" });
  const refreshAround = () => {
    const games = room.lobby.seats.map((_, seat) => boardOf(room.lobby, seat).gameMode);
    tuning.textContent = tuningSummary(room.lobby.setup.tuning, games);
    warning.textContent = overlapWarning(room);
  };
  const game = (seat: number) =>
    choice("Game", () => boardName(boardOf(room.lobby, seat)), (direction) => {
      const built = builtBoards();
      const { gameMode, rulePreset } = boardOf(room.lobby, seat);
      const at = built.findIndex((b) => b.gameMode === gameMode && b.rulePreset === rulePreset);
      room.update(chooseBoard(room.lobby, seat, cycle(built, at, direction)));
    });
  const cpuLevel = (seat: number) => room.lobby.setup.cpus[seat] ?? null;
  const isCpu = (seat: number) => cpuLevel(seat) !== null;
  /** A seat that was a CPU before gets the same level back. */
  const lastLevels = room.lobby.seats.map((_, seat) => cpuLevel(seat) ?? DEFAULT_CPU_LEVEL);
  const playedBy = (seat: number) =>
    choice("Played by", () => (isCpu(seat) ? "CPU" : "Person"), () =>
      room.update(setCpu(room.lobby, seat, isCpu(seat) ? null : lastLevels[seat]!)),
    );
  const level = (seat: number) =>
    choice("CPU level", () => `${cpuLevel(seat)} of ${CPU_LEVELS.length}`, (direction) => {
      lastLevels[seat] = cycle(CPU_LEVELS, CPU_LEVELS.indexOf(lastLevels[seat]!), direction);
      room.update(setCpu(room.lobby, seat, lastLevels[seat]!));
    });
  const input = (seat: number) =>
    choice(
      "Controls",
      () => DEVICE_NAMES[player(seat).device] + (isConnected(player(seat).device) ? "" : " (not connected)"),
      (direction) => {
        const { device } = player(seat);
        const available = DEVICE_CHOICES.filter((c) => c === device || isConnected(c));
        app.setLocalPlayer(seat, { device: cycle(available, available.indexOf(device), direction) });
      },
    );
  /** Left and right pick a profile. Selecting it opens its bindings. */
  const profile = (seat: number): MenuItem => ({
    label: "Profile",
    detail: () => app.profile(player(seat).profileId).name,
    adjust: (direction) => {
      const ids = app.settings.profiles.map(({ id }) => id);
      app.setLocalPlayer(seat, { profileId: cycle(ids, ids.indexOf(player(seat).profileId), direction) });
    },
    run: () => {
      const kind = player(seat).device === "keyboard" ? "keyboard" : "controller";
      app.screens.push(bindingsScreen(app, player(seat).profileId, boardOf(room.lobby, seat).gameMode, kind));
    },
  });
  const ready = (seat: number) =>
    choice("Ready", () => (room.lobby.seats[seat]!.ready ? "✔ Ready" : "Not ready"), () =>
      room.update(setReady(room.lobby, seat, !room.lobby.seats[seat]!.ready)),
    );
  const waitingFor = () => room.lobby.seats.filter((seat) => !seat.ready).map((seat) => seat.player.name);

  const menu = new Menu(
    app.sounds,
    [
      choice("Game choice", () => (isShared() ? "Same for everyone" : "Each player picks"), () =>
        change({ selection: isShared() ? "perPlayer" : "shared" }),
      ),
      { ...game(HOST_SEAT), hidden: () => !isShared() },
      choice("First to", () => `${room.lobby.setup.scoring.wins} ${room.lobby.setup.scoring.wins === 1 ? "win" : "wins"}`, (direction) =>
        change({ scoring: { mode: "firstTo", wins: ((room.lobby.setup.scoring.wins - 1 + direction + MAX_WINS) % MAX_WINS) + 1 } }),
      ),
      choice("Pausing", () => (room.lobby.setup.hostOnlyPause ? "Only the host" : "Anyone"), () =>
        change({ hostOnlyPause: !room.lobby.setup.hostOnlyPause }),
      ),
      {
        label: "Match tuning",
        detail: () => (isDefault(room.lobby.setup.tuning) ? "Defaults" : "Changed"),
        run: () => app.screens.push(tuningScreen(app, room)),
      },
      ...room.lobby.seats.flatMap((_, seat): MenuItem[] => [
        { ...playedBy(seat), heading: `Player ${seat + 1}${seat === HOST_SEAT ? " (host)" : ""}` },
        { ...level(seat), hidden: () => !isCpu(seat) },
        { ...input(seat), hidden: () => isCpu(seat) },
        { ...profile(seat), hidden: () => isCpu(seat) },
        { ...game(seat), hidden: isShared },
        { ...ready(seat), hidden: () => isCpu(seat) },
      ]),
      {
        heading: "Match",
        label: "Start",
        detail: () => (canStart(room.lobby) ? "" : `Waiting for ${waitingFor().join(" and ")}`),
        dimmed: () => !canStart(room.lobby),
        run: () => room.startMatch(),
      },
      { label: "Options", run: () => app.openOptions() },
      { label: "Title screen", run: () => app.showTitle() },
    ],
    () => app.showTitle(),
  );
  menu.onRefresh = refreshAround;
  refreshAround();
  return {
    element: el(
      "section",
      { class: "screen lobby compact", "data-screen": "lobby" },
      el(
        "div",
        { class: "card" },
        el("h2", {}, "Versus"),
        warning,
        menu.element,
        tuning,
        el("p", { class: "hint" }, "← → change · Select a profile to see and change its controls"),
      ),
    ),
    onNav: (command) => menu.onNav(command),
    onReturn: () => menu.refresh(),
  };
}
