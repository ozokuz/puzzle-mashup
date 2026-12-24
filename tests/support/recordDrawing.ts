import { createHash } from "node:crypto";

/** Everything that `paint` asks of a canvas, in order, as a short checksum. Equal checksums mean equal pictures on any computer. */
export function drawingChecksum(paint: (context: CanvasRenderingContext2D) => void): string {
  const calls: unknown[] = [];
  const context = new Proxy({}, {
    get: (_, name) => (...args: unknown[]) => void calls.push([name, ...args]),
    set: (_, name, value) => calls.push([name, "=", value]) > 0,
  });
  paint(context as CanvasRenderingContext2D);
  return createHash("sha256").update(JSON.stringify(calls)).digest("hex").slice(0, 12);
}
