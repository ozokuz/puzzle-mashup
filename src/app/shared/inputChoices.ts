/**
 * What a local player can play with until there are player profiles. "keyboard" has the GDD's default
 * keys. "keyboard2" is a second set for a friend at the same keyboard.
 */
export const INPUT_CHOICES = ["keyboard", "keyboard2", "controller1", "controller2", "controller3", "controller4"] as const;

export type InputChoice = (typeof INPUT_CHOICES)[number];

export const DEFAULT_LOCAL_INPUTS: InputChoice[] = ["keyboard", "keyboard2"];

/** Reads saved choices from untrusted JSON. Two players never share one input. */
export function readLocalInputs(raw: unknown): InputChoice[] {
  const saved = Array.isArray(raw) ? raw.filter((choice) => INPUT_CHOICES.includes(choice)) : [];
  const fits = saved.length === DEFAULT_LOCAL_INPUTS.length && new Set(saved).size === saved.length;
  return fits ? saved : DEFAULT_LOCAL_INPUTS;
}

/** Gives a seat an input. A seat that had it gets this seat's old one. */
export function chooseInput(inputs: readonly InputChoice[], seat: number, choice: InputChoice): InputChoice[] {
  return inputs.map((own, i) => (i === seat ? choice : own === choice ? inputs[seat]! : own));
}
