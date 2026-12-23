// Measures PANEL_OPENER_SWAPS with the method in #3: how many swaps middle-level CPUs make in the median
// time that other games take for 14 placements. Run it again when a game is added: pnpm opener-swaps
import { builtBoards } from "../../src/core/board";
import { createCpu } from "../../src/core/cpu/cpuPlayer";
import { DEFAULT_CPU_LEVEL } from "../../src/core/cpu/levels";
import { createMatch } from "../../src/core/match";
import { DEFAULT_TUNING } from "../../src/core/tuning";

const ROUNDS = 40;
/** Protection must cover more swaps than placements (#3). */
const LEAST = 15;

const median = (values: number[]) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)]!;

const boards = builtBoards();
const others = boards.filter((board) => board.gameMode !== "panel");
const times = new Map<string, number[]>();
/** Per round, the frame of each swap and the last frame. */
const panels: { swaps: number[]; end: number }[] = [];
for (const other of others) {
  for (const panel of boards.filter((board) => board.gameMode === "panel")) {
    for (let seed = 1; seed <= ROUNDS; seed++) {
      const match = createMatch({ matchType: "versus", seats: [{ board: other }, { board: panel }] }, seed);
      const cpus = [other, panel].map((board, seat) => createCpu(board, DEFAULT_CPU_LEVEL, seed, seat));
      const swaps: number[] = [];
      let placements = 0;
      while (match.phase === "playing" && match.roundFrame < 1800) {
        const frame = match.roundFrame;
        for (const event of match.step(cpus.map((cpu, seat) => cpu.buttons(match.view(seat))))) {
          if (event.type === "panelsSwapped") swaps.push(frame);
          if (event.type === "pieceLocked" && ++placements === DEFAULT_TUNING.openerPlacements) {
            const name = `${other.gameMode} ${other.rulePreset}`;
            times.set(name, [...(times.get(name) ?? []), frame]);
          }
        }
      }
      panels.push({ swaps, end: match.roundFrame });
    }
  }
}
for (const [name, frames] of times) console.log(`${name}: ${DEFAULT_TUNING.openerPlacements} placements in ${median(frames)} frames (median of ${frames.length})`);
const time = median([...times.values()].flat());
const counts = panels.filter(({ end }) => end >= time).map(({ swaps }) => swaps.filter((frame) => frame <= time).length);
const swaps = median(counts);
console.log(`All: ${time} frames. Panel CPUs of level ${DEFAULT_CPU_LEVEL} swap ${swaps} times in that (median of ${counts.length}, ${counts[0]}–${counts.at(-1)}).`);
console.log(`PANEL_OPENER_SWAPS = ${Math.max(LEAST, swaps)}`);
