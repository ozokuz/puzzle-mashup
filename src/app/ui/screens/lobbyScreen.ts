import { builtBoards, fusionBoards } from "../../../core/board";
import { MATCH_TYPES, MAX_SEATS } from "../../../core/match";
import { CPU_LEVEL_NAMES, CPU_LEVELS, DEFAULT_CPU_LEVEL, type CpuLevel } from "../../../core/cpu/levels";
import {
  boardOf, boardsOfSeat, canAddSeat, canStart, choiceOf, cpuLevels, HOST_COMPUTER, MAX_LOCAL_PLAYERS, MIN_SEATS, sharedChoice, type BoardChoice,
} from "../../../core/room/lobby";
import { checksumPlain } from "../../../core/plainData";
import { DEFAULT_TUNING, type MatchTuning } from "../../../core/tuning";
import type { App } from "../../app";
import { isConnected, sharedAmong, type LocalInputs } from "../../input/seatControls";
import type { Room, SeatChoice } from "../../room/room";
import { DEVICE_CHOICES } from "../../shared/localPlayers";
import { el } from "../dom";
import { choice, cycle, Menu, readOnly, type MenuItem } from "../menu";
import { boardName, choiceName, DEVICE_NAMES, gamesOf, joinNames, levelText, MATCH_TYPE_NAMES, shortChoiceName } from "../names";
import { overlapText } from "../overlaps";
import { scoringItems } from "../scoring";
import type { Screen } from "../screen";
import { tuningSummary } from "../tuning";
import { bindingsScreen } from "./bindingsScreen";
import { cpusScreen, cpusText } from "./cpusScreen";
import { swapBoardsItem, swapIntervalItem } from "./swapBoardsScreen";
import { menuCard } from "./menuCard";
import { tuningScreen } from "./tuningScreen";

/** With more seats than this, each gets a single row that opens a card with the rest. */
const OPEN_SEATS = 4;
/** The heading of the list. */
const PLAYERS = "Players";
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
export const GUESTS_FOCUS: LobbyFocus = { label: GUESTS_ITEM, group: PLAYERS };

function isDefault(tuning: MatchTuning): boolean {
  return checksumPlain(tuning) === checksumPlain(DEFAULT_TUNING);
}

/** The rows that set up one seat, in the lobby's own list or on a card. */
interface SeatRows {
  heading(seat: number): string;
  /** Everything about the seat. `onRemoved` runs once it is gone. */
  items(seat: number, onRemoved: () => void): MenuItem[];
  /** All of it in one row. */
  summary(seat: number): MenuItem;
}

/** One item for a board, and one that opens the list of them in Swap. Only the one for the match type is shown. */
function gameItems(app: App, room: Room, seat: number | "shared"): MenuItem[] {
  const isSwap = () => room.lobby.setup.matchType === "swap";
  return [{ ...gameItem(room, seat), hidden: isSwap }, { ...swapBoardsItem(app, room, seat), hidden: () => !isSwap() }];
}

/** Any match type but Swap. */
function gameItem(room: Room, seat: number | "shared"): MenuItem {
  const board = () => (seat === "shared" ? sharedChoice(room.lobby) : choiceOf(room.lobby, seat)) as BoardChoice;
  const item = choice("Game", () => choiceName(board()), (direction) => {
    const built: BoardChoice[] = room.lobby.setup.matchType === "fusion" ? fusionBoards() : builtBoards();
    const at = built.findIndex((other) => boardName(other) === choiceName(board()));
    room.chooseBoard(seat, cycle(built, at, direction));
  });
  return { ...item, games: () => gamesOf(board()) };
}

function seatRows(app: App, room: Room): SeatRows {
  const isHere = (seat: number) => room.localPlayer(seat) !== null;
  const forHost = (item: MenuItem) => (room.isHost ? item : readOnly(item));
  const isShared = () => room.lobby.setup.selection === "shared";
  const cpuLevel = (seat: number) => cpuLevels(room.lobby.setup)[seat] ?? null;
  const isCpu = (seat: number) => cpuLevel(seat) !== null;
  /** Only rows that are hidden ask about a seat that nobody here plays. */
  const player = (seat: number) => app.localPlayer(room.localPlayer(seat) ?? 0);

  /** A seat that was a CPU before gets the same level back. */
  const lastLevels = new Map<number, CpuLevel>();
  const levelFor = (seat: number) => cpuLevel(seat) ?? lastLevels.get(seat) ?? DEFAULT_CPU_LEVEL;
  const setPlayer = (seat: number, who: SeatChoice, level: CpuLevel) => {
    lastLevels.set(seat, level);
    room.setPlayer(seat, who, level);
  };

  const playedBy = (seat: number): MenuItem => {
    const choices: SeatChoice[] = ["person", "cpu"];
    const kind = () => room.lobby.seats[seat]!.player.kind;
    const now = (): SeatChoice => (kind() === "cpu" ? "cpu" : "person");
    const text = () => (room.isAbsent(seat) ? ABSENT : kind() === "remote" ? "On another computer" : SEAT_CHOICES[now()]);
    const item = choice("Played by", text, (direction) => {
      // Nobody is thrown out by a stray press. "Remove" does that.
      if (kind() !== "remote") setPlayer(seat, cycle(choices, choices.indexOf(now()), direction), levelFor(seat));
    });
    return forHost({ ...item, dimmed: () => kind() === "remote" });
  };
  const changeLevel = (seat: number, direction: number) => setPlayer(seat, "cpu", cycle(CPU_LEVELS, CPU_LEVELS.indexOf(levelFor(seat)), direction));
  const level = (seat: number) => choice("CPU level", () => levelText(levelFor(seat)), (direction) => changeLevel(seat, direction));
  const deviceName = (seat: number) => DEVICE_NAMES[player(seat).device] + (isConnected(player(seat).device) ? "" : " (not connected)");
  const input = (seat: number) =>
    choice("Controls", () => deviceName(seat), (direction) => {
      const { device } = player(seat);
      const available = DEVICE_CHOICES.filter((c) => c === device || isConnected(c));
      app.setLocalPlayer(room.localPlayer(seat)!, { device: cycle(available, available.indexOf(device), direction) });
    });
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
  const isReady = (seat: number) => room.lobby.seats[seat]!.ready;
  const readyText = (seat: number) => (isReady(seat) ? "✔ Ready" : "Not ready");
  const toggleReady = (seat: number) => room.setReady(seat, !isReady(seat));

  const heading = (seat: number) => {
    const notes = [...(seat === room.hostSeat ? ["host"] : []), ...(room.online && isHere(seat) ? ["you"] : [])];
    return `Player ${seat + 1}${notes.length > 0 ? ` (${notes.join(", ")})` : ""}`;
  };
  const items = (seat: number, onRemoved: () => void): MenuItem[] => {
    const forSeat = (item: MenuItem) => (isHere(seat) || (isCpu(seat) && room.isHost) ? item : readOnly(item));
    // The last rows of a list that is about to get shorter are asked once more.
    const exists = () => seat < room.lobby.seats.length;
    const shown = (item: MenuItem, isShown: () => boolean): MenuItem => ({
      ...item,
      detail: () => (exists() ? ((typeof item.detail === "function" ? item.detail() : item.detail) ?? "") : ""),
      hidden: () => !exists() || !isShown(),
      ...(item.games ? { games: () => (exists() ? item.games!() : []) } : {}),
      ...(item.dimmed ? { dimmed: () => exists() && item.dimmed!() } : {}),
    });
    return [
      shown(playedBy(seat), () => true),
      shown(forHost(level(seat)), () => isCpu(seat)),
      shown(input(seat), () => isHere(seat)),
      shown(profile(seat), () => isHere(seat)),
      ...gameItems(app, room, seat).map((item) => shown(forSeat(item), () => !isShared() && !item.hidden!())),
      shown(forSeat(choice("Ready", () => readyText(seat), () => toggleReady(seat))), () => !isCpu(seat)),
      shown({
        label: "Remove",
        run: () => {
          room.removeSeat(seat);
          lastLevels.clear();
          onRemoved();
        },
      }, () => room.canRemove(seat)),
    ];
  };
  const summary = (seat: number): MenuItem => ({
    label: heading(seat),
    games: () => (isShared() || seat >= room.lobby.seats.length ? [] : gamesOf(choiceOf(room.lobby, seat))),
    detail: () => {
      if (seat >= room.lobby.seats.length) return "";
      const game = isShared() ? [] : [shortChoiceName(choiceOf(room.lobby, seat))];
      if (isCpu(seat)) return ["CPU", CPU_LEVEL_NAMES[levelFor(seat)], ...game].join(" · ");
      return [...(isHere(seat) ? [deviceName(seat), app.profile(player(seat).profileId).name] : []), ...game, room.isAbsent(seat) ? ABSENT : readyText(seat)].join(" · ");
    },
    adjust: (direction) => {
      if (isCpu(seat)) {
        if (room.isHost) changeLevel(seat, direction);
      } else if (isHere(seat)) toggleReady(seat);
    },
    run: () => app.screens.push(seatScreen(app, room, seat, { heading, items, summary })),
  });
  return { heading, items, summary };
}

/** One seat of a long list. */
function seatScreen(app: App, room: Room, seat: number, rows: SeatRows): Screen {
  const close = () => app.screens.pop();
  /** Whose seat it is: a guest's player, or anyone of the host's. Null once it is gone. */
  const owner = () => {
    const player = room.lobby.setup.seats[seat]?.player;
    if (!player) return null;
    return player.kind === "person" && player.computer !== HOST_COMPUTER ? `${player.computer} ${player.localPlayer}` : "host";
  };
  const opened = owner();
  /** Someone at another computer may have left, and someone else have moved up to this place. */
  const onRoomChanged = () => {
    if (owner() === opened) return menu.refresh();
    app.screens.returnTo(screen);
    close();
  };
  const menu = new Menu(app.sounds, [...rows.items(seat, close), { label: "Back", run: close }], close);
  const screen: Screen = { ...menuCard("seat", `Player ${seat + 1}`, menu, "← → change · Select a profile to see and change its controls"), onReturn: () => menu.refresh(), onRoomChanged };
  return screen;
}

/**
 * Match setup. Any device can move through all of it. Everyone in an online room sees the same, and can
 * change what is theirs.
 */
export function lobbyScreen(app: App, room: Room, focus?: LobbyFocus): Screen {
  const forHost = (item: MenuItem) => (room.isHost ? item : readOnly(item));
  const isShared = () => room.lobby.setup.selection === "shared";
  const seats = () => room.lobby.seats.map((_, seat) => seat);
  const rows = seatRows(app, room);

  const warning = el("p", { class: "warning", role: "status" });
  const tuning = el("p", { class: "hint tuning" });
  const invitation = el("p", { class: "invitation" });
  const hint = el("p", { class: "hint" });
  /** Between two players there are no targets to choose. */
  const hasTargets = () => room.lobby.seats.length > 2;
  const inputsOf = (seat: number, player: number): LocalInputs => ({
    name: room.lobby.seats[seat]!.player.name,
    controls: boardsOfSeat(room.lobby, seat).map((board) => app.localControls(player, board.gameMode)),
    ...(hasTargets() ? { targeting: app.localTargeting(player) } : {}),
  });
  const refreshAround = () => {
    const here = seats().flatMap((seat) => {
      const player = room.localPlayer(seat);
      return player === null ? [] : [inputsOf(seat, player)];
    });
    tuning.textContent = tuningSummary(room.lobby.setup.tuning, seats().flatMap((seat) => boardsOfSeat(room.lobby, seat)));
    warning.textContent = room.online?.warning || overlapText(sharedAmong(here));
    // Only the host has one.
    invitation.textContent = room.online?.invitation ?? "";
    const forOne = room.lobby.setup.matchType === "swap" ? "Select a profile or games to see and change them" : "Select a profile to see and change its controls";
    hint.textContent = isLong() ? "← → change, get ready or set a CPU's level · Select a player for the rest" : `← → change · ${forOne}`;
  };

  let newLevel: CpuLevel = DEFAULT_CPU_LEVEL;
  const here = () => seats().filter((seat) => room.localPlayer(seat) !== null).length;
  const counted = (count: number, what: string) => (count === 0 ? "" : `${count} ${what}${count === 1 ? "" : "s"}`);
  const isWatching = () => !room.isHost && here() === 0;
  const guestsText = () => {
    if (!room.online) return "Open the room to other computers";
    const guests = room.lobby.setup.seats.filter(({ player }) => player.kind === "person" && player.computer !== room.computer).length;
    const away = [counted(guests, "player"), counted(room.watching, "spectator")].filter(Boolean);
    return away.length === 0 ? "Open · Select to close it" : `Open · Select to close it and send ${joinNames(away)} away`;
  };
  const adding = (): MenuItem[] => [
    {
      heading: PLAYERS,
      label: "Add a player here",
      detail: () => (isWatching() ? "You are watching · Select to play" : `${here()} of ${MAX_LOCAL_PLAYERS} at this computer`),
      dimmed: () => !canAddSeat(room.lobby, "person", room.computer),
      run: () => room.addSeat(null),
    },
    {
      hidden: () => room.isHost || isWatching(),
      label: "Only watch",
      detail: "Gives up your seats",
      run: () => {
        // From the end, so that the others stay where they are.
        for (const seat of seats().reverse()) if (room.localPlayer(seat) !== null) room.removeSeat(seat);
        menu.focusItem("Add a player here", PLAYERS);
      },
    },
    {
      hidden: () => !room.isHost,
      label: "Add a CPU",
      detail: () => `${levelText(newLevel)} · ${room.lobby.seats.length} of ${MAX_SEATS} players`,
      dimmed: () => !canAddSeat(room.lobby, "cpu"),
      adjust: (direction) => (newLevel = cycle(CPU_LEVELS, CPU_LEVELS.indexOf(newLevel), direction)),
      run: () => room.addSeat(newLevel),
    },
    {
      hidden: () => !room.isHost,
      label: "CPU players",
      detail: () => cpusText(room),
      run: () => app.screens.push(cpusScreen(app, room)),
    },
    {
      hidden: () => !room.isHost,
      label: GUESTS_ITEM,
      detail: guestsText,
      run: () => (room.online ? app.hostHere(GUESTS_FOCUS) : app.hostOnline()),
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
  const isLong = () => room.lobby.seats.length > OPEN_SEATS;
  const waitingFor = () => joinNames(room.lobby.seats.filter((seat) => !seat.ready).map((seat) => seat.player.name), WAITING_SHOWN);
  const startText = () => {
    if (room.lobby.seats.length < MIN_SEATS) return "Needs two players";
    if (!canStart(room.lobby)) return `Waiting for ${waitingFor()}`;
    return room.isHost ? "" : "The host starts the match";
  };

  /** A long list says how many are ready, and leads to those who aren't, one after another. */
  let shownWaiting = -1;
  const readiness: MenuItem = {
    label: "Readiness",
    detail: () => {
      const ready = room.lobby.seats.filter((seat) => seat.ready).length;
      return ready === room.lobby.seats.length ? "Everyone is ready" : `${ready} of ${room.lobby.seats.length} ready · Show who isn't`;
    },
    dimmed: () => room.lobby.seats.every((seat) => seat.ready),
    run: () => {
      const waiting = seats().filter((seat) => !room.lobby.seats[seat]!.ready);
      shownWaiting = waiting.find((seat) => seat > shownWaiting) ?? waiting[0]!;
      menu.focusItem(rows.heading(shownWaiting), PLAYERS);
    },
  };
  const matchItems = (): MenuItem[] => {
    const start: MenuItem = { label: "Start", detail: startText, dimmed: () => !room.isHost || !canStart(room.lobby), run: () => room.startMatch() };
    const findable: MenuItem = {
      ...choice("Show on LAN", () => (app.settings.findableOnLan ? `On, as ${room.online?.name || "a room"}` : "Off"), () =>
        app.saveSettings({ findableOnLan: !app.settings.findableOnLan }),
      ),
      hidden: () => !room.isHost || !room.online,
    };
    const [first, ...others] = [findable, ...(isLong() ? [readiness] : []), start];
    return [
      { ...first, heading: "Match" },
      ...others,
      { label: "Options", run: () => app.openOptions() },
      { label: room.leaveLabel, run: () => app.showTitle() },
    ];
  };
  const playerItems = (): MenuItem[] => {
    const own = seats().flatMap((seat): MenuItem[] =>
      isLong() ? [rows.summary(seat)] : rows.items(seat, () => {}).map((item, i) => (i === 0 ? { ...item, heading: rows.heading(seat) } : item)),
    );
    return [...adding(), mouse(), ...own];
  };

  const items = (): MenuItem[] => [
    forHost(choice("Match type", () => MATCH_TYPE_NAMES[room.lobby.setup.matchType], (direction) =>
      room.changeSetup({ matchType: cycle(MATCH_TYPES, MATCH_TYPES.indexOf(room.lobby.setup.matchType), direction) }),
    )),
    forHost(choice("Game choice", () => (isShared() ? "Same for everyone" : "Each player picks"), () =>
      room.changeSetup({ selection: isShared() ? "perPlayer" : "shared" }),
    )),
    ...gameItems(app, room, "shared").map((item) => ({ ...forHost(item), hidden: () => !isShared() || item.hidden!() })),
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
    // A long list of players comes last, so that nobody has to go through it to start.
    ...(isLong() ? [...matchItems(), ...playerItems()] : [...playerItems(), ...matchItems()]),
  ];

  /** What the list was made for. Another number of seats or another host needs a new one. */
  const shape = () => seats().map(rows.heading).join("\n");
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
  update();
  if (focus) menu.focusItem(focus.label, focus.group);
  return {
    element: el(
      "section",
      { class: "screen lobby compact", "data-screen": "lobby" },
      el("div", { class: "card" }, el("h2", {}, "Match setup"), warning, invitation, menu.element, tuning, hint),
    ),
    onNav: (command) => menu.onNav(command),
    onReturn: () => menu.refresh(),
    onRoomChanged: () => menu.refresh(),
  };
}
