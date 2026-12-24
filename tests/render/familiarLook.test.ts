// The look with the color-blind look off draws pieces exactly as the game did before ticket 50.
import { expect, test } from "vitest";
import { drawnAssets } from "../../src/app/assets/drawnAssets";
import { drawingChecksum } from "../support/recordDrawing";
import { EVERY_TILE } from "../support/everyTile";
import { closest } from "../support/colorVision";
import { GAME_COLORS } from "../../src/app/assets/drawn/palette";

/** Taken from the code before that ticket (39edc0d): each tile large, each tile small, and its flat color. */
const BEFORE: Record<string, [large: string, small: string, color: string]> = {
  TetraI: ["d50adadbde00", "a0f278c0b910", "#3fd0e6"],
  TetraJ: ["ce2ae8a04ed7", "167043106d23", "#5b7cfa"],
  TetraL: ["33c18e365d14", "a40538a95d41", "#ff9a3d"],
  TetraO: ["94a8bc930b6d", "89bd0c798dd8", "#ffd93b"],
  TetraS: ["21664e4e1c7f", "1e24bd735a5c", "#58d46b"],
  TetraT: ["7912837a6248", "2191e4fea6f5", "#c26bf5"],
  TetraZ: ["dc89f9222314", "7f1f275766a7", "#ff5c72"],
  TetraGarbage: ["92bdc29aacd6", "72c35a9b270b", "#8c8aa6"],
  BlobRed: ["b066002de064", "7a73ca9e16c5", "#ff4f64"],
  BlobGreen: ["a0fd9a02905d", "5d0b69f4e059", "#3ecf5c"],
  BlobBlue: ["614d07ea7721", "c36a506c2acf", "#3f8cff"],
  BlobYellow: ["d6634ce7e07f", "452547678be0", "#ffc928"],
  BlobPurple: ["c6eeb4ea19f6", "6a6c0a145d4a", "#b65cf0"],
  BlobGarbage: ["20dc692ef3d1", "b93044fdd198", "#b9bdd0"],
  PanelRed: ["5319ae29b6ce", "19769afadf6e", "#f2385a"],
  PanelGreen: ["b58a62e7ac5a", "9b452d7b8c6f", "#1fb866"],
  PanelBlue: ["885b3279af9a", "b9a659438848", "#2f86f0"],
  PanelYellow: ["2d91d88efeea", "f59f07f7aac2", "#f5b81c"],
  PanelPurple: ["bb2c245b7ba6", "2c48407035dc", "#a04be0"],
  Capsule0Virus: ["56dadad59692", "90ed5ffccf2e", "#ff4b5c"],
  Capsule0Single: ["c680f3c4a1ad", "34c665a10253", "#ff4b5c"],
  Capsule0Left: ["5c248f33b109", "34c665a10253", "#ff4b5c"],
  Capsule0Right: ["3619ffb1586f", "34c665a10253", "#ff4b5c"],
  Capsule0Bottom: ["f7ca858739c8", "34c665a10253", "#ff4b5c"],
  Capsule0Top: ["674ac8c63c24", "34c665a10253", "#ff4b5c"],
  Capsule1Virus: ["65a02105727b", "ccf41df525c7", "#ffd23e"],
  Capsule1Single: ["8506a928abc1", "e1ff8235fbb8", "#ffd23e"],
  Capsule1Left: ["b45a02166b57", "e1ff8235fbb8", "#ffd23e"],
  Capsule1Right: ["3cde901ed300", "e1ff8235fbb8", "#ffd23e"],
  Capsule1Bottom: ["4933770d6f40", "e1ff8235fbb8", "#ffd23e"],
  Capsule1Top: ["e16ee82db898", "e1ff8235fbb8", "#ffd23e"],
  Capsule2Virus: ["7253d38dc4ec", "9b5d1ba6836f", "#3aa0ff"],
  Capsule2Single: ["08cfbcdc0d24", "02fbd97729cc", "#3aa0ff"],
  Capsule2Left: ["689ad3607ca2", "02fbd97729cc", "#3aa0ff"],
  Capsule2Right: ["c5ec282f1835", "02fbd97729cc", "#3aa0ff"],
  Capsule2Bottom: ["30746316bd9e", "02fbd97729cc", "#3aa0ff"],
  Capsule2Top: ["c46de1c645d0", "02fbd97729cc", "#3aa0ff"],
  Capsule3Virus: ["03532123e0bf", "9a470ecdcbcd", "#36c964"],
  Capsule3Single: ["2fe2ea8f951e", "c15d8a91a86d", "#36c964"],
  Capsule3Left: ["4e6438407f92", "c15d8a91a86d", "#36c964"],
  Capsule3Right: ["5177f61b8fa6", "c15d8a91a86d", "#36c964"],
  Capsule3Bottom: ["397d94612f0a", "c15d8a91a86d", "#36c964"],
  Capsule3Top: ["a671afc0e903", "c15d8a91a86d", "#36c964"],
  PanelGarbage0: ["26f3fef1707d", "07d08123dc1d", "#6d7391"],
  PanelGarbage1: ["507b9db9ac75", "07d08123dc1d", "#6d7391"],
  PanelGarbage2: ["12b9a94a5a72", "07d08123dc1d", "#6d7391"],
  PanelGarbage3: ["27189062a2ff", "07d08123dc1d", "#6d7391"],
  PanelGarbage4: ["1d97b96619ba", "07d08123dc1d", "#6d7391"],
  PanelGarbage5: ["b124d434bef7", "07d08123dc1d", "#6d7391"],
  PanelGarbage6: ["fae3f838cc8e", "07d08123dc1d", "#6d7391"],
  PanelGarbage7: ["6395bd93ff53", "07d08123dc1d", "#6d7391"],
  PanelGarbage8: ["a5ad98236472", "07d08123dc1d", "#6d7391"],
  PanelGarbage9: ["39c2a180b7fe", "07d08123dc1d", "#6d7391"],
  PanelGarbage10: ["d33cedbc8611", "07d08123dc1d", "#6d7391"],
  PanelGarbage11: ["6759ad60682c", "07d08123dc1d", "#6d7391"],
  PanelGarbage12: ["ce8c6c3e8e71", "07d08123dc1d", "#6d7391"],
  PanelGarbage13: ["c87e61293a01", "07d08123dc1d", "#6d7391"],
  PanelGarbage14: ["657276132ac8", "07d08123dc1d", "#6d7391"],
  PanelGarbage15: ["30c5b80f1565", "07d08123dc1d", "#6d7391"],
};

const hex = (tile: number) => `#${drawnAssets.tileColor(tile).slice(0, 3).map((part) => Math.round(part * 255).toString(16).padStart(2, "0")).join("")}`;

test.each(Object.entries(EVERY_TILE))("%s looks as it did before", (name, tile) => {
  const drawn = [drawingChecksum((c) => drawnAssets.drawTile(c, tile, 64)), drawingChecksum((c) => drawnAssets.drawSmallTile(c, tile, 6)), hex(tile)];
  expect(drawn).toEqual(BEFORE[name]);
});

test("ghosts and joined blobs look as they did before", () => {
  expect(drawnAssets.ghost).toBe(0.3);
  expect(drawnAssets.joint).toEqual({ thickness: 0.56, fillsSquares: false });
});

/** Tiles by the start of their names, with garbage. */
const colorsOf = (...starts: string[]) => [...new Set(Object.entries(EVERY_TILE).filter(([name]) => starts.some((start) => name.startsWith(start))).map(([, tile]) => hex(tile)))];

test.each([["Tetra"], ["Blob"], ["Capsule"], ["Panel"]])("with normal vision, the familiar colors of %s are easy to tell apart, and stand out from every board", (game) => {
  const { by, what } = closest(colorsOf(game), ["normal"]);
  expect(by, what).toBeGreaterThan(13.5);
  for (const color of colorsOf(game)) for (const { fill } of Object.values(GAME_COLORS)) expect(closest([color, fill], ["normal"]).by, `${color} on ${fill}`).toBeGreaterThan(20);
});
