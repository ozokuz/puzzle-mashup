import type { GameMode } from "../../src/core/gameModes";
import { DEFAULT_TUNING, type MatchTuning } from "../../src/core/tuning";

type Percentages = Partial<Record<GameMode, Partial<Record<GameMode, number>>>>;

/** The default percentages with these instead, by sender and then receiver, whatever the receiver's rule preset. */
export function percentages(own: Percentages): Pick<MatchTuning, "matchups"> {
  const { classic, modern } = DEFAULT_TUNING.matchups;
  const changed = (table: typeof classic): typeof classic => ({
    tetra: { ...table.tetra, ...own.tetra },
    blob: { ...table.blob, ...own.blob },
    capsule: { ...table.capsule, ...own.capsule },
    panel: { ...table.panel, ...own.panel },
  });
  return { matchups: { classic: changed(classic), modern: changed(modern) } };
}
