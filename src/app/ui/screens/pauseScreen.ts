import type { App } from "../../app";
import type { Press } from "../../input/device";
import type { RoundPause } from "../../sim/simProtocol";
import { el } from "../dom";
import { delayedNav, Menu, type MenuItem } from "../menu";
import type { Screen } from "../screen";

export interface PauseOptions {
  pause: RoundPause;
  /** The inputs that may pause also resume. */
  isPause(press: Press): boolean;
  /** Does nothing while nobody here can. */
  resume(): void;
  quitLabel?: string;
}

export interface PauseScreen extends Screen {
  /** Somebody else was lost, for example, or came back. */
  update(pause: RoundPause): void;
}

export function pauseScreen(app: App, { pause: first, isPause, resume: ask, quitLabel = "Quit to title" }: PauseOptions): PauseScreen {
  let pause = first;
  const resume = () => {
    if (pause.canResume) ask();
  };
  const title = el("h2");
  const note = el("p", { class: "hint", role: "status" });
  // Once somebody is kicked, the focus is on what comes after them. That must never be the way out of the room.
  const items = (): MenuItem[] => [
    { label: "Resume", hidden: () => !pause.canResume, run: resume },
    ...(pause.kicks ?? []).map(({ name, kick }) => ({ label: `Kick ${name}`, run: kick })),
    { label: "Options", run: () => app.openOptions() },
    { label: quitLabel, run: () => app.showTitle() },
  ];
  const menu = new Menu(app.sounds, items(), resume);
  if (!first.canResume) menu.focusItem("Options", "");
  const names = ({ kicks = [] }: RoundPause) => kicks.map(({ name }) => name).join();
  const update = (changed: RoundPause) => {
    const isOffered = changed.canResume && !pause.canResume;
    const isOther = names(changed) !== names(pause);
    pause = changed;
    if (isOther) menu.replaceItems(items());
    title.textContent = pause.title;
    note.textContent = pause.note;
    note.hidden = pause.note === "";
    menu.refresh();
    if (isOffered) menu.focusItem("Resume", "");
  };
  update(first);
  // Nobody here expected it, so what they were just pressing for their board mustn't pick anything.
  const onNav = first.canResume ? (command: Parameters<Menu["onNav"]>[0]) => menu.onNav(command) : delayedNav(menu);
  return {
    element: el("section", { class: "screen overlay", "data-screen": "pause" }, el("div", { class: "card" }, title, menu.element, note)),
    onNav,
    onReturn: () => menu.refresh(),
    // An input the menu needs only moves the menu, even if a player pauses with it.
    onPress: (press, nav) => {
      if (!nav && isPause(press)) resume();
    },
    update,
  };
}
