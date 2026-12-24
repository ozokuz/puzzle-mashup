import { connect, createServer, type AddressInfo, type Socket } from "node:net";

/**
 * Stands between a guest and the host's port, so that a test can break their connection. The game knows nothing of
 * it: the guest simply joins at the cable's address.
 */
export interface Cable {
  /** Where the guest connects. */
  port: number;
  /** Every connection breaks off at once, and new ones do too until `mend`. */
  cut(): void;
  /** Nothing gets through any more, but nothing is closed either. New connections break off until `mend`. */
  pull(): void;
  mend(): void;
  /** How often somebody has tried to connect. */
  tries(): number;
  close(): Promise<void>;
}

export async function layCable(hostPort: number): Promise<Cable> {
  const sockets = new Set<Socket>();
  let isWhole = true;
  let tries = 0;
  const server = createServer((near) => {
    tries++;
    if (!isWhole) return near.destroy();
    const far = connect(hostPort, "127.0.0.1");
    for (const [from, to] of [[near, far], [far, near]] as const) {
      sockets.add(from);
      from.on("error", () => {});
      from.on("close", () => {
        sockets.delete(from);
        to.destroy();
      });
      from.pipe(to);
    }
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const cut = () => {
    isWhole = false;
    for (const socket of sockets) socket.destroy();
  };
  return {
    port: (server.address() as AddressInfo).port,
    cut,
    pull() {
      isWhole = false;
      for (const socket of sockets) socket.unpipe().pause();
    },
    mend() {
      isWhole = true;
    },
    tries: () => tries,
    async close() {
      cut();
      await new Promise((done) => server.close(done));
    },
  };
}
