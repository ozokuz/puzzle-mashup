/**
 * How large the interface is: 1 in a window of 1280 × 800, and as much larger or smaller as the window. The style sheet
 * says the same in `html`, as 16 pixels per rem. Sizes in script that hold text are multiplied by this.
 */
export const interfaceScale = (width = window.innerWidth, height = window.innerHeight): number => Math.min(width / 1280, height / 800);

/** No text is smaller, at any scale (GDD 8). `--smallest` in the style sheet. */
export const SMALLEST_TEXT = 13;
