export const SILENCE_MS = 2000;

/**
 * Characters that may wait to be sent. A connection that is too slow for the game would let them grow without end. The
 * most that is ever sent at once, 99 boards for somebody who enters a round, takes about 130,000.
 */
export const MAX_BACKLOG = 1024 * 1024;

/**
 * One connection between two computers, whatever carries it. Messages arrive whole and in order, or the
 * link closes. Set the handlers as soon as a link is given to you.
 */
export interface Link {
  send(text: string): void;
  /** Whatever was sent before still arrives. The other side's `onClose` runs, this side's doesn't. */
  close(): void;
  onMessage: (text: string) => void;
  /**
   * `lost` when the connection broke off, rather than being closed by the other side. It also counts as broken once
   * nothing at all has arrived for `SILENCE_MS`, which whatever carries the link has to notice, in quiet times too. And so it does with more than `MAX_BACKLOG` waiting.
   */
  onClose: (lost: boolean) => void;
}
