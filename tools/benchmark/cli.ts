// Measures 99 boards against GDD 9.3. See docs/architecture.md, "Benchmark".
import { mkdirSync, writeFileSync } from "node:fs";
import { cpus, platform, release, totalmem } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { LIVE_LEVELS, simulateLive, type LiveLevel } from "./live";
import { LINEUPS, recordBenchmark, type LineupName } from "./lineups";
import {
  DRAWING_TARGET_FPS, screenVerdict, SIMULATION_TARGET_MS, simulationVerdict, type ScreenResult, type SimulationResult, type Timing, type Verdict,
} from "./results";
import { measureScreen } from "./screen";
import { simulate } from "./simulate";

const { values } = parseArgs({
  options: {
    lineup: { type: "string", default: "tetra" },
    /** Live CPUs at this level, in "mixed" turns, or "all" of these one after another. Without it, a recorded round is replayed. */
    cpus: { type: "string" },
    boards: { type: "string", default: "99" },
    seconds: { type: "string", default: "20" },
    seed: { type: "string", default: "1" },
    size: { type: "string", default: "1920x1080" },
    /** Opens a fullscreen window instead of drawing without one. */
    window: { type: "boolean", default: false },
    /** Extra Chromium switches, separated by spaces. */
    switches: { type: "string", default: "" },
    "skip-screen": { type: "boolean", default: false },
    out: { type: "string" },
  },
});
if (!(values.lineup in LINEUPS)) throw new Error(`Lineups: ${Object.keys(LINEUPS).join(", ")}`);
const lineup = values.lineup as LineupName;
const levels = values.cpus === "all" ? LIVE_LEVELS : LIVE_LEVELS.filter((level) => String(level) === values.cpus);
if (values.cpus !== undefined && levels.length === 0) throw new Error(`CPUs: ${LIVE_LEVELS.join(", ")}, all`);
if (lineup === "fusion" && levels.length === 0) throw new Error("Fusion needs --cpus, because no scripted player plays it");
const boards = Number(values.boards);
const seed = Number(values.seed);
const frames = Number(values.seconds) * 60;
const [width = 0, height = 0] = values.size.split("x").map(Number);
if (![boards, seed, frames, width, height].every((n) => Number.isSafeInteger(n) && n > 0)) {
  throw new Error("Boards, seconds, seed and size need whole numbers above 0");
}
const cpu = cpus()[0]!.model;
const machine = {
  cpu,
  threads: cpus().length,
  memoryGB: Math.round(totalmem() / 2 ** 30),
  system: `${platform()} ${release()}`,
  node: process.version,
};

/** One measurement, with live CPUs of this level or a replay. */
async function measure(level: LiveLevel | undefined): Promise<void> {
  const name = level === undefined ? lineup : `${lineup}-cpus-${level}`;
  const out = resolve(values.out ?? "test-results/benchmark", ...(values.out && levels.length < 2 ? [] : [name]));
  mkdirSync(out, { recursive: true });
  const job = { lineup, boards, seed, frames };
  const simulation = level === undefined ? simulate(recordBenchmark(lineup, boards, seed, frames)) : simulateLive({ ...job, level });
  let screen: ScreenResult | null = null;
  if (!values["skip-screen"]) {
    screen = await measureScreen(
      { ...job, ...(level === undefined ? {} : { level }) },
      {
        window: values.window ? "real" : "headless",
        width,
        height,
        switches: values.switches.split(" ").filter(Boolean),
        screenshot: join(out, "screen.png"),
      },
    );
  }

  const verdicts = {
    simulation: simulationVerdict(cpu, simulation),
    screen: screen ? screenVerdict(cpu, screen) : ("unverified" as Verdict),
  };
  const report = { lineup, level: level ?? null, boards, seed, date: new Date().toISOString(), machine, verdicts, simulation, screen };
  writeFileSync(join(out, "benchmark.json"), `${JSON.stringify(report, null, 1)}\n`);
  const markdown = toMarkdown(level, simulation, screen, verdicts);
  writeFileSync(join(out, "benchmark.md"), markdown);
  console.log(`${markdown}\nSaved to ${out}`);
}

for (const level of levels.length > 0 ? levels : [undefined]) await measure(level);

function toMarkdown(level: LiveLevel | undefined, simulation: SimulationResult, screen: ScreenResult | null, verdicts: { simulation: Verdict; screen: Verdict }): string {
  const row = (name: string, t: Timing) => `| ${name} | ${t.mean} | ${t.median} | ${t.p99} | ${t.longest} |`;
  const rows = (where: string, s: SimulationResult) => [row(`${where}: simulate`, s.step), row(`${where}: build views`, s.views),
    ...(s.live ? [row(`${where}: CPUs`, s.live.thinking), row(`${where}: whole frame`, s.live.whole)] : [])];
  const playing = screen?.simulation;
  const live = level === undefined ? [] : [
    `- **CPUs:** ${level === "mixed" ? "all levels in turns" : `level ${level}`}. In Node they think on the simulation's own thread, in the app on others.`,
    `- **Garbage:** ${simulation.live!.attacks} attacks delivered in ${simulation.live!.rounds} round(s)`,
    ...(playing?.live ? [
      `- **Frames the simulation missed in the app:** ${playing.missedFrames!.length} of ${playing.frames}`,
      `- **Thinking that came too late from another thread:** ${playing.live.late} of ${playing.live.asked} searches. By second: ${playing.live.latePerSecond.join(", ")}`,
    ] : []),
  ];
  return [
    `# Benchmark: ${boards} ${lineup} boards${level === undefined ? "" : ` with live CPUs, ${level === "mixed" ? "all levels" : `level ${level}`}`}`,
    "",
    `- **Machine:** ${machine.cpu}, ${machine.threads} threads, ${machine.memoryGB} GB, ${machine.system}, Node ${machine.node}`,
    `- **GPU:** ${screen?.gpu ?? "not measured"}`,
    `- **Simulated in under ${SIMULATION_TARGET_MS} ms per frame:** ${verdicts.simulation} (99% of frames within ${simulation.step.p99} ms)`,
    screen
      ? `- **${DRAWING_TARGET_FPS} fps on screen:** ${verdicts.screen} (${screen.fps} fps for ${screen.seconds} s, ${(screen.lateShare * 100).toFixed(2)}% late, ${screen.width} × ${screen.height}, ${screen.window} window)`
      : `- **${DRAWING_TARGET_FPS} fps on screen:** unverified (skipped)`,
    ...live,
    `- **Boards still playing at the end:** ${simulation.boardsAlive} of ${boards}. Seed ${seed}, ${simulation.frames} frames.`,
    "",
    "| Milliseconds | Mean | Median | 99% within | Longest |",
    "| --- | --- | --- | --- | --- |",
    ...rows("Node", simulation),
    ...(screen
      ? [
          ...rows("App's worker", screen.simulation),
          row("Between pictures", screen.interval),
          row("Draw, CPU", screen.draw),
          row("Draw, CPU and GPU", screen.drawAndFinish),
        ]
      : []),
    "",
  ].join("\n");
}
