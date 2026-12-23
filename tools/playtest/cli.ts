// The automated playtest. See docs/architecture.md, "Playtests".
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { createMatch } from "../../src/core/match";
import { checkFrame } from "./invariants";
import { PLANS } from "./plans";
import { playAll, serveRounds } from "./pool";
import { replayOnline, type OnlineRecording } from "./playOnline";
import { replay, type Recording } from "./recording";
import { buildReport, compareLevels, summarize, toMarkdown } from "./report";

const USAGE = `pnpm playtest <plan> [options]     plans: ${Object.keys(PLANS).join(", ")}
  --case <text>     only cases with this in their name
  --rounds <n>      rounds per case, instead of the plan's
  --seed <n>        first seed, instead of the plan's
  --workers <n>     threads (default: up to 8)
  --out <folder>    where report.json and report.md go (default: test-results/playtest/<plan>)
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
    },
  });
  if (values.replay) return replayFile(values.replay);

  const name = positionals[0] ?? "";
  const plan = PLANS[name];
  if (!plan) {
    console.error(USAGE);
    return 2;
  }
  const cases = plan()
    .filter((c) => c.name.includes(values.case ?? ""))
    .map((c) => ({
      ...c,
      rounds: values.rounds ? wholeNumber("rounds", values.rounds) : c.rounds,
      firstSeed: values.seed ? wholeNumber("seed", values.seed) : c.firstSeed,
    }));
  const workers = values.workers ? wholeNumber("workers", values.workers) : Math.min(8, availableParallelism());
  const out = resolve(values.out ?? `test-results/playtest/${name}`);
  const started = performance.now();
  const rounds = await playAll(cases, join(out, "problems"), workers);
  const summaries = cases.map((c, i) => summarize(c, rounds[i]!));
  const report = buildReport(name, summaries, compareLevels(cases, summaries));
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "report.json"), `${JSON.stringify(report, null, 1)}\n`);
  writeFileSync(join(out, "report.md"), toMarkdown(report));
  console.log(toMarkdown(report));
  console.log(`Took ${((performance.now() - started) / 1000).toFixed(1)} s on ${workers} threads. Saved to ${out}`);
  return report.passed ? 0 : 1;
}

function wholeNumber(name: string, text: string): number {
  const value = Number(text);
  if (!Number.isSafeInteger(value) || value < 1) throw new Error(`--${name} needs a whole number above 0`);
  return value;
}

/** Runs the same checks, so a broken rule breaks again at the same frame, under a debugger if you like. */
function replayFile(file: string): number {
  const recording = JSON.parse(readFileSync(file, "utf8")) as Recording | OnlineRecording;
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
