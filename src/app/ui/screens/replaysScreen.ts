import type { BoardGame } from "../../../core/gameModes";
import { readReplay, readReplayHeader, type ReplayHeader, type ReplayInfo, type ReplayProblem } from "../../../core/replay/replay";
import type { App } from "../../app";
import { MOST_REPLAYS } from "../../shared/bridge";
import { el } from "../dom";
import { Menu, type MenuItem } from "../menu";
import { boardName, gamesOf, joinNames, MATCH_TYPE_NAMES, shortName } from "../names";
import { clock } from "../roundNumbers";
import { ALONE_RESULT, winnersText } from "../score";
import type { Screen } from "../screen";
import { menuCard } from "./menuCard";
import { watchReplay } from "./replayScreen";

/** How many players a row has room for. */
const PLAYERS_SHOWN = 4;

const PROBLEMS: Record<ReplayProblem, string> = {
  newer: "Made by a newer version of the game, so this one can't play it",
  older: "Made by an older version of the game, whose rules were different, so it can't be played any more",
  broken: "The file is damaged, so it can't be played",
};

interface Entry {
  id: string;
  header: ReplayHeader;
}

/** The game is in English whatever the computer's language is. */
const dateText = (time: number) => new Date(time).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Files begin with the time they were saved, which is all there is to say of a damaged one. */
const titleOf = ({ id, header }: Entry) => dateText(header.info?.playedAt ?? Number(id.split("-")[0]));

function typeText({ series, matchType, players }: ReplayInfo): string {
  return series ? MATCH_TYPE_NAMES[matchType] : `Alone, ${boardName(players[0]!.boards[0]!)}`;
}

/** What was played by whom, and how it went. */
function linesOf({ info, problem }: ReplayHeader): string[] {
  const length = info && clock(info.frames.reduce((sum, frames) => sum + frames, 0));
  // Without the levels of CPUs, which take the room of a name.
  const short = info?.players.map((player) => ({ player: { name: shortName(player.name) } })) ?? [];
  const result = info?.series ? winnersText({ seats: short }, info.series.winners, "match") : ALONE_RESULT;
  return [
    ...(info ? [info.series ? `${typeText(info)} · ${joinNames(short.map(({ player }) => player.name), PLAYERS_SHOWN)}` : typeText(info)] : []),
    problem ? PROBLEMS[problem] : `${result} · ${length}`,
  ];
}

const gamesIn = (info: ReplayInfo | null): BoardGame[] => (info ? [...new Set(info.players.flatMap(({ boards }) => boards.flatMap(gamesOf)))] : []);

async function entries(): Promise<Entry[]> {
  return (await window.desktop.listReplays()).map(({ id, start }) => ({ id, header: readReplayHeader(start) }));
}

/** Opens the list over the title screen, once it is there. */
export async function openReplays(app: App): Promise<void> {
  const from = app.screens.top;
  const list = await entries();
  // Somebody has gone elsewhere in the meantime, or selected it twice.
  if (app.screens.top === from) app.screens.push(replaysScreen(app, list));
}

function replaysScreen(app: App, first: Entry[]): Screen {
  const close = () => app.screens.pop();
  const items = (list: readonly Entry[]): MenuItem[] => [
    ...list.map((entry): MenuItem => ({
      key: entry.id,
      label: titleOf(entry),
      detail: linesOf(entry.header).join("\n"),
      games: () => gamesIn(entry.header.info),
      run: () => app.screens.push(replayCard(app, entry, async () => menu.setItems(items(await entries())))),
    })),
    { label: "Back", key: "back", run: close },
  ];
  const menu = new Menu(app.sounds, items(first), close);
  const screen = menuCard("replays", "Replays", menu, first.length > 0 ? `The last ${MOST_REPLAYS} matches, newest first` : "Every match that ends is saved here by itself");
  screen.element.classList.add("replays");
  return screen;
}

function replayCard(app: App, entry: Entry, onDeleted: () => Promise<void>): Screen {
  const { id, header } = entry;
  const close = () => app.screens.pop();
  let { problem } = header;
  let isLoading = false;
  const text = el("p", { class: "message" });
  const warning = el("p", { class: "warning", role: "status" });
  const say = () => {
    text.textContent = problem ? "" : linesOf(header).join("\n");
    warning.textContent = problem ? `${PROBLEMS[problem]}.` : "";
  };
  say();
  const watch = async () => {
    if (isLoading) return;
    isLoading = true;
    const file = await window.desktop.loadReplay(id);
    isLoading = false;
    if (app.screens.top !== screen) return;
    const read = file === null ? { problem: "broken" as const } : readReplay(file);
    if (read.problem === null) return watchReplay(app, read.replay);
    ({ problem } = read);
    say();
    menu.refresh();
  };
  const remove = async () => {
    try {
      await window.desktop.deleteReplay(id);
    } catch (error) {
      console.error(`Couldn't delete a replay: ${error}`);
    }
    await onDeleted();
    if (app.screens.top === confirm) close();
    if (app.screens.top === screen) close();
  };
  let confirm: Screen | undefined;
  const menu = new Menu(
    app.sounds,
    [
      { label: "Watch", dimmed: () => problem !== null, run: () => void watch() },
      { label: "Delete", run: () => app.screens.push((confirm = deleteScreen(app, titleOf(entry), remove))) },
      { label: "Back", run: close },
    ],
    close,
  );
  if (problem) menu.focusItem("Delete", "");
  const screen = menuCard("replay-file", titleOf(entry), menu, "");
  screen.element.querySelector("h2")!.after(text, warning);
  screen.element.querySelector(".hint")!.remove();
  return screen;
}

function deleteScreen(app: App, title: string, remove: () => Promise<void>): Screen {
  const close = () => app.screens.pop();
  const menu = new Menu(app.sounds, [{ label: "Keep it", run: close }, { label: "Delete", run: () => void remove() }], close);
  return menuCard("delete-replay", "Delete this replay?", menu, `The match of ${title} can't be brought back`);
}
