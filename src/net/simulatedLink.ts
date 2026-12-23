import { createStream, nextInt } from "../core/random";
import type { Link } from "./link";

export interface LinkQuality {
  /** One way, in ticks. */
  delay: number;
  /** Up to this many ticks more, at random per message. Messages still keep their order. */
  jitter: number;
}

/**
 * Two ends of a pretend connection. Time passes only with `tick`, so tests and playtests repeat exactly.
 * With no delay a message arrives while it is being sent.
 */
export function createSimulatedLink({ delay, jitter }: LinkQuality, seed = 1): { ends: [Link, Link]; tick(): void } {
  const random = createStream(seed);
  const queues: { at: number; text: string | null }[][] = [[], []];
  let now = 0;
  let closed = false;

  const deliver = (to: number) => {
    const queue = queues[to]!;
    while (queue[0] && queue[0].at <= now) {
      const { text } = queue.shift()!;
      if (text === null) ends[to]!.onClose();
      else ends[to]!.onMessage(text);
    }
  };
  const put = (to: number, text: string | null) => {
    if (closed) return;
    const at = now + delay + (jitter > 0 ? nextInt(random, jitter + 1) : 0);
    queues[to]!.push({ at: Math.max(at, queues[to]!.at(-1)?.at ?? 0), text });
    if (text === null) {
      closed = true;
      queues[1 - to] = [];
    }
    if (delay + jitter === 0) deliver(to);
  };
  const end = (index: number): Link => ({
    send: (text) => put(1 - index, text),
    close: () => put(1 - index, null),
    onMessage: () => {},
    onClose: () => {},
  });
  const ends: [Link, Link] = [end(0), end(1)];
  return {
    ends,
    tick() {
      now++;
      deliver(0);
      deliver(1);
    },
  };
}
