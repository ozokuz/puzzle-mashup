// The pictures of games in menus stand out from their row, also from the bright one that is selected.
import { expect, test } from "vitest";
import { difference } from "../support/colorVision";
import { DesktopApp, temporaryUserData } from "../support/desktopApp";

type Rgb = [number, number, number];

/** For every picture in the selected row: the color behind it, and that of its largest part. */
const icons = (app: DesktopApp) =>
  app.page.locator(".screen:last-child .focused canvas.game-icon").evaluateAll((all) =>
    all.map((icon) => {
      const canvas = icon as HTMLCanvasElement;
      // From a copy, because the page keeps its pictures and the browser warns about reading one twice.
      const copy = new OffscreenCanvas(canvas.width, canvas.height).getContext("2d")!;
      copy.drawImage(canvas, 0, 0);
      const { data } = copy.getImageData(0, 0, canvas.width, canvas.height);
      const seen = new Map<string, number>();
      for (let i = 0; i < data.length; i += 4) {
        const color = [data[i]!, data[i + 1]!, data[i + 2]!].join();
        if (data[i + 3] === 255) seen.set(color, (seen.get(color) ?? 0) + 1);
      }
      let behind = getComputedStyle(canvas).backgroundColor;
      for (let at = canvas.parentElement; at && behind === "rgba(0, 0, 0, 0)"; at = at.parentElement) behind = getComputedStyle(at).backgroundColor;
      const parse = (text: string) => text.match(/\d+/g)!.slice(0, 3).map((part) => Number(part) / 255) as Rgb;
      const [largest] = [...seen].sort(([, one], [, other]) => other - one);
      return { game: canvas.dataset.game!, behind: parse(behind), color: parse(largest![0]) };
    }),
  );

test("in both looks, every game's picture stands out in the selected row", async () => {
  const userData = temporaryUserData();
  const app = await DesktopApp.launch(userData.folder);
  try {
    await app.choose("Host");
    await app.screen("lobby");
    await app.focus("Match type");
    await app.press("ArrowLeft");
    await app.focus("Game", "Player 1 (host)");
    for (let i = 0; i < 11 && (await app.focusedDetail()) !== "Tetra + Blob + Capsule + Panel"; i++) await app.press("ArrowRight");
    for (const look of ["familiar", "color-blind"]) {
      const seen = await icons(app);
      expect(seen.map(({ game }) => game)).toEqual(["tetra", "blob", "capsule", "panel"]);
      for (const { game, behind, color } of seen) expect(difference(behind, color), `${game}, ${look} look`).toBeGreaterThan(20);
      await app.screenshotSizes(`game-icons-${look}`);
      await app.choose("Options");
      await app.focus("Color-blind look");
      await app.press("ArrowRight", "Escape");
      await app.focus("Game", "Player 1 (host)");
    }
    expect(app.errors).toEqual([]);
  } finally {
    await app.close();
    userData.remove();
  }
});
