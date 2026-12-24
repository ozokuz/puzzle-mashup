// The automated playtest. See docs/architecture.md, "Playtests".
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { join, relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import { createMatch } from "../../src/core/match";
import { wholeNumber } from "../wholeNumber";
import { compareMatchups } from "./balance";
import { compareLengths, comparePlay } from "./fusionUse";
import { combine } from "./combine";
import { compareGroups } from "./crowds";
import { checkFrame } from "./invariants";
import { join as joinParts, partOf, splitRounds, type PlayedPart } from "./parts";
import { chooseCases, PLANS } from "./plans";
import { playAll, serveRounds } from "./pool";
import { replayOnline, type OnlineRecording } from "./playOnline";
import { replayRoom, type RoomRecording } from "./playRoom";
import { ROUND_LIMIT_FRAMES, type PlaytestCase } from "./playRound";
import { replay, type Recording } from "./recording";
import { buildReport, compareLevels, summarize, toMarkdown, type ReportedRound } from "./report";
import { compareSwaps } from "./swapUse";

const USAGE = `pnpm playtest <plan> [options]     plans: ${Object.keys(PLANS).join(", ")}
  --case <text>     only cases with this in their name
  --rounds <n>      rounds per case, instead of the plan's
  --seed <n>        first seed, instead of the plan's
  --workers <n>     threads (default: up to 8)
  --out <folder>    where report.json and report.md go (default: test-results/playtest/<plan>)
  --part <k/n>      only this part of the rounds, to run several at once. Saves a file for --join
pnpm playtest --join <folder>      makes the report from all part files in it
pnpm playtest <plan> --join <folder> --join <folder>      the same for a plan whose cases are shared out over other plans
pnpm playtest --replay <file>      plays a saved problem again`;

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      case: { type: "string" },
      rounds: { type: "string" },
      seed: { type: "string" },
      workers: { type: "string" },
      out: { type: "string" },
      replay: { type: "string" },
      part: { type: "string" },
      join: { type: "string", multiple: true },
    },
  });
  if (values.replay) return replayFile(values.replay);
  const name = positionals[0] ?? "";
  if (values.join !== undefined) return joinFolders(values.join.map((folder) => resolve(folder)), name, values.out);

  const plan = PLANS[name];
  if (!plan) {
    console.error(USAGE);
    return 2;
  }
  const cases = chooseCases(plan(), values);
  const workers = values.workers !== undefined ? wholeNumber("workers", values.workers) : Math.min(8, availableParallelism());
  const out = resolve(values.out ?? `test-results/playtest/${name}`);
  const started = performance.now();
  const part = values.part === undefined ? undefined : partOf(values.part);
  const rounds = await playAll(cases, join(out, "problems"), workers, part && splitRounds(cases, part));
  const took = `Took ${((performance.now() - started) / 1000).toFixed(1)} s on ${workers} threads. Saved to ${out}`;
  mkdirSync(out, { recursive: true });
  if (part) {
    // Problems are named from the project folder, because the parts may come from different machines.
    const named = rounds.map((own) => own.map((round) => (round.problem ? { ...round, problem: { ...round.problem, file: relative("", round.problem.file) } } : round)));
    writeFileSync(join(out, `part-${part.number}-of-${part.of}.json`), JSON.stringify({ plan: name, part, cases, rounds: named } satisfies PlayedPart));
    console.log(took);
    return named.flat().some(({ outcome }) => outcome === "failed" || outcome === "replayDiffered") ? 1 : 0;
  }
  const passed = writeReport(name, cases, rounds, out);
  console.log(took);
  return passed ? 0 : 1;
}

/** Without a plan, one folder with a plan's parts. The report goes into it, or to `out`. */
function joinFolders(folders: readonly string[], name: string, out: string | undefined): number {
  const joined = folders.map((folder) => {
    const files = readdirSync(folder).filter((file) => /^part-\d+-of-\d+\.json$/.test(file));
    return joinParts(files.map((file) => JSON.parse(readFileSync(join(folder, file), "utf8")) as PlayedPart));
  });
  const whole = PLANS[name];
  if (folders.length > 1 && !whole) throw new Error(`Several folders need the plan that they make up, not "${name}"`);
  const { plan, cases, rounds } = whole ? combine(name, whole(), joined) : joined[0]!;
  const target = out === undefined ? (whole ? resolve(`test-results/playtest/${name}`) : folders[0]!) : resolve(out);
  mkdirSync(target, { recursive: true });
  return writeReport(plan, cases, rounds, target) ? 0 : 1;
}

function writeReport(name: string, cases: PlaytestCase[], rounds: ReportedRound[][], out: string): boolean {
  const summaries = cases.map((c, i) => summarize(c, rounds[i]!));
  const report = buildReport(name, summaries, compareLevels(cases, summaries), compareMatchups(cases, rounds), compareGroups(cases, rounds), compareSwaps(cases, rounds), { lengths: compareLengths(cases, rounds), play: comparePlay(cases, summaries) });
  writeFileSync(join(out, "report.json"), `${JSON.stringify(report, null, 1)}\n`);
  writeFileSync(join(out, "report.md"), toMarkdown(report));
  console.log(toMarkdown(report));
  return report.passed;
}

/** Runs the same checks, so a broken rule breaks again at the same frame, under a debugger if you like. */
function replayFile(file: string): number {
  const recording = JSON.parse(readFileSync(file, "utf8")) as Recording | OnlineRecording | RoomRecording;
  if ("test" in recording) {
    const problem = replayRoom(recording, ROUND_LIMIT_FRAMES, checkFrame);
    console.log(`Seed ${recording.seed}, ${recording.test.name}: ${problem ?? "nothing wrong"}`);
    return problem === null ? 0 : 1;
  }
  if ("link" in recording) {
    const rounds = replayOnline(recording, checkFrame);
    rounds.forEach((round, i) => console.log(
      `Seed ${recording.seed}, ${i === 0 ? "host" : "guest"}: winners ${round.winners?.join(", ") ?? "none yet"}, frames ${round.framesPlayed(0)} and ${round.framesPlayed(1)}, ` +
        `checksums ${round.checksum(0)} and ${round.checksum(1)}, fell out of step ${round.desyncs.length} times`,
    ));
    return 0;
  }
  let before = createMatch(recording.setup, recording.seed).views();
  const match = replay(recording, (m, events) => {
    const after = m.views();
    after.forEach((view, i) => checkFrame(before[i]!, view, events.filter((e) => "seat" in e && e.seat === i)));
    before = after;
    return m;
  });
  console.log(`Seed ${recording.seed}, ${match.phase} at frame ${match.roundFrame}, checksum ${match.checksum()}`);
  return 0;
}

if (!serveRounds()) process.exitCode = await main();
