import { DEFAULT_HANDLING, HANDLING_LIMITS, type Handling } from "../../../core/handling";
import type { App } from "../../app";
import { handlingOf, withHandling } from "../../shared/profiles";
import { Menu, type MenuItem } from "../menu";
import type { Screen } from "../screen";
import { menuCard } from "./menuCard";

/** Selecting a time adds a whole frame, so that a mouse can reach every part of the range. */
const FRAME = 10;
/** The same for the soft drop factor. */
const BIG_FACTOR_STEP = 5;

const frames = (tenths: number): string => `${(tenths / FRAME).toFixed(1)} frames`;

/** How falling pieces answer one profile's player (GDD 6.5). */
export function handlingScreen(app: App, id: string): Screen {
  const close = () => app.screens.pop();
  const own = () => handlingOf(app.profile(id));
  const change = (changes: Partial<Handling>) => app.updateProfile(withHandling(app.profile(id), changes));

  const time = (label: string, key: "arr" | "das" | "dcd", atZero = ""): MenuItem => {
    const [least, most] = HANDLING_LIMITS[key];
    return {
      label,
      detail: () => (own()[key] === 0 && atZero ? `${frames(0)}, ${atZero}` : frames(own()[key])),
      adjust: (direction) => change({ [key]: Math.min(most, Math.max(least, own()[key] + direction)) }),
      run: () => change({ [key]: own()[key] === most ? least : Math.min(most, own()[key] + FRAME) }),
    };
  };

  const [slowest, fastest] = HANDLING_LIMITS.sdf;
  /** "instant" comes after the largest factor. */
  const factorAfter = (steps: number): Handling["sdf"] => {
    const { sdf } = own();
    const next = (sdf === "instant" ? fastest + 1 : sdf) + steps;
    return next > fastest ? "instant" : Math.max(slowest, next);
  };

  const flag = (label: string, key: "guardHardDrop" | "cancelDas" | "preferSoftDrop"): MenuItem => {
    const toggle = () => change({ [key]: !own()[key] });
    return { label, detail: () => (own()[key] ? "On" : "Off"), adjust: toggle, run: toggle };
  };

  const menu = new Menu(
    app.sounds,
    [
      time("Auto repeat rate (ARR)", "arr", "to the wall at once"),
      time("Delayed auto shift (DAS)", "das"),
      time("DAS cut delay (DCD)", "dcd", "off"),
      {
        label: "Soft drop factor (SDF)",
        detail: () => (own().sdf === "instant" ? "Infinity, to the floor at once" : `${own().sdf}×`),
        adjust: (direction) => change({ sdf: factorAfter(direction) }),
        run: () => change({ sdf: own().sdf === "instant" ? slowest : own().sdf === fastest ? "instant" : Math.min(fastest, Number(own().sdf) + BIG_FACTOR_STEP) }),
      },
      flag("Prevent accidental hard drops", "guardHardDrop"),
      flag("Cancel DAS when changing directions", "cancelDas"),
      flag("Prefer soft drop over movement", "preferSoftDrop"),
      { label: "Restore defaults", run: () => change(DEFAULT_HANDLING) },
      { label: "Back", run: close },
    ],
    close,
  );
  return menuCard("handling", `Handling: ${app.profile(id).name}`, menu, "← → change a little · Select to change more · For falling pieces, from the next match on");
}
