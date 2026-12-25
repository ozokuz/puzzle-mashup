import type { App } from "../../app";
import type { ImportResult } from "../../shared/bridge";
import { createProfile, type Profile } from "../../shared/profiles";
import { el } from "../dom";
import { Menu } from "../menu";
import type { Screen } from "../screen";

const IMPORT_PROBLEMS: Record<Exclude<ImportResult, { ok: true }>["problem"], string> = {
  cancelled: "",
  unreadable: "The file can't be read.",
  tooLarge: "The file is too large to be a player profile.",
  damaged: "The file is damaged, or it isn't a player profile.",
  notAProfile: "The file isn't a player profile.",
  newer: "The file is from a newer version of the game. Update this copy to use it.",
};

export async function exportProfile(app: App, { id, name }: Profile): Promise<void> {
  const say = waitForFile(app, `Export ${name}`);
  const result = await window.desktop.exportProfile(id).catch(() => "failed" as const);
  if (result === "saved") say("Profile exported", `${name} is saved. Import the file on another computer to play with it there.`);
  else if (result === "failed") say("Not exported", "The file can't be saved there. Try another folder.");
  else say();
}

/** Adds the profile from a file. `onAdded` gets its name here. */
export async function importProfile(app: App, onAdded: (name: string) => void): Promise<void> {
  const say = waitForFile(app, "Import a profile");
  const result = await window.desktop.importProfile().catch((): ImportResult => ({ ok: false, problem: "unreadable" }));
  if (result.ok) {
    const { name, changes, colorBlindLook, handling } = result.profile;
    app.saveProfiles(createProfile(app.settings.profiles, name, changes, colorBlindLook, handling));
    const added = app.settings.profiles.at(-1)!.name;
    say("Profile imported", added === name.trim() ? `${added} is ready to use.` : `The name ${name.trim()} is taken, so it is now called ${added}.`);
    onAdded(added);
  } else if (result.problem === "cancelled") say();
  else say("Not imported", `${IMPORT_PROBLEMS[result.problem]} Your profiles are unchanged.`);
}

/** Keeps input from the screens below while the system's file window is open. The function returned closes this, with a message if there is one. */
function waitForFile(app: App, title: string): (heading?: string, text?: string) => void {
  /** Undefined until the file window has closed. Null if there is nothing to say. */
  let message: Screen | null | undefined;
  let isOpen = true;
  const showMessage = () => message && app.screens.pushOutsidePlay(message);
  const waiting: Screen = {
    element: card("file-dialog", "modal", title, "Choose the file in the window that opened."),
    onNav: () => {},
    // An online match may have opened something over this in the meantime.
    onReturn: () => message !== undefined && app.screens.pop(),
    onClose: () => {
      isOpen = false;
      // A match that starts closes all menus, so wait until its own screen is there.
      queueMicrotask(showMessage);
    },
  };
  app.screens.push(waiting);
  return (heading, text = "") => {
    message = heading ? messageScreen(app, heading, text) : null;
    if (!isOpen) showMessage();
    else if (app.screens.top === waiting) app.screens.pop();
  };
}

function messageScreen(app: App, heading: string, text: string): Screen {
  const close = () => app.screens.pop();
  const menu = new Menu(app.sounds, [{ label: "OK", run: close }], close);
  return { element: card("message", "", heading, text, menu.element), onNav: (command) => menu.onNav(command) };
}

function card(name: string, kind: string, heading: string, text: string, ...rest: Node[]): HTMLElement {
  return el(
    "section",
    { class: `screen overlay ${kind}`, "data-screen": name },
    el("div", { class: "card" }, el("h2", {}, heading), el("p", { class: "message" }, text), ...rest),
  );
}
