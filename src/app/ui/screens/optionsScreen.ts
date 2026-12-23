import type { App } from "../../app";
import { MAX_VOLUME } from "../../shared/settings";
import { el } from "../dom";
import { Menu } from "../menu";
import type { Screen } from "../screen";
import { profilesScreen } from "./profilesScreen";

/** Opens over any screen and returns to it. */
export function optionsScreen(app: App): Screen {
  const close = () => app.screens.pop();
  const toggleFullscreen = () => void app.toggleFullscreen();
  const menu = new Menu(
    app.sounds,
    [
      {
        label: "Fullscreen",
        detail: () => (app.settings.fullscreen ? "On" : "Off"),
        run: toggleFullscreen,
        adjust: toggleFullscreen,
      },
      {
        label: "Sound volume",
        detail: () => `${app.settings.soundVolume} / ${MAX_VOLUME}`,
        adjust: (direction) => app.setSoundVolume(app.settings.soundVolume + direction),
      },
      { label: "Player profiles", detail: "Controls", run: () => app.screens.push(profilesScreen(app)) },
      { label: "Back", run: close },
    ],
    close,
  );
  return {
    element: el(
      "section",
      { class: "screen overlay", "data-screen": "options" },
      el("div", { class: "card" }, el("h2", {}, "Options"), menu.element, el("p", { class: "hint" }, "← → change")),
    ),
    onNav: (command) => menu.onNav(command),
    onSettingsChanged: () => menu.refresh(),
  };
}
