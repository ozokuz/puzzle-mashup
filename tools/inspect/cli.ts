// For agents: boards and CPU decisions of a playtest round. See docs/architecture.md, "Inspecting rounds".
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import type { PlaytestCase } from "../playtest/playRound";
import { chooseCases, PLANS } from "../playtest/plans";
import { roundTasks, type RoundTask } from "../playtest/pool";
import type { Recording } from "../playtest/recording";
import { wholeNumber } from "../wholeNumber";
import { runTasks, serveTasks } from "../workers";
import { decisionsOf, type InspectedRound } from "./decisions";
import { caseMoment, describeMoment, recordingMoment, type Ended, type Moment } from "./moment";

const USAGE = `pnpm inspect <plan> --case <text> --seed <n> --frame <n>      every board and each CPU's latest decision
pnpm inspect <plan> --case <text> --seed <n> --rounds <n> --decisions <file>      one JSON line per CPU decision
pnpm inspect --replay <file> --frame <n>      the boards of a saved playtest problem
  plans: ${Object.keys(PLANS).join(", ")}
  --case <text>        cases with this in their name; exactly one for --frame
  --seed <n>           (first) seed, instead of the plan's
  --rounds <n>         rounds per case, instead of the plan's
  --state <file>       with --frame: also save the full match state as JSON
  --workers <n>        with --decisions: threads (default: up to 8)`;

/** The summary lists no more cases than this. */
const CASES_SHOWN = 8;

const OPTIONS = {
  case: { type: "string" },
  seed: { type: "string" },
  frame: { type: "string" },
  rounds: { type: "string" },
  decisions: { type: "string" },
  state: { type: "string" },
  workers: { type: "string" },
  replay: { type: "string" },
} as const;

type Values = Partial<Record<keyof typeof OPTIONS, string>>;

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: OPTIONS });
  const [name = ""] = positionals;
  if (values.replay !== undefined) {
    refuse(values, "--replay", ["case", "seed", "rounds", "decisions", "workers"]);
    if (values.state !== undefined && existsSync(values.state) && realpathSync(values.state) === realpathSync(values.replay)) {
      throw new Error("--state would replace the recording. Give another file");
    }
    const recording = readRecording(values.replay);
    showMoment(`${values.replay}, seed ${recording.seed}`, recordingMoment(recording, frameOf(values)), values.state);
    return;
  }
  const plan = PLANS[name];
  if (!plan || (values.frame === undefined) === (values.decisions === undefined)) throw new Error(`Give a plan, and either --frame or --decisions.\n${USAGE}`);
  if (values.decisions !== undefined) {
    refuse(values, "--decisions", ["state"]);
    const cases = chooseCases(plan(), values);
    if (cases.length === 0) throw new Error(noCase(name, values.case));
    await saveDecisions(cases, resolve(values.decisions), values.workers !== undefined ? wholeNumber("workers", values.workers) : Math.min(8, availableParallelism()));
    return;
  }
  refuse(values, "--frame", ["rounds", "workers"]);
  const test = theCase(name, chooseCases(plan(), values), values.case);
  showMoment(`${test.name}, seed ${test.firstSeed}`, caseMoment(test, test.firstSeed, frameOf(values)), values.state);
}

function refuse(values: Values, mode: string, others: (keyof Values)[]): void {
  for (const other of others) if (values[other] !== undefined) throw new Error(`--${other} doesn't go with ${mode}`);
}

const frameOf = ({ frame }: Values) => {
  if (frame === undefined) throw new Error("--replay needs --frame");
  return wholeNumber("frame", frame, 0);
};

const noCase = (plan: string, text = "") => `No case of ${plan} has "${text}" in its name. A shorter --case with --frame lists what matches.`;

/** A whole name wins, because some names are the start of others. */
function theCase(plan: string, matches: PlaytestCase[], text: string | undefined): PlaytestCase {
  const [only, ...more] = matches.filter(({ name }) => name === text);
  if (only && more.length === 0) return only;
  if (matches.length === 0) throw new Error(noCase(plan, text));
  if (matches.length > 1) throw new Error(`--frame needs one case, and ${matches.length} cases match:\n${matches.map(({ name }) => `  ${name}\n`).join("")}`);
  return matches[0]!;
}

function readRecording(file: string): Recording {
  const recording = JSON.parse(readFileSync(file, "utf8")) as Partial<Recording> | null;
  if (!recording?.setup || !Array.isArray(recording.buttons) || !Array.isArray(recording.garbage)) throw new Error(`${file} isn't a recording of a round`);
  return recording as Recording;
}

function showMoment(title: string, moment: Moment | Ended, stateFile: string | undefined): void {
  if (moment.ended) {
    const { winners, lastFrame } = moment;
    const how = !winners ? "Nothing was played that far" : `The round ended before that frame, and ${winners.length > 0 ? `seat ${winners.join(" and ")}` : "nobody"} won`;
    throw new Error(`${title}: ${how}. The last frame is ${lastFrame}.`);
  }
  console.log(`${title}\n${describeMoment(moment)}`);
  if (!stateFile) return;
  const path = resolve(stateFile);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(moment.saved)}\n`);
  console.log(`\nFull state saved to ${path}`);
}

/** What a worker sends back. The lines are ready to be written. */
interface Answer extends Omit<InspectedRound, "records"> {
  lines: string;
  decisions: number;
}

function answer(cases: PlaytestCase[], { test, seed }: RoundTask): Answer {
  try {
    const { records, ...round } = decisionsOf(cases[test]!, seed);
    return { ...round, decisions: records.length, lines: records.map((record) => `${JSON.stringify(record)}\n`).join("") };
  } catch (error) {
    throw new Error(`${cases[test]!.name}, seed ${seed}: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
}

async function saveDecisions(cases: PlaytestCase[], file: string, workers: number): Promise<void> {
  const linked = cases.filter(({ link }) => link);
  if (linked.length > 0) {
    throw new Error(`Rounds over a simulated link can't be inspected. Choose other cases than:\n${linked.map(({ name }) => `  ${name}\n`).join("")}`);
  }
  const matches = cases.filter(({ scoring }) => scoring);
  if (matches.length > 0) throw new Error(`Whole matches can't be inspected. Choose other cases than:\n${matches.map(({ name }) => `  ${name}\n`).join("")}`);
  const tasks = roundTasks(cases);
  const totals = cases.map(({ players }) => ({ decisions: 0, wins: players.map(() => 0), unfinished: 0 }));
  mkdirSync(dirname(file), { recursive: true });
  // Only a finished file gets its name, so that a run that fails can't pass for one or spoil an earlier file.
  const unfinished = `${file}.${process.pid}.part`;
  const output = openSync(unfinished, "w");
  try {
    // Written in the order of the tasks, whichever thread is done first.
    const early = new Map<number, string>();
    let next = 0;
    await runTasks<RoundTask, Answer>(tasks, cases, workers, (index, { lines, decisions, winners }) => {
      const total = totals[tasks[index]!.test]!;
      total.decisions += decisions;
      if (winners.length === 0) total.unfinished++;
      for (const seat of winners) total.wins[seat - 1]!++;
      early.set(index, lines);
      for (let due = early.get(next); due !== undefined; due = early.get(++next)) {
        writeFileSync(output, due);
        early.delete(next);
      }
    });
    closeSync(output);
    renameSync(unfinished, file);
  } catch (error) {
    rmSync(unfinished, { force: true });
    throw error;
  }
  console.log(`${totals.reduce((sum, { decisions }) => sum + decisions, 0)} decisions of ${tasks.length} rounds saved to ${file}`);
  cases.slice(0, CASES_SHOWN).forEach(({ name, rounds, firstSeed }, i) => {
    const { decisions, wins, unfinished } = totals[i]!;
    const won = wins.map((count, seat) => `seat ${seat + 1} won ${count}`).join(", ");
    console.log(`${name}, seeds ${firstSeed}-${firstSeed + rounds - 1}: ${decisions} decisions, ${won}${unfinished > 0 ? `, ${unfinished} without a winner` : ""}`);
  });
  if (cases.length > CASES_SHOWN) console.log(`and ${cases.length - CASES_SHOWN} more cases`);
  const kinds = new Set(cases.flatMap(({ players }) => players).filter(({ kind }) => kind !== "cpu").map(({ kind }) => kind));
  if (kinds.size > 0) console.log(`${[...kinds].join(" and ")} players have no decisions: only CPUs have them`);
}

if (!serveTasks(answer)) {
  try {
    await main();
  } catch (error) {
    // Agents need the reason, not where in this file it was found.
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
