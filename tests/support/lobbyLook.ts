import { expect } from "vitest";
import type { DesktopApp } from "./desktopApp";
import { unreadableTexts } from "./readable";

const SIZES = [[1920, 1080], [1280, 800], [960, 600]] as const;

/** Texts of the lobby or panel on top that are cut off, leave the window or lie over each other. */
const badTexts = (app: DesktopApp) =>
  app.page.evaluate(() => {
    const seen = [...document.querySelectorAll<HTMLElement>(".screen:last-child :is(h2, .hint, .warning, .invitation, .menu-item, .menu-item > *)")].filter((element) => {
      const list = element.closest(".menu")?.getBoundingClientRect();
      const box = element.getBoundingClientRect();
      return box.height > 0 && element.textContent && (!list || (box.top >= list.top - 1 && box.bottom <= list.bottom + 1));
    });
    const outside = seen.filter((element) => {
      const box = element.getBoundingClientRect();
      return box.left < 0 || box.top < 0 || box.right > innerWidth + 1 || box.bottom > innerHeight + 1 || element.scrollWidth > element.clientWidth + 1;
    });
    const single = seen.filter((element) => !element.querySelector("*"));
    const overlapping = single.filter((a, i) =>
      single.slice(i + 1).some((b) => {
        const [one, two] = [a.getBoundingClientRect(), b.getBoundingClientRect()];
        return Math.min(one.right, two.right) - Math.max(one.left, two.left) > 1 && Math.min(one.bottom, two.bottom) - Math.max(one.top, two.top) > 1;
      }),
    );
    return [...outside, ...overlapping].map((element) => `${element.className}: ${element.textContent}`);
  });

/** Checks and pictures the lobby or the panel over it at every size, and leaves the window at 1280 × 800. */
export async function lookAtLobby(app: DesktopApp, name: string): Promise<void> {
  for (const [width, height] of [...SIZES, SIZES[1]] as const) {
    await app.page.setViewportSize({ width, height });
    await app.page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    await app.focusedItem();
    expect(await badTexts(app), `${name} at ${width} × ${height}`).toEqual([]);
    expect(await unreadableTexts(app), `${name} at ${width} × ${height}`).toEqual([]);
    await app.screenshot(`lobby-${name}-${width}x${height}`);
  }
}
