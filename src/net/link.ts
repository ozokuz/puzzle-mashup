export const SILENCE_MS = 2000;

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
   * nothing at all has arrived for `SILENCE_MS`, which whatever carries the link has to notice, in quiet times too.
   */
  onClose: (lost: boolean) => void;
}
