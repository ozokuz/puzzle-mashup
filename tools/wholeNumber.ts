/** Reads an option's value. */
export function wholeNumber(name: string, text: string, least = 1): number {
  const value = text.trim() === "" ? NaN : Number(text);
  if (!Number.isSafeInteger(value) || value < least) throw new Error(`--${name} needs a whole number, at least ${least}`);
  return value;
}
