import { expect, test } from "vitest";
import { countEvent, type Counters } from "../../tools/playtest/stats";
import { Button, CapsuleDriver } from "../support/capsule";

test("raises and garbage rows are counted apart", () => {
  // After pieces, a garbage row lands. Then the player raises twice.
  const d = new CapsuleDriver("modern", ["R......B"], "YBBYYBBY").place(12).place();
  d.frames(1, Button.Raise).frames(60, Button.Raise);
  const counters: Counters = {};
  for (const event of d.events) countEvent(counters, event);
  expect(counters).toMatchObject({ raises: 2, "garbage rows": 1, "garbage landed": 12 });
});
