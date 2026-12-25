import type { App } from "../../app";
import type { Action, BindingSet, MouseInput } from "../../input/bindings";
import type { DeviceKind } from "../../input/device";
import {
  actionsOf, addInput, boundSets, canRemoveInput, inputsOf, isBindable, MAX_INPUTS, removeInput, restoreDefaults,
} from "../../shared/profiles";
import { el } from "../dom";
import { choice, cycle, Menu, type MenuItem } from "../menu";
import { actionName, BINDING_SET_NAMES, DEVICE_KIND_NAMES, inputName, inputNames } from "../names";
import type { Screen } from "../screen";
import { menuCard } from "./menuCard";

/** Listening for an input ends by itself, since a controller has no button to spare for giving up. */
const LISTEN_SECONDS = 5;

/** All bindings of one profile, one game and device at a time. */
export function bindingsScreen(app: App, id: string, set: BindingSet = boundSets()[0]!, device: DeviceKind = "keyboard"): Screen {
  const close = () => app.screens.pop();
  const items = (): MenuItem[] => [
    choice("Game", () => BINDING_SET_NAMES[set], (direction) => {
      set = cycle(boundSets(), boundSets().indexOf(set), direction);
      menu.setItems(items());
    }),
    choice("Device", () => DEVICE_KIND_NAMES[device], () => {
      device = device === "keyboard" ? "controller" : "keyboard";
      menu.setItems(items());
    }),
    ...actionsOf(set, device).map((action, i): MenuItem => ({
      label: actionName(set, action),
      detail: () => inputNames(inputsOf(app.profile(id), set, device, action)) || "None",
      run: () => app.screens.push(actionScreen(app, id, set, device, action)),
      ...(i === 0 ? { heading: "Actions" } : {}),
    })),
    {
      heading: "All of the above",
      label: "Restore defaults",
      detail: () => `${BINDING_SET_NAMES[set]}, ${DEVICE_KIND_NAMES[device].toLowerCase()}`,
      run: () => app.updateProfile(restoreDefaults(app.profile(id), set, device)),
    },
    { label: "Back", run: close },
  ];
  const menu: Menu = new Menu(app.sounds, items(), close);
  return {
    ...menuCard("bindings", `Controls: ${app.profile(id).name}`, menu, "← → change game and device · Select an action to rebind it"),
    onReturn: () => menu.refresh(),
  };
}

/** The inputs of one action: remove any, or add up to 8. */
function actionScreen(app: App, id: string, set: BindingSet, device: DeviceKind, action: Action): Screen {
  const close = () => app.screens.pop();
  const inputs = () => inputsOf(app.profile(id), set, device, action);
  /** The other actions that an input also does in this game. Targeting counts in every game. */
  const alsoFor = (input: string) =>
    (set === "targeting" ? boundSets() : [set, "targeting" as const]).flatMap((other) =>
      actionsOf(other, device)
        .filter((also) => (other !== set || also !== action) && inputsOf(app.profile(id), other, device, also).includes(input))
        .map((also) => actionName(other, also).toLowerCase() + (other === set ? "" : ` (${BINDING_SET_NAMES[other]})`)),
    );
  const canRemove = () => canRemoveInput(app.profile(id), set, device, action);
  const isFull = () => inputs().length >= MAX_INPUTS;
  const items = (): MenuItem[] => [
    {
      label: "Add an input",
      detail: () => (isFull() ? `${MAX_INPUTS} is the most` : `${inputs().length} of ${MAX_INPUTS}`),
      dimmed: isFull,
      run: () =>
        app.screens.push(
          listenScreen(app, actionName(set, action), device, set === "targeting", (input) =>
            app.updateProfile(addInput(app.profile(id), set, device, action, input)),
          ),
        ),
    },
    ...inputs().map((input): MenuItem => ({
      label: inputName(input),
      detail: () => {
        const others = alsoFor(input);
        const note = others.length > 0 ? `Also ${others.join(", ")} · ` : "";
        return note + (canRemove() ? "Remove" : "Pausing needs one");
      },
      dimmed: () => !canRemove(),
      run: () => {
        app.updateProfile(removeInput(app.profile(id), set, device, action, input));
        menu.setItems(items());
      },
    })),
    { label: "Back", run: close },
  ];
  const menu: Menu = new Menu(app.sounds, items(), close);
  const title = `${actionName(set, action)} (${BINDING_SET_NAMES[set]}, ${DEVICE_KIND_NAMES[device].toLowerCase()})`;
  return { ...menuCard("action", title, menu, "Select an input to remove it"), onReturn: () => menu.setItems(items()) };
}

/** Takes the next press on this kind of device. With `takesMouse`, the mouse counts as part of the keyboard. */
function listenScreen(app: App, name: string, device: DeviceKind, takesMouse: boolean, onInput: (input: string) => void): Screen {
  let left = LISTEN_SECONDS;
  let timer: ReturnType<typeof setInterval> | undefined;
  const count = el("p", { class: "hint" });
  const showCount = () => {
    count.textContent = `${device === "keyboard" ? "Esc cancels" : "Or wait to cancel"} · ${left}`;
  };
  showCount();
  return {
    element: el(
      "section",
      { class: "screen overlay modal", "data-screen": "listen" },
      el("div", { class: "card" }, el("h2", {}, name), el("p", {}, device === "controller" ? "Press a controller button" : takesMouse ? "Press a key or click" : "Press a key"), count),
    ),
    onNav: () => {},
    onPress: (press) => {
      if (press.input === "Escape") app.screens.pop();
      else if (press.device === device && isBindable(device, press.input)) {
        onInput(press.input);
        app.screens.pop();
      }
      return true;
    },
    onMouse: (input: MouseInput) => {
      if (device !== "keyboard" || !takesMouse) return;
      onInput(input);
      app.screens.pop();
    },
    onOpen: () => {
      timer = setInterval(() => {
        left--;
        if (left > 0) showCount();
        else app.screens.pop();
      }, 1000);
    },
    onClose: () => clearInterval(timer),
  };
}
