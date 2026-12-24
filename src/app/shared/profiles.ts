import { Button, type ButtonName } from "../../core/buttons";
import { DEFAULT_HANDLING, HANDLING_KEYS, isHandlingValue, type Handling } from "../../core/handling";
import { fields } from "../../core/plainData";
import { BINDING_SETS, DEFAULT_BINDINGS, MOUSE_INPUTS, TARGETING_ACTIONS, type Action, type Bindings, type BindingSet } from "../input/bindings";
import { CONTROLLER_INPUTS } from "../input/controllers";
import type { DeviceKind } from "../input/device";

type ActionInputs = Partial<Record<Action, readonly string[]>>;

/** A player profile. Plain data, which the functions here replace and never change. */
export interface Profile {
  id: string;
  name: string;
  /** Only the actions that were rebound. Everything else follows the defaults, so new games need nothing here. */
  changes: Partial<Record<BindingSet, Partial<Record<DeviceKind, ActionInputs>>>>;
  /** Pieces in colors and with signs that color-blind people can tell apart. Missing while it is off. */
  colorBlindLook?: true;
  /** How falling pieces answer the buttons, as far as it differs from the defaults. Missing while nothing does. */
  handling?: Partial<Handling>;
}

/** GDD 6. */
export const MAX_INPUTS = 8;
export const MAX_NAME_LENGTH = 16;
/** Used by the app itself, on every screen. */
const RESERVED_KEYS = ["Escape", "F11"];
/** Left to the system, so `Keyboard` never reports them. Right Alt is missing here, because as AltGr it is reported. */
const UNREPORTED_KEYS = ["ControlLeft", "ControlRight", "AltLeft", "MetaLeft", "MetaRight"];

const ACTIONS: readonly Action[] = [...(Object.keys(Button) as ButtonName[]), "Pause", ...TARGETING_ACTIONS];
const DEVICE_KINDS: readonly DeviceKind[] = ["keyboard", "controller"];

/** Keys for a second player at the same keyboard. No GDD default for playing any game uses them. */
const SECOND_KEYBOARD: ActionInputs = {
  Left: ["KeyJ"],
  Right: ["KeyL"],
  Up: ["KeyI"],
  SoftDrop: ["KeyK"],
  RotateCw: ["KeyI"],
  RotateCcw: ["KeyU"],
  Rotate180: ["KeyO"],
  HardDrop: ["Semicolon"],
  Hold: ["KeyH"],
  Swap: ["KeyU", "KeyO"],
  FreezePiece: ["KeyY"],
  Raise: ["KeyM"],
  ChangeShifter: ["KeyN"],
  Pause: ["Backspace"],
};

/** Free of the keys above and of every GDD default, targeting's included. T, F, V and G lie like arrows. */
const SECOND_TARGETING: ActionInputs = {
  TargetEven: ["Digit7"],
  TargetEliminations: ["Digit8"],
  TargetRandom: ["Digit9"],
  TargetPayback: ["Digit0"],
  PickUp: ["KeyT"],
  PickLeft: ["KeyF"],
  PickDown: ["KeyV"],
  PickRight: ["KeyG"],
};

const SHARED_KEYBOARD_ID = "p2";

/** What a new player starts with: the GDD's defaults, and an ordinary profile already rebound for a friend at the same keyboard. */
export const DEFAULT_PROFILES: Profile[] = [
  { id: "p1", name: "Standard", changes: {} },
  { id: SHARED_KEYBOARD_ID, name: "Shared keyboard", changes: Object.fromEntries(BINDING_SETS.map((set) => [set, { keyboard: set === "targeting" ? SECOND_TARGETING : SECOND_KEYBOARD }])) },
];

/** The binding sets a player can change now. */
export function boundSets(): BindingSet[] {
  return BINDING_SETS.filter((set) => DEFAULT_BINDINGS[set]);
}

/** The actions of a binding set, in the GDD's order. */
export function actionsOf(set: BindingSet, device: DeviceKind): Action[] {
  return Object.keys(DEFAULT_BINDINGS[set]![device]) as Action[];
}

export function bindingsOf(profile: Profile, set: BindingSet): Bindings {
  const own = (device: DeviceKind) =>
    Object.fromEntries(actionsOf(set, device).map((action) => [action, inputsOf(profile, set, device, action)]));
  return { keyboard: own("keyboard"), controller: own("controller") } as Bindings;
}

export function inputsOf(profile: Profile, set: BindingSet, device: DeviceKind, action: Action): readonly string[] {
  return profile.changes[set]?.[device]?.[action] ?? DEFAULT_BINDINGS[set]?.[device][action] ?? [];
}

/** Does nothing if the action has it already or has no room. */
export function addInput(profile: Profile, set: BindingSet, device: DeviceKind, action: Action, input: string): Profile {
  const inputs = inputsOf(profile, set, device, action);
  if (inputs.includes(input) || inputs.length >= MAX_INPUTS || !isBindable(device, input)) return profile;
  return withInputs(profile, set, device, action, [...inputs, input]);
}

export function canRemoveInput(profile: Profile, set: BindingSet, device: DeviceKind, action: Action): boolean {
  return action !== "Pause" || inputsOf(profile, set, device, action).length > 1;
}

export function removeInput(profile: Profile, set: BindingSet, device: DeviceKind, action: Action, input: string): Profile {
  if (!canRemoveInput(profile, set, device, action)) return profile;
  return withInputs(profile, set, device, action, inputsOf(profile, set, device, action).filter((own) => own !== input));
}

export function restoreDefaults(profile: Profile, set: BindingSet, device: DeviceKind): Profile {
  return { ...profile, changes: { ...profile.changes, [set]: { ...profile.changes[set], [device]: {} } } };
}

function withInputs(profile: Profile, set: BindingSet, device: DeviceKind, action: Action, inputs: string[]): Profile {
  const { changes } = profile;
  return { ...profile, changes: { ...changes, [set]: { ...changes[set], [device]: { ...changes[set]?.[device], [action]: inputs } } } };
}

export function isBindable(device: DeviceKind, input: string): boolean {
  if (device === "controller") return (CONTROLLER_INPUTS as readonly string[]).includes(input);
  return /^\w{1,32}$/.test(input) && !RESERVED_KEYS.includes(input) && !UNREPORTED_KEYS.includes(input);
}

export const usesColorBlindLook = (profile: Profile): boolean => profile.colorBlindLook === true;

export function withColorBlindLook({ colorBlindLook: _, ...profile }: Profile, isOn: boolean): Profile {
  return isOn ? { ...profile, colorBlindLook: true } : profile;
}

export const handlingOf = ({ handling }: Pick<Profile, "handling">): Handling => ({ ...DEFAULT_HANDLING, ...handling });

export function withHandling({ handling, ...profile }: Profile, changes: Partial<Handling>): Profile {
  const all = { ...handling, ...changes };
  const own = Object.fromEntries(HANDLING_KEYS.filter((key) => all[key] !== undefined && all[key] !== DEFAULT_HANDLING[key]).map((key) => [key, all[key]]));
  return Object.keys(own).length > 0 ? { ...profile, handling: own } : profile;
}

/** Reads handling from untrusted JSON. Anything missing or wrong falls back to its default. */
export function readHandling(raw: unknown): Partial<Handling> {
  const source = fields(raw);
  return Object.fromEntries(HANDLING_KEYS.filter((key) => isHandlingValue(key, source[key])).map((key) => [key, source[key]]));
}

/** Adds a profile at the end, with the default bindings and handling unless it brings its own. */
export function createProfile(profiles: readonly Profile[], name: string, changes: Profile["changes"] = {}, colorBlindLook = false, handling: Partial<Handling> = {}): Profile[] {
  let number = profiles.length + 1;
  // The id of the ready-made "Shared keyboard" stays free, so that reading saved profiles never takes a new one for it.
  while (profiles.some(({ id }) => id === `p${number}`) || `p${number}` === SHARED_KEYBOARD_ID) number++;
  const profile: Profile = { id: `p${number}`, name: freeName(profiles, name) || `Profile ${number}`, changes };
  return [...profiles, withHandling(withColorBlindLook(profile, colorBlindLook), handling)];
}

/** An empty name keeps the old one. */
export function renameProfile(profiles: readonly Profile[], id: string, name: string): Profile[] {
  const free = freeName(profiles.filter((profile) => profile.id !== id), name);
  return profiles.map((profile) => (profile.id === id && free ? { ...profile, name: free } : profile));
}

/** The last profile stays. */
export function deleteProfile(profiles: readonly Profile[], id: string): Profile[] {
  return profiles.length > 1 ? profiles.filter((profile) => profile.id !== id) : [...profiles];
}

/** The name, with a number after it if another profile has it. */
export function freeName(profiles: readonly Profile[], wanted: string): string {
  const name = wanted.trim().slice(0, MAX_NAME_LENGTH).trim();
  let free = name;
  for (let i = 2; profiles.some((profile) => profile.name === free); i++) {
    const suffix = ` ${i}`;
    free = name.slice(0, MAX_NAME_LENGTH - suffix.length).trim() + suffix;
  }
  return free;
}

/** "Shared keyboard" was saved without targeting keys before there was targeting. The defaults would clash with its own keys. */
function withSecondTargeting(id: string, changes: Profile["changes"]): Profile["changes"] {
  const isReadyMade = id === SHARED_KEYBOARD_ID && changes.tetra?.keyboard?.Left?.join() === SECOND_KEYBOARD.Left!.join();
  return isReadyMade && !changes.targeting ? { ...changes, targeting: { keyboard: SECOND_TARGETING } } : changes;
}

/** Reads saved profiles from untrusted JSON, leaving out what is damaged. */
export function readProfiles(raw: unknown): Profile[] {
  const profiles: Profile[] = [];
  for (const entry of Array.isArray(raw) ? raw : []) {
    const { id, name, changes, colorBlindLook, handling } = fields(entry);
    if (typeof id !== "string" || typeof name !== "string" || profiles.some((profile) => profile.id === id)) continue;
    const free = freeName(profiles, name);
    const profile: Profile = { id, name: free, changes: withSecondTargeting(id, readChanges(changes)) };
    if (free) profiles.push(withHandling(withColorBlindLook(profile, colorBlindLook === true), readHandling(handling)));
  }
  return profiles.length > 0 ? profiles : DEFAULT_PROFILES;
}

/** Reads rebound actions from untrusted JSON, for every binding set the app knows. */
export function readChanges(raw: unknown): Profile["changes"] {
  return pick(BINDING_SETS, raw, (devices, set) =>
    pick(DEVICE_KINDS, devices, (actions, device) => {
      const own = pick(knownActions(set, device), actions, (inputs) => readInputs(set, device, inputs));
      // Pausing always keeps an input, so without a usable one it follows the defaults.
      if (own.Pause?.length === 0) delete own.Pause;
      return own;
    }),
  );
}

/** A binding set may have actions that are no board's buttons. */
function knownActions(set: BindingSet, device: DeviceKind): Action[] {
  return [...new Set([...ACTIONS, ...(DEFAULT_BINDINGS[set] ? actionsOf(set, device) : [])])];
}

function readInputs(set: BindingSet, device: DeviceKind, raw: unknown): string[] {
  // Mouse buttons do nothing outside targeting, where they could leave an action without an input that works.
  const isUseful = (input: string) => isBindable(device, input) && (set === "targeting" || !(MOUSE_INPUTS as readonly string[]).includes(input));
  const inputs: unknown[] = Array.isArray(raw) ? raw : [];
  return [...new Set(inputs)].filter((input) => typeof input === "string" && isUseful(input)).slice(0, MAX_INPUTS) as string[];
}

/** The known fields of an untrusted object, each read by `read`. */
function pick<K extends string, T>(keys: readonly K[], raw: unknown, read: (value: unknown, key: K) => T): Partial<Record<K, T>> {
  const source = fields(raw);
  const known = keys.filter((key) => source[key] !== undefined).map((key) => [key, read(source[key], key)]);
  return Object.fromEntries(known) as Partial<Record<K, T>>;
}
