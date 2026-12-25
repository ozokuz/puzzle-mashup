import { cssColor } from "../assets/assets";
import { fixedColors, themeColors, type Theme } from "../shared/themes";

/** Gives the style sheet the theme's colors, so that every open screen changes at once: `accentSoft` is `--accent-soft`. */
export function applyTheme(theme: Theme): void {
  for (const [name, color] of Object.entries({ ...themeColors(theme), ...fixedColors })) {
    document.documentElement.style.setProperty(`--${name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`, cssColor(color));
  }
}

/** Fetches every font of the style sheet. Text on the canvas is painted once and kept, so this must be done before. */
export async function loadFonts(): Promise<void> {
  await Promise.all([...document.fonts].map((font) => font.load())).catch((error: unknown) => console.error(`Couldn't load a font: ${error}`));
}
