import { createStream, nextInt } from "../core/random";
import { FRAMES_PER_SECOND } from "../core/match";
import { SILENCE_MS, type Link } from "./link";

export interface LinkQuality {
  /** One way, in ticks. */
  delay: number;
  /** Up to this many ticks more, at random per message. Messages still keep their order. */
  jitter: number;
  /** Now and then a message is held up for longer, like a lost packet that is sent again. */
  hiccups?: { percent: number; ticks: number };
}

export interface SimulatedLink {
  ends: [Link, Link];
  tick(): void;
  /** The connection breaks. Whatever was on its way is gone, and both sides notice. */
  cut(): void;
  /**
   * Nothing gets through any more, as when a cable is pulled. After `SILENCE_MS` both sides notice. If it ends before
   * that, everything arrives late.
   */
  silence(isSilent: boolean): void;
}

const SILENCE_TICKS = (SILENCE_MS / 1000) * FRAMES_PER_SECOND;

/**
 * Two ends of a pretend connection. Time passes only with `tick`, so tests and playtests repeat exactly.
 * With no delay a message arrives while it is being sent.
 */
export function createSimulatedLink({ delay, jitter, hiccups }: LinkQuality, seed = 1): SimulatedLink {
  const random = createStream(seed);
  const queues: { at: number; text: string | null }[][] = [[], []];
  let now = 0;
  let closed = false;
  let isSilent = false;
  let quiet = 0;

  const deliver = (to: number) => {
    const queue = queues[to]!;
    while (queue[0] && queue[0].at <= now) {
      const { text } = queue.shift()!;
      if (text === null) ends[to]!.onClose(false);
      else ends[to]!.onMessage(text);
    }
  };
  const put = (to: number, text: string | null) => {
    if (closed) return;
    const at = now + delay + (jitter > 0 ? nextInt(random, jitter + 1) : 0) + (hiccups && nextInt(random, 100) < hiccups.percent ? hiccups.ticks : 0);
    queues[to]!.push({ at: Math.max(at, queues[to]!.at(-1)?.at ?? 0), text });
    if (text === null) {
      closed = true;
      queues[1 - to] = [];
    }
    if (delay + jitter === 0 && !isSilent) deliver(to);
  };
  const end = (index: number): Link => ({
    send: (text) => put(1 - index, text),
    close: () => put(1 - index, null),
    onMessage: () => {},
    onClose: () => {},
  });
  const ends: [Link, Link] = [end(0), end(1)];
  const cut = () => {
    if (closed) return;
    closed = true;
    for (const queue of queues) queue.length = 0;
    for (const end of ends) end.onClose(true);
  };
  return {
    ends,
    tick() {
      now++;
      if (isSilent) {
        if (++quiet >= SILENCE_TICKS) cut();
        return;
      }
      deliver(0);
      deliver(1);
    },
    cut,
    silence(silent) {
      isSilent = silent;
      quiet = 0;
    },
  };
}
