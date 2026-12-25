import { builtBoards, fusionBoards } from "../../../core/board";
import { CPU_LEVEL_NAMES, CPU_LEVELS, DEFAULT_CPU_LEVEL, type CpuLevel } from "../../../core/cpu/levels";
import { choiceOf, cpuLevels, mostCpus, type PlayerChoice } from "../../../core/room/lobby";
import { swapChoices } from "../../../core/room/swapChoice";
import type { App } from "../../app";
import type { Room } from "../../room/room";
import { choice, cycle, Menu, type MenuItem } from "../menu";
import { choiceName, gamesOf, levelText } from "../names";
import type { Screen } from "../screen";
import { menuCard } from "./menuCard";

const STEP = 10;

/** What all CPUs have in common, or null if they differ. */
const common = <T>(values: readonly T[]): T | null => (new Set(values).size === 1 ? values[0]! : null);

/** What the CPUs of a lobby are, in a few words. */
export function cpusText({ lobby }: Room): string {
  const levels = cpuLevels(lobby.setup).filter((level) => level !== null);
  if (levels.length === 0) return "None";
  const level = common(levels);
  return `${levels.length} · ${level === null ? "Different levels" : CPU_LEVEL_NAMES[level]}`;
}

/** Adds, changes and removes many CPUs at once. */
export function cpusScreen(app: App, room: Room): Screen {
  const cpus = () => cpuLevels(room.lobby.setup).flatMap((level, seat) => (level === null ? [] : [{ level, seat }]));
  const count = () => cpus().length;
  const most = () => mostCpus(room.lobby);

  const mixed = (): PlayerChoice[] => {
    const { matchType } = room.lobby.setup;
    if (matchType === "swap") return swapChoices();
    return matchType === "fusion" ? fusionBoards() : builtBoards();
  };
  /** Every game for all, and last the mix of all games, in which CPUs take turns. */
  const choices = (): PlayerChoice[][] => [...mixed().map((board) => [board]), mixed()];
  const namesOf = (boards: readonly PlayerChoice[]) => cpus().map((_, i) => choiceName(boards[i % boards.length]!)).join("\n");
  /** The choice that the CPUs have now, or -1 for any other. With fewer CPUs than two, a mix is just one game. */
  const chosen = () => choices().findIndex((boards) => namesOf(boards) === cpus().map(({ seat }) => choiceName(choiceOf(room.lobby, seat))).join("\n"));

  // For CPUs that are still to come: like the others, or as last chosen here.
  let newLevel: CpuLevel = common(cpus().map(({ level }) => level)) ?? DEFAULT_CPU_LEVEL;
  let newGames = Math.max(0, count() > 0 ? chosen() : 0);

  const setCount = (to: number) => room.setCpuCount(to, { level: newLevel, boards: choices()[newGames]! });
  const step = (label: string, to: () => number): MenuItem => ({
    label,
    dimmed: () => Math.max(0, Math.min(to(), most())) === count(),
    run: () => setCount(to()),
  });
  const commonLevelText = () => {
    const level = count() > 0 ? common(cpus().map((cpu) => cpu.level)) : newLevel;
    return level === null ? "Different levels" : levelText(level);
  };
  const shownGames = () => (count() > 1 ? chosen() : newGames);
  const gamesText = () => {
    const at = shownGames();
    if (at < 0) return "Different games";
    return at === choices().length - 1 ? "A mix of all" : choiceName(choices()[at]![0]!);
  };
  const close = () => app.screens.pop();
  const menu = new Menu(app.sounds, [
    { ...choice("How many", () => `${count()} of ${most()}`, (direction) => setCount(count() + direction)), dimmed: () => most() === 0 },
    step(`Add ${STEP}`, () => count() + STEP),
    step("Fill the room", most),
    choice("Level of all", commonLevelText, (direction) => {
      newLevel = cycle(CPU_LEVELS, CPU_LEVELS.indexOf(newLevel), direction);
      room.changeCpus({ level: newLevel });
    }),
    {
      ...choice("Game of all", gamesText, (direction) => {
        newGames = cycle(choices().map((_, i) => i), newGames, direction);
        room.changeCpus({ boards: choices()[newGames]! });
      }),
      games: () => [...new Set((choices()[shownGames()] ?? []).flatMap(gamesOf))],
      hidden: () => room.lobby.setup.selection === "shared",
    },
    step(`Remove ${STEP}`, () => count() - STEP),
    step("Remove all", () => 0),
    { label: "Back", run: close },
  ], close);
  return { ...menuCard("cpus", "CPU players", menu, "← → change · The last CPUs are removed first"), onReturn: () => menu.refresh(), onRoomChanged: () => menu.refresh() };
}
