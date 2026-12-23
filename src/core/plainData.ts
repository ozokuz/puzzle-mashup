/** Simulation state is JSON-shaped data with integer numbers only. That is what makes save, restore and checksum generic. */

/** The fields of untrusted JSON. Anything but an object has none. */
export function fields(raw: unknown): Record<string, unknown> {
  return (raw !== null && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
}

export function clonePlain<T>(value: T): T {
  if (Array.isArray(value)) return value.map(clonePlain) as T;
  if (value !== null && typeof value === "object") {
    const copy: Record<string, unknown> = {};
    for (const key in value) copy[key] = clonePlain((value as Record<string, unknown>)[key]);
    return copy as T;
  }
  return value;
}

/** A uint32 over the whole value. Throws on a fraction, because state must stay integer. */
export function checksumPlain(value: unknown): number {
  return hash(value, 0x811c9dc5) >>> 0;
}

function mix(h: number, v: number): number {
  h = Math.imul(h ^ v, 0x5bd1e995);
  return h ^ (h >>> 15);
}

function hash(value: unknown, h: number): number {
  switch (typeof value) {
    case "number":
      if (!Number.isSafeInteger(value)) throw new Error(`Simulation state holds a non-integer: ${value}`);
      return mix(mix(h, value | 0), Math.floor(value / 0x1_0000_0000));
    case "boolean":
      return mix(h, value ? 3 : 5);
    case "string":
      h = mix(h, value.length);
      for (let i = 0; i < value.length; i++) h = mix(h, value.charCodeAt(i));
      return h;
    case "object":
      if (value === null) return mix(h, 7);
      if (Array.isArray(value)) {
        h = mix(h, value.length);
        for (const item of value) h = hash(item, h);
        return h;
      }
      // Sorted, so state that travelled through another encoder still matches.
      for (const key of Object.keys(value).sort()) h = hash((value as Record<string, unknown>)[key], hash(key, h));
      return h;
    default:
      throw new Error(`Simulation state holds a ${typeof value}`);
  }
}
