import { expect } from "vitest";
import type { DesktopApp } from "./desktopApp";
import { contrast } from "./contrast";

interface Text {
  text: string;
  where: string;
  size: number;
  color: number[];
  ground: number[];
}

/** Every visible text of the menus: its size in pixels, its color, and what it stands on. */
async function texts(app: DesktopApp): Promise<Text[]> {
  return app.page.evaluate(() => {
    const painter = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true })!;
    /** Paints colors over each other, and reads what is seen. */
    const mix = (colors: readonly string[]) => {
      for (const color of colors) {
        painter.fillStyle = color;
        painter.fillRect(0, 0, 1, 1);
      }
      return [...painter.getImageData(0, 0, 1, 1).data].slice(0, 3).map((part) => part / 255);
    };
    const found = [];
    const walker = document.createTreeWalker(document.querySelector("#screens")!, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const element = node.parentElement!;
      if (!node.textContent!.trim() || !element.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
      const parents: Element[] = [];
      for (let at: Element | null = element; at; at = at.parentElement) parents.unshift(at);
      const styles = parents.map((parent) => getComputedStyle(parent));
      const faded = styles.reduce((product, { opacity }) => product * Number(opacity), 1);
      if (faded < 1) throw new Error(`"${node.textContent}" is see-through, so its contrast can't be read`);
      const grounds = styles.map(({ backgroundColor }) => backgroundColor);
      const style = styles.at(-1)!;
      found.push({
        text: node.textContent!, where: `${element.tagName}.${element.className}`, size: parseFloat(style.fontSize), color: mix([...grounds, style.color]), ground: mix(grounds),
      });
    }
    return found;
  });
}

/** Texts of the menus that are under 13 pixels or have a contrast under 4.5 (GDD 8). */
export async function unreadableTexts(app: DesktopApp): Promise<string[]> {
  const all = await texts(app);
  if (all.length === 0) throw new Error("No text is on the screen");
  return all.flatMap(({ text, where, size, color, ground }) => {
    const by = contrast(color, ground);
    return size >= 12.99 && by >= 4.5 ? [] : [`${where} "${text.slice(0, 40)}": ${size.toFixed(1)} px, contrast ${by.toFixed(1)}`];
  });
}

/** Fonts that the menus' visible text is drawn with but that the game didn't bring, with the text. The browser itself says so. */
export async function systemFonts(app: DesktopApp): Promise<string[]> {
  const session = await app.page.context().newCDPSession(app.page);
  try {
    await session.send("DOM.enable");
    await session.send("CSS.enable");
    const { root } = await session.send("DOM.getDocument", { depth: 0 });
    const { nodeIds } = await session.send("DOM.querySelectorAll", { nodeId: root.nodeId, selector: "#screens *" });
    const found: string[] = [];
    let seen = 0;
    for (const nodeId of nodeIds) {
      const { fonts } = await session.send("CSS.getPlatformFontsForNode", { nodeId });
      seen += fonts.length;
      const foreign = fonts.filter(({ isCustomFont }) => !isCustomFont);
      if (foreign.length === 0) continue;
      const { outerHTML } = await session.send("DOM.getOuterHTML", { nodeId });
      found.push(`${foreign.map(({ familyName }) => familyName).join()}: ${outerHTML.slice(0, 120)}`);
    }
    if (seen === 0) throw new Error("No text is on the screen");
    return found;
  } finally {
    await session.detach();
  }
}

/** Notes every text that is painted on any canvas from the next start of the page on, for `missingOnCanvas`. */
export async function watchCanvasText(app: DesktopApp): Promise<void> {
  await app.page.addInitScript(() => {
    const painted = new Set<string>();
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) {
      // Before it is loaded, a system font stands in for good, because the letters are kept.
      const isReady = document.fonts.check(this.font, text);
      painted.add(JSON.stringify([this.font, text, isReady]));
      fillText.call(this, text, ...(rest as [number, number]));
    };
    Object.assign(window, { paintedText: painted });
  });
  await app.page.reload();
  await app.screen("title");
}

/** What has been painted on a canvas, and which of it in a system font: a letter the fonts lack is as wide as in whatever stands in. */
export async function canvasText(app: DesktopApp): Promise<{ all: string; inSystemFonts: string[] }> {
  return app.page.evaluate(() => {
    const painted = [...(window as unknown as { paintedText: Set<string> }).paintedText].map((entry) => JSON.parse(entry) as [string, string, boolean]);
    const context = new OffscreenCanvas(1, 1).getContext("2d")!;
    const width = (font: string, text: string) => {
      context.font = font;
      return context.measureText(text).width;
    };
    const isForeign = ([font, text, isReady]: [string, string, boolean]) => {
      const own = font.replace(/,\s*sans-serif$/, "");
      return !isReady || own === font || (text.trim() !== "" && width(`${own}, monospace`, text) !== width(`${own}, serif`, text));
    };
    return { all: painted.map(([, text]) => text).join(""), inSystemFonts: painted.filter(isForeign).map(([font, text]) => `${text} in ${font}`) };
  });
}

const SIZES = [[1920, 1080], [1280, 800], [960, 600]] as const;

/** Checks the text on show at every size, takes pictures, and leaves the window at 1280 × 800. */
export async function expectReadable(app: DesktopApp, name: string): Promise<void> {
  for (const [width, height] of SIZES) {
    await app.page.setViewportSize({ width, height });
    await app.page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    expect(await unreadableTexts(app), `${name} at ${width} × ${height}`).toEqual([]);
    await app.screenshot(`theme-${name}-${width}x${height}`);
  }
  expect(await systemFonts(app), name).toEqual([]);
  await app.page.setViewportSize({ width: 1280, height: 800 });
}
