const toLinear = (part: number) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4);

/** WCAG 2's contrast between two opaque colors, from 1 to 21. Red, green and blue go from 0 to 1. */
export function contrast(one: readonly number[], other: readonly number[]): number {
  const [light, dark] = [one, other]
    .map(([red, green, blue]) => 0.2126 * toLinear(red!) + 0.7152 * toLinear(green!) + 0.0722 * toLinear(blue!))
    .sort((a, b) => b - a) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}
