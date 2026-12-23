import { networkInterfaces } from "node:os";
import { WebSocket, WebSocketServer } from "ws";
import { DEFAULT_PORT, formatAddress, type Address } from "../address";
import type { Link } from "../link";
import { MAX_MESSAGE_LENGTH } from "../protocol";

const CONNECT_TIMEOUT_MS = 5000;
const PING_MS = 1000;

export interface ServerLimits {
  /** A computer that connects has this long to say who it is. */
  introductionMs: number;
  /** One address gets one try per this long, so that nobody guesses the room code. */
  retryMs: number;
  /** Open connections at once, the guest's included. */
  connections: number;
}

const SERVER_LIMITS: ServerLimits = { introductionMs: 5000, retryMs: 500, connections: 16 };

/** After this many pings without any sign of life the connection counts as lost. */
export const MAX_MISSED_PINGS = 10;

function socketLink(socket: WebSocket, pingMs = PING_MS): Link {
  let closedHere = false;
  // An unplugged cable closes nothing by itself. Pings are counted, not timed, so a computer that was
  // busy or asleep doesn't blame the other one.
  let missed = 0;
  const pings = setInterval(() => {
    if (++missed > MAX_MISSED_PINGS) socket.terminate();
    else if (socket.readyState === WebSocket.OPEN) socket.ping();
  }, pingMs);
  const alive = () => {
    missed = 0;
  };
  socket.on("pong", alive);
  socket.on("ping", alive);
  const link: Link = {
    send: (text) => {
      if (socket.readyState === WebSocket.OPEN) socket.send(text);
    },
    close: () => {
      closedHere = true;
      socket.close();
    },
    onMessage: () => {},
    onClose: () => {},
  };
  socket.on("message", (data, isBinary) => {
    alive();
    // A binary message is never ours. Empty text is refused like any other bad message.
    if (!closedHere) link.onMessage(isBinary ? "" : data.toString());
  });
  socket.on("close", (code) => {
    clearInterval(pings);
    // 1006 means that no goodbye came.
    if (!closedHere) link.onClose(code === 1006);
  });
  // "close" always follows, and that is what counts.
  socket.on("error", () => {});
  return link;
}

export interface RoomServer {
  port: number;
  /** Where a friend can reach it: every IPv4 address of this computer, a VPN's included. */
  addresses: string[];
  close(): Promise<void>;
}

/** Listens for guests. Takes any free port if the usual one is in use. */
export async function openRoomServer(onLink: (link: Link) => void, preferredPort = DEFAULT_PORT, changes: Partial<ServerLimits> = {}): Promise<RoomServer> {
  const limits = { ...SERVER_LIMITS, ...changes };
  const server = await listen(preferredPort).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "EADDRINUSE") throw error;
    return listen(0);
  });
  /** Per address, when its next connection may speak. */
  const nextTry = new Map<string, number>();
  server.on("connection", (socket, request) => {
    if (server.clients.size > limits.connections) return socket.terminate();
    const now = performance.now();
    for (const [address, at] of nextTry) if (at <= now) nextTry.delete(address);
    const address = request.socket.remoteAddress ?? "";
    const wait = Math.max(0, (nextTry.get(address) ?? 0) - now);
    nextTry.set(address, now + wait + limits.retryMs);
    if (wait > 0) {
      socket.pause();
      setTimeout(() => socket.resume(), wait);
    }
    // The room lets the first message decide, so whoever has sent one is either in or gone.
    const silent = setTimeout(() => socket.terminate(), wait + limits.introductionMs);
    socket.once("message", () => clearTimeout(silent));
    socket.once("close", () => clearTimeout(silent));
    onLink(socketLink(socket));
  });
  server.on("error", () => {});
  const { port } = server.address() as { port: number };
  return {
    port,
    addresses: localAddresses().map((host) => formatAddress({ host, port })),
    close: () =>
      new Promise((done) => {
        // Guests have been told already. This is for those who don't answer.
        const timer = setTimeout(() => server.clients.forEach((client) => client.terminate()), 500);
        server.close(() => {
          clearTimeout(timer);
          done();
        });
        for (const client of server.clients) client.close();
      }),
  };
}

function listen(port: number): Promise<WebSocketServer> {
  return new Promise((done, fail) => {
    const server = new WebSocketServer({ port, maxPayload: MAX_MESSAGE_LENGTH });
    server.once("listening", () => done(server));
    server.once("error", fail);
  });
}

function localAddresses(): string[] {
  const all = Object.values(networkInterfaces()).flatMap((addresses) => addresses ?? []);
  return all.filter((address) => address.family === "IPv4" && !address.internal).map((address) => address.address);
}

/** Connects to a host. Fails if nobody answers there. */
export function connectTo({ host, port }: Address, timeout = CONNECT_TIMEOUT_MS, pingMs = PING_MS): Promise<Link> {
  return new Promise((done, fail) => {
    const socket = new WebSocket(`ws://${host}:${port}`, { handshakeTimeout: timeout, maxPayload: MAX_MESSAGE_LENGTH });
    socket.once("error", fail);
    socket.once("open", () => {
      socket.off("error", fail);
      done(socketLink(socket, pingMs));
    });
  });
}
