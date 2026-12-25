// What the standings after a round or a match show, and whether all of it can be read.
import { expect } from "vitest";
import type { DesktopApp } from "./desktopApp";

/** Place, name, latest round and total of each player, best first. Wins shown as circles are counted. */
export const standingsShown = (app: DesktopApp): Promise<string[][]> =>
  app.page.locator(".screen:last-child .standing:not(.header)").evaluateAll((rows) =>
    rows.map((row) =>
      ["place", "name", "last", "total"].map((name) => {
        const cell = row.querySelector(`.${name}`)!;
        return cell.querySelector<HTMLElement>(".pips")?.dataset.wins ?? cell.textContent!;
      }),
    ),
  );

/** What is wrong with the standings: somebody outside the window or their panel, over somebody else, cut off or too small. */
const problems = (app: DesktopApp): Promise<string[]> =>
  app.page.evaluate(async () => {
    const isEndless = (animation: Animation) => animation.effect!.getComputedTiming().iterations === Infinity;
    await Promise.all(document.getAnimations().filter((one) => !isEndless(one)).map(({ finished }) => finished.catch(() => {})));
    const card = document.querySelector(".screen:last-child .card")!;
    const around = card.getBoundingClientRect();
    const rows = [...document.querySelectorAll<HTMLElement>(".screen:last-child .standing")];
    const boxes = rows.map((row) => row.getBoundingClientRect());
    const found = rows.flatMap((row, i) => {
      const box = boxes[i]!;
      const isInside = box.top >= around.top && box.bottom <= Math.min(around.bottom, innerHeight) && box.left >= Math.max(0, around.left) && box.right <= Math.min(around.right, innerWidth);
      const isOver = boxes.some((other, j) => j < i && other.left < box.right - 1 && other.right > box.left + 1 && other.top < box.bottom - 1 && other.bottom > box.top + 1);
      const isCut = [...row.children].some((cell) => cell.scrollWidth > cell.clientWidth + 1 && !row.matches(".header"));
      const isSmall = parseFloat(getComputedStyle(row).fontSize) < 13;
      return [[!isInside, "outside"], [isOver, "over another"], [isCut, "cut off"], [isSmall, "too small"]].flatMap(([isWrong, what]) => (isWrong ? [`${row.textContent}: ${what}`] : []));
    });
    // The heading, the notes and the choices are beside or above them.
    for (const one of document.querySelectorAll<HTMLElement>(".screen:last-child :is(h2, .hint, .warning, .menu-item)")) {
      const box = one.getBoundingClientRect();
      if (box.height === 0) continue;
      if (box.top < 0 || box.left < 0 || box.right > innerWidth || box.bottom > innerHeight || one.scrollWidth > one.clientWidth + 1) found.push(`${one.textContent}: cut off`);
      if (boxes.some((row) => row.left < box.right - 1 && row.right > box.left + 1 && row.top < box.bottom - 1 && row.bottom > box.top + 1)) found.push(`${one.textContent}: over the standings`);
    }
    if (card.scrollHeight > card.clientHeight + 1) found.push("The standings scroll");
    return found;
  });

/** Checks and photographs them in the size they are designed for, that of a new window and the smallest one. */
export async function expectAllReadable(app: DesktopApp, name: string): Promise<void> {
  for (const [width, height] of [[1920, 1080], [960, 600], [1280, 800]] as const) {
    await app.resize(width, height);
    expect(await problems(app), `${name} at ${width}×${height}`).toEqual([]);
    await app.screenshot(`${name}-${width}x${height}`);
  }
}
