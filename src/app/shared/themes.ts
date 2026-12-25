import type { Color } from "../assets/assets";

/** The ready-made sets of colors for the menus and what is around the boards (GDD 8), in the order Options shows them. */
export const THEMES = ["ocean", "violet", "graphite", "pine", "plum"] as const;
export type Theme = (typeof THEMES)[number];

export const THEME_NAMES: Record<Theme, string> = { ocean: "Darker ocean", violet: "Violet", graphite: "Graphite", pine: "Pine", plum: "Plum" };

export const isTheme = (value: unknown): value is Theme => THEMES.includes(value as Theme);

type Oklch = readonly [lightness: number, chroma: number, hue: number];

/** All that a theme is: the hue of its greys, how strong it is in them, and the color of the focus. */
const RECIPES: Record<Theme, { hue: number; strength: number; accent: Oklch }> = {
  ocean: { hue: 254, strength: 1, accent: [0.675, 0.146, 254] },
  violet: { hue: 287, strength: 1.35, accent: [0.7, 0.15, 290] },
  graphite: { hue: 260, strength: 0.12, accent: [0.78, 0.03, 250] },
  pine: { hue: 185, strength: 0.75, accent: [0.74, 0.1, 180] },
  plum: { hue: 345, strength: 0.8, accent: [0.7, 0.14, 350] },
};

/** Lightness and chroma of each color that has the theme's hue. */
const SHADES = {
  /** The window behind everything. */
  canvas: [0.173, 0.026],
  /** Panels, cards and the boxes beside a board. */
  surface: [0.2, 0.032],
  /** Items and buttons on a surface. */
  raised: [0.235, 0.036],
  /** Lines between items. */
  thin: [0.27, 0.04],
  /** Edges of panels. */
  line: [0.333, 0.051],
  text: [0.95, 0.024],
  /** Text that matters less, and labels on the canvas. */
  muted: [0.7, 0.03],
  /** Behind the focused item, beside a bar in the accent color. */
  accentSoft: [0.303, 0.08],
} as const;

/** `accent` is for the focus and nothing else. `onAccent` is text on it, or on any other bright color. */
export type ThemeColor = keyof typeof SHADES | "accent" | "onAccent";

export function themeColors(theme: Theme): Record<ThemeColor, Color> {
  const { hue, strength, accent } = RECIPES[theme];
  const shades = Object.entries(SHADES).map(([name, [lightness, chroma]]) => [name, fromOklch([lightness, chroma * strength, hue])]);
  return { ...(Object.fromEntries(shades) as Record<keyof typeof SHADES, Color>), accent: fromOklch(accent), onAccent: fromOklch([0.17, 0.03, hue]) };
}

/** Colors with a meaning, alike in every theme. */
export const fixedColors = {
  /** A player's own row, and wins. The first local player's target has it too. */
  own: [1, 217 / 255, 59 / 255, 1],
  good: fromOklch([0.78, 0.13, 165]),
  warning: fromOklch([0.83, 0.15, 81]),
  /** The name of whoever attacks a player here. */
  attacker: [1, 122 / 255, 137 / 255, 1],
} satisfies Record<string, Color>;

/** The style sheet and the canvas take the same numbers, so they can't differ. WebGL knows no Oklch. */
function fromOklch([lightness, chroma, hue]: Oklch): Color {
  const angle = (hue * Math.PI) / 180;
  const [a, b] = [chroma * Math.cos(angle), chroma * Math.sin(angle)];
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const part = (linear: number) => Math.min(1, Math.max(0, linear <= 0.0031308 ? linear * 12.92 : 1.055 * linear ** (1 / 2.4) - 0.055));
  return [
    part(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    part(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    part(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
    1,
  ];
}
