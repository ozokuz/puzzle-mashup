import { builtBoards, fusionBoards } from "../../../core/board";
import { MATCH_TYPES, MAX_SEATS } from "../../../core/match";
import { CPU_LEVEL_NAMES, CPU_LEVELS, DEFAULT_CPU_LEVEL, type CpuLevel } from "../../../core/cpu/levels";
import {
  boardOf, boardsOfSeat, canAddSeat, canStart, choiceOf, cpuLevels, MAX_LOCAL_PLAYERS, MIN_SEATS, sharedChoice, type BoardChoice,
} from "../../../core/room/lobby";
import { checksumPlain } from "../../../core/plainData";
import { DEFAULT_TUNING, type MatchTuning } from "../../../core/tuning";
import type { App } from "../../app";
import { isConnected, sharedAmong, type LocalInputs } from "../../input/seatControls";
import type { Invitation, Room, SeatChoice } from "../../room/room";
import { DEVICE_CHOICES } from "../../shared/localPlayers";
import { el } from "../dom";
import { choice, cycle, Menu, readOnly, type MenuItem } from "../menu";
import { boardName, choiceName, DEVICE_NAMES, gamesOf, joinNames, levelText, MATCH_TYPE_NAMES, shortChoiceName, shortName } from "../names";
import { overlapText } from "../overlaps";
import { scoringItems } from "../scoring";
import type { Screen } from "../screen";
import { SeatIds } from "../seatIds";
import { tuningSummary } from "../tuning";
import { bindingsScreen } from "./bindingsScreen";
import { cpusScreen } from "./cpusScreen";
import { menuCard } from "./menuCard";
import { swapBoardsItem, swapIntervalItem } from "./swapBoardsScreen";
import { tuningScreen } from "./tuningScreen";

/** The parts of the screen, in the order in which up and down go through them. */
const PARTS = { setup: "Match setup", add: "Add players", players: "Players", start: "Start" } as const;
/** How many names stand beside "Start". */
const WAITING_SHOWN = 3;

/** Where to start in the list. */
export interface LobbyFocus {
  label: string;
  group: string;
}

const SEAT_CHOICES: Record<SeatChoice, string> = { person: "Person here", cpu: "CPU" };
const ABSENT = "Connection lost";
/** The row that opens the room to guests or closes it. */
const GUESTS_ITEM = "Guests";
export const GUESTS_FOCUS: LobbyFocus = { label: GUESTS_ITEM, group: PARTS.setup };
const ADD_ITEM = "Add a player";

function isDefault(tuning: MatchTuning): boolean {
  return checksumPlain(tuning) === checksumPlain(DEFAULT_TUNING);
}

/** Whose settings a row is about. Null once a player is gone. */
export type SeatAt = () => number | "shared" | null;

/** What the lobby says about its seats, and what can be changed there. */
interface SeatRows {
  /** One player in the list. */
  row(id: number): MenuItem;
  /** Everything about them, for the side panel. `onRemoved` runs once they are gone. */
  items(id: number, onRemoved: () => void): MenuItem[];
  name(seat: number): string;
  role(seat: number): string;
}

/** One item for a board, and one that opens the list of them in Swap. Only the one for the match type is shown. */
function gameItems(app: App, room: Room, seat: SeatAt): MenuItem[] {
  const isSwap = () => room.lobby.setup.matchType === "swap";
  return [{ ...gameItem(room, seat), hidden: isSwap }, { ...swapBoardsItem(app, room, seat), hidden: () => !isSwap() }];
}

/** Any match type but Swap. */
function gameItem(room: Room, at: SeatAt): MenuItem {
  const board = () => {
    const seat = at();
    return (seat === "shared" ? sharedChoice(room.lobby) : choiceOf(room.lobby, seat!)) as BoardChoice;
  };
  const item = choice("Game", () => choiceName(board()), (direction) => {
    const built: BoardChoice[] = room.lobby.setup.matchType === "fusion" ? fusionBoards() : builtBoards();
    const now = built.findIndex((other) => boardName(other) === choiceName(board()));
    const seat = at();
    if (seat !== null) room.chooseBoard(seat, cycle(built, now, direction));
  });
  return { ...item, games: () => gamesOf(board()) };
}

function seatRows(app: App, room: Room, ids: SeatIds): SeatRows {
  const isHere = (seat: number) => room.localPlayer(seat) !== null;
  const forHost = (item: MenuItem) => (room.isHost ? item : readOnly(item));
  const isShared = () => room.lobby.setup.selection === "shared";
  const cpuLevel = (seat: number) => cpuLevels(room.lobby.setup)[seat] ?? null;
  const isCpu = (seat: number) => cpuLevel(seat) !== null;
  /** Only rows that are hidden ask about a seat that nobody here plays. */
  const player = (seat: number) => app.localPlayer(room.localPlayer(seat) ?? 0);

  /** A seat that was a CPU before gets the same level back. */
  const lastLevels = new Map<number, CpuLevel>();
  const levelFor = (seat: number) => cpuLevel(seat) ?? lastLevels.get(ids.all[seat]!) ?? DEFAULT_CPU_LEVEL;
  const setPlayer = (seat: number, who: SeatChoice, level: CpuLevel) => {
    lastLevels.set(ids.all[seat]!, level);
    room.setPlayer(seat, who, level);
  };

  const playedBy = (at: () => number): MenuItem => {
    const choices: SeatChoice[] = ["person", "cpu"];
    const kind = () => room.lobby.seats[at()]!.player.kind;
    const now = (): SeatChoice => (kind() === "cpu" ? "cpu" : "person");
    const text = () => (room.isAbsent(at()) ? ABSENT : kind() === "remote" ? "On another computer" : SEAT_CHOICES[now()]);
    const item = choice("Played by", text, (direction) => {
      // Nobody is thrown out by a stray press. "Remove" does that.
      if (kind() !== "remote") setPlayer(at(), cycle(choices, choices.indexOf(now()), direction), levelFor(at()));
    });
    return forHost({ ...item, dimmed: () => kind() === "remote" });
  };
  const changeLevel = (seat: number, direction: number) => setPlayer(seat, "cpu", cycle(CPU_LEVELS, CPU_LEVELS.indexOf(levelFor(seat)), direction));
  const level = (at: () => number) => choice("CPU level", () => levelText(levelFor(at())), (direction) => changeLevel(at(), direction));
  const deviceName = (seat: number) => DEVICE_NAMES[player(seat).device] + (isConnected(player(seat).device) ? "" : " (not connected)");
  const input = (at: () => number) =>
    choice("Controls", () => deviceName(at()), (direction) => {
      const { device } = player(at());
      const available = DEVICE_CHOICES.filter((c) => c === device || isConnected(c));
      app.setLocalPlayer(room.localPlayer(at())!, { device: cycle(available, available.indexOf(device), direction) });
    });
  /** Left and right pick a profile. Selecting it opens its bindings. */
  const profile = (at: () => number): MenuItem => ({
    label: "Profile",
    detail: () => app.profile(player(at()).profileId).name,
    adjust: (direction) => {
      const profiles = app.settings.profiles.map(({ id }) => id);
      app.setLocalPlayer(room.localPlayer(at())!, { profileId: cycle(profiles, profiles.indexOf(player(at()).profileId), direction) });
    },
    run: () => {
      const kind = player(at()).device === "keyboard" ? "keyboard" : "controller";
      app.screens.push(bindingsScreen(app, player(at()).profileId, boardOf(room.lobby, at()).gameMode, kind));
    },
  });
  const isReady = (seat: number) => room.lobby.seats[seat]!.ready;
  const toggleReady = (seat: number) => room.setReady(seat, !isReady(seat));

  const name = (seat: number) => shortName(room.lobby.seats[seat]!.player.name);
  const role = (seat: number) => {
    if (isCpu(seat)) return "";
    if (seat === room.hostSeat) return room.online && isHere(seat) ? "host, you" : "host";
    if (!room.online) return "";
    return isHere(seat) ? "you" : "player";
  };
  /** An item that asks and does nothing any more once its player is gone. */
  const shown = (id: number, item: MenuItem, isShown: (seat: number) => boolean = () => true): MenuItem => {
    const exists = () => ids.seatOf(id) !== null;
    const { detail, games, dimmed, adjust, run } = item;
    return {
      ...item,
      detail: () => (exists() ? ((typeof detail === "function" ? detail() : detail) ?? "") : ""),
      hidden: () => !exists() || (item.hidden?.() ?? false) || !isShown(ids.seatOf(id)!),
      ...(games ? { games: () => (exists() ? games() : []) } : {}),
      ...(dimmed ? { dimmed: () => exists() && dimmed() } : {}),
      ...(adjust ? { adjust: (direction) => { if (exists()) adjust(direction); } } : {}),
      ...(run ? { run: () => { if (exists()) run(); } } : {}),
    };
  };
  const items = (id: number, onRemoved: () => void): MenuItem[] => {
    const first = ids.seatOf(id)!;
    const seat = () => ids.seatOf(id)!;
    const forSeat = (item: MenuItem) => (isHere(first) || (isCpu(first) && room.isHost) ? item : readOnly(item));
    return [
      shown(id, playedBy(seat)),
      shown(id, forHost(level(seat)), isCpu),
      shown(id, input(seat), isHere),
      shown(id, profile(seat), isHere),
      ...gameItems(app, room, () => ids.seatOf(id)).map((item) => shown(id, forSeat(item), () => !isShared())),
      shown(id, forSeat(choice("Ready", () => (isReady(seat()) ? "✔ Ready" : "Not ready"), () => toggleReady(seat()))), (at) => !isCpu(at)),
      shown(id, {
        label: "Remove",
        run: () => {
          room.removeSeat(seat());
          lastLevels.delete(id);
          onRemoved();
        },
      }, (at) => room.canRemove(at)),
    ];
  };
  const controls = (seat: number) => {
    const own = cpuLevel(seat);
    if (own !== null) return `CPU · ${CPU_LEVEL_NAMES[own]}`;
    return isHere(seat) ? `${deviceName(seat)} · ${app.profile(player(seat).profileId).name}` : "Another computer";
  };
  const row = (id: number): MenuItem => {
    const seat = () => ids.seatOf(id)!;
    const text = (read: (seat: number) => string) => () => (ids.seatOf(id) === null ? "" : read(seat()));
    return {
      ...shown(id, {
        label: name(seat()),
        games: () => gamesOf(choiceOf(room.lobby, seat())),
        detail: () => (room.isAbsent(seat()) ? ABSENT : isReady(seat()) ? "Ready" : "Not ready"),
        // For anyone else, left and right have nothing to change here and go across.
        ...(isCpu(seat()) && room.isHost ? { adjust: (direction) => changeLevel(seat(), direction) } : {}),
        ...(isHere(seat()) ? { adjust: () => toggleReady(seat()) } : {}),
        run: () => app.screens.push(seatScreen(app, room, ids, id, { row, items, name, role })),
      }),
      key: `player ${id}`,
      part: PARTS.players,
      columns: [
        { name: "role", text: text(role) },
        { name: "game", text: text((at) => shortChoiceName(choiceOf(room.lobby, at))) },
        { name: "controls", text: text(controls) },
      ],
      tone: () => (ids.seatOf(id) !== null && isReady(seat()) && !room.isAbsent(seat()) ? "good" : "warning"),
    };
  };
  return { row, items, name, role };
}

/** Everything about one player. */
function seatScreen(app: App, room: Room, ids: SeatIds, id: number, rows: SeatRows): Screen {
  const close = () => app.screens.pop();
  const title = el("h2");
  const menu = new Menu(app.sounds, [...rows.items(id, close), { label: "Back", run: close }], close);
  menu.onRefresh = () => {
    const seat = ids.seatOf(id);
    if (seat !== null) title.textContent = rows.name(seat);
  };
  menu.refresh();
  const screen: Screen = {
    ...menuCard("seat", title, menu, "← → change · Select a profile to see and change its controls"),
    onReturn: () => menu.refresh(),
    onSettingsChanged: () => menu.refresh(),
    onRoomChanged: () => {
      if (ids.seatOf(id) !== null) return menu.refresh();
      app.screens.returnTo(screen);
      close();
    },
  };
  return screen;
}

/** How to join, for the host to pass on. The text reads the same without the styles. */
function invitationText({ address, code }: Invitation): (Node | string)[] {
  const line = (label: string, value: string) => el("span", { class: label === "Address" ? "address" : "code" }, el("small", {}, label), "  ", el("strong", {}, value));
  return code ? [line("Address", address), "\n", line("Room code", code)] : [address];
}

/**
 * The match setup on the left, and the players on the right with what is about them. Both are one list, so any device
 * gets everywhere with up and down. Everyone in an online room sees the same, and can change what is theirs.
 */
export function lobbyScreen(app: App, room: Room, focus?: LobbyFocus): Screen {
  const forHost = (item: MenuItem) => (room.isHost ? item : readOnly(item));
  const isShared = () => room.lobby.setup.selection === "shared";
  const seats = () => room.lobby.seats.map((_, seat) => seat);
  const ids = new SeatIds(() => room.lobby.setup.seats);
  const rows = seatRows(app, room, ids);

  const warning = el("p", { class: "warning", role: "status" });
  const tuning = el("p", { class: "hint tuning" });
  const invitation = el("p", { class: "invitation" });
  const count = el("p", { class: "hint count" });
  /** Between two players there are no targets to choose. */
  const hasTargets = () => room.lobby.seats.length > 2;
  const inputsOf = (seat: number, player: number): LocalInputs => ({
    name: room.lobby.seats[seat]!.player.name,
    controls: boardsOfSeat(room.lobby, seat).map((board) => app.localControls(player, board.gameMode)),
    ...(hasTargets() ? { targeting: app.localTargeting(player) } : {}),
  });
  const here = () => seats().filter((seat) => room.localPlayer(seat) !== null).length;
  const isWatching = () => !room.isHost && here() === 0;
  const refreshAround = () => {
    const inputs = seats().flatMap((seat) => {
      const player = room.localPlayer(seat);
      return player === null ? [] : [inputsOf(seat, player)];
    });
    tuning.textContent = tuningSummary(room.lobby.setup.tuning, seats().flatMap((seat) => boardsOfSeat(room.lobby, seat)));
    warning.textContent = room.online?.warning || overlapText(sharedAmong(inputs));
    // Only the host has one.
    invitation.replaceChildren(...(room.online?.invitation ? invitationText(room.online.invitation) : []));
    count.textContent = `${room.lobby.seats.length} of ${MAX_SEATS} · ${isWatching() ? "You are watching" : `${here()} of ${MAX_LOCAL_PLAYERS} here`}`;
  };

  /** Another CPU is like the last one. */
  const newLevel = () => cpuLevels(room.lobby.setup).findLast((level) => level !== null) ?? DEFAULT_CPU_LEVEL;
  const counted = (count: number, what: string) => (count === 0 ? "" : `${count} ${what}${count === 1 ? "" : "s"}`);
  const guestsText = () => {
    if (!room.online) return "Open the room to other computers";
    const guests = room.lobby.setup.seats.filter(({ player }) => player.kind === "person" && player.computer !== room.computer).length;
    const away = [counted(guests, "player"), counted(room.watching, "spectator")].filter(Boolean);
    return away.length === 0 ? "Open · Select to close it" : `Open · Select to close it and send ${joinNames(away)} away`;
  };
  const addItems = (): MenuItem[] => [
    {
      part: PARTS.add,
      hidden: () => !room.isHost,
      label: "All CPUs",
      run: () => app.screens.push(cpusScreen(app, room)),
    },
    {
      part: PARTS.add,
      beside: true,
      hidden: () => room.isHost || isWatching(),
      label: "Only watch",
      run: () => {
        // From the end, so that the others stay where they are.
        for (const seat of seats().reverse()) if (room.localPlayer(seat) !== null) room.removeSeat(seat);
        menu.focusItem(ADD_ITEM, PARTS.add);
      },
    },
    {
      part: PARTS.add,
      beside: true,
      landing: true,
      label: ADD_ITEM,
      dimmed: () => !canAddSeat(room.lobby, "person", room.computer),
      run: () => room.addSeat(null),
    },
    {
      part: PARTS.add,
      beside: true,
      hidden: () => !room.isHost,
      label: "Add a CPU",
      dimmed: () => !canAddSeat(room.lobby, "cpu"),
      run: () => room.addSeat(newLevel()),
    },
  ];
  /** Several people here share one mouse, for clicking on targets. */
  const mouse = (): MenuItem => {
    const players = () => seats().flatMap((seat) => room.localPlayer(seat) ?? []);
    const owner = () => app.mouseOwner(players());
    const item = choice("Mouse", () => {
      const seat = seats().find((own) => room.localPlayer(own) === owner());
      return seat === undefined ? "" : `${room.lobby.seats[seat]!.player.name} clicks on targets`;
    }, (direction) => app.saveSettings({ mousePlayer: cycle(players(), players().indexOf(owner()), direction) }));
    return { ...item, hidden: () => !hasTargets() || players().length < 2 };
  };

  const waiting = () => seats().filter((seat) => !room.lobby.seats[seat]!.ready);
  const readinessText = () => {
    const all = room.lobby.seats.length;
    if (all < MIN_SEATS) return "Needs two players";
    if (!canStart(room.lobby)) return `${all - waiting().length} of ${all} ready · Waiting for ${joinNames(waiting().map((seat) => room.lobby.seats[seat]!.player.name), WAITING_SHOWN)}`;
    return room.isHost ? "Everyone is ready" : "Everyone is ready · The host starts the match";
  };
  /** Says how many are ready, and leads to those who aren't, one after another. */
  let shownWaiting = -1;
  const startItems = (): MenuItem[] => [
    {
      part: PARTS.start,
      key: "Readiness",
      label: "",
      detail: readinessText,
      dimmed: () => waiting().length === 0,
      tone: () => (canStart(room.lobby) ? "good" : "warning"),
      run: () => {
        shownWaiting = waiting().find((seat) => seat > shownWaiting) ?? waiting()[0]!;
        menu.focusKey(`player ${ids.all[shownWaiting]}`);
      },
    },
    { part: PARTS.start, beside: true, landing: true, label: "Start", dimmed: () => !room.isHost || !canStart(room.lobby), run: () => room.startMatch() },
  ];

  const setupItems = (): MenuItem[] => [
    forHost(choice("Match type", () => MATCH_TYPE_NAMES[room.lobby.setup.matchType], (direction) =>
      room.changeSetup({ matchType: cycle(MATCH_TYPES, MATCH_TYPES.indexOf(room.lobby.setup.matchType), direction) }),
    )),
    forHost(choice("Game choice", () => (isShared() ? "Same for everyone" : "Each player picks"), () =>
      room.changeSetup({ selection: isShared() ? "perPlayer" : "shared" }),
    )),
    ...gameItems(app, room, () => "shared").map((item) => ({ ...forHost(item), hidden: () => !isShared() || item.hidden!() })),
    { ...forHost(swapIntervalItem(room)), hidden: () => room.lobby.setup.matchType !== "swap" },
    ...scoringItems(room),
    forHost(choice("Pausing", () => (room.lobby.setup.hostOnlyPause ? "Only the host" : "Anyone"), () =>
      room.changeSetup({ hostOnlyPause: !room.lobby.setup.hostOnlyPause }),
    )),
    {
      ...forHost(choice("Lost connection", () => (room.lobby.setup.eliminateAbsent ? "Eliminates the player" : "Pauses the round"), () =>
        room.changeSetup({ eliminateAbsent: !room.lobby.setup.eliminateAbsent }),
      )),
      hidden: () => !room.online,
    },
    {
      label: "Match tuning",
      detail: () => (isDefault(room.lobby.setup.tuning) ? "Defaults" : "Changed"),
      run: () => app.screens.push(tuningScreen(app, room)),
    },
    mouse(),
    {
      hidden: () => !room.isHost,
      label: GUESTS_ITEM,
      detail: guestsText,
      run: () => (room.online ? app.hostHere(GUESTS_FOCUS) : app.hostOnline()),
    },
    {
      ...choice("Show on LAN", () => (app.settings.findableOnLan ? `On, as ${room.online?.name || "a room"}` : "Off"), () =>
        app.saveSettings({ findableOnLan: !app.settings.findableOnLan }),
      ),
      hidden: () => !room.isHost || !room.online,
    },
    { label: "Options", run: () => app.openOptions() },
    { label: room.leaveLabel, run: () => app.showTitle() },
  ];
  const items = (): MenuItem[] => [
    ...setupItems().map((item) => ({ ...item, part: PARTS.setup })),
    ...addItems(),
    ...ids.all.map(rows.row),
    ...startItems(),
  ];

  /** What the list was made for. When someone joins, leaves or makes way for a CPU, it needs new rows. */
  const shape = () => ids.all.map((id, seat) => `${id} ${rows.name(seat)} ${rows.role(seat)}`).join("\n");
  let made = shape();
  const menu = new Menu(app.sounds, items(), () => app.showTitle());
  const update = () => {
    if (made !== shape()) {
      made = shape();
      menu.replaceItems(items());
    }
    refreshAround();
  };
  menu.onRefresh = update;
  // Players are what most people come for on the right, so that is where "right" goes.
  menu.onAcross = (direction) => {
    if (direction < 0) menu.goTo(PARTS.setup);
    else if (menu.focusedPart === PARTS.setup) menu.goTo(room.lobby.seats.length > 0 ? PARTS.players : PARTS.add);
  };
  update();
  if (focus) menu.focusItem(focus.label, focus.group);
  const list = (part: string, name: string) => {
    const element = menu.part(part);
    element.classList.add(name);
    return element;
  };
  return {
    fillsWindow: true,
    element: el(
      "section",
      { class: "screen lobby", "data-screen": "lobby" },
      el("div", { class: "setup" }, el("h2", {}, "Match setup"), list(PARTS.setup, "settings"), tuning, invitation),
      el(
        "div",
        { class: "players" },
        el("header", {}, el("h2", {}, "Players"), count, list(PARTS.add, "buttons")),
        list(PARTS.players, "seats"),
        warning,
        el("footer", {}, el("p", { class: "hint" }, "↑ ↓ choose · ← → change · Tab or LB RB to the next part"), list(PARTS.start, "buttons")),
      ),
    ),
    onNav: (command) => menu.onNav(command),
    // Never up a list of 99 players to get to its other end.
    onPress: ({ input }) => {
      const direction = input === "RB" ? 1 : input === "LB" ? -1 : input === "Tab" ? (app.devices.some((device) => device.isDown("ShiftLeft") || device.isDown("ShiftRight")) ? -1 : 1) : null;
      if (direction !== null) menu.nextPart(direction);
      return direction !== null;
    },
    onReturn: () => menu.refresh(),
    onSettingsChanged: () => menu.refresh(),
    onRoomChanged: () => menu.refresh(),
  };
}
