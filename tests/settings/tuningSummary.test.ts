// The garbage settings that the lobby shows to everyone (GDD 3.5).
import { expect, test } from "vitest";
import { tuningSummary } from "../../src/app/ui/tuning";
import { DEFAULT_TUNING, setMatchup } from "../../src/core/tuning";

const CLASSIC = { gameMode: "blob", rulePreset: "classic" } as const;
const MODERN = { gameMode: "blob", rulePreset: "modern" } as const;
const TETRA = { gameMode: "tetra", rulePreset: "modern" } as const;
let tuning = setMatchup(DEFAULT_TUNING, "blob", TETRA, 45);
for (const [receiver, percent] of [[CLASSIC, 80], [MODERN, 20]] as const) {
  tuning = setMatchup(setMatchup(tuning, "blob", receiver, percent), "tetra", receiver, percent + 5);
}
const shown = (...boards: Parameters<typeof tuningSummary>[1]) => tuningSummary(tuning, boards).split(" · ").filter((part) => part.includes("→"));

test("the lobby shows the percentages of the rule preset that both players use", () => {
  expect(shown(CLASSIC, CLASSIC)).toEqual(["Blob → Blob 80%"]);
  expect(shown(MODERN, MODERN)).toEqual(["Blob → Blob 20%"]);
  expect(shown(TETRA, MODERN)).toEqual(["Tetra → Blob 25%", "Blob → Tetra 45%"]);
});

test("with mixed rule presets it shows each receiver's own and names the preset", () => {
  expect(shown(CLASSIC, MODERN)).toEqual(["Blob → Blob Modern 20%", "Blob → Blob Classic 80%"]);
  expect(shown(TETRA, CLASSIC)).toEqual(["Tetra → Blob Classic 85%", "Blob → Tetra Modern 45%"]);
});

test("Fusion shows its single percentage", () => {
  const fusion = { gameMode: "fusion" as const, games: ["tetra" as const, "blob" as const] };
  expect(tuningSummary({ ...tuning, fusionPercent: 150 }, [fusion, fusion])).toContain("Fusion → Fusion 150%");
});

test("many players of a few games give each percentage once, and too many are only counted", () => {
  const crowd = Array.from({ length: 99 }, (_, i) => (i % 2 ? MODERN : TETRA));
  const each = shown(...crowd);
  expect(each).toHaveLength(4);
  expect(each).toEqual(expect.arrayContaining(["Tetra → Blob 25%", "Blob → Tetra 45%", "Blob → Blob 20%"]));
  const games = (["tetra", "blob", "capsule", "panel"] as const).map((gameMode) => ({ gameMode, rulePreset: "modern" as const }));
  expect(shown(...games, ...games)).toEqual([]);
  expect(tuningSummary(tuning, [...games, ...games])).toContain("16 matchup percentages under Match tuning");
});
