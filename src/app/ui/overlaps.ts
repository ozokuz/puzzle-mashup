import type { SharedInputs } from "../input/seatControls";
import { inputName, joinNames } from "./names";

/** How many shared inputs or pairs of players the warning names. */
const INPUTS_SHOWN = 6;
const PAIRS_SHOWN = 3;

/** Says when one press would act for two players. Empty if none does. It never stops anyone. */
export function overlapText(shared: readonly SharedInputs[]): string {
  const [first, ...others] = shared;
  if (!first) return "";
  if (others.length > 0) {
    const pairs = shared.map(({ names }) => names.join(" with "));
    return `⚠ Some players share inputs: ${joinNames(pairs, PAIRS_SHOWN)}. Pick other profiles or devices.`;
  }
  const inputs = first.inputs.map(inputName);
  const more = inputs.length > INPUTS_SHOWN ? ` and ${inputs.length - INPUTS_SHOWN} more` : "";
  return `⚠ ${first.names.join(" and ")} share ${inputs.slice(0, INPUTS_SHOWN).join("  ")}${more}. Pick another profile or device.`;
}
