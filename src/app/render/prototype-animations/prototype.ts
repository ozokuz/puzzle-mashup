// @ts-nocheck
/**
 * PROTOTYPE for #86, throwaway. Question: how should each proposed animation look, and does it fit the waits
 * the rules already have? Scenes are scripted and don't run the rules. Art is the real tiles, times are match frames.
 */
import { capsuleTile, Form, isVirus } from "../../../core/capsule/capsuleCells";
import { Tile } from "../../../core/tiles";
import { drawCorner, drawRow } from "../../assets/drawn/boards";
import { drawFamiliarTile, familiarTileColor } from "../../assets/drawn/familiarTiles";
import { drawClearing } from "../../assets/drawn/marks";
import { GAME_COLORS } from "../../assets/drawn/palette";
import { drawCursor } from "../../assets/drawn/panelTiles";

const FONT = "'Trebuchet MS','Noto Sans',system-ui,sans-serif";
const PX = 96;
const clamp = (v) => Math.max(0, Math.min(1, v));
const isBlob = (t) => t >= Tile.BlobRed && t <= Tile.BlobPurple;
const isPanel = (t) => t >= Tile.PanelRed && t <= Tile.PanelPurple;
const isTetra = (t) => t >= 1 && t <= 8;

const pictures = new Map();
function picture(key, paint, w = PX) {
  let c = pictures.get(key);
  if (!c) {
    c = document.createElement("canvas");
    c.width = w; c.height = PX;
    paint(c.getContext("2d"));
    pictures.set(key, c);
  }
  return c;
}
const tilePicture = (t) => picture(`t${t}`, (c) => drawFamiliarTile(c, t, PX));
const whitePicture = (t) => picture(`w${t}`, (c) => {
  drawFamiliarTile(c, t, PX);
  c.globalCompositeOperation = "source-atop";
  c.fillStyle = "#fff"; c.fillRect(0, 0, PX, PX);
});

/** Drawing in cells, y up from the floor. */
class Board {
  constructor(c, game, w, h, cell) { Object.assign(this, { c, game, w, h, cell, m: Math.max(4, Math.round(cell * 0.5)) }); }
  begin(shakeX = 0, shakeY = 0) {
    const { c, w, h, cell, m, game } = this;
    const { frame, fill } = GAME_COLORS[game];
    c.save();
    c.fillStyle = "#100c22"; c.fillRect(0, 0, w * cell + m * 2, h * cell + m * 2);
    c.translate(m + shakeX, m + shakeY);
    const line = Math.max(1, Math.round(cell / 8));
    c.fillStyle = frame; c.fillRect(-line, 0, w * cell + line * 2, h * cell + line);
    c.fillStyle = fill; c.fillRect(0, 0, w * cell, h * cell);
    if (cell >= 10) {
      const row = picture(`row${game}${w}`, (r) => drawRow(r, game, w, PX), w * PX);
      for (let i = 0; i < h; i++) c.drawImage(row, 0, i * cell, w * cell, cell);
      const s = Math.round(cell * 0.5);
      const stud = picture(`corner${game}`, (r) => drawCorner(r, game, PX));
      for (const x of [-s, w * cell]) c.drawImage(stud, x, h * cell, s, s);
    }
    c.beginPath(); c.rect(0, 0, w * cell, h * cell); c.clip();
  }
  end() { this.c.restore(); }
  image(img, x, y, { sx = 1, sy = 1, a = 1 } = {}) {
    const { c, h, cell } = this;
    if (a <= 0) return;
    c.globalAlpha = a;
    c.drawImage(img, (x + 0.5 - sx / 2) * cell, (h - y - sy) * cell, sx * cell, sy * cell);
    c.globalAlpha = 1;
  }
  tile(t, x, y, o = {}) {
    if (this.cell < 10) {
      const { a = 1, white = 0, sx = 1, sy = 1 } = o;
      this.rect(x + 0.5 - sx / 2, y, sx, sy, familiarTileColor(t), a);
      if (white) this.rect(x + 0.5 - sx / 2, y, sx, sy, "#fff", a * white);
      return;
    }
    this.image(tilePicture(t), x, y, o);
    if (o.white) this.image(whitePicture(t), x, y, { ...o, a: (o.a ?? 1) * o.white });
  }
  rect(x, y, w, h, color, a = 1) {
    const { c, cell } = this;
    if (a <= 0) return;
    c.globalAlpha = a; c.fillStyle = color;
    c.fillRect(x * cell, (this.h - y - h) * cell, w * cell, h * cell);
    c.globalAlpha = 1;
  }
  mark(x, y) { if (this.cell >= 10) this.image(picture("clearing", (c) => drawClearing(c, PX)), x, y); }
  cursor(x, y) {
    const img = picture("cursor", (c) => drawCursor(c, PX * 2, PX), PX * 2);
    this.c.drawImage(img, x * this.cell, (this.h - y - 1) * this.cell, 2 * this.cell, this.cell);
  }
  text(s, y, size, scale = 1, a = 1) {
    const { c, cell } = this;
    c.save();
    c.translate((this.w / 2) * cell, (this.h - y) * cell); c.scale(scale, scale);
    c.globalAlpha = a; c.textAlign = "center"; c.textBaseline = "middle";
    c.font = `800 ${size * cell}px ${FONT}`; c.lineJoin = "round"; c.lineWidth = cell * 0.25;
    c.strokeStyle = "#1a1433"; c.strokeText(s, 0, 0); c.fillStyle = "#fff"; c.fillText(s, 0, 0);
    c.restore();
  }
}

/** Springs back within its own cell: never wider or taller than 1. */
function squash(t, age) {
  const k = isBlob(t) ? 0.26 : isPanel(t) ? 0.17 : 0;
  if (!k || age < 0 || age > 13) return {};
  const wave = Math.cos((age / 13) * Math.PI * 3) * Math.exp(-age / 5);
  return wave > 0 ? { sy: 1 - k * wave } : { sx: 1 + k * 0.8 * wave };
}

/** Everything that settles: Blob, Capsule and Fusion. `script` says what drops, clears and rains in. */
function settling({ game, w, h, cells, script }, opt) {
  const { fall = "teleport", hover = 0, spring = false, connect = false, flash = "marks", wait = 18, pop = false, lock = false } = opt;
  let sprites = cells.map(([x, y, t]) => ({ x, y, t }));
  const stages = [];
  const isFixed = (s) => s.hold || isTetra(s.t) || isVirus(s.t);

  const settleStage = (length, clear, isAfterClear, gone, name) => {
    const landed = [];
    for (let x = 0; x < w; x++) {
      let to = 0;
      for (const s of sprites.filter((one) => one.x === x).sort((a, b) => a.y - b.y)) {
        const y = isFixed(s) ? s.y : to;
        to = y + 1;
        const d = s.y - y;
        const at = fall === "teleport" || d === 0 ? 0 : (isAfterClear ? hover : 0) + d;
        landed.push({ ...s, y, d, at, moved: d > 0 || s.fresh });
      }
    }
    const last = Math.max(0, ...landed.map((s) => s.at));
    const from = clear ? Math.min(last + (spring ? 4 : 0), length - 6) : length;
    const isClearing = (s) => clear?.some(([x, y]) => s.x === x && s.y === y);
    const phases = [];
    if (last) phases.push(["falls", 0, last]);
    if (clear && flash !== "marks") { if (from > last) phases.push(["lands", last, from]); phases.push(["flashes", from, length]); }
    else phases.push([clear ? "marked" : "waits", last, length]);
    stages.push({
      length, phases, name,
      draw(b, t) {
        const look = landed.map((s) => {
          const y = t >= s.at ? s.y : Math.min(s.y + s.d, s.y + s.at - t);
          let [a, white] = [1, lock && s.fresh ? 0.75 * clamp(1 - t / 8) : 0];
          if (isClearing(s) && t >= from) {
            const part = (t - from) / (length - from);
            if (typeof flash === "number") { if ((part * flash) % 1 < 0.5) white = 0.8; else a = 0.12; }
            if (flash === "fade") white = 0.75 * part;
          }
          return { ...s, py: y, a, white, down: t >= s.at, ...(spring && s.moved ? squash(s.t, t - s.at) : {}) };
        });
        if (b.cell >= 10) for (const s of look) {
          if (!isBlob(s.t) || !s.down) continue;
          for (const o of look) {
            if (o.t !== s.t || !o.down || !((o.x === s.x + 1 && o.y === s.y) || (o.x === s.x && o.y === s.y + 1))) continue;
            const grown = connect && (s.moved || o.moved) ? clamp((t - Math.max(s.at, o.at) - 2) / 7) : 1;
            const thick = 0.56 * grown * Math.min(s.sy ?? 1, o.sy ?? 1);
            const color = `color-mix(in srgb, #fff ${s.white * 100}%, ${familiarTileColor(s.t)})`;
            if (o.x > s.x) b.rect(s.x + 0.5, s.y + 0.5 * (s.sy ?? 1) - thick / 2, 1, thick, color, Math.min(s.a, o.a));
            else b.rect(s.x + 0.5 - thick / 2, s.y + 0.5, thick, 1, color, Math.min(s.a, o.a));
          }
        }
        for (const s of look) b.tile(s.t, s.x, s.py, s);
        if (flash === "marks") for (const s of landed) if (isClearing(s)) b.mark(s.x, s.y);
        if (pop && t < 7) for (const s of gone) {
          const k = 1 - t / 7;
          b.image(whitePicture(s.t), s.x, s.y + (1 - k) / 2, { sx: k, sy: k, a: k });
        }
      },
    });
    sprites = landed.map(({ x, y, t, hold }) => ({ x, y, t, hold }));
  };

  let gone = [];
  script.forEach((event, i) => {
    const clear = script[i + 1]?.clear;
    if (event.drop) {
      const { drop, rows, every = 4 } = event;
      const before = sprites;
      stages.push({
        length: rows * every, phases: [["in play", 0, rows * every]],
        draw(b, t) {
          still(b, before);
          for (const [x, y, tile] of drop) b.tile(tile, x, y + rows - Math.floor(t / every));
        },
      });
      sprites = [...sprites, ...drop.map(([x, y, t]) => ({ x, y, t, hold: event.hold, fresh: true }))];
      settleStage(clear ? wait : 18, clear, false, []);
    }
    if (event.clear) {
      const isGone = (s) => event.clear.some(([x, y]) => s.x === x && s.y === y);
      gone = sprites.filter(isGone);
      sprites = sprites.filter((s) => !isGone(s)).map((s) => {
        const change = event.release?.find(([x, y]) => s.x === x && s.y === y);
        return change ? { ...s, t: change[2], hold: false } : s;
      });
      settleStage(24, clear, true, gone);
    }
    if (event.rain) {
      sprites = [...sprites, ...event.rain.map(([x, t, order = 0]) => ({ x, y: h + order, t, fresh: false }))];
      settleStage(18, clear, false, []);
    }
  });
  const end = sprites;
  stages.push({ length: 45, phases: [["next piece", 0, 45]], draw: (b) => still(b, end) });
  let at = 0;
  const phases = [];
  for (const s of stages) { s.at = at; phases.push(...s.phases.map(([n, f, t]) => [n, at + f, at + t])); at += s.length; }
  return {
    game, w, h, length: at, phases,
    draw(b, f) { b.begin(); const s = stages.findLast((one) => f >= one.at); s.draw(b, Math.min(f - s.at, s.length)); b.end(); },
  };
}

function still(b, sprites) {
  if (b.cell >= 10) for (const s of sprites) for (const o of sprites) {
    if (!isBlob(s.t) || o.t !== s.t) continue;
    if (o.x === s.x + 1 && o.y === s.y) b.rect(s.x + 0.5, s.y + 0.22, 1, 0.56, familiarTileColor(s.t));
    if (o.x === s.x && o.y === s.y + 1) b.rect(s.x + 0.22, s.y + 0.5, 0.56, 1, familiarTileColor(s.t));
  }
  for (const s of sprites) b.tile(s.t, s.x, s.y);
}

const LETTERS = { I: 1, J: 2, L: 3, O: 4, S: 5, T: 6, Z: 7, "#": 8, r: 9, g: 10, b: 11, y: 12, p: 13, o: 14, R: 64, G: 65, B: 66, Y: 67, P: 68 };
/** Rows from the top, as in the tests. */
const parse = (...rows) => rows.flatMap((row, i) => [...row].flatMap((l, x) => (l === "." ? [] : [[x, rows.length - 1 - i, LETTERS[l]]])));
const [cr, cy, cb] = [0, 1, 2];

const blobScene = {
  game: "blob", w: 6, h: 9,
  cells: parse("..y...", "..g...", "g.b.y.", "rbg.bb", "rrr.gb").map(([x, y, t]) => (x === 0 && y === 1 ? [x, y, 13] : [x, y, t])),
  script: [{ drop: [[2, 5, 12], [3, 5, 9]], rows: 3, every: 8 }, { clear: [[0, 0], [1, 0], [2, 0], [3, 0]] }],
};
const blobGarbage = {
  game: "blob", w: 6, h: 9, cells: parse("g.....", "rb..y.", "rrg.yb"),
  script: [{ drop: [[2, 1, 13], [3, 1, 13]], rows: 3, every: 6 }, { rain: [[0, 14], [1, 14], [2, 14], [3, 14], [4, 14], [5, 14], [1, 14, 1], [4, 14, 1]] }],
};
const capsuleScene = {
  game: "capsule", w: 8, h: 10,
  cells: [[5, 0, capsuleTile(cr, Form.Virus)], [5, 1, capsuleTile(cr, Form.Single)], [5, 2, capsuleTile(cr, Form.Single)], [1, 0, capsuleTile(cb, Form.Virus)], [2, 0, capsuleTile(cy, Form.Virus)], [7, 1, capsuleTile(cy, Form.Virus)], [1, 1, capsuleTile(cy, Form.Bottom)], [1, 2, capsuleTile(cr, Form.Top)]],
  script: [
    { drop: [[4, 3, capsuleTile(cy, Form.Left)], [5, 3, capsuleTile(cr, Form.Right)]], rows: 5, every: 5, hold: true },
    { clear: [[5, 0], [5, 1], [5, 2], [5, 3]], release: [[4, 3, capsuleTile(cy, Form.Single)]] },
    { rain: [[0, capsuleTile(cb, Form.Single)], [2, capsuleTile(cr, Form.Single)], [4, capsuleTile(cb, Form.Single)], [6, capsuleTile(cy, Form.Single)]] },
  ],
};
const fusionScene = {
  game: "fusion", w: 8, h: 9,
  cells: [...parse("...B....", "...g....", "JJ.g....", "JJ.g....").map(([x, y, t]) => [x, y, t]), [3, 4, capsuleTile(cy, Form.Single)], [6, 0, capsuleTile(cb, Form.Virus)], [2, 0, 7], [7, 0, 3], [7, 1, 3], [7, 2, 3]],
  script: [{ drop: [[4, 0, 10], [4, 1, 9]], rows: 6, every: 5 }, { clear: [[3, 0], [3, 1], [3, 2], [4, 0]] }],
};

const FULL = { fall: "row", spring: true, connect: true, pop: true };

/* ---- Tetra ---- */
const T_PIECE = [[0, 0], [1, 0], [2, 0], [1, 1]];
const wellBefore = parse("JJ.....L..", "JJTT..LLL.", "SSIIIIZZO.", "LSSTTTOOO.", "LLLJTZZOO.", "IIIIJJJZZ.");
const wellAfter = parse("JJ.....L..", "JJTT..LLL.");
function tetraClear(mode) {
  const [w, h, L] = [10, 11, 26];
  const wait = mode === "delay" ? 20 : 0;
  const cover = { today: 0, bars: 14, held: 12, delay: 20 }[mode];
  return {
    game: "tetra", w, h, length: L + 80,
    phases: [["in play", 0, L], ...(cover ? [[wait ? "play stops" : "flash over live play", L, L + cover]] : []), ["next piece", L + cover, L + 80]],
    draw(b, f) {
      b.begin();
      const t = f - L;
      const put = (cells, dy = 0, white = 0) => cells.forEach(([x, y, c]) => b.tile(c, x, y + dy, { white }));
      if (t < 0) {
        put(wellBefore);
        for (let i = 0; i < 4; i++) { b.tile(1, 9, i, { a: 0.3 }); b.tile(1, 9, i + 7 - Math.floor(f / 9)); }
        return b.end();
      }
      const old = [...wellBefore, ...[0, 1, 2, 3].map((y) => [9, y, 1])];
      const isStanding = (mode === "held" && t < 12) || (mode === "delay" && t < 20);
      if (!isStanding) put(wellAfter);
      else {
        const [flashFor, drop] = mode === "held" ? [8, 4] : [16, 4];
        const fallen = clamp((t - flashFor) / drop) * 4;
        put(old.filter(([, y]) => y >= 4), -fallen);
        if (t < flashFor) put(old.filter(([, y]) => y < 4), 0, mode === "held" ? 0.9 : 0.35 + 0.6 * clamp(t / 6));
      }
      if (mode === "bars" && t < cover) for (let y = 0; y < 4; y++) {
        const k = 1 - t / cover;
        b.rect(0, y + 0.5 - k / 2, w, k, "#fff", 0.95 * k);
      }
      if (t >= wait) {
        const y = Math.max(2, 9 - Math.floor((t - wait) / 7));
        for (const [x, dy] of T_PIECE) b.tile(6, x + 3, 2 + dy, { a: 0.3 });
        for (const [x, dy] of T_PIECE) b.tile(6, x + 3, y + dy);
      }
      b.end();
    },
  };
}
function hardDrop(trail, lock) {
  const [w, h, L] = [10, 10, 30];
  const stack = parse("ZZ......SS", "OOZZ..SSLL", "OOIIIILLLJ").filter(([x, y]) => !(y === 0 && x === 9));
  return {
    game: "tetra", w, h, length: L + 60, phases: [["in play", 0, L], ...(trail ? [["trail", L, L + 10]] : []), ["next piece", L + (trail ? 10 : 0), L + 60]],
    draw(b, f) {
      b.begin();
      const t = f - L;
      still(b, stack.map(([x, y, t]) => ({ x, y, t })));
      const piece = [[4, 1], [5, 1], [4, 2], [5, 2]];
      if (t < 0) {
        const up = 6 - Math.floor(f / 15);
        for (const [x, y] of piece) { b.tile(4, x, y, { a: 0.3 }); b.tile(4, x, y + up); }
      } else {
        if (trail && t < 10) { const k = 1 - t / 10; for (let i = 0; i < 10; i++) b.rect(4, 3 + i * 0.4, 2, 0.4, "#fff", k * 0.45 * (1 - i / 10)); }
        for (const [x, y] of piece) b.tile(4, x, y, { white: lock ? 0.75 * clamp(1 - t / 8) : 0 });
        if (trail && t < 8) { const k = 1 - t / 8; b.rect(4 - (1 - k) * 0.8, 1, 2 + (1 - k) * 1.6, 0.14, "#fff", k); }
        for (const [x, y] of T_PIECE) b.tile(6, x + 3, 8 + y - Math.floor(t / 25));
      }
      b.end();
    },
  };
}
function rowsUp(slide, game) {
  const isTetraGame = game === "tetra";
  const [w, h, L] = [isTetraGame ? 10 : 8, 9, 30];
  const stack = isTetraGame ? parse("ZZ......SS", "OOZZ..SSLL", "OOIIIILLL.") : [[1, 0, capsuleTile(cb, 0)], [2, 0, capsuleTile(cy, 0)], [5, 0, capsuleTile(cr, 0)], [5, 1, capsuleTile(cr, 1)], [1, 1, capsuleTile(cy, Form.Bottom)], [1, 2, capsuleTile(cr, Form.Top)]];
  const added = isTetraGame ? parse("######.###", "######.###") : [[0, 0, capsuleTile(cr, 0)], [3, 0, capsuleTile(cb, 0)], [6, 0, capsuleTile(cy, 0)]];
  const rows = isTetraGame ? 2 : 1;
  const piece = isTetraGame ? T_PIECE.map(([x, y]) => [x + 3, y + 7, 6]) : [[3, 5, capsuleTile(cb, Form.Left)], [4, 5, capsuleTile(cy, Form.Right)]];
  return {
    game, w, h, length: L + 50, phases: [["before", 0, L], ...(slide ? [["slides", L, L + 8]] : []), ["after", L + (slide ? 8 : 0), L + 50]],
    draw(b, f) {
      b.begin();
      const up = f < L ? 0 : slide ? rows * (1 - (1 - clamp((f - L) / 8)) ** 2) : rows;
      for (const [x, y, t] of stack) b.tile(t, x, y + up);
      if (f >= L) for (const [x, y, t] of added) b.tile(t, x, y + up - rows);
      for (const [x, y, t] of piece) b.tile(t, x, y + (isTetraGame ? 0 : up));
      b.end();
    },
  };
}
/** Swap 4 frames, clear 30 + 4 × 3, hover 9, then a row per frame. All as the rules have it. */
function panel(isNew) {
  const [w, h, S, C] = [6, 7, 20, 24];
  const [E, F] = [C + 42, C + 42 + 9];
  const rest = parse("..B...", "...Y..", "..RY..", "BGRG.P", "GBGBYB").filter(([x, y]) => !(x === 3 && y === 3) && !(x === 2 && y > 0));
  return {
    game: "panel", w, h, length: F + 50,
    phases: [["before", 0, S], ["swaps", S, C], [isNew ? "flash, then pop" : "marked", C, E], ["hovers", E, F], ["falls", F, F + 3], ["still", F + 3, F + 50]],
    draw(b, f) {
      b.begin();
      for (const [x, y, t] of rest) b.tile(t, x, y);
      const p = f < S ? 0 : isNew ? clamp((f - S) / 4) : 1;
      if (f < C) { b.tile(LETTERS.R, 3 - p, 3); b.tile(LETTERS.Y, 2 + p, 3); } else b.tile(LETTERS.Y, 3, 3);
      const t = f - C;
      for (const [i, y] of [3, 2, 1].entries()) {
        if (f < C) { if (y < 3) b.tile(LETTERS.R, 2, y); continue; }
        if (f >= E) continue;
        if (!isNew) { b.tile(LETTERS.R, 2, y); b.mark(2, y); continue; }
        const popAt = 20 + i * 8;
        const k = clamp(1 - (t - popAt) / 6);
        b.tile(LETTERS.R, 2, y + (1 - k) / 2, { sx: k, sy: k, a: k, white: t < 10 ? 0.9 * (1 - t / 10) : t > popAt ? 0.8 : 0.2 });
      }
      const y = f < F ? 4 : Math.max(1, 4 - (f - F + 1));
      b.tile(LETTERS.B, 2, y, isNew ? squash(LETTERS.B, f - F - 3) : {});
      b.cursor(2, 3);
      b.end();
    },
  };
}
function notice(isNew) {
  const L = 15;
  return {
    game: "blob", w: 6, h: 8, length: 130, phases: [["notice", L, L + 60], ["fades", L + 60, L + 80]],
    draw(b, f) {
      b.begin();
      still(b, parse("g.b.y.", "rbg.bb", "rgg.pb").map(([x, y, t]) => ({ x, y, t })));
      const t = f - L;
      if (t >= 0 && t < 80) b.text("3-chain", 5.6, 1.4, isNew ? (t < 5 ? 0.5 + (t / 5) * 0.68 : 1 + 0.18 * clamp(1 - (t - 5) / 5)) : 1, clamp((80 - t) / 20));
      b.end();
    },
  };
}
function leftOut(kind) {
  const isDrop = kind === "shake" || kind === "particles";
  if (isDrop) {
    const base = hardDrop(true, true);
    return { ...base, draw(b, f) {
      const t = f - 30;
      if (kind === "shake" && t >= 0 && t < 12) {
        const begin = b.begin; b.begin = function () { begin.call(this, Math.sin(t * 2.4) * 2 * (1 - t / 12), Math.cos(t * 2) * 3 * (1 - t / 12)); };
        base.draw(b, f); delete b.begin; return;
      }
      base.draw(b, f);
      if (kind === "particles" && t >= 0 && t < 26) {
        b.c.save(); b.c.translate(b.m, b.m);
        for (let i = 0; i < 14; i++) { const v = (i - 6.5) / 6.5; b.rect(5 + v * (0.9 + t * 0.13), 1.1 + t * (0.16 + 0.1 * ((i * 7) % 5) / 5) - t * t * 0.009, 0.2, 0.2, i % 2 ? "#fff" : familiarTileColor(4), 1 - t / 26); }
        b.c.restore();
      }
    } };
  }
  if (kind === "step" || kind === "glide") return {
    game: "tetra", w: 6, h: 9, length: 210, phases: [["in play", 0, 210]],
    draw(b, f) {
      b.begin();
      const row = 7 - Math.floor(f / 30);
      const y = kind === "glide" ? 7 - f / 30 : row;
      for (const [x, dy] of T_PIECE) b.tile(6, x + 1, y + dy);
      b.end();
    },
  };
  return {
    game: "tetra", w: 5, h: 9, length: 120, phases: [["ready to land", 0, 120]],
    draw(b, f) {
      const { c, cell } = b;
      c.fillStyle = "#100c22"; c.fillRect(0, 0, 999, 999);
      c.save(); c.translate(b.m, b.m);
      const pulse = kind === "pulse" ? 0.5 + 0.5 * Math.cos((f / 40) * Math.PI * 2) : 1;
      b.rect(0, 1.6, 5, 2.2, "#ff5a2c", 0.25 + 0.75 * pulse); b.rect(0.1, 1.7, 4.8, 2, "#100c22");
      for (let y = 0; y < 4; y++) for (let x = 0; x < 10; x++) if (x !== 6) b.rect(0.1 + x * 0.48, 1.7 + y * 0.5, 0.45, 0.46, familiarTileColor(8));
      c.fillStyle = "#c9c6f2"; c.font = `800 ${cell * 0.6}px ${FONT}`; c.fillText("GARBAGE", 0, (b.h - 4.2) * cell);
      c.restore();
    },
  };
}

/* ---- The page ---- */
const PICK = "Recommended";
const TABS = [
  ["Tetra", [{
    title: "Q1 · Tetra: a clear without stopping play",
    text: "Watch the purple piece. In the third option it already falls while the old stack still stands in its way, so the picture is briefly wrong. The fourth is right too, but needs a rules change.",
    cell: 15,
    panes: [["Today", "", tetraClear("today")], ["Fading bars", PICK, tetraClear("bars")], ["Stack held 12 frames", "Visual only", tetraClear("held")], ["20-frame delay", "Rules change", tetraClear("delay")]],
  }]],
  ["Blob", [{
    title: "Q1 · Blob: fall, spring, connect, flash",
    text: "Contains fast flashing. The rules give 18 frames from lock to pop. This red blob falls 5 rows and leaves 9 frames for flashing. A 12-row fall would leave 6.",
    cell: 23,
    panes: [["Today", "", settling(blobScene, {})], ["5 flashes in 18 frames", "Visual only", settling(blobScene, { ...FULL, flash: 5 })], ["2 flashes in 18 frames", PICK, settling(blobScene, { ...FULL, flash: 2 })], ["5 flashes in 42 frames", "Rules change", settling(blobScene, { ...FULL, flash: 5, wait: 42 })]],
  }]],
  ["Capsule", [{
    title: "Capsule: loose halves and garbage fall like panels",
    text: "One row per frame, as in Panel. Panel also hovers for 9 frames before anything falls after a clear.",
    cell: 24,
    panes: [["Today", "", settling(capsuleScene, {})], ["Falls at once", PICK, settling(capsuleScene, { fall: "row", flash: 2, pop: true })], ["Hovers, then falls", "Exactly like Panel", settling(capsuleScene, { fall: "row", hover: 9, flash: 2, pop: true })]],
  }]],
  ["Fusion", [{
    title: "Q2 · Fusion: each tile as in its own game",
    text: "Four green blobs pop under a panel and a capsule half. Blobs spring, the panel squashes slightly, and the capsule half doesn't.",
    cell: 28,
    panes: [["Today", "", settling(fusionScene, {})], ["Animated", PICK, settling(fusionScene, { ...FULL, flash: 2 })]],
  }]],
  ["Sizes", [{
    title: "Q3 · Which boards animate",
    text: "The same moment at different cell sizes. Below 10 pixels, tiles are plain squares.",
    panes: [["24 px", PICK, settling(blobScene, { ...FULL, flash: 2 }), 24], ["14 px", PICK, settling(blobScene, { ...FULL, flash: 2 }), 14], ["10 px", PICK, settling(blobScene, { ...FULL, flash: 2 }), 10], ["8 px, still", PICK, settling(blobScene, {}), 8], ["8 px, animated", "", settling(blobScene, { ...FULL, flash: 2 }), 8], ["5 px, animated", "", settling(blobScene, { ...FULL, flash: 2 }), 5]],
  }]],
  ["A–C", [
    { title: "A, B · Hard drop and lock", text: "A is the trail and the line where it lands. B lights up the locked piece for 8 frames.", cell: 18, panes: [["Today", "", hardDrop(false, false)], ["A", "", hardDrop(true, false)], ["A + B", PICK, hardDrop(true, true)]] },
    { title: "C · Garbage landing in Tetra", text: "Slides up over 8 frames. Only the picture is late.", cell: 18, panes: [["Today", "", rowsUp(false, "tetra")], ["Slides in", PICK, rowsUp(true, "tetra")]] },
  ]],
  ["C, D", [
    { title: "C · Garbage landing in Blob", text: "", cell: 20, panes: [["Today", "", settling(blobGarbage, {})], ["Falls in", PICK, settling(blobGarbage, FULL)]] },
    { title: "D · Raise in Capsule and Fusion", text: "", cell: 20, panes: [["Today", "", rowsUp(false, "capsule")], ["Slides up", PICK, rowsUp(true, "capsule")]] },
  ]],
  ["E–H", [
    { title: "E, F, G · Panel swap, clear and landing", text: "Panels slide for the 4 frames a swap takes, flash once, pop one by one within the 42 frames of the clear, and squash on landing.", cell: 26, panes: [["Today", "", panel(false)], ["Animated", PICK, panel(true)]] },
    { title: "H · Clear notice", text: "", cell: 24, panes: [["Today", "", notice(false)], ["Pops in", PICK, notice(true)]] },
  ]],
  ["Left out I–L", [
    { title: "I, J · Shake and particles", text: "I'd leave both out. Shown on top of A and B.", cell: 18, panes: [["A + B only", PICK, hardDrop(true, true)], ["I: shake", "", leftOut("shake")], ["J: particles", "", leftOut("particles")]] },
    { title: "K · Gliding between rows", text: "Shows places where the piece isn't.", cell: 22, panes: [["Steps, as today", PICK, leftOut("step")], ["K: glides", "", leftOut("glide")]] },
    { title: "L · Pulsing garbage warning", text: "", cell: 22, panes: [["Still, as today", PICK, leftOut("ready")], ["L: pulses", "", leftOut("pulse")]] },
  ]],
  ["Full / Reduced", [{
    title: "Q5 · Effects: Full or Reduced",
    text: "Contains fast flashing. Reduced keeps the falling and connecting, but replaces flashes and springs with one brightening.",
    cell: 26,
    panes: [["Full, 5 flashes", "", settling(blobScene, { ...FULL, flash: 5 })], ["Full, 2 flashes", "", settling(blobScene, { ...FULL, flash: 2 })], ["Reduced", "", settling(blobScene, { fall: "row", connect: true, flash: "fade" })]],
  }]],
];

const COLORS = { falls: "--chart-1", slides: "--chart-1", swaps: "--chart-1", lands: "--chart-2", flashes: "--chart-3", "flash, then pop": "--chart-3", marked: "--chart-3", trail: "--chart-3", notice: "--chart-3", "flash over live play": "--chart-3", "play stops": "--destructive", hovers: "--chart-4" };
const HUES = { "--chart-1": "#4a8df0", "--chart-2": "#35b58a", "--chart-3": "#f0a53a", "--chart-4": "#a37be8", "--destructive": "#e0524d" };
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const app = document.getElementById("app");
let [frame, speed, playing, live] = [0, 1, !matchMedia("(prefers-reduced-motion: reduce)").matches, []];

const tabs = el("div", { className: "row", role: "tablist" });
const body = el("div", { className: "body" });
const playButton = el("button", { onclick: () => { playing = !playing; sync(); } });
const speeds = [[1, "Full speed"], [0.5, "½"], [0.25, "¼"], [0.1, "⅒"]].map(([s, name]) => el("button", { textContent: name, onclick: () => { speed = s; sync(); } }));
const step = (by) => () => { playing = false; frame = Math.max(0, Math.floor(frame) + by); sync(); };
app.append(tabs, el("div", { className: "row" }, playButton, el("button", { textContent: "−1 frame", onclick: step(-1) }), el("button", { textContent: "+1 frame", onclick: step(1) }), el("span", { className: "gap" }), ...speeds), body);
function sync() {
  playButton.textContent = playing ? "Pause" : "Play";
  speeds.forEach((b, i) => b.setAttribute("aria-pressed", String([1, 0.5, 0.25, 0.1][i] === speed)));
}
function show(index) {
  [...tabs.children].forEach((t, i) => t.setAttribute("aria-selected", String(i === index)));
  frame = 0; live = []; body.replaceChildren();
  for (const { title, text, cell, panes } of TABS[index][1]) {
    const loop = Math.max(...panes.map(([, , s]) => s.length));
    const row = el("div", { className: "panes" });
    for (const [name, note, scene, own = cell] of panes) {
      const canvas = el("canvas");
      const ratio = Math.max(2, devicePixelRatio);
      const c = canvas.getContext("2d");
      const b = new Board(c, scene.game, scene.w, scene.h, own);
      const [cw, ch] = [scene.w * own + b.m * 2, scene.h * own + b.m * 2];
      canvas.width = cw * ratio; canvas.height = ch * ratio;
      canvas.style.width = `${cw}px`; canvas.style.height = `${ch}px`;
      c.scale(ratio, ratio);
      const head = el("b");
      const strip = el("div", { className: "strip" }, ...scene.phases.map(([n, from, to]) => { const i = el("i"); i.style.cssText = `left:${(from / loop) * 100}%;width:${((to - from) / loop) * 100}%;background:var(${COLORS[n] ?? "--none"},${HUES[COLORS[n]] ?? "transparent"})`; return i; }), head);
      const now = el("div", { className: "now" });
      const pane = el("div", { className: "pane" }, el("div", { className: "cap" }, name, el("span", { textContent: note || "\u00a0", className: note === PICK ? "pick" : "" })), canvas, strip, now);
      pane.style.width = `${Math.max(cw, 92)}px`;
      row.append(pane);
      live.push({ scene, b, loop, head, now });
    }
    body.append(el("section", {}, el("h2", { textContent: title }), el("p", { textContent: text }), row));
  }
}
TABS.forEach(([name], i) => tabs.append(el("button", { textContent: name, role: "tab", onclick: () => show(i) })));
let before = performance.now();
function draw(time) {
  if (playing) frame += Math.min(100, time - before) * 0.06 * speed;
  before = time;
  for (const { scene, b, loop, head, now } of live) {
    const f = Math.floor(frame) % loop;
    scene.draw(b, Math.min(f, scene.length - 1));
    head.style.left = `${(f / loop) * 100}%`;
    now.textContent = `${String(f).padStart(3)} ${scene.phases.findLast(([, from]) => f >= from)?.[0] ?? ""}`;
  }
  requestAnimationFrame(draw);
}
sync(); show(Number(new URLSearchParams(location.search).get("tab") ?? 0)); requestAnimationFrame(draw);
Object.assign(window, { __show: show, __at: (f) => { playing = false; frame = f; sync(); } });
