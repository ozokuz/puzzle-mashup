import type { App } from "../../app";
import { el } from "../dom";
import { EFFECTS, MAX_MUSIC_VOLUME, type Effects } from "../../shared/settings";
import { SONG_LISTS, type SongList } from "../../shared/songLists";
import { cssColor } from "../../assets/assets";
import { THEME_NAMES, themeColors, THEMES, type Theme } from "../../shared/themes";
import { choice, cycle, Menu } from "../menu";
import type { Screen } from "../screen";
import { profilesScreen } from "./profilesScreen";

const SONG_LIST_NAMES: Record<SongList, string> = { calm: "Calm", battle: "Battle", random: "Random" };
const EFFECTS_NAMES: Record<Effects, string> = { full: "Full", reduced: "Reduced" };

/** A theme's colors and name. A click chooses it, instead of going on to the next one. */
function swatch(theme: Theme, choose: () => void): HTMLElement {
  const { surface, accent } = themeColors(theme);
  const colors = el("i");
  Object.assign(colors.style, { background: cssColor(surface), borderColor: cssColor(accent) });
  const element = el("span", { class: "swatch" }, colors, el("span", {}, THEME_NAMES[theme]));
  element.addEventListener("click", (event) => {
    event.stopPropagation();
    choose();
  });
  return element;
}

/** Opens over any screen and returns to it. */
export function optionsScreen(app: App): Screen {
  const close = () => app.screens.pop();
  const toggleFullscreen = () => void app.toggleFullscreen();
  const toggleLook = () => app.setColorBlindLook(!app.colorBlindLook);
  const swatches = el("span", { class: "swatches" }, ...THEMES.map((theme) => swatch(theme, () => {
    app.saveSettings({ theme });
    menu.refresh();
  })));
  const menu: Menu = new Menu(
    app.sounds,
    [
      {
        label: "Fullscreen",
        detail: () => (app.settings.fullscreen ? "On" : "Off"),
        run: toggleFullscreen,
        adjust: toggleFullscreen,
      },
      {
        label: "Music volume",
        detail: () => (app.settings.musicVolume === 0 ? "Off" : `${app.settings.musicVolume} of ${MAX_MUSIC_VOLUME}`),
        // Goes around, so that a mouse can reach every volume.
        run: () => app.setMusicVolume((app.settings.musicVolume + 1) % (MAX_MUSIC_VOLUME + 1)),
        adjust: (direction) => app.setMusicVolume(Math.min(MAX_MUSIC_VOLUME, Math.max(0, app.settings.musicVolume + direction))),
      },
      choice(
        "Song list",
        () => SONG_LIST_NAMES[app.settings.songList],
        // Counts from the next round on.
        (direction) => app.saveSettings({ songList: cycle(SONG_LISTS, SONG_LISTS.indexOf(app.settings.songList), direction) }),
      ),
      choice(
        "Effects",
        () => EFFECTS_NAMES[app.settings.effects],
        (direction) => app.saveSettings({ effects: cycle(EFFECTS, EFFECTS.indexOf(app.settings.effects), direction) }),
      ),
      {
        label: "Color-blind look",
        detail: () => (app.colorBlindLook ? "On" : "Off"),
        run: toggleLook,
        adjust: toggleLook,
      },
      { label: "Player profiles", detail: "Controls and handling", run: () => app.screens.push(profilesScreen(app)) },
      {
        ...choice(
          "Theme",
          () => THEME_NAMES[app.settings.theme],
          (direction) => app.saveSettings({ theme: cycle(THEMES, THEMES.indexOf(app.settings.theme), direction) }),
        ),
        below: swatches,
      },
      { label: "Back", run: close },
    ],
    close,
  );
  menu.onRefresh = () => [...swatches.children].forEach((one, i) => one.classList.toggle("chosen", THEMES[i] === app.settings.theme));
  menu.refresh();
  return {
    element: el(
      "section",
      { class: "screen overlay", "data-screen": "options" },
      el("div", { class: "card" }, el("h2", {}, "Options"), menu.element, el("p", { class: "hint" }, "← → change · F11 fullscreen at any time")),
    ),
    onNav: (command) => menu.onNav(command),
    onSettingsChanged: () => menu.refresh(),
  };
}
