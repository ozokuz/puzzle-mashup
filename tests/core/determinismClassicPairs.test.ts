// Two players send each other garbage, so every pairing counts, both ways around. In several files, which run side by side.
import { builtBoards } from "../../src/core/board";
import type { MatchSetup } from "../../src/core/match";
import { testDeterminism } from "../support/determinism";

testDeterminism(
  builtBoards()
    .filter((a) => a.rulePreset === "classic" && a.gameMode !== "panel")
    .flatMap((a) =>
      builtBoards().map((b): [string, MatchSetup] => [
        `${a.gameMode} ${a.rulePreset} vs ${b.gameMode} ${b.rulePreset}`,
        { matchType: "versus", seats: [{ board: a }, { board: b }] },
      ]),
    ),
);
