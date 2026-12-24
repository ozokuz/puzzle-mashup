import type { App } from "../../app";
import { Menu } from "../menu";
import type { Screen } from "../screen";
import { menuCard } from "./menuCard";

export interface WatchText {
  title: string;
  note: string;
}

/** The menu during a round for those who can't pause, such as spectators. The round goes on behind it. */
export function watchScreen(app: App, { title, note }: WatchText, leaveLabel: string): Screen {
  const back = () => app.screens.pop();
  const menu = new Menu(
    app.sounds,
    [
      { label: "Back to the match", run: back },
      { label: "Options", run: () => app.openOptions() },
      { label: leaveLabel, run: () => app.showTitle() },
    ],
    back,
  );
  return { ...menuCard("watch", title, menu, note), onReturn: () => menu.refresh() };
}
