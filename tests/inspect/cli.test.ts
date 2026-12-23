// The command itself, as an agent runs it.
import { execFile } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { build } from "esbuild";
import { afterAll, beforeAll, expect, test } from "vitest";
import { restoreMatch } from "../../src/core/match";
import type { DecisionRecord } from "../../tools/inspect/decisions";
import { playRound } from "../../tools/playtest/playRound";
import { PLANS } from "../../tools/playtest/plans";

const root = resolve(import.meta.dirname, "../..");
const folder = mkdtempSync(join(tmpdir(), "inspect-"));
const tool = join(folder, "inspect.mjs");
afterAll(() => rmSync(folder, { recursive: true, force: true }));
// Bundled as in scripts/tool.ts, but apart, so that a command running meanwhile keeps its own.
beforeAll(async () => {
  await build({ entryPoints: [join(root, "tools/inspect/cli.ts")], outfile: tool, bundle: true, target: "es2024", platform: "node", format: "esm", logLevel: "warning" });
});

function inspect(...args: string[]): Promise<{ status: number; out: string; error: string }> {
  return new Promise((done) => {
    execFile(process.execPath, [tool, ...args], { cwd: folder }, (failure, out, error) => done({ status: failure ? Number(failure.code) : 0, out, error }));
  });
}

const HIGHER_FIRST = "fusion blob+panel, level 2 vs 1, higher in seat 1";

test("one frame prints both boards and decisions, and saves the full state", async () => {
  const { status, out } = await inspect("step-6", "--case", HIGHER_FIRST, "--seed", "10001", "--frame", "1200", "--state", "state.json");
  expect(status).toBe(0);
  expect(out).toContain(`${HIGHER_FIRST}, seed 10001`);
  expect(out.match(/^seat \d: fusion blob\+panel, CPU level \d$/gm)).toEqual(["seat 1: fusion blob+panel, CPU level 2", "seat 2: fusion blob+panel, CPU level 1"]);
  expect(restoreMatch(JSON.parse(readFileSync(join(folder, "state.json"), "utf8"))).roundFrame).toBe(1200);
});

test("one frame needs exactly one case", async () => {
  const [several, none, exact] = await Promise.all([
    inspect("step-6", "--case", "fusion blob+panel, level 2 vs 1", "--frame", "1"),
    inspect("step-6", "--case", "no such case", "--frame", "1"),
    // Also the start of another case's name.
    inspect("step-1", "--case", "tetra modern, random buttons", "--frame", "1"),
  ]);
  expect(several.status).toBe(1);
  expect(several.error).toContain(`2 cases`);
  expect(several.error).toContain(`${HIGHER_FIRST}\n`);
  expect(several.error).toContain("higher in seat 2\n");
  expect(none).toMatchObject({ status: 1, out: "" });
  expect(none.error).toContain('No case of step-6 has "no such case" in its name');
  expect(exact.status).toBe(0);
});

test("a round that ends before the frame says so", async () => {
  const name = "fusion blob+panel vs fusion blob+panel, random buttons";
  const { frames } = playRound(PLANS["step-6"]!().find((c) => c.name === name)!, 3);
  const { status, error } = await inspect("step-6", "--case", name, "--seed", "3", "--frame", "100000");
  expect(status).toBe(1);
  expect(error).toContain(`last frame is ${frames - 1}`);
});

test("many rounds give one line per decision, the same for any number of threads", async () => {
  const args = ["step-6", "--case", "fusion blob+panel, level 2 vs 1", "--seed", "10001", "--rounds", "2", "--decisions"];
  const [one, four] = await Promise.all([inspect(...args, "one.jsonl", "--workers", "1"), inspect(...args, "four.jsonl", "--workers", "4")]);
  expect(one.status).toBe(0);
  expect(one.out.split("\n").length).toBeLessThan(10);
  expect(four.status).toBe(0);
  const text = readFileSync(join(folder, "one.jsonl"), "utf8");
  expect(readFileSync(join(folder, "four.jsonl"), "utf8")).toBe(text);

  const records = text.trimEnd().split("\n").map((line) => JSON.parse(line) as DecisionRecord);
  expect(one.out).toContain(`${records.length} decisions`);
  const rounds = [...new Set(records.map((record) => `${record.case} ${record.seed}`))];
  expect(rounds).toEqual([1, 2].flatMap((seat) => [10001, 10002].map((seed) => `fusion blob+panel, level 2 vs 1, higher in seat ${seat} ${seed}`)));
  for (const record of records) {
    expect(Object.keys(record)).toEqual(["case", "seed", "frame", "seat", "game", "level", "options", "optionCount", "chosen", "mistake", "placements", "followed"]);
  }
});

test("players without decisions are named in the summary", async () => {
  const { status, out } = await inspect("step-1", "--case", "tetra classic, random buttons", "--rounds", "1", "--decisions", "none.jsonl");
  expect(status).toBe(0);
  expect(out).toContain("random players have no decisions");
  expect(readFileSync(join(folder, "none.jsonl"), "utf8")).toBe("");
});

test("simulated links are refused in both ways of asking", async () => {
  const both = await Promise.all([
    inspect("step-6", "--case", "fusion blob+panel vs fusion capsule+panel, poor link", "--frame", "1"),
    inspect("step-6", "--case", "fusion blob+panel vs", "--rounds", "1", "--decisions", "linked.jsonl"),
  ]);
  for (const { status, error } of both) {
    expect(status).toBe(1);
    expect(error).toContain("simulated link");
  }
});

test("a saved recording shows its boards", async () => {
  const { problem } = playRound(PLANS["step-6"]!().find((c) => c.name === HIGHER_FIRST)!, 1, { frameLimit: 300 });
  writeFileSync(join(folder, "problem.json"), JSON.stringify(problem!.recording));
  writeFileSync(join(folder, "online.json"), JSON.stringify({ ...problem!.recording, link: { delay: 1, jitter: 1 } }));
  writeFileSync(join(folder, "other.json"), "{}");
  const [shown, late, online, other] = await Promise.all([
    inspect("--replay", "problem.json", "--frame", "200"), inspect("--replay", "problem.json", "--frame", "301"),
    inspect("--replay", "online.json", "--frame", "200"), inspect("--replay", "other.json", "--frame", "200"),
  ]);
  expect(shown.status).toBe(0);
  expect(shown.out).toContain("CPU decisions aren't available");
  expect(late.error).toContain("last frame is 300");
  expect(online.error).toContain("simulated link");
  expect(other.error).toContain("other.json isn't a recording");
});

test("the state never replaces the recording it comes from", async () => {
  const { problem } = playRound(PLANS["step-6"]!().find((c) => c.name === HIGHER_FIRST)!, 1, { frameLimit: 50 });
  const text = JSON.stringify(problem!.recording);
  writeFileSync(join(folder, "kept.json"), text);
  symlinkSync(join(folder, "kept.json"), join(folder, "same.json"));
  for (const state of ["./kept.json", "same.json"]) {
    const { status, error } = await inspect("--replay", "kept.json", "--frame", "20", "--state", state);
    expect(status).toBe(1);
    expect(error).toContain("--state would replace the recording");
    expect(readFileSync(join(folder, "kept.json"), "utf8")).toBe(text);
  }
});

test("a run that is stopped leaves an earlier decisions file as it was", async () => {
  writeFileSync(join(folder, "earlier.jsonl"), "earlier\n");
  const stopped = await new Promise<boolean>((done) => {
    const args = [tool, "step-6", "--case", HIGHER_FIRST, "--rounds", "1000", "--workers", "1", "--decisions", "earlier.jsonl"];
    execFile(process.execPath, args, { cwd: folder, timeout: 1000 }, (failure) => done(failure !== null));
  });
  expect(stopped).toBe(true);
  expect(readFileSync(join(folder, "earlier.jsonl"), "utf8")).toBe("earlier\n");
});

test("a finished run leaves only its file", async () => {
  await inspect("step-1", "--case", "tetra classic, random buttons", "--rounds", "1", "--decisions", "only/one.jsonl");
  expect(readdirSync(join(folder, "only"))).toEqual(["one.jsonl"]);
});

test("a missing or odd option gets an explanation, not a stack", async () => {
  const all = await Promise.all([
    inspect(), inspect("step-6", "--case", HIGHER_FIRST), inspect("step-6", "--case", HIGHER_FIRST, "--frame", "x"),
    inspect("step-6", "--case", HIGHER_FIRST, "--frame", "1", "--rounds", "2"), inspect("step-6", "--nonsense"),
    ...["--seed", "--rounds", "--workers"].map((empty) => inspect("step-1", "--case", "tetra classic, random", "--decisions", "odd.jsonl", empty, "")),
  ]);
  for (const { status, error } of all) {
    expect(status).toBeGreaterThan(0);
    expect(error).not.toContain("    at ");
  }
});
