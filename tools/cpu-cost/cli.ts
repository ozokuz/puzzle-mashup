// How long CPU players think, in real time, for the reports: pnpm cpu-cost. Run nothing else meanwhile.
import { builtBoards } from "../../src/core/board";
import { createCpu } from "../../src/core/cpu/cpuPlayer";
import { CPU_LEVELS, type CpuLevel } from "../../src/core/cpu/levels";
import { createMatch } from "../../src/core/match";

const SEATS = 99;
const FRAMES = 1500;
const WARM_UP = 300;

/** Planning time per frame of 99 CPUs that take turns over every built game and preset. */
function measure(level: CpuLevel): string {
  const built = builtBoards();
  const seats = Array.from({ length: SEATS }, (_, i) => ({ board: built[i % built.length]! }));
  const match = createMatch({ matchType: "versus", seats }, 1);
  const cpus = seats.map(({ board }, seat) => createCpu(board, level, 1, seat));
  const times: number[] = [];
  for (let frame = 0; frame < FRAMES; frame++) {
    const views = match.views();
    const start = performance.now();
    const buttons = cpus.map((cpu, seat) => cpu.buttons(views[seat]!));
    if (frame >= WARM_UP) times.push(performance.now() - start);
    match.step(buttons);
  }
  times.sort((a, b) => a - b);
  const average = times.reduce((sum, time) => sum + time, 0) / times.length;
  const alive = match.views().filter((view) => view.alive).length;
  const ms = (value: number) => `${value.toFixed(2)} ms`;
  return `| ${level} | ${ms(average)} | ${ms(times[Math.floor(times.length * 0.99)]!)} | ${ms(times.at(-1)!)} | ${alive} |`;
}

console.log(`Planning for ${SEATS} CPUs on one thread, per frame\n\n| Level | Average | 99% within | Longest | Alive at the end |\n| --- | --- | --- | --- | --- |`);
for (const level of CPU_LEVELS) console.log(measure(level));
