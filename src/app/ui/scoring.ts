import { POINT_SCHEDULES, SCORING_NUMBERS, type MatchSeries, type PointSchedule, type Scoring, type ScoringChoices } from "../../core/room/series";
import { scoringOf, type Lobby } from "../../core/room/lobby";
import type { Room } from "../room/room";
import { choice, cycle, readOnly, type MenuItem } from "./menu";
import { joinNames } from "./names";

const SCORING_MODE_NAMES: Record<Scoring["mode"], string> = { firstTo: "First-to", placement: "Placement" };
const SCHEDULE_NAMES: Record<PointSchedule, string> = { playerCount: "Player count", curve15: "15-point curve" };
/** Players named between two rounds. */
const TIED_SHOWN = 4;

/** The lobby's rows for GDD 5.3. Only those that count for the present scoring mode are shown. */
export function scoringItems(room: Room): MenuItem[] {
  const choices = () => room.lobby.setup.scoring;
  const scoring = () => scoringOf(room.lobby.setup);
  const isPlacement = () => scoring().mode === "placement";
  const set = (changes: Partial<ScoringChoices>) => room.changeSetup({ scoring: { ...choices(), ...changes } });
  const row = (item: MenuItem, isShown: () => boolean): MenuItem => ({ ...(room.isHost ? item : readOnly(item)), hidden: () => !isShown() });
  /** `follow` stands before a value that comes from the number of players. */
  const follow = (isChosen: boolean, name: string) => (isChosen ? name : `Automatic: ${name}`);
  const number = (label: string, name: keyof typeof SCORING_NUMBERS, unit: string, isShown: () => boolean) => {
    const values: readonly number[] = SCORING_NUMBERS[name];
    const text = () => `${choices()[name]} ${unit}${choices()[name] === 1 ? "" : "s"}`;
    return row(choice(label, text, (direction) => set({ [name]: cycle(values, values.indexOf(choices()[name]), direction) })), isShown);
  };
  const modes = [null, "firstTo", "placement"] as const;
  const schedules = [null, ...POINT_SCHEDULES];
  const schedule = () => {
    const now = scoring();
    return now.mode === "placement" ? follow(choices().schedule !== null, SCHEDULE_NAMES[now.schedule]) : "";
  };
  return [
    row(choice("Scoring", () => follow(choices().mode !== null, SCORING_MODE_NAMES[scoring().mode]), (direction) =>
      set({ mode: cycle(modes, modes.indexOf(choices().mode), direction) }),
    ), () => true),
    number("First to", "wins", "win", () => !isPlacement()),
    row(choice("Points", schedule, (direction) => set({ schedule: cycle(schedules, schedules.indexOf(choices().schedule), direction) })), isPlacement),
    row(choice("Match ends", () => (choices().end === "rounds" ? "After a number of rounds" : "At a target score"), () =>
      set({ end: choices().end === "rounds" ? "points" : "rounds" }),
    ), isPlacement),
    number("Round limit", "rounds", "round", () => isPlacement() && choices().end === "rounds"),
    number("Target score", "points", "point", () => isPlacement() && choices().end === "points"),
    row(choice("Tie for the lead", () => (choices().tie === "tiebreak" ? "Tiebreak round" : "Shared victory"), () =>
      set({ tie: choices().tie === "tiebreak" ? "shared" : "tiebreak" }),
    ), isPlacement),
  ];
}

/** Between two rounds: how far the match has come, or who has to settle a tie. */
export function progressText(lobby: Lobby, { scoring, rounds, tied }: MatchSeries): string {
  if (tied.length > 0) return `Tiebreak round next: ${joinNames(tied.map((seat) => lobby.seats[seat]!.player.name), TIED_SHOWN)}`;
  if (scoring.mode === "firstTo") return `First to ${scoring.wins}`;
  return scoring.end === "rounds" ? `Round ${rounds.length} of ${scoring.count}` : `Target score: ${scoring.count}`;
}

/** After a match: how it was scored, and how long it was. */
export function matchText({ scoring, rounds }: MatchSeries): string {
  const mode = scoring.mode === "firstTo" ? `First to ${scoring.wins}` : SCORING_MODE_NAMES.placement;
  return `${mode} · ${rounds.length} ${rounds.length === 1 ? "round" : "rounds"}`;
}
