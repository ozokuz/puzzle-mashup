import type { App } from "../../app";
import { Menu } from "../menu";
import type { Screen } from "../screen";
import { menuCard } from "./menuCard";

/** A spectator's menu during a round, which goes on behind it. */
export function watchScreen(app: App, note: string, leaveLabel: string): Screen {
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
  return { ...menuCard("watch", "You are watching", menu, note), onReturn: () => menu.refresh() };
}
