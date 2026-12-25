import type { App } from "../../app";
import { createProfile, deleteProfile, freeName, MAX_NAME_LENGTH, renameProfile } from "../../shared/profiles";
import { choice, cycle, Menu, type MenuItem } from "../menu";
import type { Screen } from "../screen";
import { bindingsScreen } from "./bindingsScreen";
import { handlingScreen } from "./handlingScreen";
import { menuCard } from "./menuCard";
import { exportProfile, importProfile } from "./profileFileScreens";
import { textEntryScreen } from "./textEntryScreen";

/** Who uses which profile, and the list of them. */
export function profilesScreen(app: App): Screen {
  const close = () => app.screens.pop();
  const items = (): MenuItem[] => [
    ...app.settings.localPlayers.map((_, index): MenuItem => {
      const id = () => app.settings.localPlayers[index]!.profileId;
      const item = choice(`Local player ${index + 1}`, () => app.profile(id()).name, (direction) => {
        const ids = app.settings.profiles.map((profile) => profile.id);
        app.setLocalPlayer(index, { profileId: cycle(ids, ids.indexOf(id()), direction) });
      });
      return index === 0 ? { ...item, label: "Player 1 and playing alone", heading: "In use" } : item;
    }),
    choice("Mouse, for choosing targets", () => `Local player ${app.settings.mousePlayer + 1}`, (direction) => {
      const players = app.settings.localPlayers.map((_, index) => index);
      app.saveSettings({ mousePlayer: cycle(players, players.indexOf(app.settings.mousePlayer), direction) });
    }),
    ...app.settings.profiles.map(({ id, name }, i): MenuItem => ({
      label: name,
      detail: "Change",
      run: () => app.screens.push(profileScreen(app, id)),
      ...(i === 0 ? { heading: "Profiles" } : {}),
    })),
    {
      label: "New profile",
      detail: "Starts with the default controls",
      run: () =>
        app.screens.push(
          textEntryScreen(app, {
            title: "New profile",
            initial: freeName(app.settings.profiles, "Player"),
            maxLength: MAX_NAME_LENGTH,
            onDone: (name) => app.saveProfiles(createProfile(app.settings.profiles, name)),
          }),
        ),
    },
    {
      label: "Import a profile",
      detail: "From a file",
      run: () => void importProfile(app, (name) => menu.focusItem(name, "Profiles")),
    },
    { label: "Back", run: close },
  ];
  const menu = new Menu(app.sounds, items(), close);
  return { ...menuCard("profiles", "Player profiles", menu, "← → change"), onReturn: () => menu.setItems(items()) };
}

function profileScreen(app: App, id: string): Screen {
  const close = () => app.screens.pop();
  const { name } = app.profile(id);
  const menu = new Menu(
    app.sounds,
    [
      { label: "Controls", run: () => app.screens.push(bindingsScreen(app, id)) },
      { label: "Handling", detail: "ARR, DAS, soft drop", run: () => app.screens.push(handlingScreen(app, id)) },
      {
        label: "Rename",
        run: () => {
          close();
          app.screens.push(
            textEntryScreen(app, {
              title: `Rename ${name}`,
              initial: name,
              maxLength: MAX_NAME_LENGTH,
              onDone: (to) => app.saveProfiles(renameProfile(app.settings.profiles, id, to)),
            }),
          );
        },
      },
      { label: "Export", detail: "To a file, for another computer", run: () => void exportProfile(app, app.profile(id)) },
      {
        label: "Delete",
        detail: () => (app.settings.profiles.length > 1 ? "" : "The last one stays"),
        dimmed: () => app.settings.profiles.length === 1,
        run: () => app.screens.push(deleteScreen(app, id)),
      },
      { label: "Back", run: close },
    ],
    close,
  );
  return menuCard("profile", name, menu, "Changes are saved at once");
}

function deleteScreen(app: App, id: string): Screen {
  const close = () => app.screens.pop();
  const menu = new Menu(
    app.sounds,
    [
      { label: "Keep it", run: close },
      {
        label: "Delete",
        run: () => {
          app.saveProfiles(deleteProfile(app.settings.profiles, id));
          close();
          close(); // the deleted profile's own screen
        },
      },
    ],
    close,
  );
  return menuCard("delete-profile", `Delete ${app.profile(id).name}?`, menu, "Its controls and handling can't be brought back");
}
