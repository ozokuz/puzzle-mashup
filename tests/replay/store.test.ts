// #91: the folder of replay files, in the main process.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { ReplayStore } from "../../src/app/main/replayStore";
import { MOST_REPLAYS } from "../../src/app/shared/bridge";

let root: string;
let folder: string;
let now = 1_766_620_800_000;
let store: ReplayStore;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "puzzle-mashup-replays-"));
  folder = join(root, "replays");
  store = new ReplayStore(folder, () => now++);
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

/** Like a real file, whose first line has all that the list shows. */
const fileOf = (name: string) => `{"info":"${name}",\n"rounds":[\n${"1".repeat(100_000)}\n]}\n`;
const listed = (own = store) => own.list().map(({ start }) => /"info":"([^"]*)"/.exec(start)?.[1] ?? start);

test("saved matches are listed newest first, by their first line, also after a restart", () => {
  expect(store.list()).toEqual([]);
  for (const name of ["a", "b", "c"]) store.save(fileOf(name));
  expect(listed(new ReplayStore(folder))).toEqual(["c", "b", "a"]);
  const [newest] = store.list();
  expect(newest!.start.length).toBeLessThan(100);
  expect(store.load(newest!.id)).toBe(fileOf("c"));
});

test("the 51st match takes the place of the oldest", () => {
  expect(MOST_REPLAYS).toBe(50);
  for (let i = 0; i < 50; i++) store.save(fileOf(`match ${i}`));
  expect(listed()).toHaveLength(50);
  store.save(fileOf("match 50"));
  expect(listed()).toEqual(Array.from({ length: 50 }, (_, i) => `match ${50 - i}`));
  expect(readdirSync(folder)).toHaveLength(50);
});

test("a clock that was put back doesn't make the newest match the first to go", () => {
  for (let i = 0; i < 50; i++) store.save(fileOf(`match ${i}`));
  now -= 1_000_000_000;
  store.save(fileOf("after"));
  expect(listed().slice(0, 2)).toEqual(["after", "match 49"]);
  store.save(fileOf("later"));
  expect(listed().slice(0, 3)).toEqual(["later", "after", "match 49"]);
});

test("a deleted match is gone, and only that one", () => {
  for (const name of ["a", "b", "c"]) store.save(fileOf(name));
  const { id } = store.list()[1]!;
  store.delete(id);
  expect(listed()).toEqual(["c", "a"]);
  expect(store.load(id)).toBeNull();
  // Twice does no harm.
  store.delete(id);
  expect(listed()).toEqual(["c", "a"]);
});

test("only names that it gave itself reach a file", () => {
  store.save(fileOf("a"));
  writeFileSync(join(root, "settings.json"), "mine");
  for (const id of ["../settings", "..\\settings", "/etc/passwd", "", null, 7, { toString: () => "../settings" }]) {
    expect(store.load(id)).toBeNull();
    store.delete(id);
  }
  expect(readFileSync(join(root, "settings.json"), "utf8")).toBe("mine");
  expect(listed()).toEqual(["a"]);
});

test("broken files stay in the list, and files that aren't replays are left alone", () => {
  for (const name of ["a", "b", "c", "d"]) store.save(fileOf(name));
  const files = readdirSync(folder).sort();
  writeFileSync(join(folder, files[0]!), "");
  writeFileSync(join(folder, files[1]!), Buffer.from([0xff, 0xfe, 0, 1, 2]));
  rmSync(join(folder, files[2]!));
  mkdirSync(join(folder, files[2]!));
  writeFileSync(join(folder, "notes.txt"), "mine");
  expect(store.list()).toHaveLength(4);
  expect(listed()[0]).toBe("d");
  expect(store.load(files[2]!.replace(".json", ""))).toBeNull();
  for (let i = 0; i < 60; i++) store.save(fileOf(`match ${i}`));
  expect(readFileSync(join(folder, "notes.txt"), "utf8")).toBe("mine");
  // A folder can't be removed as a file. It costs nothing else its place.
  expect(listed()).toContain("match 59");
  expect(listed()).toContain("match 11");
});

test("a file laid out by another program comes whole, because its first line has nothing", () => {
  store.save(fileOf("a"));
  const [file] = readdirSync(folder);
  const text = JSON.stringify({ info: "a", rounds: [] }, null, 2);
  writeFileSync(join(folder, file!), text);
  expect(store.list()[0]!.start).toBe(text);
});

test("nothing is removed when a match can't be saved, and half a file from a crash goes at the next one", () => {
  for (const name of ["a", "b"]) store.save(fileOf(name));
  const [oldest] = readdirSync(folder).sort();
  writeFileSync(join(folder, `${oldest}.tmp`), "half");
  expect(listed()).toEqual(["b", "a"]);
  store.save(fileOf("c"));
  expect(existsSync(join(folder, `${oldest}.tmp`))).toBe(false);
  writeFileSync(join(root, "file"), "");
  expect(() => new ReplayStore(join(root, "file")).save(fileOf("x"))).toThrow();
  expect(listed()).toEqual(["c", "b", "a"]);
});
